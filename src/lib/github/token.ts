import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { accounts, githubConnections } from "@/lib/db/schema";
import { decryptSecret } from "@/lib/security/crypto";

export async function getGitHubAccessTokenForUser(userId: string): Promise<{
  accessToken: string;
  username: string | null;
  scopes: string | null;
  connectionId: string | null;
} | null> {
  const db = getDb();

  const [conn] = await db
    .select()
    .from(githubConnections)
    .where(eq(githubConnections.userId, userId))
    .limit(1);

  if (conn) {
    return {
      accessToken: decryptSecret(conn.accessTokenEncrypted),
      username: conn.githubUsername,
      scopes: conn.scopes,
      connectionId: conn.id,
    };
  }

  const [acct] = await db
    .select()
    .from(accounts)
    .where(and(eq(accounts.userId, userId), eq(accounts.provider, "github")))
    .limit(1);

  if (acct?.access_token) {
    return {
      accessToken: acct.access_token,
      username: null,
      scopes: acct.scope ?? null,
      connectionId: null,
    };
  }

  return null;
}
