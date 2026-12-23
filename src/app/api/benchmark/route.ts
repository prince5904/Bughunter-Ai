import { NextResponse } from "next/server";
import { chromium } from "playwright";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/session";
import { validatePublicUrl } from "@/lib/security/ssrf";
import { assertRateLimit } from "@/lib/security/rate-limit";
import { runAllDetectorsOnPage } from "@/agents/testing/run-all";
import { calculateHealthScore } from "@/services/reporting/health-score";
import { generateStructuredOutput } from "@/lib/gemini/structured";
import { toErrorResponse } from "@/lib/errors";

const benchmarkSchema = z.object({
  primaryUrl: z.string().url(),
  competitorUrl: z.string().url(),
});

const aiComparisonSchema = z.object({
  verdict: z.string(),
  uiUxComparison: z.string(),
  primaryStrengths: z.array(z.string()),
  competitorStrengths: z.array(z.string()),
  featureComparison: z.array(
    z.object({
      feature: z.string(),
      primary: z.string(),
      competitor: z.string(),
    })
  ),
  actionableRecommendations: z.array(z.string()),
});

async function auditSingleSite(rawUrl: string) {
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
    const consoleErrors: Array<{ type: string; text: string }> = [];
    const failedRequests: Array<{ url: string; method: string; status?: number }> = [];

    page.on("console", (m) => {
      if (m.type() === "error") consoleErrors.push({ type: "console.error", text: m.text() });
    });
    page.on("pageerror", (e) => {
      consoleErrors.push({ type: "pageerror", text: e.message });
    });
    page.on("response", (r) => {
      if (r.status() >= 400) {
        failedRequests.push({ url: r.url(), method: r.request().method(), status: r.status() });
      }
    });

    const start = Date.now();
    const response = await page.goto(validated.toString(), {
      waitUntil: "domcontentloaded",
      timeout: 25_000,
    });
    await page.waitForLoadState("networkidle", { timeout: 3000 }).catch(() => {});
    const loadTimeMs = Date.now() - start;

    const pageProfile = await page.evaluate(() => ({
      title: document.title || "",
      metaDescription:
        document.querySelector('meta[name="description"]')?.getAttribute("content") ?? "",
      headings: Array.from(document.querySelectorAll("h1, h2, h3"))
        .slice(0, 20)
        .map((el) => (el.textContent ?? "").trim())
        .filter(Boolean),
      navLinks: Array.from(document.querySelectorAll("nav a, header a"))
        .slice(0, 20)
        .map((el) => (el.textContent ?? "").trim())
        .filter(Boolean),
      buttonsCount: document.querySelectorAll("button").length,
      linksCount: document.querySelectorAll("a[href]").length,
      imagesCount: document.querySelectorAll("img").length,
      formsCount: document.querySelectorAll("form").length,
      hasDarkTheme:
        getComputedStyle(document.body).backgroundColor !== "rgb(255, 255, 255)",
      bodyExcerpt: (document.body?.innerText ?? "").slice(0, 3500),
    }));

    const { issues } = await runAllDetectorsOnPage({
      page,
      pageUrl: validated.toString(),
      responseHeaders: response?.headers() ?? {},
      consoleErrors,
      failedRequests,
    });

    const health = calculateHealthScore(
      issues.map((i) => ({ severity: i.severity, category: i.category, status: "detected" }))
    );

    await context.close();

    return {
      url: validated.toString(),
      title: pageProfile.title || validated.hostname,
      loadTimeMs,
      healthScore: health.score,
      totalIssues: issues.length,
      byCategory: health.byCategory,
      bySeverity: health.bySeverity,
      detectedIssues: issues.slice(0, 10).map((i) => ({
        title: i.title,
        category: i.category,
        severity: i.severity,
        description: i.description,
      })),
      uiStats: {
        buttonsCount: pageProfile.buttonsCount,
        linksCount: pageProfile.linksCount,
        imagesCount: pageProfile.imagesCount,
        formsCount: pageProfile.formsCount,
        hasDarkTheme: pageProfile.hasDarkTheme,
      },
      _profileForAi: pageProfile,
    };
  } finally {
    await browser.close();
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    assertRateLimit(`benchmark:${user.id}`, 10, 60 * 60 * 1000);

    const parsed = benchmarkSchema.parse(await req.json());
    const [primaryRaw, competitorRaw] = await Promise.all([
      auditSingleSite(parsed.primaryUrl),
      auditSingleSite(parsed.competitorUrl),
    ]);

    const winner =
      primaryRaw.healthScore > competitorRaw.healthScore
        ? "primary"
        : competitorRaw.healthScore > primaryRaw.healthScore
        ? "competitor"
        : primaryRaw.loadTimeMs < competitorRaw.loadTimeMs
        ? "primary"
        : competitorRaw.loadTimeMs < primaryRaw.loadTimeMs
        ? "competitor"
        : "tie";

    let aiComparison = null;
    if (process.env.GEMINI_API_KEY) {
      try {
        const { data } = await generateStructuredOutput({
          schema: aiComparisonSchema,
          modelRole: "fast",
          systemInstruction:
            "You are a senior Product, UX, and Web Engineering analyst. Compare two live websites based strictly on their observed content, tools/features, UI structure, speed, and detected technical issues. Be specific, concrete, and actionable.",
          userPrompt:
            'Return JSON with { "verdict": string, "uiUxComparison": string, "primaryStrengths": string[], "competitorStrengths": string[], "featureComparison": [{ "feature": string, "primary": string, "competitor": string }], "actionableRecommendations": string[] }.',
          untrustedContext: {
            primary: {
              url: primaryRaw.url,
              loadTimeMs: primaryRaw.loadTimeMs,
              healthScore: primaryRaw.healthScore,
              issues: primaryRaw.detectedIssues,
              profile: primaryRaw._profileForAi,
            },
            competitor: {
              url: competitorRaw.url,
              loadTimeMs: competitorRaw.loadTimeMs,
              healthScore: competitorRaw.healthScore,
              issues: competitorRaw.detectedIssues,
              profile: competitorRaw._profileForAi,
            },
          },
        });
        aiComparison = data;
      } catch {
        // Fallback cleanly if Gemini is temporarily unavailable
      }
    }

    const { _profileForAi: _p1, ...primary } = primaryRaw;
    const { _profileForAi: _p2, ...competitor } = competitorRaw;

    return NextResponse.json({
      data: { primary, competitor, winner, aiComparison },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
