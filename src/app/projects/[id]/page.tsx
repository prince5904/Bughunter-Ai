import Link from "next/link";
import { ArrowLeft, GitBranch, Radar } from "lucide-react";
import { requirePageAuth } from "@/lib/auth/session";
import { AppShell } from "@/components/dashboard/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default async function WebsiteOverviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePageAuth();
  const { id } = await params;

  return (
    <AppShell
      title={`Website Overview`}
      subtitle={`Website ID: ${id}`}
      action={
        <div className="flex items-center gap-2">
          <Link
            href="/projects"
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Websites
          </Link>
          <Link
            href="/scans/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
          >
            <Radar className="h-3.5 w-3.5" />
            Run Scan
          </Link>
        </div>
      }
    >
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Scan History &amp; Health</CardTitle>
            <CardDescription>
              Historical scans and verified issue counts for this website
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="rounded-lg border border-dashed border-slate-800 py-12 text-center text-xs text-slate-500">
              No scans recorded for website <span className="font-mono text-slate-300">{id}</span>.
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-violet-400" />
              GitHub Repository
            </CardTitle>
            <CardDescription>Linked source repository for AI repair</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Badge variant="neutral">Not connected</Badge>
            <p className="text-xs text-slate-400">
              Connect a GitHub repository to enable root-cause diagnosis and pull request
              generation.
            </p>
            <Link
              href="/settings/github"
              className="inline-flex rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              Configure GitHub
            </Link>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
