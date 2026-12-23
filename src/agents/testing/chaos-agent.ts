import { chromium } from "playwright";
import { validatePublicUrl } from "@/lib/security/ssrf";

export interface ChaosScenarioResult {
  scenario: string;
  passed: boolean;
  details: string;
  runtimeErrors: number;
}

export interface ChaosReport {
  url: string;
  resilienceScore: number;
  scenarios: ChaosScenarioResult[];
}

export async function runChaosResilienceAgent(rawUrl: string): Promise<ChaosReport> {
  const validated = await validatePublicUrl(rawUrl);
  const rootHost = validated.hostname.toLowerCase();
  const scenarios: ChaosScenarioResult[] = [];

  const browser = await chromium.launch({ headless: true });

  try {
    // Scenario 1: Block third-party scripts (tests white-screen resilience)
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await context.route("**/*", async (route) => {
        const reqUrl = route.request().url();
        try {
          const u = await validatePublicUrl(reqUrl);
          if (
            route.request().resourceType() === "script" &&
            u.hostname.toLowerCase() !== rootHost
          ) {
            await route.abort("blockedbyclient");
            return;
          }
          await route.continue();
        } catch {
          await route.abort("blockedbyclient");
        }
      });

      const page = await context.newPage();
      const pageErrors: string[] = [];
      page.on("pageerror", (e) => pageErrors.push(e.message));

      await page.goto(validated.toString(), { waitUntil: "domcontentloaded", timeout: 25_000 });
      await page.waitForTimeout(1500);
      const bodyLen = await page.evaluate(() => (document.body?.innerText ?? "").trim().length);
      await context.close();

      const passed = bodyLen > 20 && pageErrors.length === 0;
      scenarios.push({
        scenario: "Blocked 3rd-Party Scripts",
        passed,
        runtimeErrors: pageErrors.length,
        details: passed
          ? `Page rendered cleanly (${bodyLen} chars) with 0 uncaught errors when external scripts were blocked.`
          : `Detected ${pageErrors.length} runtime error(s) and ${bodyLen} rendered chars when external scripts were blocked.`,
      });
    }

    // Scenario 2: High Latency / Slow Network Simulation (+600ms on subresources)
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await context.route("**/*", async (route) => {
        try {
          await validatePublicUrl(route.request().url());
          if (route.request().resourceType() !== "document") {
            await new Promise((r) => setTimeout(r, 400));
          }
          await route.continue();
        } catch {
          await route.abort("blockedbyclient");
        }
      });

      const page = await context.newPage();
      const pageErrors: string[] = [];
      page.on("pageerror", (e) => pageErrors.push(e.message));

      const start = Date.now();
      await page.goto(validated.toString(), { waitUntil: "domcontentloaded", timeout: 25_000 });
      const elapsed = Date.now() - start;
      await context.close();

      const passed = elapsed < 12_000 && pageErrors.length === 0;
      scenarios.push({
        scenario: "Slow Network / High Latency",
        passed,
        runtimeErrors: pageErrors.length,
        details: `Initial DOM loaded in ${elapsed}ms under simulated latency with ${pageErrors.length} runtime error(s).`,
      });
    }

    // Scenario 3: Sudden Offline Transition
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await context.route("**/*", async (route) => {
        try {
          await validatePublicUrl(route.request().url());
          await route.continue();
        } catch {
          await route.abort("blockedbyclient");
        }
      });

      const page = await context.newPage();
      const pageErrors: string[] = [];
      page.on("pageerror", (e) => pageErrors.push(e.message));

      await page.goto(validated.toString(), { waitUntil: "domcontentloaded", timeout: 25_000 });
      await context.setOffline(true);
      await page.waitForTimeout(1200);
      await context.close();

      const passed = pageErrors.length === 0;
      scenarios.push({
        scenario: "Sudden Offline Transition",
        passed,
        runtimeErrors: pageErrors.length,
        details: passed
          ? "No unhandled runtime crashes occurred when network connectivity dropped."
          : `Detected ${pageErrors.length} unhandled pageerror(s) when going offline.`,
      });
    }

    const passedCount = scenarios.filter((s) => s.passed).length;
    const resilienceScore = Math.round((passedCount / scenarios.length) * 100);

    return {
      url: validated.toString(),
      resilienceScore,
      scenarios,
    };
  } finally {
    await browser.close();
  }
}
