import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/session";
import { getGitHubAccessTokenForUser } from "@/lib/github/token";
import { createGitHubClient } from "@/lib/github/client";
import { listAuthorizedRepositories } from "@/lib/github/repository";
import { toErrorResponse } from "@/lib/errors";

export async function GET() {
  try {
    const user = await requireAuth();
    const tokenInfo = await getGitHubAccessTokenForUser(user.id);

    if (!tokenInfo) {
      return NextResponse.json({
        data: { connected: false, username: null, repositories: [] },
      });
    }

    const octokit = createGitHubClient(tokenInfo.accessToken);
    const [username, repositories] = await Promise.all([
      tokenInfo.username
        ? Promise.resolve(tokenInfo.username)
        : octokit.users.getAuthenticated().then((r) => r.data.login),
      listAuthorizedRepositories(tokenInfo.accessToken),
    ]);

    return NextResponse.json({
      data: {
        connected: true,
        username,
        scopes: tokenInfo.scopes,
        repositories,
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
