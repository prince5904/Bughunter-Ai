import Link from "next/link";
import { ArrowLeft, CheckCircle2, Eye, ImageIcon, Sparkles, Terminal, Wrench } from "lucide-react";
import { requirePageAuth } from "@/lib/auth/session";
import { AppShell } from "@/components/dashboard/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default async function IssueDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePageAuth();
  const { id } = await params;

  return (
    <AppShell
      title="Issue Detail"
      subtitle={`Issue ID: ${id}`}
      action={
        <div className="flex items-center gap-2">
          <Link
            href="/issues"
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Issues Explorer
          </Link>
          <Link
            href={`/issues/${id}/repair`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
          >
            <Wrench className="h-3.5 w-3.5" />
            AI Repair Workspace
          </Link>
          <Link
            href={`/issues/${id}/preview`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            <Eye className="h-3.5 w-3.5" />
            Before &amp; After
          </Link>
        </div>
      }
    >
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="neutral">Severity: —</Badge>
                <Badge variant="violet">Category: —</Badge>
                <Badge variant="default">Status: Detected</Badge>
              </div>
              <CardTitle className="pt-2 text-lg">Issue Overview</CardTitle>
              <CardDescription>
                Affected Page &amp; Detection Time load from Neon for issue{" "}
                <span className="font-mono text-slate-300">{id}</span>.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex h-48 flex-col items-center justify-center rounded-lg border border-dashed border-slate-800 bg-[#070b16] text-xs text-slate-500">
                <ImageIcon className="mb-2 h-6 w-6 text-slate-600" />
                Screenshot evidence will render here for persisted scan issues
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#070b16] p-4">
                <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-300">
                  <Terminal className="h-3.5 w-3.5 text-blue-400" />
                  Technical Evidence
                </div>
                <p className="text-xs text-slate-500">
                  Console errors, failing network requests, CSS selectors, and WCAG/Lighthouse
                  rule payloads appear here.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-violet-400" />
                Root Cause Analysis &amp; Suggested Correction
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-slate-400">
              Run the Root Cause Diagnosis Agent from the AI Repair Workspace to generate a
              structured technical explanation and recommended fix.
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Repair History</CardTitle>
              <CardDescription>Generated code patches &amp; GitHub pull requests</CardDescription>
            </CardHeader>
            <CardContent className="text-xs text-slate-500">
              No code patches generated for this issue yet.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                Validation Status
              </CardTitle>
              <CardDescription>Post-fix verification re-scan status</CardDescription>
            </CardHeader>
            <CardContent className="text-xs text-slate-500">
              Not yet verified. Issues are only marked Fixed after a passing verification run.
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
