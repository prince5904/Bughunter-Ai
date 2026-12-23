import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { requireAuth } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { githubConnections } from "@/lib/db/schema";
import { encryptSecret } from "@/lib/security/crypto";
import { createGitHubClient } from "@/lib/github/client";
import { getEnv, requireEnv } from "@/lib/validation/env";
import { AppError, toErrorResponse } from "@/lib/errors";

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const url = new URL(req.url);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");

    const cookieStore = await cookies();
    const expectedState = cookieStore.get("gh_oauth_state")?.value;

    if (!code || !state || !expectedState || state !== expectedState) {
      throw new AppError("FORBIDDEN", "Invalid GitHub OAuth state", 403);
    }

    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        client_id: requireEnv("AUTH_GITHUB_ID"),
        client_secret: requireEnv("AUTH_GITHUB_SECRET"),
        code,
      }),
    });

    const tokenData = (await tokenRes.json()) as {
      access_token?: string;
      scope?: string;
      error?: string;
    };

    if (!tokenData.access_token) {
      throw new AppError(
        "BAD_REQUEST",
        tokenData.error ?? "GitHub OAuth token exchange failed",
        400
      );
    }

    const octokit = createGitHubClient(tokenData.access_token);
    const { data: ghUser } = await octokit.users.getAuthenticated();

    const encryptedAccess = encryptSecret(tokenData.access_token);
    const db = getDb();

    const [existing] = await db
      .select()
      .from(githubConnections)
      .where(eq(githubConnections.userId, user.id))
      .limit(1);

    if (existing) {
      await db
        .update(githubConnections)
        .set({
          githubUserId: String(ghUser.id),
          githubUsername: ghUser.login,
          accessTokenEncrypted: encryptedAccess,
          scopes: tokenData.scope ?? "read:user repo",
          updatedAt: new Date(),
        })
        .where(eq(githubConnections.id, existing.id));
    } else {
      await db.insert(githubConnections).values({
        userId: user.id,
        githubUserId: String(ghUser.id),
        githubUsername: ghUser.login,
        accessTokenEncrypted: encryptedAccess,
        scopes: tokenData.scope ?? "read:user repo",
      });
    }

    const appUrl = getEnv().NEXT_PUBLIC_APP_URL;
    const res = NextResponse.redirect(`${appUrl}/settings/github?connected=true`);
    res.cookies.delete("gh_oauth_state");
    return res;
  } catch (err) {
    return toErrorResponse(err);
  }
}
