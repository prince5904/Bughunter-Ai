import { loadLocalEnv } from "@/lib/validation/load-env";
loadLocalEnv();

import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { issues, scanPages, scans } from "@/lib/db/schema";
import { runWebsiteExplorer } from "@/agents/explorer/website-explorer";
import { createLogger } from "@/lib/logger";
import { getEnv } from "@/lib/validation/env";

const log = createLogger("worker:scanner");

let shuttingDown = false;

interface ScanConfigJson {
  targetUrl?: string;
  maxPages?: number;
  maxDepth?: number;
  navigationTimeoutMs?: number;
}

async function processNextScan(): Promise<boolean> {
  const db = getDb();

  const [queuedScan] = await db
    .select()
    .from(scans)
    .where(eq(scans.status, "queued"))
    .orderBy(asc(scans.createdAt))
    .limit(1);

  if (!queuedScan) return false;

  // Claim scan atomically
  const [claimed] = await db
    .update(scans)
    .set({
      status: "running",
      startedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(scans.id, queuedScan.id))
    .returning();

  if (!claimed) return false;

  const cfg = (claimed.configJson ?? {}) as ScanConfigJson;
  const targetUrl = cfg.targetUrl;
  if (!targetUrl) {
    await db
      .update(scans)
      .set({
        status: "failed",
        errorMessage: "Missing targetUrl in scan configuration",
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(scans.id, claimed.id));
    return true;
  }

  log.info({ scanId: claimed.id, targetUrl }, "Starting Website Explorer scan");

  let totalIssues = 0;

  try {
    const result = await runWebsiteExplorer({
      scanId: claimed.id,
      targetUrl,
      maxPages: cfg.maxPages ?? 25,
      maxDepth: cfg.maxDepth ?? 3,
      navigationTimeoutMs: cfg.navigationTimeoutMs ?? 15_000,
      isCancelled: async () => {
        if (shuttingDown) return true;
        const [latest] = await db
          .select({ status: scans.status })
          .from(scans)
          .where(eq(scans.id, claimed.id))
          .limit(1);
        return latest?.status === "cancelled";
      },
      onPageDiscovered: async (page) => {
        await db.insert(scanPages).values({
          scanId: claimed.id,
          url: page.url,
          httpStatus: page.httpStatus,
          title: page.title,
          depth: page.depth,
          loadTimeMs: page.loadTimeMs,
          screenshotPath: page.screenshotPath,
          metricsJson: {
            interactiveCount: page.interactiveElements.length,
            consoleErrorsCount: page.consoleErrors.length,
            failedRequestsCount: page.failedRequests.length,
          },
        });

        for (const err of page.consoleErrors) {
          totalIssues += 1;
          await db.insert(issues).values({
            scanId: claimed.id,
            websiteId: claimed.websiteId,
            pageUrl: page.url,
            category: "technical",
            title: `Browser ${err.type}`,
            description: err.text,
            severity: "high",
            confidence: 0.95,
            reproducible: true,
            status: "open",
          });
        }

        for (const req of page.failedRequests) {
          totalIssues += 1;
          await db.insert(issues).values({
            scanId: claimed.id,
            websiteId: claimed.websiteId,
            pageUrl: page.url,
            category: "technical",
            title: `Failed ${req.method} request (${req.status ?? "network error"})`,
            description: `${req.url} — ${req.failureText ?? `HTTP ${req.status}`}`,
            severity: req.status && req.status >= 500 ? "critical" : "medium",
            confidence: 0.95,
            reproducible: true,
            status: "open",
          });
        }
      },
      onProgress: async ({ pagesScanned }) => {
        await db
          .update(scans)
          .set({
            pagesScanned,
            totalIssues,
            updatedAt: new Date(),
          })
          .where(eq(scans.id, claimed.id));
      },
    });

    const finalStatus = result.cancelled ? "cancelled" : "completed";
    await db
      .update(scans)
      .set({
        status: finalStatus,
        pagesScanned: result.pages.length,
        totalIssues,
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(scans.id, claimed.id));

    log.info(
      { scanId: claimed.id, pages: result.pages.length, totalIssues, finalStatus },
      "Scan finished"
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown scan error";
    log.error({ err, scanId: claimed.id }, "Scan failed");
    await db
      .update(scans)
      .set({
        status: "failed",
        errorMessage: message,
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(scans.id, claimed.id));
  }

  return true;
}

async function main() {
  const env = getEnv();
  log.info({ pollIntervalMs: env.WORKER_POLL_INTERVAL_MS }, "Scanner worker started");

  process.on("SIGINT", () => {
    shuttingDown = true;
    log.info("Received SIGINT, shutting down gracefully...");
  });
  process.on("SIGTERM", () => {
    shuttingDown = true;
    log.info("Received SIGTERM, shutting down gracefully...");
  });

  while (!shuttingDown) {
    try {
      const processed = await processNextScan();
      if (!processed) {
        await new Promise((r) => setTimeout(r, env.WORKER_POLL_INTERVAL_MS));
      }
    } catch (err) {
      log.error({ err }, "Worker poll error");
      await new Promise((r) => setTimeout(r, env.WORKER_POLL_INTERVAL_MS));
    }
  }
}

main().catch((err) => {
  log.fatal({ err }, "Scanner worker crashed");
  process.exit(1);
});
