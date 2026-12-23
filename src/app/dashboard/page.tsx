import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  Clock,
  Globe,
  HeartPulse,
  Plus,
  Radar,
  Sparkles,
  Swords,
} from "lucide-react";
import { requirePageAuth } from "@/lib/auth/session";
import { signOut } from "@/lib/auth/config";
import { getDb } from "@/lib/db";
import { issues, scans, websites } from "@/lib/db/schema";
import { calculateHealthScore } from "@/services/reporting/health-score";
import { AppShell } from "@/components/dashboard/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requirePageAuth();

  let totalWebsites = 0;
  let recentScans: Array<{
    id: string;
    websiteName: string;
    status: string;
    pagesScanned: number;
    totalIssues: number;
    createdAt: Date;
  }> = [];
  let recentIssues: Array<{
    id: string;
    title: string;
    severity: string;
    category: string;
    status: string;
    pageUrl: string;
  }> = [];

  if (process.env.DATABASE_URL) {
    const db = getDb();
    const [siteRows, scanRows, issueRows] = await Promise.all([
      db.select().from(websites).where(eq(websites.userId, user.id)),
      db
        .select({ scan: scans, websiteName: websites.name })
        .from(scans)
        .innerJoin(websites, eq(scans.websiteId, websites.id))
        .where(eq(scans.userId, user.id))
        .orderBy(desc(scans.createdAt))
        .limit(5),
      db
        .select({ issue: issues })
        .from(issues)
        .innerJoin(websites, eq(issues.websiteId, websites.id))
        .where(eq(websites.userId, user.id))
        .orderBy(desc(issues.createdAt))
        .limit(50),
    ]);

    totalWebsites = siteRows.length;
    recentScans = scanRows.map((r) => ({
      id: r.scan.id,
      websiteName: r.websiteName,
      status: r.scan.status,
      pagesScanned: r.scan.pagesScanned,
      totalIssues: r.scan.totalIssues,
      createdAt: r.scan.createdAt,
    }));
    recentIssues = issueRows.map((r) => ({
      id: r.issue.id,
      title: r.issue.title,
      severity: r.issue.severity,
      category: r.issue.category,
      status: r.issue.status,
      pageUrl: r.issue.pageUrl,
    }));
  }

  const health = recentIssues.length > 0 ? calculateHealthScore(recentIssues) : null;
  const criticalCount = recentIssues.filter((i) => i.severity === "critical").length;
  const fixedCount = recentIssues.filter((i) => i.status === "fixed").length;
  const awaitingCount = recentIssues.filter((i) => i.status === "awaiting_approval").length;

  const METRIC_CARDS = [
    {
      label: "Website Health Score",
      value: health ? `${health.score}/100` : recentScans.length > 0 ? "100/100" : "—",
      hint: "Across verified scans",
      icon: HeartPulse,
      accent: "text-blue-400",
    },
    {
      label: "Total Scanned Websites",
      value: String(totalWebsites),
      hint: "Monitored origins",
      icon: Globe,
      accent: "text-slate-300",
    },
    {
      label: "Total Issues",
      value: String(recentIssues.length),
      hint: "Verified across scans",
      icon: Bug,
      accent: "text-slate-300",
    },
    {
      label: "Critical Issues",
      value: String(criticalCount),
      hint: "Immediate priority",
      icon: AlertTriangle,
      accent: "text-red-400",
    },
    {
      label: "Issues Fixed",
      value: String(fixedCount),
      hint: "Verified via re-scan",
      icon: CheckCircle2,
      accent: "text-emerald-400",
    },
    {
      label: "Awaiting Review",
      value: String(awaitingCount),
      hint: "Pending PR approval",
      icon: Clock,
      accent: "text-violet-400",
    },
  ];

  return (
    <AppShell
      title="Dashboard"
      subtitle={`Signed in as ${user.email ?? user.name ?? user.id}`}
      action={
        <div className="flex items-center gap-2">
          <Link
            href="/benchmark"
            className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/10 px-3 py-1.5 text-xs font-medium text-violet-300 hover:bg-violet-500/20"
          >
            <Swords className="h-3.5 w-3.5" />
            Benchmark
          </Link>
          <Link
            href="/tester"
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/40 bg-blue-500/10 px-3 py-1.5 text-xs font-medium text-blue-300 hover:bg-blue-500/20"
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI Test Runner
          </Link>
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/" });
            }}
          >
            <Button
              type="submit"
              variant="outline"
              size="sm"
              className="border-slate-800 text-slate-300"
            >
              Sign out
            </Button>
          </form>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {METRIC_CARDS.map((metric) => {
            const Icon = metric.icon;
            return (
              <Card key={metric.label}>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-xs font-medium text-slate-400">
                    {metric.label}
                  </CardTitle>
                  <Icon className={`h-4 w-4 ${metric.accent}`} />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-white">{metric.value}</div>
                  <p className="mt-1 text-[11px] text-slate-500">{metric.hint}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Recent Scans</CardTitle>
                <CardDescription>Latest autonomous website audits from Neon</CardDescription>
              </div>
              <Link href="/scans" className="text-xs text-blue-400 hover:underline">
                View all
              </Link>
            </CardHeader>
            <CardContent>
              {recentScans.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-800 py-10 text-center">
                  <Radar className="h-6 w-6 text-slate-600" />
                  <p className="mt-2 text-sm font-medium text-slate-300">No scans executed yet</p>
                  <Link
                    href="/scans/new"
                    className="mt-4 inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Start New Scan
                  </Link>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {recentScans.map((s) => (
                    <Link
                      key={s.id}
                      href={`/scans/${s.id}`}
                      className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-[#070b16] p-3 transition-colors hover:border-blue-500/40"
                    >
                      <div>
                        <p className="text-sm font-medium text-white">{s.websiteName}</p>
                        <p className="text-xs text-slate-400">
                          {s.pagesScanned} pages • {s.totalIssues} issues
                        </p>
                      </div>
                      <Badge
                        variant={
                          s.status === "completed"
                            ? "success"
                            : s.status === "failed"
                            ? "critical"
                            : "default"
                        }
                      >
                        {s.status}
                      </Badge>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Latest Detected Problems</CardTitle>
                <CardDescription>Verified issues prioritized by severity</CardDescription>
              </div>
              <Link href="/issues" className="text-xs text-blue-400 hover:underline">
                Explore issues
              </Link>
            </CardHeader>
            <CardContent>
              {recentIssues.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-800 py-10 text-center">
                  <Bug className="h-6 w-6 text-slate-600" />
                  <p className="mt-2 text-sm font-medium text-slate-300">No verified issues</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Issues detected by Playwright, Lighthouse, and axe-core will appear here.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {recentIssues.slice(0, 5).map((issue) => (
                    <Link
                      key={issue.id}
                      href={`/issues/${issue.id}`}
                      className="flex items-center justify-between gap-3 rounded-lg border border-slate-800/80 bg-[#070b16] p-3 transition-colors hover:border-blue-500/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">{issue.title}</p>
                        <p className="truncate text-xs text-slate-400">{issue.pageUrl}</p>
                      </div>
                      <Badge variant="violet">{issue.category}</Badge>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
