import AxeBuilder from "@axe-core/playwright";
import type { Page } from "playwright";
import type { IssueSeverity } from "@/schemas";
import { createDetectedIssue, type DetectedIssue } from "./types";

function mapAxeImpact(impact?: string | null): IssueSeverity {
  switch (impact) {
    case "critical":
      return "critical";
    case "serious":
      return "high";
    case "moderate":
      return "medium";
    case "minor":
      return "low";
    default:
      return "info";
  }
}

export async function runAccessibilityTestingAgent(
  page: Page,
  pageUrl: string
): Promise<DetectedIssue[]> {
  let results;
  try {
    results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
  } catch {
    return [];
  }

  return results.violations.map((v) => {
    const firstNode = v.nodes[0];
    const selector = firstNode?.target?.join(" ") ?? null;
    return createDetectedIssue({
      pageUrl,
      category: "accessibility",
      severity: mapAxeImpact(v.impact),
      title: `Accessibility: ${v.help}`,
      description: `${v.description} (affected elements: ${v.nodes.length}).`,
      evidence: {
        selector,
        additionalMetadata: {
          ruleId: v.id,
          impact: v.impact,
          helpUrl: v.helpUrl,
          tags: v.tags,
          nodesCount: v.nodes.length,
        },
      },
      detectionMethod: "axe-core",
      confidence: 0.99,
      reproducible: true,
      suggestedNextAction: `Resolve WCAG violation "${v.id}" on ${selector ?? "affected elements"} (${v.helpUrl}).`,
    });
  });
}
