import { z } from "zod";
import type { DetectedIssue } from "@/agents/testing/types";

export const validationResultSchema = z.object({
  issueId: z.string(),
  passed: z.boolean(),
  tested: z.boolean(),
  evidence: z.string(),
  regressionFindings: z.array(z.string()),
  remainingProblems: z.array(z.string()),
});

export type ValidationResult = z.infer<typeof validationResultSchema>;

export interface ValidationExecutionInput {
  originalIssue: DetectedIssue;
  /**
   * Must be populated by an actual post-fix verification run.
   * If omitted/null, the Validation Agent MUST NOT claim the fix passed.
   */
  postFixFindings: DetectedIssue[] | null;
}

export function runValidationAgent(input: ValidationExecutionInput): ValidationResult {
  if (input.postFixFindings === null) {
    return validationResultSchema.parse({
      issueId: input.originalIssue.id,
      passed: false,
      tested: false,
      evidence: "Verification scan has not been executed against a deployed environment.",
      regressionFindings: [],
      remainingProblems: [input.originalIssue.title],
    });
  }

  const stillPresent = input.postFixFindings.some(
    (f) => f.fingerprint === input.originalIssue.fingerprint
  );
  const regressions = input.postFixFindings
    .filter((f) => f.fingerprint !== input.originalIssue.fingerprint && f.severity === "critical")
    .map((f) => f.title);

  return validationResultSchema.parse({
    issueId: input.originalIssue.id,
    passed: !stillPresent && regressions.length === 0,
    tested: true,
    evidence: stillPresent
      ? `Original issue (${input.originalIssue.fingerprint}) was still reproduced during post-fix verification.`
      : `Original issue (${input.originalIssue.fingerprint}) was not reproduced during post-fix verification.`,
    regressionFindings: regressions,
    remainingProblems: stillPresent ? [input.originalIssue.title] : [],
  });
}
