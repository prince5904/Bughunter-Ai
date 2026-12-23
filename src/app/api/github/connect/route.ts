import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/session";
import { getEnv } from "@/lib/validation/env";
import { toErrorResponse } from "@/lib/errors";

export async function GET() {
  try {
    await requireAuth();
    const appUrl = getEnv().NEXT_PUBLIC_APP_URL;
    return NextResponse.redirect(`${appUrl}/sign-in`);
  } catch (err) {
    return toErrorResponse(err);
  }
}
