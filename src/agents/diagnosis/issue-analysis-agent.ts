import { z } from "zod";
import type { DetectedIssue } from "@/agents/testing/types";
import { generateStructuredOutput } from "@/lib/gemini/structured";

export const issueAnalysisOutputSchema = z.object({
  verifiedIssueIds: z.array(z.string()),
  potentialFalsePositives: z.array(
    z.object({
      issueId: z.string(),
      reason: z.string(),
    })
  ),
  relationships: z.array(
    z.object({
      primaryIssueId: z.string(),
      relatedIssueIds: z.array(z.string()),
      relationshipType: z.enum(["duplicate", "shared_root_cause", "cascading"]),
    })
  ),
});

export type IssueAnalysisOutput = z.infer<typeof issueAnalysisOutputSchema>;

export async function runIssueAnalysisAgent(
  findings: DetectedIssue[],
  options: { useLlm?: boolean } = {}
): Promise<IssueAnalysisOutput> {
  if (findings.length === 0) {
    return { verifiedIssueIds: [], potentialFalsePositives: [], relationships: [] };
  }

  const validIds = new Set(findings.map((f) => f.id));

  if (options.useLlm && process.env.GEMINI_API_KEY) {
    try {
      const { data } = await generateStructuredOutput({
        schema: issueAnalysisOutputSchema,
        modelRole: "fast",
        systemInstruction:
          "You are the Issue Analysis Agent. Review deterministic findings, flag likely false positives, and group related issues. Only reference issueIds present in the input.",
        userPrompt:
          "Return JSON with verifiedIssueIds, potentialFalsePositives, and relationships.",
        untrustedContext: {
          findings: findings.map((f) => ({
            id: f.id,
            pageUrl: f.pageUrl,
            category: f.category,
            severity: f.severity,
            title: f.title,
            confidence: f.confidence,
            detectionMethod: f.detectionMethod,
          })),
        },
      });

      return {
        verifiedIssueIds: data.verifiedIssueIds.filter((id) => validIds.has(id)),
        potentialFalsePositives: data.potentialFalsePositives.filter((fp) =>
          validIds.has(fp.issueId)
        ),
        relationships: data.relationships.filter((r) => validIds.has(r.primaryIssueId)),
      };
    } catch {
      // Fall through to deterministic analysis
    }
  }

  // Deterministic fallback: filter low-confidence findings and group by category+title
  const verifiedIssueIds: string[] = [];
  const potentialFalsePositives: IssueAnalysisOutput["potentialFalsePositives"] = [];

  for (const f of findings) {
    if (f.confidence < 0.5) {
      potentialFalsePositives.push({
        issueId: f.id,
        reason: `Low deterministic confidence (${f.confidence})`,
      });
    } else {
      verifiedIssueIds.push(f.id);
    }
  }

  return { verifiedIssueIds, potentialFalsePositives, relationships: [] };
}
