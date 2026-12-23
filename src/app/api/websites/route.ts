import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { websites } from "@/lib/db/schema";
import { handleDatabaseError } from "@/lib/db/errors";
import { validatePublicUrl } from "@/lib/security/ssrf";
import { assertRateLimit } from "@/lib/security/rate-limit";
import { toErrorResponse } from "@/lib/errors";

const createWebsiteSchema = z.object({
  name: z.string().min(1).max(120),
  url: z.string().url(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const db = getDb();
    const rows = await db
      .select()
      .from(websites)
      .where(eq(websites.userId, user.id))
      .orderBy(desc(websites.createdAt));

    return NextResponse.json({ data: rows });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    assertRateLimit(`websites:create:${user.id}`, 30, 60 * 60 * 1000);

    const body = await req.json();
    const parsed = createWebsiteSchema.parse(body);
    const validatedUrl = await validatePublicUrl(parsed.url);

    const db = getDb();
    try {
      const [created] = await db
        .insert(websites)
        .values({
          userId: user.id,
          name: parsed.name.trim(),
          url: validatedUrl.origin,
          status: "active",
        })
        .returning();

      return NextResponse.json({ data: created }, { status: 201 });
    } catch (dbErr) {
      handleDatabaseError(dbErr, "createWebsite");
    }
  } catch (err) {
    return toErrorResponse(err);
  }
}
