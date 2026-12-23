import http from "node:http";
import { chromium, type Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runAllDetectorsOnPage } from "@/agents/testing/run-all";
import { normalizePerformanceMetricsToIssues } from "@/agents/testing/performance-agent";

let server: http.Server;
let baseUrl: string;
let browser: Browser;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    if (req.url === "/buggy") {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(`
        <!doctype html>
        <html lang="en">
          <head></head>
          <body>
            <div style="width: 2000px; height: 40px;">Wide overflow block</div>
            <img src="/does-not-exist.png" />
            <a href="javascript:void(0)">Bad Link</a>
            <form><input type="text" /></form>
            <script>console.error("Runtime test error");</script>
            <!-- //# sourceMappingURL=app.js.map -->
          </body>
        </html>
      `);
      return;
    }
    res.writeHead(404);
    res.end("Not Found");
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (addr && typeof addr === "object") {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });

  browser = await chromium.launch({ headless: true });
});

afterAll(async () => {
  await browser?.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("Website Issue Detection Engine (all 7 detectors)", () => {
  it("detects functional, UI overflow, accessibility (axe-core), SEO, technical, and security issues", async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    const consoleErrors: Array<{ type: string; text: string }> = [];
    const failedRequests: Array<{ url: string; method: string; status?: number }> = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push({ type: "console.error", text: msg.text() });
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

    const targetUrl = `${baseUrl}/buggy`;
    const response = await page.goto(targetUrl, { waitUntil: "networkidle" });
    const headers = response?.headers() ?? {};

    const { issues } = await runAllDetectorsOnPage({
      page,
      pageUrl: targetUrl,
      responseHeaders: headers,
      consoleErrors,
      failedRequests,
    });

    await context.close();

    const categories = new Set(issues.map((i) => i.category));
    expect(categories.has("functional")).toBe(true);
    expect(categories.has("ui")).toBe(true);
    expect(categories.has("accessibility")).toBe(true);
    expect(categories.has("seo")).toBe(true);
    expect(categories.has("technical")).toBe(true);
    expect(categories.has("security")).toBe(true);

    // Every normalized issue has required fields
    for (const issue of issues) {
      expect(issue.id).toBeTruthy();
      expect(issue.fingerprint).toBeTruthy();
      expect(issue.detectionMethod).toBeTruthy();
      expect(issue.suggestedNextAction).toBeTruthy();
    }
  }, 30_000);

  it("normalizes Lighthouse performance metrics into actionable issues", () => {
    const perfIssues = normalizePerformanceMetricsToIssues("https://example.com", {
      performanceScore: 52,
      lcpMs: 4200,
      cls: 0.28,
      fcpMs: 2100,
      tbtMs: 650,
      inpMs: 320,
      renderBlockingCount: 3,
      unoptimizedImagesCount: 2,
    });

    expect(perfIssues.length).toBe(4);
    expect(perfIssues.every((i) => i.category === "performance")).toBe(true);
    expect(perfIssues.every((i) => i.detectionMethod === "lighthouse")).toBe(true);
  });
});
