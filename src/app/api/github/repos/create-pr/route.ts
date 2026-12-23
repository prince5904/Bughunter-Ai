import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/session";
import { getGitHubAccessTokenForUser } from "@/lib/github/token";
import { createApprovedPullRequest } from "@/lib/github/pull-request";
import { AppError, toErrorResponse } from "@/lib/errors";

const createPrReqSchema = z.object({
  owner: z.string().min(1),
  repo: z.string().min(1),
  patchId: z.string().min(1),
  issueTitle: z.string().min(1),
  filePath: z.string().min(1),
  originalCode: z.string(),
  modifiedCode: z.string().min(1),
  explanation: z.string().min(1),
  approved: z.literal(true),
});

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = createPrReqSchema.parse(await req.json());

    const tokenInfo = await getGitHubAccessTokenForUser(user.id);
    if (!tokenInfo) {
      throw new AppError("BAD_REQUEST", "No GitHub account connected", 400);
    }

    const pr = await createApprovedPullRequest({
      accessToken: tokenInfo.accessToken,
      owner: body.owner,
      repo: body.repo,
      patchId: body.patchId,
      issueTitle: body.issueTitle,
      filePath: body.filePath,
      originalCode: body.originalCode,
      modifiedCode: body.modifiedCode,
      explanation: body.explanation,
    });

    return NextResponse.json({ data: pr }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
