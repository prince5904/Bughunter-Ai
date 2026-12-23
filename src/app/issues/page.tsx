import { desc, eq } from "drizzle-orm";
import { requirePageAuth } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { issues, websites } from "@/lib/db/schema";
import { AppShell } from "@/components/dashboard/app-shell";
import { IssueExplorer, type IssueListItem } from "@/components/issues/issue-explorer";
import type { IssueStatus } from "@/schemas";

export const dynamic = "force-dynamic";

export default async function IssuesPage() {
  const user = await requirePageAuth();

  let items: IssueListItem[] = [];
  if (process.env.DATABASE_URL) {
    const db = getDb();
    const rows = await db
      .select({
        issue: issues,
        websiteName: websites.name,
      })
      .from(issues)
      .innerJoin(websites, eq(issues.websiteId, websites.id))
      .where(eq(websites.userId, user.id))
      .orderBy(desc(issues.createdAt))
      .limit(200);

    items = rows.map(({ issue, websiteName }) => ({
      id: issue.id,
      fingerprint: issue.fingerprint,
      title: issue.title,
      pageUrl: issue.pageUrl,
      websiteName,
      severity: issue.severity as IssueListItem["severity"],
      category: issue.category as IssueListItem["category"],
      status: (issue.status === "open" ? "detected" : issue.status) as IssueStatus,
      detectedAt: issue.createdAt.toISOString().slice(0, 10),
    }));
  }

  return (
    <AppShell
      title="Issues Explorer"
      subtitle="Search, filter, and triage verified website issues"
    >
      <IssueExplorer issues={items} />
    </AppShell>
  );
}
