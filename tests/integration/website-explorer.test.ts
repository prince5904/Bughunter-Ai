import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runWebsiteExplorer } from "@/agents/explorer/website-explorer";

let server: http.Server;
let baseUrl: string;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const url = req.url ?? "/";

    if (url === "/robots.txt") {
      res.writeHead(200, { "Content-Type": "text/plain" });
      res.end("User-agent: *\nDisallow: /secret\n");
      return;
    }

    if (url === "/") {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(`
        <!doctype html>
        <html>
          <head>
            <title>Test Home</title>
            <meta name="description" content="Controlled test website" />
          </head>
          <body>
            <h1>Home</h1>
            <a href="/about">About</a>
            <a href="/about#dup">About Duplicate</a>
            <a href="/errors">Errors Page</a>
            <a href="/logout">Logout</a>
            <a href="/secret">Secret Disallowed</a>
            <button id="cta-btn">Get Started</button>
          </body>
        </html>
      `);
      return;
    }

    if (url === "/about") {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(`
        <!doctype html>
        <html>
          <head><title>About Us</title></head>
          <body>
            <h1>About</h1>
            <a href="/">Back Home</a>
          </body>
        </html>
      `);
      return;
    }

    if (url === "/errors") {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(`
        <!doctype html>
        <html>
          <head><title>Error Page</title></head>
          <body>
            <h1>Error Page</h1>
            <img src="/missing-asset.png" alt="missing" />
            <script>console.error("Simulated client error");</script>
          </body>
        </html>
      `);
      return;
    }

    res.writeHead(404, { "Content-Type": "text/plain" });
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
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await fs
    .rm(path.resolve(process.cwd(), ".storage", "screenshots", "test-scan-1"), {
      recursive: true,
      force: true,
    })
    .catch(() => {});
});

describe("WebsiteExplorerAgent against controlled local test site", () => {
  it("crawls internal pages, deduplicates URLs, respects robots/logout, captures screenshots, console errors, and 404s", async () => {
    const result = await runWebsiteExplorer({
      scanId: "test-scan-1",
      targetUrl: baseUrl,
      maxPages: 10,
      maxDepth: 2,
      maxConcurrency: 2,
      allowLocalhostForTest: true,
    });

    expect(result.cancelled).toBe(false);
    const urls = result.pages.map((p) => new URL(p.url).pathname);

    expect(urls).toContain("/");
    expect(urls).toContain("/about");
    expect(urls).toContain("/errors");
    expect(urls).not.toContain("/logout");
    expect(urls).not.toContain("/secret");
    expect(result.pages.length).toBe(3);

    const homePage = result.pages.find((p) => new URL(p.url).pathname === "/")!;
    expect(homePage.title).toBe("Test Home");
    expect(homePage.metaDescription).toBe("Controlled test website");
    expect(homePage.interactiveElements.some((el) => el.selector === "#cta-btn")).toBe(true);
    expect(homePage.screenshotPath).toContain(".storage/screenshots/test-scan-1/");

    const errorPage = result.pages.find((p) => new URL(p.url).pathname === "/errors")!;
    expect(errorPage.consoleErrors.some((e) => e.text.includes("Simulated client error"))).toBe(
      true
    );
    expect(errorPage.failedRequests.some((r) => r.status === 404)).toBe(true);
  }, 30_000);
});
