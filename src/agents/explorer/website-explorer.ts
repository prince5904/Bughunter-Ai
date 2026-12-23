import { chromium, type Browser, type BrowserContext } from "playwright";
import { validatePublicUrl } from "@/lib/security/ssrf";
import {
  isAllowedDomain,
  isUnsuitableUrl,
  normalizeUrl,
} from "@/services/scanner/url-utils";
import { fetchRobotsTxt, isAllowedByRobots } from "@/services/scanner/robots";
import { saveScreenshot } from "@/services/scanner/storage";
import { createLogger } from "@/lib/logger";

const log = createLogger("agent:website-explorer");

export interface InteractiveElement {
  tag: string;
  type?: string;
  text: string;
  href?: string;
  selector: string;
}

export interface ConsoleErrorRecord {
  type: string;
  text: string;
}

export interface FailedRequestRecord {
  url: string;
  method: string;
  status?: number;
  failureText?: string;
}

export interface DiscoveredPage {
  url: string;
  depth: number;
  httpStatus: number | null;
  title: string;
  metaDescription: string | null;
  loadTimeMs: number;
  screenshotPath: string | null;
  internalLinks: string[];
  interactiveElements: InteractiveElement[];
  consoleErrors: ConsoleErrorRecord[];
  failedRequests: FailedRequestRecord[];
}

export interface ExplorerConfig {
  scanId: string;
  targetUrl: string;
  approvedSubdomains?: string[];
  maxPages?: number;
  maxDepth?: number;
  maxConcurrency?: number;
  navigationTimeoutMs?: number;
  maxDurationMs?: number;
  respectRobotsTxt?: boolean;
  captureScreenshots?: boolean;
  allowLocalhostForTest?: boolean;
  isCancelled?: () => Promise<boolean> | boolean;
  onPageDiscovered?: (page: DiscoveredPage) => Promise<void> | void;
  onProgress?: (progress: {
    pagesScanned: number;
    queued: number;
    currentUrl: string;
  }) => Promise<void> | void;
}

export interface ExplorerResult {
  pages: DiscoveredPage[];
  cancelled: boolean;
  durationMs: number;
}

