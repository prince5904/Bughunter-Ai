import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { ExternalLink, Plus, Radar } from "lucide-react";
import { requirePageAuth } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { scans, websites } from "@/lib/db/schema";
import { AppShell } from "@/components/dashboard/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function ScanHistoryPage() {
  const user = await requirePageAuth();

  const rows = process.env.DATABASE_URL
    ? await getDb()
        .select({
          scan: scans,
          websiteName: websites.name,
          websiteUrl: websites.url,
        })
        .from(scans)
        .innerJoin(websites, eq(scans.websiteId, websites.id))
        .where(eq(scans.userId, user.id))
        .orderBy(desc(scans.createdAt))
        .limit(50)
    : [];

  return (
    <AppShell
      title="Scan History"
      subtitle="All executed and queued autonomous website scans"
      action={
        <Link
          href="/scans/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-500"
        >
          <Plus className="h-3.5 w-3.5" />
          New Scan
        </Link>
      }
    >
      {rows.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <Radar className="h-8 w-8 text-slate-600" />
            <h2 className="mt-3 text-base font-semibold text-white">No scan history yet</h2>
            <p className="mt-1 max-w-md text-xs text-slate-400">
              Start a new scan to crawl a public website, capture screenshots, and evaluate
              functional, UI, performance, accessibility, SEO, and security posture.
            </p>
            <Link
              href="/scans/new"
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500"
            >
              <Plus className="h-3.5 w-3.5" />
              Launch New Scan
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {rows.map(({ scan, websiteName, websiteUrl }) => (
            <Card key={scan.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/scans/${scan.id}`}
                      className="text-sm font-semibold text-white hover:text-blue-400"
                    >
                      {websiteName}
                    </Link>
                    <Badge
                      variant={
                        scan.status === "completed"
                          ? "success"
                          : scan.status === "failed"
                          ? "critical"
                          : "default"
                      }
                    >
                      {scan.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-400">
                    {websiteUrl} • {scan.pagesScanned} pages • {scan.totalIssues} issues •{" "}
                    {scan.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Link
                    href={`/scans/${scan.id}/progress`}
                    className="rounded-md border border-slate-800 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                  >
                    Progress
                  </Link>
                  <Link
                    href={`/scans/${scan.id}`}
                    className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
                  >
                    Report
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
