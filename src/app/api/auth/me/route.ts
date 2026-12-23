import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/session";
import { toErrorResponse } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireAuth();
    return NextResponse.json({ data: user });
  } catch (err) {
    return toErrorResponse(err);
  }
}
