import { z } from "zod";
import type { DetectedIssue } from "@/agents/testing/types";
import type { RootCauseOutput } from "@/agents/diagnosis/root-cause-agent";
import { generateStructuredOutput } from "@/lib/gemini/structured";

export const repairPatchOutputSchema = z.object({
  issueId: z.string(),
  filePath: z.string().min(1),
  originalCode: z.string(),
  modifiedCode: z.string().min(1),
  explanation: z.string().min(1),
  potentialSideEffects: z.array(z.string()),
});

export type RepairPatchOutput = z.infer<typeof repairPatchOutputSchema>;

export async function runRepairAgent(
  issue: DetectedIssue,
  diagnosis: RootCauseOutput,
  sourceFiles: Array<{ filePath: string; content: string }>,
  options: { useLlm?: boolean } = {}
): Promise<RepairPatchOutput | null> {
  if (sourceFiles.length === 0) {
    return null;
  }

  if (options.useLlm && process.env.GEMINI_API_KEY) {
    const { data } = await generateStructuredOutput({
      schema: repairPatchOutputSchema,
      modelRole: "reasoning",
      systemInstruction:
        "You are the Code Repair Agent. Propose a minimal, safe code fix using ONLY the provided source files. Never fabricate file paths or include secrets.",
      userPrompt:
        "Return JSON with { issueId, filePath, originalCode, modifiedCode, explanation, potentialSideEffects }.",
      untrustedContext: {
        issue,
        diagnosis,
        sourceFiles: sourceFiles.slice(0, 5),
      },
    });

    const allowedPaths = new Set(sourceFiles.map((f) => f.filePath));
    if (!allowedPaths.has(data.filePath)) {
      throw new Error(`Repair agent referenced unknown file path: ${data.filePath}`);
    }
    return { ...data, issueId: issue.id };
  }

  return null;
}
