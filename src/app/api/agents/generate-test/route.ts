import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/session";
import { assertRateLimit } from "@/lib/security/rate-limit";
import { validatePublicUrl } from "@/lib/security/ssrf";
import { generatePlaywrightRegressionTest } from "@/agents/verification/test-generator";
import { toErrorResponse } from "@/lib/errors";

const schema = z.object({
  url: z.string().url(),
  goal: z.string().min(5).max(500),
});

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    assertRateLimit(`agent:testgen:${user.id}`, 20, 60 * 60 * 1000);
    const { url, goal } = schema.parse(await req.json());
    const validated = await validatePublicUrl(url);
    const generated = await generatePlaywrightRegressionTest({
      url: validated.toString(),
      goal,
    });
    return NextResponse.json({ data: generated });
  } catch (err) {
    return toErrorResponse(err);
  }
}
