import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { requireAuth } from "@/lib/auth/session";
import { assertCodePatchOwner } from "@/lib/db/ownership";
import { getDb } from "@/lib/db";
import { codePatches, issues } from "@/lib/db/schema";
import { getGitHubAccessTokenForUser } from "@/lib/github/token";
import { createApprovedPullRequest } from "@/lib/github/pull-request";
import { AppError, toErrorResponse } from "@/lib/errors";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await params;
    const patch = await assertCodePatchOwner(id, user.id);

    if (patch.pullRequestUrl) {
      throw new AppError("CONFLICT", "A pull request has already been created for this patch", 409);
    }

    if (patch.status !== "approved") {
      throw new AppError(
        "FORBIDDEN",
        "Explicit user approval is required before creating a GitHub pull request",
        403
      );
    }

    const db = getDb();
    const [tokenInfo, [issue]] = await Promise.all([
      getGitHubAccessTokenForUser(user.id),
      db.select().from(issues).where(eq(issues.id, patch.issueId)).limit(1),
    ]);

    if (!tokenInfo) {
      throw new AppError("BAD_REQUEST", "No connected GitHub account found", 400);
    }

    const [owner, repo] = patch.repository.split("/");
    if (!owner || !repo) {
      throw new AppError("BAD_REQUEST", "Invalid repository format on patch", 400);
    }

    const pr = await createApprovedPullRequest({
      accessToken: tokenInfo.accessToken,
      owner,
      repo,
      patchId: patch.id,
      issueTitle: issue?.title ?? "Detected website issue",
      filePath: patch.filePath,
      originalCode: patch.originalCode,
      modifiedCode: patch.modifiedCode,
      explanation: `Approved patch for ${patch.filePath}`,
    });

    const [updated] = await db
      .update(codePatches)
      .set({
        branchName: pr.branchName,
        pullRequestUrl: pr.pullRequestUrl,
        status: "pr_created",
        updatedAt: new Date(),
      })
      .where(eq(codePatches.id, patch.id))
      .returning();

    if (issue) {
      await db
        .update(issues)
        .set({ status: "fixing", updatedAt: new Date() })
        .where(eq(issues.id, issue.id));
    }

    return NextResponse.json({ data: updated }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
