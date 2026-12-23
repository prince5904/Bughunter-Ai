"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Sparkles, XCircle } from "lucide-react";
import { AppShell } from "@/components/dashboard/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface TestResult {
  passed: boolean;
  summary: string;
  evidence: string[];
  recommendations: string[];
  url: string;
  httpStatus: number | null;
  consoleErrorsCount: number;
}

export default function PlainEnglishTesterPage() {
  const [url, setUrl] = useState("");
  const [instruction, setInstruction] = useState("");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<TestResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleRun(e: React.FormEvent) {
    e.preventDefault();
    setRunning(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetch("/api/tester", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, instruction }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Test execution failed");
        return;
      }
      setResult(json.data);
    } catch {
      setError("Network error while executing test");
    } finally {
      setRunning(false);
    }
  }

  return (
    <AppShell
      title="AI Plain-English Tester"
      subtitle="Describe any website check in plain English and verify it live with Playwright + Gemini"
    >
      <div className="mx-auto max-w-3xl space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-blue-400" />
              Run a Live Natural-Language Check
            </CardTitle>
            <CardDescription>
              Example: &ldquo;Verify there is a clear call-to-action button, a visible main heading,
              and zero console errors.&rdquo;
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRun} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Public Website URL</label>
                <Input
                  type="url"
                  placeholder="https://example.com"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">
                  What should BugHunter AI verify?
                </label>
                <textarea
                  rows={3}
                  placeholder="Verify that the homepage loads with HTTP 200, displays a clear title and navigation links, and has no browser console errors."
                  value={instruction}
                  onChange={(e) => setInstruction(e.target.value)}
                  required
                  className="w-full rounded-md border border-slate-800 bg-[#070b16] p-3 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/70"
                />
              </div>

              {error && (
                <div className="rounded-md border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                  {error}
                </div>
              )}

              <Button
                type="submit"
                disabled={running}
                className="bg-blue-600 text-white hover:bg-blue-500"
              >
                {running ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Running Live Playwright Check...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Run Plain-English Test
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {result && (
          <Card className={result.passed ? "border-emerald-500/50" : "border-red-500/50"}>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  {result.passed ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  ) : (
                    <XCircle className="h-5 w-5 text-red-400" />
                  )}
                  {result.passed ? "Test Passed" : "Test Failed"}
                </CardTitle>
                <CardDescription>
                  HTTP {result.httpStatus ?? "—"} • {result.consoleErrorsCount} console error(s)
                </CardDescription>
              </div>
              <Badge variant={result.passed ? "success" : "critical"}>
                {result.passed ? "PASSED" : "FAILED"}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <p className="text-sm text-slate-200">{result.summary}</p>

              {result.evidence.length > 0 && (
                <div>
                  <p className="font-semibold text-slate-300">Observed Evidence</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-slate-400">
                    {result.evidence.map((e, i) => (
                      <li key={i}>{e}</li>
                    ))}
                  </ul>
                </div>
              )}

              {result.recommendations.length > 0 && (
                <div>
                  <p className="font-semibold text-slate-300">Recommendations</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-blue-300">
                    {result.recommendations.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
