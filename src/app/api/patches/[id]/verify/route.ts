import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/session";
import { assertCodePatchOwner } from "@/lib/db/ownership";
import { getDb } from "@/lib/db";
import { fixVerifications } from "@/lib/db/schema";
import { validatePublicUrl } from "@/lib/security/ssrf";
import { toErrorResponse } from "@/lib/errors";

const verifySchema = z.object({
  targetUrl: z.string().url(),
});

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await params;
    const patch = await assertCodePatchOwner(id, user.id);

    const body = await req.json();
    const parsed = verifySchema.parse(body);
    const validatedUrl = await validatePublicUrl(parsed.targetUrl);

    const db = getDb();
    const [verification] = await db
      .insert(fixVerifications)
      .values({
        codePatchId: patch.id,
        issueId: patch.issueId,
        targetUrl: validatedUrl.toString(),
        status: "queued",
        verifiedFixed: false,
      })
      .returning();

    return NextResponse.json({ data: verification }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
