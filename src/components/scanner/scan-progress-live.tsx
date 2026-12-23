"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Circle, Loader2, XCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface ScanProgressState {
  status: string;
  pagesScanned: number;
  totalIssues: number;
  healthScore: number | null;
}

const PIPELINE_STAGES = [
  "SSRF & URL Validation",
  "Website Explorer (Playwright)",
  "Parallel Audit Suite (Functional, UI, Performance, Accessibility, SEO, Technical, Security)",
  "Issue Verification & Deduplication",
  "Report Generation",
];

export function ScanProgressLive({ scanId }: { scanId: string }) {
  const [state, setState] = useState<ScanProgressState>({
    status: "queued",
    pagesScanned: 0,
    totalIssues: 0,
    healthScore: null,
  });
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    let active = true;

    const fetchInitial = async () => {
      try {
        const res = await fetch(`/api/scans/${scanId}`);
        if (!res.ok) return;
        const json = await res.json();
        if (active && json?.data) {
          setState({
            status: json.data.status,
            pagesScanned: json.data.pagesScanned ?? 0,
            totalIssues: json.data.totalIssues ?? 0,
            healthScore: json.data.healthScore ?? null,
          });
        }
      } catch {
        // Ignore transient network errors
      }
    };
    fetchInitial();

    const es = new EventSource(`/api/scans/${scanId}/events`);
    es.addEventListener("progress", (evt) => {
      try {
        const data = JSON.parse((evt as MessageEvent).data) as ScanProgressState;
        if (active) {
          setState({
            status: data.status,
            pagesScanned: data.pagesScanned ?? 0,
            totalIssues: data.totalIssues ?? 0,
            healthScore: data.healthScore ?? null,
          });
        }
        if (
          data.status === "completed" ||
          data.status === "failed" ||
          data.status === "cancelled"
        ) {
          es.close();
        }
      } catch {
        // Ignore parse error
      }
    });

    return () => {
      active = false;
      es.close();
    };
  }, [scanId]);

  async function handleCancel() {
    setCancelling(true);
    try {
      await fetch(`/api/scans/${scanId}/cancel`, { method: "POST" });
      setState((prev) => ({ ...prev, status: "cancelled" }));
    } finally {
      setCancelling(false);
    }
  }

  const isRunning = state.status === "running";
  const isDone = state.status === "completed";
  const isFailed = state.status === "failed" || state.status === "cancelled";

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Agent Pipeline Stages</CardTitle>
            <CardDescription>
              Live SSE telemetry • Pages scanned: {state.pagesScanned} • Issues detected:{" "}
              {state.totalIssues}
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Badge
              variant={
                isDone ? "success" : isFailed ? "critical" : isRunning ? "default" : "violet"
              }
            >
              {state.status}
            </Badge>
            {(state.status === "queued" || isRunning) && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={cancelling}
                onClick={handleCancel}
              >
                Cancel Scan
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {state.status === "queued" && (
            <div className="rounded-md border border-blue-500/30 bg-blue-500/10 p-3 text-xs text-blue-300">
              Scan is queued in Neon. Make sure the scanner worker is running in a second
              terminal (<code className="font-mono">npm run worker:scanner</code>) to execute
              it.
            </div>
          )}

          <ol className="space-y-3">
            {PIPELINE_STAGES.map((stage, index) => {
              const completed =
                index === 0 || isDone || (isRunning && index === 1 && state.pagesScanned > 0);
              const activeStage = isRunning && !completed && index <= 2;

              return (
                <li
                  key={stage}
                  className="flex items-center gap-3 rounded-lg border border-slate-800/80 bg-[#090d1a] px-4 py-3 text-sm"
                >
                  {isFailed && index > 0 ? (
                    <XCircle className="h-4 w-4 shrink-0 text-red-400" />
                  ) : completed ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  ) : activeStage ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-400" />
                  ) : (
                    <Circle className="h-4 w-4 shrink-0 text-slate-700" />
                  )}
                  <span className={completed ? "text-white" : "text-slate-400"}>{stage}</span>
                </li>
              );
            })}
          </ol>

          {isDone && (
            <div className="pt-2">
              <Link
                href={`/scans/${scanId}`}
                className="inline-flex items-center rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500"
              >
                View Full Scan Report &amp; Download PDF/CSV
              </Link>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
