import type { Page } from "playwright";
import { getDb } from "@/lib/db";
import { issueEvidence, issues } from "@/lib/db/schema";
import type {
  ConsoleErrorRecord,
  FailedRequestRecord,
} from "@/agents/explorer/website-explorer";
import { runFunctionalTestingAgent } from "./functional-agent";
import { runUITestingAgent } from "./ui-agent";
import { runAccessibilityTestingAgent } from "./accessibility-agent";
import { runSEOTestingAgent } from "./seo-agent";
import { runTechnicalErrorAgent } from "./technical-agent";
import { runSecurityConfigurationAgent } from "./security-agent";
import {
  runPerformanceTestingAgent,
  type PerformanceAuditMetrics,
} from "./performance-agent";
import type { DetectedIssue } from "./types";

export interface PageAuditInput {
  page: Page;
  pageUrl: string;
  responseHeaders: Record<string, string>;
  consoleErrors: ConsoleErrorRecord[];
  failedRequests: FailedRequestRecord[];
  lighthouseChromePort?: number;
}

export async function runAllDetectorsOnPage(input: PageAuditInput): Promise<{
  issues: DetectedIssue[];
  performanceMetrics: PerformanceAuditMetrics | null;
}> {
  const htmlContent = await input.page.content();

  const [functional, ui, accessibility, seo] = await Promise.all([
    runFunctionalTestingAgent(input.page, input.pageUrl),
    runUITestingAgent(input.page, input.pageUrl),
    runAccessibilityTestingAgent(input.page, input.pageUrl),
    runSEOTestingAgent(input.page, input.pageUrl),
  ]);

  const technical = runTechnicalErrorAgent(
    input.pageUrl,
    input.consoleErrors,
    input.failedRequests
  );
  const security = runSecurityConfigurationAgent(
    input.pageUrl,
    input.responseHeaders,
    htmlContent
  );

  let performanceIssues: DetectedIssue[] = [];
  let performanceMetrics: PerformanceAuditMetrics | null = null;
  if (input.lighthouseChromePort) {
    const perf = await runPerformanceTestingAgent(
      input.pageUrl,
      input.lighthouseChromePort
    );
    performanceIssues = perf.issues;
    performanceMetrics = perf.metrics;
  }

  // Deduplicate by fingerprint
  const deduped = new Map<string, DetectedIssue>();
  for (const item of [
    ...functional,
    ...ui,
    ...accessibility,
    ...seo,
    ...technical,
    ...security,
    ...performanceIssues,
  ]) {
    if (!deduped.has(item.fingerprint)) {
      deduped.set(item.fingerprint, item);
    }
  }

  return {
    issues: Array.from(deduped.values()),
    performanceMetrics,
  };
}

export async function persistDetectedIssues(
  scanId: string,
  websiteId: string,
  detected: DetectedIssue[]
): Promise<number> {
  if (detected.length === 0) return 0;
  const db = getDb();

  for (const item of detected) {
    const [inserted] = await db
      .insert(issues)
      .values({
        scanId,
        websiteId,
        pageUrl: item.pageUrl,
        category: item.category,
        title: item.title,
        description: item.description,
        severity: item.severity,
        confidence: item.confidence,
        reproducible: item.reproducible,
        status: "open",
        fingerprint: item.fingerprint,
      })
      .returning({ id: issues.id });

    if (inserted) {
      await db.insert(issueEvidence).values({
        issueId: inserted.id,
        screenshotPath: item.evidence.screenshotPath ?? null,
        consoleError: item.evidence.consoleError ?? null,
        networkDetails: item.evidence.networkDetails ?? null,
        selector: item.evidence.selector ?? null,
        viewport: item.evidence.viewport ?? null,
        additionalMetadata: {
          ...(item.evidence.additionalMetadata ?? {}),
          detectionMethod: item.detectionMethod,
          suggestedNextAction: item.suggestedNextAction,
        },
      });
    }
  }

  return detected.length;
}
