import Link from "next/link";
import { Activity, ArrowLeft, Download } from "lucide-react";
import { requirePageAuth } from "@/lib/auth/session";
import { AppShell } from "@/components/dashboard/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  HEALTH_SCORE_DISCLAIMER,
  HEALTH_SCORE_METHODOLOGY,
} from "@/services/reporting/health-score";

export default async function ScanResultsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePageAuth();
  const { id } = await params;

  return (
    <AppShell
      title="Scan Results"
      subtitle={`Scan ID: ${id}`}
      action={
        <div className="flex items-center gap-2">
          <Link
            href="/scans"
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Scan History
          </Link>
          <a
            href={`/api/scans/${id}/report?format=csv`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </a>
          <a
            href={`/api/scans/${id}/report?format=pdf`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
          >
            <Download className="h-3.5 w-3.5" />
            PDF Report
          </a>
          <Link
            href={`/scans/${id}/progress`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
          >
            <Activity className="h-3.5 w-3.5 text-blue-400" />
            Progress
          </Link>
        </div>
      }
    >
      <div className="space-y-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Report Summary</CardTitle>
              <CardDescription>Category health scores and verified issues</CardDescription>
            </div>
            <Badge variant="neutral">Awaiting Scan Execution</Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-dashed border-slate-800 py-14 text-center text-xs text-slate-500">
              No persisted report found for scan <span className="font-mono text-slate-300">{id}</span>.
            </div>
            <div className="rounded-lg border border-slate-800/80 bg-[#070b16] p-4 text-xs text-slate-400">
              <p className="font-medium text-slate-300">Health Score Methodology</p>
              <p className="mt-1">{HEALTH_SCORE_METHODOLOGY}</p>
              <p className="mt-1 text-slate-500">{HEALTH_SCORE_DISCLAIMER}</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
