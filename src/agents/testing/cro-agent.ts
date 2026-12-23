import { chromium } from "playwright";
import { z } from "zod";
import { validatePublicUrl } from "@/lib/security/ssrf";
import { generateStructuredOutput } from "@/lib/gemini/structured";

export const croReportSchema = z.object({
  conversionScore: z.number().int().min(0).max(100),
  executiveSummary: z.string(),
  aboveTheFoldVerdict: z.string(),
  frictionPoints: z.array(
    z.object({
      area: z.string(),
      impact: z.enum(["high", "medium", "low"]),
      issue: z.string(),
      fix: z.string(),
    })
  ),
  copySuggestions: z.array(
    z.object({
      element: z.string(),
      current: z.string(),
      improved: z.string(),
    })
  ),
});

export type CroReport = z.infer<typeof croReportSchema>;

export async function runCroGrowthAgent(rawUrl: string): Promise<CroReport> {
  const validated = await validatePublicUrl(rawUrl);
  const browser = await chromium.launch({ headless: true });

  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      acceptDownloads: false,
    });
    await context.route("**/*", async (route) => {
      try {
        await validatePublicUrl(route.request().url());
        await route.continue();
      } catch {
        await route.abort("blockedbyclient");
      }
    });

    const page = await context.newPage();
    await page.goto(validated.toString(), {
      waitUntil: "domcontentloaded",
      timeout: 25_000,
    });
    await page.waitForLoadState("networkidle", { timeout: 3000 }).catch(() => {});

    const croSignals = await page.evaluate(() => {
      const h1 = document.querySelector("h1")?.textContent?.trim() ?? "";
      const ctas = Array.from(document.querySelectorAll("a, button"))
        .filter((el) => {
          const rect = el.getBoundingClientRect();
          return rect.top >= 0 && rect.top <= 900 && rect.width > 40 && rect.height > 20;
        })
        .slice(0, 12)
        .map((el) => (el.textContent ?? "").trim())
        .filter(Boolean);

      const forms = document.querySelectorAll("form").length;
      const inputs = document.querySelectorAll("input, select, textarea").length;
      const text = (document.body?.innerText ?? "").slice(0, 4000);

      return {
        title: document.title,
        h1,
        aboveTheFoldCtas: ctas,
        formsCount: forms,
        inputsCount: inputs,
        bodyExcerpt: text,
      };
    });

    await context.close();

    const { data } = await generateStructuredOutput({
      schema: croReportSchema,
      modelRole: "fast",
      systemInstruction:
        "You are a Conversion Rate Optimization (CRO) & Growth UX Agent. Analyze the live website signals and return specific, revenue-focused conversion improvements, friction points, and copy rewrites.",
      userPrompt:
        'Return JSON matching { "conversionScore": 0-100, "executiveSummary": string, "aboveTheFoldVerdict": string, "frictionPoints": [{ "area": string, "impact": "high"|"medium"|"low", "issue": string, "fix": string }], "copySuggestions": [{ "element": string, "current": string, "improved": string }] }.',
      untrustedContext: { url: validated.toString(), croSignals },
    });

    return data;
  } finally {
    await browser.close();
  }
}
