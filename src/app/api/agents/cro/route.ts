import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/session";
import { assertRateLimit } from "@/lib/security/rate-limit";
import { runCroGrowthAgent } from "@/agents/testing/cro-agent";
import { toErrorResponse } from "@/lib/errors";

const schema = z.object({ url: z.string().url() });

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    assertRateLimit(`agent:cro:${user.id}`, 15, 60 * 60 * 1000);
    const { url } = schema.parse(await req.json());
    const report = await runCroGrowthAgent(url);
    return NextResponse.json({ data: report });
  } catch (err) {
    return toErrorResponse(err);
  }
}
