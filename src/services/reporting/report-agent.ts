import { z } from "zod";
import type { DetectedIssue } from "@/agents/testing/types";
import type { PrioritizedIssue } from "@/agents/diagnosis/priority-agent";
import type { ValidationResult } from "@/agents/verification/validation-agent";

export const auditReportSchema = z.object({
  healthScore: z.number().int().min(0).max(100),
  summary: z.string(),
  issueBreakdown: z.record(z.string(), z.number().int().min(0)),
  criticalFindings: z.array(z.string()),
  recommendedFixes: z.array(z.string()),
  verifiedRepairs: z.array(z.string()),
  remainingIssues: z.array(z.string()),
});

export type AuditReport = z.infer<typeof auditReportSchema>;

export function runReportAgent(params: {
  pagesScanned: number;
  issues: DetectedIssue[];
  prioritized: PrioritizedIssue[];
  validations: ValidationResult[];
}): AuditReport {
  const breakdown: Record<string, number> = {
    functional: 0,
    ui: 0,
    performance: 0,
    accessibility: 0,
    seo: 0,
    technical: 0,
    security: 0,
  };

  let penalty = 0;
  for (const issue of params.issues) {
    breakdown[issue.category] = (breakdown[issue.category] ?? 0) + 1;
    if (issue.severity === "critical") penalty += 20;
    else if (issue.severity === "high") penalty += 10;
    else if (issue.severity === "medium") penalty += 5;
    else if (issue.severity === "low") penalty += 2;
  }

  const healthScore = Math.max(0, Math.min(100, 100 - penalty));
  const verifiedSet = new Set(
    params.validations.filter((v) => v.tested && v.passed).map((v) => v.issueId)
  );

  const criticalFindings = params.issues
    .filter((i) => i.severity === "critical")
    .map((i) => `${i.title} (${i.pageUrl})`);

  const recommendedFixes = params.prioritized
    .slice(0, 5)
    .map((p) => {
      const issue = params.issues.find((i) => i.id === p.issueId);
      return issue ? `[${p.priority.toUpperCase()}] ${issue.suggestedNextAction}` : p.rationale;
    });

  const verifiedRepairs = params.issues
    .filter((i) => verifiedSet.has(i.id))
    .map((i) => i.title);

  const remainingIssues = params.issues
    .filter((i) => !verifiedSet.has(i.id))
    .map((i) => i.title);

  const summary = `Scanned ${params.pagesScanned} page(s), detected ${params.issues.length} verified issue(s) (${criticalFindings.length} critical). Health score: ${healthScore}/100.`;

  return auditReportSchema.parse({
    healthScore,
    summary,
    issueBreakdown: breakdown,
    criticalFindings,
    recommendedFixes,
    verifiedRepairs,
    remainingIssues,
  });
}