export async function runWebsiteExplorer(config: ExplorerConfig): Promise<ExplorerResult> {
  const startTime = Date.now();
  const maxPages = Math.min(config.maxPages ?? 25, 50);
  const maxDepth = Math.min(config.maxDepth ?? 3, 4);
  const maxConcurrency = Math.min(config.maxConcurrency ?? 2, 2);
  const navigationTimeoutMs = config.navigationTimeoutMs ?? 30_000;
  const maxDurationMs = config.maxDurationMs ?? 300_000;
  const captureScreenshots = config.captureScreenshots ?? true;
  const ssrfOpts = { allowLocalhostForTest: config.allowLocalhostForTest };

  // 1. Validate initial URL with SSRF protection
  const entryParsed = await validatePublicUrl(config.targetUrl, ssrfOpts);
  const normalizedEntry = normalizeUrl(entryParsed.toString());
  if (!normalizedEntry) {
    throw new Error("Failed to normalize entry URL");
  }

  const rootHostname = entryParsed.hostname.toLowerCase();
  const robotsRules =
    config.respectRobotsTxt === false
      ? { disallow: [] }
      : await fetchRobotsTxt(entryParsed.origin);

  const visited = new Set<string>([normalizedEntry]);
  const queue: Array<{ url: string; depth: number }> = [{ url: normalizedEntry, depth: 0 }];
  const discoveredPages: DiscoveredPage[] = [];
  let cancelled = false;

  let browser: Browser | null = null;
  let context: BrowserContext | null = null;

  try {
    browser = await chromium.launch({ headless: true });
    context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      acceptDownloads: false,
      userAgent: "BugHunterAI/0.1 (Autonomous Website Scanner)",
    });

    // Enforce SSRF validation on every navigation, redirect, and subresource request
    await context.route("**/*", async (route) => {
      const reqUrl = route.request().url();
      try {
        await validatePublicUrl(reqUrl, ssrfOpts);
        await route.continue();
      } catch {
        log.debug({ reqUrl, scanId: config.scanId }, "Blocked request via SSRF guard");
        await route.abort("blockedbyclient");
      }
    });

    const crawlPage = async (item: { url: string; depth: number }) => {
      if (Date.now() - startTime > maxDurationMs) {
        return;
      }
      if (config.isCancelled && (await config.isCancelled())) {
        cancelled = true;
        return;
      }

      const page = await context!.newPage();
      const consoleErrors: ConsoleErrorRecord[] = [];
      const failedRequests: FailedRequestRecord[] = [];

      page.on("console", (msg) => {
        if (msg.type() === "error") {
          consoleErrors.push({ type: "console.error", text: msg.text().slice(0, 1000) });
        }
      });
      page.on("pageerror", (err) => {
        consoleErrors.push({ type: "pageerror", text: err.message.slice(0, 1000) });
      });
      page.on("response", (res) => {
        if (res.status() >= 400) {
          failedRequests.push({
            url: res.url(),
            method: res.request().method(),
            status: res.status(),
          });
        }
      });
      page.on("requestfailed", (req) => {
        failedRequests.push({
          url: req.url(),
          method: req.method(),
          failureText: req.failure()?.errorText ?? "request failed",
        });
      });

      const navStart = Date.now();
      let httpStatus: number | null = null;

      try {
        const response = await page.goto(item.url, {
          waitUntil: "domcontentloaded",
          timeout: navigationTimeoutMs,
        });
        httpStatus = response?.status() ?? null;
        await page.waitForLoadState("networkidle", { timeout: 3000 }).catch(() => {});

        const loadTimeMs = Date.now() - navStart;
        const extracted = await page.evaluate(() => {
          const title = document.title || "";
          const metaDesc =
            document.querySelector('meta[name="description"]')?.getAttribute("content") ?? null;

          const links = Array.from(document.querySelectorAll("a[href]"))
            .map((a) => (a as HTMLAnchorElement).href)
            .filter(Boolean);

          const interactive: Array<{
            tag: string;
            type?: string;
            text: string;
            href?: string;
            selector: string;
          }> = [];

          document.querySelectorAll("a[href], button, input, select, textarea, form").forEach((el, idx) => {
            if (interactive.length >= 100) return;
            const tag = el.tagName.toLowerCase();
            const id = el.getAttribute("id");
            const name = el.getAttribute("name");
            const selector = id
              ? `#${id}`
              : name
              ? `${tag}[name="${name}"]`
              : `${tag}:nth-of-type(${idx + 1})`;

            interactive.push({
              tag,
              type: el.getAttribute("type") ?? undefined,
              text: (el.textContent ?? "").trim().slice(0, 80),
              href: tag === "a" ? (el as HTMLAnchorElement).href : undefined,
              selector,
            });
          });

          return { title, metaDesc, links, interactive };
        });

        let screenshotPath: string | null = null;
        if (captureScreenshots) {
          const buffer = await page.screenshot({ fullPage: true, type: "png" });
          screenshotPath = await saveScreenshot(config.scanId, item.url, buffer);
        }

        const internalLinks: string[] = [];
        for (const rawLink of extracted.links) {
          const norm = normalizeUrl(rawLink, item.url);
          if (!norm) continue;
          if (!isAllowedDomain(norm, rootHostname, config.approvedSubdomains)) continue;
          if (isUnsuitableUrl(norm)) continue;
          if (!isAllowedByRobots(norm, robotsRules)) continue;

          internalLinks.push(norm);
          if (
            item.depth + 1 <= maxDepth &&
            !visited.has(norm) &&
            visited.size < maxPages
          ) {
            visited.add(norm);
            queue.push({ url: norm, depth: item.depth + 1 });
          }
        }

        const pageRecord: DiscoveredPage = {
          url: item.url,
          depth: item.depth,
          httpStatus,
          title: extracted.title,
          metaDescription: extracted.metaDesc,
          loadTimeMs,
          screenshotPath,
          internalLinks: Array.from(new Set(internalLinks)),
          interactiveElements: extracted.interactive,
          consoleErrors,
          failedRequests,
        };

        discoveredPages.push(pageRecord);
        if (config.onPageDiscovered) {
          await config.onPageDiscovered(pageRecord);
        }
        if (config.onProgress) {
          await config.onProgress({
            pagesScanned: discoveredPages.length,
            queued: queue.length,
            currentUrl: item.url,
          });
        }
      } catch (err) {
        log.warn({ err, url: item.url, scanId: config.scanId }, "Failed to crawl page");
      } finally {
        await page.close();
      }
    };

    // Controlled concurrency worker loop (maxConcurrency = 2)
    while (queue.length > 0 && discoveredPages.length < maxPages && !cancelled) {
      if (Date.now() - startTime > maxDurationMs) break;
      if (config.isCancelled && (await config.isCancelled())) {
        cancelled = true;
        break;
      }

      const batch = queue.splice(0, Math.min(maxConcurrency, maxPages - discoveredPages.length));
      await Promise.all(batch.map((item) => crawlPage(item)));
    }

    return {
      pages: discoveredPages,
      cancelled,
      durationMs: Date.now() - startTime,
    };
  } finally {
    if (context) await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
  }
}
