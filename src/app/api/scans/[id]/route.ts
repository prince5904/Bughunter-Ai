import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { requireAuth } from "@/lib/auth/session";
import { assertScanOwner } from "@/lib/db/ownership";
import { getDb } from "@/lib/db";
import { scanPages } from "@/lib/db/schema";
import { toErrorResponse } from "@/lib/errors";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await params;
    const scan = await assertScanOwner(id, user.id);

    const db = getDb();
    const pages = await db
      .select()
      .from(scanPages)
      .where(eq(scanPages.scanId, scan.id));

    return NextResponse.json({
      data: {
        ...scan,
        pages,
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
