import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { accounts, sessions, users, verificationTokens } from "@/lib/db/schema";
import { getEnv } from "@/lib/validation/env";

function createAuthConfig() {
  const env = getEnv();
  const hasDatabase = Boolean(env.DATABASE_URL);

  return NextAuth({
    secret: env.AUTH_SECRET,
    adapter: hasDatabase
      ? DrizzleAdapter(getDb(), {
          usersTable: users,
          accountsTable: accounts,
          sessionsTable: sessions,
          verificationTokensTable: verificationTokens,
        })
      : undefined,
    providers: [
      GitHub({
        clientId: env.AUTH_GITHUB_ID ?? "",
        clientSecret: env.AUTH_GITHUB_SECRET ?? "",
        authorization: {
          params: {
            scope: "read:user user:email repo",
          },
        },
      }),
    ],
    session: {
      strategy: hasDatabase ? "database" : "jwt",
    },
    pages: {
      signIn: "/sign-in",
    },
    callbacks: {
      async signIn({ account }) {
        if (hasDatabase && account?.provider === "github" && account.access_token) {
          try {
            const db = getDb();
            await db
              .update(accounts)
              .set({
                access_token: account.access_token,
                scope: account.scope ?? undefined,
                expires_at: account.expires_at ?? undefined,
              })
              .where(
                and(
                  eq(accounts.provider, "github"),
                  eq(accounts.providerAccountId, account.providerAccountId)
                )
              );
          } catch {
            // New account will be inserted by DrizzleAdapter
          }
        }
        return true;
      },
      session({ session, user, token }) {
        if (session.user) {
          session.user.id = user?.id ?? token?.sub ?? "";
        }
        return session;
      },
    },
  });
}

export const { handlers, auth, signIn, signOut } = createAuthConfig();
