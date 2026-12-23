import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/session";
import { assertIssueOwner } from "@/lib/db/ownership";
import { getDb } from "@/lib/db";
import {
  codePatches,
  fixSuggestions,
  issues,
} from "@/lib/db/schema";
import { getGitHubAccessTokenForUser } from "@/lib/github/token";
import { readPermittedSourceFile } from "@/lib/github/repository";
import { runRootCauseDiagnosisAgent } from "@/agents/diagnosis/root-cause-agent";
import { runRepairAgent } from "@/agents/repair/repair-agent";
import { createDetectedIssue } from "@/agents/testing/types";
import {
  computeFileHash,
  generateUnifiedDiff,
  validatePatchSafety,
} from "@/services/repair/patch-validator";
import { AppError, toErrorResponse } from "@/lib/errors";
import type { IssueSeverity, ScanCategory } from "@/schemas";

const repairRequestSchema = z.object({
  owner: z.string().min(1),
  repo: z.string().min(1),
  filePath: z.string().min(1),
  ref: z.string().optional(),
});

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await params;
    const issueRow = await assertIssueOwner(id, user.id);

    const body = await req.json();
    const parsed = repairRequestSchema.parse(body);

    const db = getDb();
    const tokenInfo = await getGitHubAccessTokenForUser(user.id);

    if (!tokenInfo) {
      throw new AppError("BAD_REQUEST", "Connect a GitHub account before generating a repair patch", 400);
    }

    const originalCode = await readPermittedSourceFile(
      tokenInfo.accessToken,
      parsed.owner,
      parsed.repo,
      parsed.filePath,
      parsed.ref
    );

    const detectedIssue = createDetectedIssue({
      pageUrl: issueRow.pageUrl,
      category: issueRow.category as ScanCategory,
      severity: issueRow.severity as IssueSeverity,
      title: issueRow.title,
      description: issueRow.description,
      evidence: {},
      detectionMethod: "persisted-scan",
      confidence: issueRow.confidence,
      reproducible: issueRow.reproducible,
      suggestedNextAction: "Generate minimal targeted code fix",
    });

    const diagnosis = await runRootCauseDiagnosisAgent(
      detectedIssue,
      [{ filePath: parsed.filePath, content: originalCode }],
      { useLlm: true }
    );

    const [suggestion] = await db
      .insert(fixSuggestions)
      .values({
        issueId: issueRow.id,
        explanation: diagnosis.technicalExplanation,
        proposedSolution: diagnosis.recommendedCorrection,
        confidence: diagnosis.confidence,
        status: "proposed",
      })
      .returning();

    const patchProposal = await runRepairAgent(
      detectedIssue,
      diagnosis,
      [{ filePath: parsed.filePath, content: originalCode }],
      { useLlm: true }
    );

    if (!patchProposal) {
      throw new AppError("SERVICE_UNAVAILABLE", "AI Repair Agent could not generate a patch", 503);
    }

    const originalFileHash = computeFileHash(originalCode);
    const unifiedDiff = generateUnifiedDiff(
      parsed.filePath,
      originalCode,
      patchProposal.modifiedCode
    );

    const safety = validatePatchSafety(
      {
        issueId: issueRow.id,
        repositoryId: `${parsed.owner}/${parsed.repo}`,
        filePath: parsed.filePath,
        originalFileHash,
        originalCode,
        modifiedCode: patchProposal.modifiedCode,
        unifiedDiff,
        explanation: patchProposal.explanation,
        potentialSideEffects: patchProposal.potentialSideEffects,
        requiredTests: ["npm run typecheck", "npm run test"],
      },
      originalCode
    );

    if (!safety.valid) {
      throw new AppError("VALIDATION_ERROR", `Patch failed safety validation: ${safety.errors.join("; ")}`, 400);
    }

    const [savedPatch] = await db
      .insert(codePatches)
      .values({
        issueId: issueRow.id,
        fixSuggestionId: suggestion.id,
        repository: `${parsed.owner}/${parsed.repo}`,
        filePath: parsed.filePath,
        originalCode,
        modifiedCode: patchProposal.modifiedCode,
        diff: unifiedDiff,
        status: "pending_approval",
      })
      .returning();

    await db
      .update(issues)
      .set({ status: "awaiting_approval", updatedAt: new Date() })
      .where(eq(issues.id, issueRow.id));

    return NextResponse.json(
      {
        data: {
          patch: savedPatch,
          diagnosis,
          originalFileHash,
          explanation: patchProposal.explanation,
          potentialSideEffects: patchProposal.potentialSideEffects,
          requiredTests: ["npm run typecheck", "npm run test"],
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return toErrorResponse(err);
  }
}
