import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { requireAuth } from "@/lib/auth/session";
import { assertCodePatchOwner } from "@/lib/db/ownership";
import { getDb } from "@/lib/db";
import { codePatches } from "@/lib/db/schema";
import { AppError, toErrorResponse } from "@/lib/errors";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await params;
    const patch = await assertCodePatchOwner(id, user.id);

    if (patch.status !== "pending_approval") {
      throw new AppError(
        "CONFLICT",
        `Patch cannot be approved from status "${patch.status}"`,
        409
      );
    }

    const db = getDb();
    const [updated] = await db
      .update(codePatches)
      .set({
        status: "approved",
        approvedBy: user.id,
        approvedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(codePatches.id, patch.id))
      .returning();

    return NextResponse.json({ data: updated });
  } catch (err) {
    return toErrorResponse(err);
  }
}
