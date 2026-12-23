import { NextResponse } from "next/server";
import { chromium } from "playwright";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/session";
import { validatePublicUrl } from "@/lib/security/ssrf";
import { assertRateLimit } from "@/lib/security/rate-limit";
import { generateStructuredOutput } from "@/lib/gemini/structured";
import { toErrorResponse } from "@/lib/errors";

const testerReqSchema = z.object({
  url: z.string().url(),
  instruction: z.string().min(5).max(500),
});

const testerOutputSchema = z.object({
  passed: z.boolean(),
  summary: z.string(),
  evidence: z.array(z.string()),
  recommendations: z.array(z.string()),
});

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    assertRateLimit(`tester:${user.id}`, 20, 60 * 60 * 1000);

    const parsed = testerReqSchema.parse(await req.json());
    const validated = await validatePublicUrl(parsed.url);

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
      const consoleErrors: string[] = [];
      page.on("console", (m) => {
        if (m.type() === "error") consoleErrors.push(m.text());
      });
      page.on("pageerror", (e) => consoleErrors.push(e.message));

      const response = await page.goto(validated.toString(), {
        waitUntil: "domcontentloaded",
        timeout: 25_000,
      });
      await page.waitForLoadState("networkidle", { timeout: 3000 }).catch(() => {});

      const snapshot = await page.evaluate(() => ({
        title: document.title,
        headings: Array.from(document.querySelectorAll("h1, h2, h3"))
          .slice(0, 15)
          .map((el) => `${el.tagName}: ${(el.textContent ?? "").trim().slice(0, 80)}`),
        buttons: Array.from(document.querySelectorAll("button, a"))
          .slice(0, 30)
          .map((el) => (el.textContent ?? "").trim().slice(0, 60))
          .filter(Boolean),
        bodyExcerpt: (document.body?.innerText ?? "").slice(0, 4000),
      }));

      await context.close();

      const { data } = await generateStructuredOutput({
        schema: testerOutputSchema,
        modelRole: "fast",
        systemInstruction:
          "You are an autonomous QA Verification Agent. Evaluate whether the user's plain-English test assertion PASSED or FAILED based strictly on the real Playwright page snapshot and console errors provided.",
        userPrompt: `Evaluate this test assertion: "${parsed.instruction}". Return JSON matching { "passed": boolean, "summary": string, "evidence": string[], "recommendations": string[] }.`,
        untrustedContext: {
          url: validated.toString(),
          httpStatus: response?.status() ?? null,
          consoleErrors,
          snapshot,
        },
      });

      return NextResponse.json({
        data: {
          ...data,
          url: validated.toString(),
          httpStatus: response?.status() ?? null,
          consoleErrorsCount: consoleErrors.length,
        },
      });
    } finally {
      await browser.close();
    }
  } catch (err) {
    return toErrorResponse(err);
  }
}
