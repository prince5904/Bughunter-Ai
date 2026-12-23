import { createDetectedIssue, type DetectedIssue } from "./types";

export interface PerformanceAuditMetrics {
  performanceScore: number | null;
  lcpMs: number | null;
  cls: number | null;
  fcpMs: number | null;
  tbtMs: number | null;
  inpMs: number | null;
  renderBlockingCount: number;
  unoptimizedImagesCount: number;
}

export function normalizePerformanceMetricsToIssues(
  pageUrl: string,
  metrics: PerformanceAuditMetrics
): DetectedIssue[] {
  const findings: DetectedIssue[] = [];

  if (metrics.lcpMs !== null && metrics.lcpMs > 2500) {
    findings.push(
      createDetectedIssue({
        pageUrl,
        category: "performance",
        severity: metrics.lcpMs > 4000 ? "high" : "medium",
        title: `Slow Largest Contentful Paint (${Math.round(metrics.lcpMs)}ms)`,
        description: `LCP measured ${Math.round(metrics.lcpMs)}ms, exceeding the 2500ms Core Web Vitals threshold.`,
        evidence: { additionalMetadata: { lcpMs: metrics.lcpMs } },
        detectionMethod: "lighthouse",
        confidence: 0.95,
        reproducible: true,
        suggestedNextAction:
          "Preload the hero LCP resource, optimize server TTFB, and eliminate render-blocking CSS/JS.",
      })
    );
  }

  if (metrics.cls !== null && metrics.cls > 0.1) {
    findings.push(
      createDetectedIssue({
        pageUrl,
        category: "performance",
        severity: metrics.cls > 0.25 ? "high" : "medium",
        title: `High Cumulative Layout Shift (${metrics.cls.toFixed(3)})`,
        description: `CLS measured ${metrics.cls.toFixed(3)}, exceeding the 0.10 threshold.`,
        evidence: { additionalMetadata: { cls: metrics.cls } },
        detectionMethod: "lighthouse",
        confidence: 0.95,
        reproducible: true,
        suggestedNextAction:
          "Set explicit width/height attributes on images and reserve space for dynamic embeds.",
      })
    );
  }

  if (metrics.tbtMs !== null && metrics.tbtMs > 300) {
    findings.push(
      createDetectedIssue({
        pageUrl,
        category: "performance",
        severity: metrics.tbtMs > 600 ? "high" : "medium",
        title: `High Total Blocking Time (${Math.round(metrics.tbtMs)}ms)`,
        description: `TBT measured ${Math.round(metrics.tbtMs)}ms, indicating main-thread JavaScript congestion.`,
        evidence: { additionalMetadata: { tbtMs: metrics.tbtMs } },
        detectionMethod: "lighthouse",
        confidence: 0.9,
        reproducible: true,
        suggestedNextAction: "Code-split heavy client bundles and defer non-critical third-party scripts.",
      })
    );
  }

  if (metrics.renderBlockingCount > 0) {
    findings.push(
      createDetectedIssue({
        pageUrl,
        category: "performance",
        severity: "low",
        title: `${metrics.renderBlockingCount} render-blocking resource(s) detected`,
        description: "Stylesheets or synchronous scripts are delaying initial page paint.",
        evidence: {
          additionalMetadata: { renderBlockingCount: metrics.renderBlockingCount },
        },
        detectionMethod: "lighthouse",
        confidence: 0.9,
        reproducible: true,
        suggestedNextAction: "Defer non-critical scripts and inline critical CSS.",
      })
    );
  }

  return findings;
}

export async function runPerformanceTestingAgent(
  pageUrl: string,
  chromePort: number
): Promise<{ metrics: PerformanceAuditMetrics; issues: DetectedIssue[] }> {
  const { default: lighthouse } = await import("lighthouse");
  const runnerResult = await lighthouse(pageUrl, {
    port: chromePort,
    output: "json",
    onlyCategories: ["performance"],
    logLevel: "error",
  });

  const lhr = runnerResult?.lhr;
  const audits = lhr?.audits ?? {};

  const metrics: PerformanceAuditMetrics = {
    performanceScore:
      lhr?.categories?.performance?.score != null
        ? Math.round(lhr.categories.performance.score * 100)
        : null,
    lcpMs: audits["largest-contentful-paint"]?.numericValue ?? null,
    cls: audits["cumulative-layout-shift"]?.numericValue ?? null,
    fcpMs: audits["first-contentful-paint"]?.numericValue ?? null,
    tbtMs: audits["total-blocking-time"]?.numericValue ?? null,
    inpMs: audits["interaction-to-next-paint"]?.numericValue ?? null,
    renderBlockingCount:
      (audits["render-blocking-resources"]?.details as { items?: unknown[] } | undefined)
        ?.items?.length ?? 0,
    unoptimizedImagesCount:
      (audits["uses-optimized-images"]?.details as { items?: unknown[] } | undefined)
        ?.items?.length ?? 0,
  };

  return {
    metrics,
    issues: normalizePerformanceMetricsToIssues(pageUrl, metrics),
  };
}
