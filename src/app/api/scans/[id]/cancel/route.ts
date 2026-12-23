import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { requireAuth } from "@/lib/auth/session";
import { assertScanOwner } from "@/lib/db/ownership";
import { getDb } from "@/lib/db";
import { scans } from "@/lib/db/schema";
import { toErrorResponse } from "@/lib/errors";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await params;
    const scan = await assertScanOwner(id, user.id);

    if (scan.status === "completed" || scan.status === "failed" || scan.status === "cancelled") {
      return NextResponse.json({ data: scan });
    }

    const db = getDb();
    const [updated] = await db
      .update(scans)
      .set({
        status: "cancelled",
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(scans.id, scan.id))
      .returning();

    return NextResponse.json({ data: updated });
  } catch (err) {
    return toErrorResponse(err);
  }
}
