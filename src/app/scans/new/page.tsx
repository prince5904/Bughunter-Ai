"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Radar, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/dashboard/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export default function NewScanPage() {
  const router = useRouter();
  const [targetUrl, setTargetUrl] = useState("");
  const [maxPages, setMaxPages] = useState("25");
  const [maxDepth, setMaxDepth] = useState("3");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/scans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUrl,
          maxPages: Number(maxPages),
          maxDepth: Number(maxDepth),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Failed to create scan");
        return;
      }
      router.push(`/scans/${json.data.id}/progress`);
    } catch {
      setError("Network error while creating scan");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell
      title="New Scan"
      subtitle="Configure and launch an autonomous website audit"
      action={
        <Link
          href="/scans"
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Scan History
        </Link>
      }
    >
      <div className="mx-auto max-w-xl">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Radar className="h-4 w-4 text-blue-400" />
              Scan Configuration
            </CardTitle>
            <CardDescription>
              Runs in an isolated Playwright browser sandbox with SSRF &amp; rate-limit
              protections.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="target-url" className="text-xs font-medium text-slate-300">
                  Target Public URL
                </label>
                <Input
                  id="target-url"
                  type="url"
                  placeholder="https://example.com"
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="max-pages" className="text-xs font-medium text-slate-300">
                    Max Pages (1–50)
                  </label>
                  <Input
                    id="max-pages"
                    type="number"
                    min={1}
                    max={50}
                    value={maxPages}
                    onChange={(e) => setMaxPages(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="max-depth" className="text-xs font-medium text-slate-300">
                    Max Depth (0–4)
                  </label>
                  <Input
                    id="max-depth"
                    type="number"
                    min={0}
                    max={4}
                    value={maxDepth}
                    onChange={(e) => setMaxDepth(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-md border border-slate-800 bg-[#070b16] p-3 text-xs text-slate-400">
                <ShieldCheck className="h-4 w-4 shrink-0 text-blue-400" />
                Payment, checkout, and destructive forms are automatically skipped.
              </div>

              {error && (
                <div className="rounded-md border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                  {error}
                </div>
              )}

              <Button
                type="submit"
                disabled={submitting}
                className="w-full bg-blue-600 text-white hover:bg-blue-500"
              >
                {submitting ? "Queueing Scan..." : "Launch Autonomous Scan"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
