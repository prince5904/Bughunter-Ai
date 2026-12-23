import { chromium } from "playwright";
import { validatePublicUrl } from "@/lib/security/ssrf";
import { runAllDetectorsOnPage } from "@/agents/testing/run-all";
import { saveScreenshot } from "@/services/scanner/storage";
import type { DetectedIssue } from "@/agents/testing/types";

export type VerificationOutcome =
  | "verified_fixed"
  | "partially_fixed"
  | "still_failing"
  | "regression_detected"
  | "verification_unavailable";

export interface FixVerificationResult {
  outcome: VerificationOutcome;
  verifiedFixed: boolean;
  screenshotPath: string | null;
  regressionTitles: string[];
  remainingTitles: string[];
  summary: string;
}

export function classifyVerificationOutcome(params: {
  originalFingerprint: string | null;
  originalCategory: string;
  originalTitle: string;
  postFixIssues: DetectedIssue[] | null;
  executionError?: string | null;
}): FixVerificationResult {
  if (params.executionError || params.postFixIssues === null) {
    return {
      outcome: "verification_unavailable",
      verifiedFixed: false,
      screenshotPath: null,
      regressionTitles: [],
      remainingTitles: [params.originalTitle],
      summary: params.executionError
        ? `Verification could not complete: ${params.executionError}`
        : "Verification environment was unavailable.",
    };
  }

  const exactMatch = params.postFixIssues.some(
    (i) =>
      (params.originalFingerprint && i.fingerprint === params.originalFingerprint) ||
      i.title === params.originalTitle
  );

  const sameCategoryRemaining = params.postFixIssues.filter(
    (i) => i.category === params.originalCategory && i.title !== params.originalTitle
  );

  const regressions = params.postFixIssues.filter(
    (i) =>
      (i.severity === "critical" || i.severity === "high") &&
      i.category !== params.originalCategory
  );

  if (exactMatch) {
    return {
      outcome: "still_failing",
      verifiedFixed: false,
      screenshotPath: null,
      regressionTitles: regressions.map((r) => r.title),
      remainingTitles: [params.originalTitle],
      summary: `Original issue "${params.originalTitle}" was still reproduced.`,
    };
  }

  if (regressions.length > 0) {
    return {
      outcome: "regression_detected",
      verifiedFixed: false,
      screenshotPath: null,
      regressionTitles: regressions.map((r) => r.title),
      remainingTitles: regressions.map((r) => r.title),
      summary: `Original issue resolved, but ${regressions.length} new high/critical regression(s) were detected.`,
    };
  }

  if (sameCategoryRemaining.length > 0) {
    return {
      outcome: "partially_fixed",
      verifiedFixed: false,
      screenshotPath: null,
      regressionTitles: [],
      remainingTitles: sameCategoryRemaining.map((r) => r.title),
      summary: `Original issue resolved, but ${sameCategoryRemaining.length} related ${params.originalCategory} issue(s) remain.`,
    };
  }

  return {
    outcome: "verified_fixed",
    verifiedFixed: true,
    screenshotPath: null,
    regressionTitles: [],
    remainingTitles: [],
    summary: `Verified fixed: "${params.originalTitle}" was not reproduced and no regressions were detected.`,
  };
}

export async function runLiveFixVerification(params: {
  verificationId: string;
  targetUrl: string;
  originalFingerprint: string | null;
  originalCategory: string;
  originalTitle: string;
  allowLocalhostForTest?: boolean;
}): Promise<FixVerificationResult> {
  const ssrfOpts = { allowLocalhostForTest: params.allowLocalhostForTest };

  try {
    const validated = await validatePublicUrl(params.targetUrl, ssrfOpts);
    const browser = await chromium.launch({ headless: true });

    try {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        acceptDownloads: false,
      });

      await context.route("**/*", async (route) => {
        try {
          await validatePublicUrl(route.request().url(), ssrfOpts);
          await route.continue();
        } catch {
          await route.abort("blockedbyclient");
        }
      });

      const page = await context.newPage();
      const consoleErrors: Array<{ type: string; text: string }> = [];
      const failedRequests: Array<{ url: string; method: string; status?: number }> = [];

      page.on("console", (msg) => {
        if (msg.type() === "error") consoleErrors.push({ type: "console.error", text: msg.text() });
      });
      page.on("pageerror", (err) => {
        consoleErrors.push({ type: "pageerror", text: err.message });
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

      const response = await page.goto(validated.toString(), {
        waitUntil: "domcontentloaded",
        timeout: 15_000,
      });
      await page.waitForLoadState("networkidle", { timeout: 3000 }).catch(() => {});

      const buffer = await page.screenshot({ fullPage: true, type: "png" });
      const screenshotPath = await saveScreenshot(
        `verify-${params.verificationId}`,
        validated.toString(),
        buffer
      );

      const { issues } = await runAllDetectorsOnPage({
        page,
        pageUrl: validated.toString(),
        responseHeaders: response?.headers() ?? {},
        consoleErrors,
        failedRequests,
      });

      await context.close();

      const classified = classifyVerificationOutcome({
        originalFingerprint: params.originalFingerprint,
        originalCategory: params.originalCategory,
        originalTitle: params.originalTitle,
        postFixIssues: issues,
      });

      return { ...classified, screenshotPath };
    } finally {
      await browser.close();
    }
  } catch (err) {
    return classifyVerificationOutcome({
      originalFingerprint: params.originalFingerprint,
      originalCategory: params.originalCategory,
      originalTitle: params.originalTitle,
      postFixIssues: null,
      executionError: err instanceof Error ? err.message : "Unknown verification error",
    });
  }
}
