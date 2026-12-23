import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { projects, websites, scans, issues, codePatches } from "@/lib/db/schema";
import { AppError } from "@/lib/errors";
import { handleDatabaseError } from "@/lib/db/errors";

export async function assertProjectOwner(projectId: string, userId: string) {
  try {
    const db = getDb();
    const [project] = await db
      .select()
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
      .limit(1);

    if (!project) {
      throw new AppError("NOT_FOUND", "Project not found", 404);
    }
    return project;
  } catch (err) {
    handleDatabaseError(err, "assertProjectOwner");
  }
}

export async function assertWebsiteOwner(websiteId: string, userId: string) {
  try {
    const db = getDb();
    const [website] = await db
      .select()
      .from(websites)
      .where(and(eq(websites.id, websiteId), eq(websites.userId, userId)))
      .limit(1);

    if (!website) {
      throw new AppError("NOT_FOUND", "Website not found", 404);
    }
    return website;
  } catch (err) {
    handleDatabaseError(err, "assertWebsiteOwner");
  }
}

export async function assertScanOwner(scanId: string, userId: string) {
  try {
    const db = getDb();
    const [scan] = await db
      .select()
      .from(scans)
      .where(and(eq(scans.id, scanId), eq(scans.userId, userId)))
      .limit(1);

    if (!scan) {
      throw new AppError("NOT_FOUND", "Scan not found", 404);
    }
    return scan;
  } catch (err) {
    handleDatabaseError(err, "assertScanOwner");
  }
}

export async function assertIssueOwner(issueId: string, userId: string) {
  try {
    const db = getDb();
    const [row] = await db
      .select({ issue: issues })
      .from(issues)
      .innerJoin(websites, eq(issues.websiteId, websites.id))
      .where(and(eq(issues.id, issueId), eq(websites.userId, userId)))
      .limit(1);

    if (!row) {
      throw new AppError("NOT_FOUND", "Issue not found", 404);
    }
    return row.issue;
  } catch (err) {
    handleDatabaseError(err, "assertIssueOwner");
  }
}

export async function assertCodePatchOwner(patchId: string, userId: string) {
  try {
    const db = getDb();
    const [row] = await db
      .select({ patch: codePatches })
      .from(codePatches)
      .innerJoin(issues, eq(codePatches.issueId, issues.id))
      .innerJoin(websites, eq(issues.websiteId, websites.id))
      .where(and(eq(codePatches.id, patchId), eq(websites.userId, userId)))
      .limit(1);

    if (!row) {
      throw new AppError("NOT_FOUND", "Code patch not found", 404);
    }
    return row.patch;
  } catch (err) {
    handleDatabaseError(err, "assertCodePatchOwner");
  }
}
