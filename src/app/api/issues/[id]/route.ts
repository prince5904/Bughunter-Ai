import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/session";
import { assertIssueOwner } from "@/lib/db/ownership";
import { getDb } from "@/lib/db";
import {
  codePatches,
  fixSuggestions,
  fixVerifications,
  issueEvidence,
  issues,
} from "@/lib/db/schema";
import { issueStatusSchema } from "@/schemas";
import { toErrorResponse } from "@/lib/errors";

const updateIssueSchema = z.object({
  status: issueStatusSchema,
});

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await params;
    const issue = await assertIssueOwner(id, user.id);

    const db = getDb();
    const [evidence, suggestions, patches, verifications] = await Promise.all([
      db.select().from(issueEvidence).where(eq(issueEvidence.issueId, issue.id)),
      db
        .select()
        .from(fixSuggestions)
        .where(eq(fixSuggestions.issueId, issue.id))
        .orderBy(desc(fixSuggestions.createdAt)),
      db
        .select()
        .from(codePatches)
        .where(eq(codePatches.issueId, issue.id))
        .orderBy(desc(codePatches.createdAt)),
      db
        .select()
        .from(fixVerifications)
        .where(eq(fixVerifications.issueId, issue.id))
        .orderBy(desc(fixVerifications.createdAt)),
    ]);

    return NextResponse.json({
      data: {
        ...issue,
        evidence,
        fixSuggestions: suggestions,
        codePatches: patches,
        fixVerifications: verifications,
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await params;
    const issue = await assertIssueOwner(id, user.id);

    const body = await req.json();
    const parsed = updateIssueSchema.parse(body);

    const db = getDb();
    const [updated] = await db
      .update(issues)
      .set({
        status: parsed.status,
        updatedAt: new Date(),
      })
      .where(eq(issues.id, issue.id))
      .returning();

    return NextResponse.json({ data: updated });
  } catch (err) {
    return toErrorResponse(err);
  }
}
