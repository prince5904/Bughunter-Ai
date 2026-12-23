import { z } from "zod";
import type { DetectedIssue } from "@/agents/testing/types";

export const priorityLevelSchema = z.enum(["critical", "high", "medium", "low"]);
export type PriorityLevel = z.infer<typeof priorityLevelSchema>;

export const prioritizedIssueSchema = z.object({
  issueId: z.string(),
  priority: priorityLevelSchema,
  score: z.number().min(0).max(100),
  affectedPagesCount: z.number().int().min(1),
  rationale: z.string(),
});

export type PrioritizedIssue = z.infer<typeof prioritizedIssueSchema>;

const SEVERITY_WEIGHT: Record<DetectedIssue["severity"], number> = {
  critical: 45,
  high: 35,
  medium: 20,
  low: 10,
  info: 5,
};

const CATEGORY_IMPACT: Record<DetectedIssue["category"], number> = {
  security: 20,
  functional: 18,
  technical: 16,
  accessibility: 15,
  performance: 12,
  ui: 10,
  seo: 8,
};

export function runPriorityAgent(issues: DetectedIssue[]): PrioritizedIssue[] {
  const fingerprintCounts = new Map<string, number>();
  for (const issue of issues) {
    fingerprintCounts.set(
      issue.fingerprint,
      (fingerprintCounts.get(issue.fingerprint) ?? 0) + 1
    );
  }

  return issues
    .map((issue) => {
      const affectedPagesCount = fingerprintCounts.get(issue.fingerprint) ?? 1;
      const severityScore = SEVERITY_WEIGHT[issue.severity];
      const impactScore = CATEGORY_IMPACT[issue.category];
      const reproScore = issue.reproducible ? 15 : 5;
      const confidenceScore = Math.round(issue.confidence * 10);
      const spreadBonus = Math.min((affectedPagesCount - 1) * 5, 10);

      const score = Math.min(
        100,
        severityScore + impactScore + reproScore + confidenceScore + spreadBonus
      );

      let priority: PriorityLevel = "low";
      if (score >= 80 || issue.severity === "critical") priority = "critical";
      else if (score >= 60) priority = "high";
      else if (score >= 40) priority = "medium";

      return prioritizedIssueSchema.parse({
        issueId: issue.id,
        priority,
        score,
        affectedPagesCount,
        rationale: `Severity=${issue.severity}, impact=${issue.category}, reproducible=${issue.reproducible}, pages=${affectedPagesCount}, confidence=${issue.confidence}`,
      });
    })
    .sort((a, b) => b.score - a.score);
}
