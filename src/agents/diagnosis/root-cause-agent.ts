import { z } from "zod";
import type { DetectedIssue } from "@/agents/testing/types";
import { generateStructuredOutput } from "@/lib/gemini/structured";

export const rootCauseOutputSchema = z.object({
  issueId: z.string(),
  likelyRootCause: z.string().min(1),
  technicalExplanation: z.string().min(1),
  confidence: z.number().min(0).max(1),
  recommendedCorrection: z.string().min(1),
});

export type RootCauseOutput = z.infer<typeof rootCauseOutputSchema>;

export async function runRootCauseDiagnosisAgent(
  issue: DetectedIssue,
  sourceContext: Array<{ filePath: string; content: string }> = [],
  options: { useLlm?: boolean } = {}
): Promise<RootCauseOutput> {
  if (options.useLlm && process.env.GEMINI_API_KEY) {
    const { data } = await generateStructuredOutput({
      schema: rootCauseOutputSchema,
      modelRole: "reasoning",
      systemInstruction:
        "You are the Root Cause Diagnosis Agent. Diagnose the verified website issue using only the provided browser evidence and optional source files. Never invent file paths.",
      userPrompt: `Diagnose issue "${issue.id}" and return JSON matching { issueId, likelyRootCause, technicalExplanation, confidence, recommendedCorrection }.`,
      untrustedContext: {
        issue,
        sourceFiles: sourceContext.slice(0, 5),
      },
    });
    return { ...data, issueId: issue.id };
  }

  return {
    issueId: issue.id,
    likelyRootCause: `${issue.category} defect detected via ${issue.detectionMethod}: ${issue.title}`,
    technicalExplanation: issue.description,
    confidence: Math.min(issue.confidence, 0.85),
    recommendedCorrection: issue.suggestedNextAction,
  };
}
