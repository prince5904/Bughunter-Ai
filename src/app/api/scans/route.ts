import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { scans, websites } from "@/lib/db/schema";
import { handleDatabaseError } from "@/lib/db/errors";
import { validatePublicUrl } from "@/lib/security/ssrf";
import { assertRateLimit } from "@/lib/security/rate-limit";
import { toErrorResponse } from "@/lib/errors";

const createScanSchema = z.object({
  targetUrl: z.string().url(),
  maxPages: z.coerce.number().int().min(1).max(50).default(25),
  maxDepth: z.coerce.number().int().min(0).max(4).default(3),
  navigationTimeoutMs: z.coerce.number().int().min(3000).max(60000).default(30000),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const db = getDb();
    const rows = await db
      .select()
      .from(scans)
      .where(eq(scans.userId, user.id))
      .orderBy(desc(scans.createdAt))
      .limit(50);

    return NextResponse.json({ data: rows });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    assertRateLimit(`scans:create:${user.id}`, 20, 60 * 60 * 1000);
    const body = await req.json();
    const parsed = createScanSchema.parse(body);

    const validatedUrl = await validatePublicUrl(parsed.targetUrl);
    const db = getDb();

    try {
      let [website] = await db
        .select()
        .from(websites)
        .where(
          and(eq(websites.userId, user.id), eq(websites.url, validatedUrl.origin))
        )
        .limit(1);

      if (!website) {
        [website] = await db
          .insert(websites)
          .values({
            userId: user.id,
            name: validatedUrl.hostname,
            url: validatedUrl.origin,
            status: "active",
          })
          .returning();
      }

      const [scan] = await db
        .insert(scans)
        .values({
          websiteId: website.id,
          userId: user.id,
          status: "queued",
          configJson: {
            targetUrl: validatedUrl.toString(),
            maxPages: parsed.maxPages,
            maxDepth: parsed.maxDepth,
            navigationTimeoutMs: parsed.navigationTimeoutMs,
          },
        })
        .returning();

      return NextResponse.json({ data: scan }, { status: 201 });
    } catch (dbErr) {
      handleDatabaseError(dbErr, "createScan");
    }
  } catch (err) {
    return toErrorResponse(err);
  }
}
