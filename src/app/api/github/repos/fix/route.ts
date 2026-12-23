import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/session";
import { getGitHubAccessTokenForUser } from "@/lib/github/token";
import { createGitHubClient } from "@/lib/github/client";
import { readPermittedSourceFile } from "@/lib/github/repository";
import { generateStructuredOutput } from "@/lib/gemini/structured";
import {
  computeFileHash,
  generateUnifiedDiff,
  validatePatchSafety,
} from "@/services/repair/patch-validator";
import { AppError, toErrorResponse } from "@/lib/errors";

const fixReqSchema = z.object({
  owner: z.string().min(1),
  repo: z.string().min(1),
  filePath: z.string().min(1),
  issueTitle: z.string().min(1),
  issueDescription: z.string().min(1),
  suggestion: z.string().min(1),
});

const fixOutputSchema = z.object({
  modifiedCode: z.string().min(1),
  explanation: z.string().min(1),
  potentialSideEffects: z.array(z.string()),
});

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = fixReqSchema.parse(await req.json());

    const tokenInfo = await getGitHubAccessTokenForUser(user.id);
    if (!tokenInfo) {
      throw new AppError("BAD_REQUEST", "No GitHub account connected", 400);
    }

    const octokit = createGitHubClient(tokenInfo.accessToken);
    const [originalCode, repoRes] = await Promise.all([
      readPermittedSourceFile(
        tokenInfo.accessToken,
        body.owner,
        body.repo,
        body.filePath
      ),
      octokit.repos.get({
        owner: body.owner,
        repo: body.repo,
      }),
    ]);

    const { data: treeData } = await octokit.git.getTree({
      owner: body.owner,
      repo: body.repo,
      tree_sha: repoRes.data.default_branch,
      recursive: "1",
    });
    const allRepoPaths = (treeData.tree ?? [])
      .filter((i) => i.type === "blob" && typeof i.path === "string")
      .map((i) => i.path as string)
      .slice(0, 150);

    const { data } = await generateStructuredOutput({
      schema: fixOutputSchema,
      modelRole: "fast",
      maxRetries: 2,
      systemInstruction:
        "You are an autonomous Full-File Bug Fixer Agent. Inspect the ENTIRE originalCode in detail, fix the reported issue AND any other build-breaking bugs (especially Linux case-sensitive import path mismatches compared against allRepoPaths), runtime errors, or cleanup bugs in this file all at once. Return the complete corrected file in modifiedCode without introducing unsafe commands or secrets.",
      userPrompt:
        'Return JSON matching { "modifiedCode": string, "explanation": string, "potentialSideEffects": string[] }.',
      untrustedContext: {
        issue: {
          title: body.issueTitle,
          description: body.issueDescription,
          suggestion: body.suggestion,
        },
        filePath: body.filePath,
        allRepoPaths,
        originalCode,
      },
    });

    const originalFileHash = computeFileHash(originalCode);
    const unifiedDiff = generateUnifiedDiff(
      body.filePath,
      originalCode,
      data.modifiedCode
    );
    const patchId = crypto.randomUUID();

    const safety = validatePatchSafety(
      {
        issueId: patchId,
        repositoryId: `${body.owner}/${body.repo}`,
        filePath: body.filePath,
        originalFileHash,
        originalCode,
        modifiedCode: data.modifiedCode,
        unifiedDiff,
        explanation: data.explanation,
        potentialSideEffects: data.potentialSideEffects,
        requiredTests: [],
      },
      originalCode
    );

    if (!safety.valid) {
      throw new AppError(
        "VALIDATION_ERROR",
        `Generated patch failed safety validation: ${safety.errors.join("; ")}`,
        400
      );
    }

    return NextResponse.json({
      data: {
        patchId,
        filePath: body.filePath,
        originalCode,
        modifiedCode: data.modifiedCode,
        unifiedDiff,
        explanation: data.explanation,
        potentialSideEffects: data.potentialSideEffects,
        originalFileHash,
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
