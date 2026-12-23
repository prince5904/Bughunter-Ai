import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/session";
import { assertProjectOwner } from "@/lib/db/ownership";
import { getDb } from "@/lib/db";
import { projects } from "@/lib/db/schema";
import { getGitHubAccessTokenForUser } from "@/lib/github/token";
import { analyzeRepository } from "@/lib/github/repository";
import { AppError, toErrorResponse } from "@/lib/errors";

const analyzeSchema = z.object({
  owner: z.string().min(1),
  repo: z.string().min(1),
  projectId: z.string().uuid().optional(),
});

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const parsed = analyzeSchema.parse(body);

    const db = getDb();
    const tokenInfo = await getGitHubAccessTokenForUser(user.id);

    if (!tokenInfo) {
      throw new AppError("BAD_REQUEST", "No GitHub account connected", 400);
    }

    const result = await analyzeRepository(tokenInfo.accessToken, parsed.owner, parsed.repo);

    if (parsed.projectId) {
      await assertProjectOwner(parsed.projectId, user.id);
      await db
        .update(projects)
        .set({
          githubConnectionId: tokenInfo.connectionId,
          githubRepoOwner: parsed.owner,
          githubRepoName: parsed.repo,
          githubDefaultBranch: result.defaultBranch,
          updatedAt: new Date(),
        })
        .where(eq(projects.id, parsed.projectId));
    }

    return NextResponse.json({ data: result });
  } catch (err) {
    return toErrorResponse(err);
  }
}
