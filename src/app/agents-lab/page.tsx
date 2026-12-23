"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Code2,
  Copy,
  Flame,
  Loader2,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/dashboard/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

type TabKey = "cro" | "chaos" | "testgen";

interface CroResult {
  conversionScore: number;
  executiveSummary: string;
  aboveTheFoldVerdict: string;
  frictionPoints: Array<{ area: string; impact: string; issue: string; fix: string }>;
  copySuggestions: Array<{ element: string; current: string; improved: string }>;
}

interface ChaosResult {
  url: string;
  resilienceScore: number;
  scenarios: Array<{
    scenario: string;
    passed: boolean;
    details: string;
    runtimeErrors: number;
  }>;
}

interface TestGenResult {
  fileName: string;
  code: string;
  explanation: string;
}

export default function AgentsLabPage() {
  const [tab, setTab] = useState<TabKey>("cro");
  const [url, setUrl] = useState("");
  const [goal, setGoal] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [croResult, setCroResult] = useState<CroResult | null>(null);
  const [chaosResult, setChaosResult] = useState<ChaosResult | null>(null);
  const [testResult, setTestResult] = useState<TestGenResult | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleRun(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const endpoint =
        tab === "cro"
          ? "/api/agents/cro"
          : tab === "chaos"
          ? "/api/agents/chaos"
          : "/api/agents/generate-test";

      const payload = tab === "testgen" ? { url, goal } : { url };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Agent execution failed");
        return;
      }

      if (tab === "cro") setCroResult(json.data);
      else if (tab === "chaos") setChaosResult(json.data);
      else setTestResult(json.data);
    } catch {
      setError("Network error while running agent");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AppShell
      title="AI Agents Lab"
      subtitle="Specialized Growth (CRO), Chaos & Resilience, and Playwright Test Generation agents"
    >
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant={tab === "cro" ? "default" : "outline"}
            onClick={() => {
              setTab("cro");
              setError(null);
            }}
            className={tab === "cro" ? "bg-emerald-600 text-white hover:bg-emerald-500" : ""}
          >
            <TrendingUp className="h-4 w-4" />
            CRO Growth Agent
          </Button>
          <Button
            type="button"
            variant={tab === "chaos" ? "default" : "outline"}
            onClick={() => {
              setTab("chaos");
              setError(null);
            }}
            className={tab === "chaos" ? "bg-amber-600 text-white hover:bg-amber-500" : ""}
          >
            <Flame className="h-4 w-4" />
            Chaos &amp; Resilience Agent
          </Button>
          <Button
            type="button"
            variant={tab === "testgen" ? "default" : "outline"}
            onClick={() => {
              setTab("testgen");
              setError(null);
            }}
            className={tab === "testgen" ? "bg-blue-600 text-white hover:bg-blue-500" : ""}
          >
            <Code2 className="h-4 w-4" />
            Playwright Test Exporter
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>
              {tab === "cro"
                ? "Conversion & UX Growth Agent"
                : tab === "chaos"
                ? "Chaos & Resilience Agent"
                : "Auto-Generated Playwright Regression Test"}
            </CardTitle>
            <CardDescription>
              {tab === "cro"
                ? "Audits above-the-fold clarity, CTAs, form friction, and generates high-converting copy upgrades."
                : tab === "chaos"
                ? "Injects blocked 3rd-party scripts, slow network latency, and sudden offline drops to catch white-screens."
                : "Compiles any plain-English test goal into a clean, CI-ready Playwright TypeScript spec file."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRun} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Public Website URL</label>
                <Input
                  type="url"
                  placeholder="https://cynaura.site"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  required
                />
              </div>

              {tab === "testgen" && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">
                    Test Goal / Bug to Prevent Forever
                  </label>
                  <Input
                    placeholder="Verify the hero CTA is visible, navigation works, and zero console errors occur"
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                    required
                  />
                </div>
              )}

              {error && (
                <div className="rounded-md border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                  {error}
                </div>
              )}

              <Button
                type="submit"
                disabled={loading}
                className="bg-blue-600 text-white hover:bg-blue-500"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Running Agent...
                  </>
                ) : (
                  "Run Agent"
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {tab === "cro" && croResult && (
          <Card className="border-emerald-500/40">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Conversion Readiness Report</CardTitle>
                <CardDescription>{croResult.executiveSummary}</CardDescription>
              </div>
              <Badge variant="success">{croResult.conversionScore}/100</Badge>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="rounded-lg border border-slate-800 bg-[#070b16] p-3">
                <p className="font-semibold text-slate-200">Above-the-Fold Verdict</p>
                <p className="mt-1 text-slate-400">{croResult.aboveTheFoldVerdict}</p>
              </div>

              <div className="space-y-2">
                <p className="font-semibold text-slate-200">Conversion Friction Points</p>
                {croResult.frictionPoints.map((fp, idx) => (
                  <div key={idx} className="rounded-lg border border-slate-800 bg-[#070b16] p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-white">{fp.area}</span>
                      <Badge variant="violet">{fp.impact} impact</Badge>
                    </div>
                    <p className="mt-1 text-slate-400">{fp.issue}</p>
                    <p className="mt-1 text-emerald-300">Fix: {fp.fix}</p>
                  </div>
                ))}
              </div>

              {croResult.copySuggestions.length > 0 && (
                <div className="space-y-2">
                  <p className="font-semibold text-slate-200">Copy &amp; CTA Upgrades</p>
                  {croResult.copySuggestions.map((c, idx) => (
                    <div key={idx} className="rounded-lg border border-slate-800 bg-[#070b16] p-3">
                      <p className="font-medium text-blue-300">{c.element}</p>
                      <p className="mt-1 text-slate-500 line-through">{c.current}</p>
                      <p className="mt-1 text-emerald-300">{c.improved}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {tab === "chaos" && chaosResult && (
          <Card className="border-amber-500/40">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Chaos &amp; Resilience Report</CardTitle>
                <CardDescription>{chaosResult.url}</CardDescription>
              </div>
              <Badge variant={chaosResult.resilienceScore >= 67 ? "success" : "critical"}>
                Resilience: {chaosResult.resilienceScore}/100
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {chaosResult.scenarios.map((s) => (
                <div
                  key={s.scenario}
                  className="flex items-start justify-between gap-3 rounded-lg border border-slate-800 bg-[#070b16] p-4"
                >
                  <div className="space-y-1">
                    <p className="flex items-center gap-2 font-semibold text-white">
                      {s.passed ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <XCircle className="h-4 w-4 text-red-400" />
                      )}
                      {s.scenario}
                    </p>
                    <p className="text-slate-400">{s.details}</p>
                  </div>
                  <Badge variant={s.passed ? "success" : "critical"}>
                    {s.passed ? "RESILIENT" : "FRAGILE"}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {tab === "testgen" && testResult && (
          <Card className="border-blue-500/40">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>{testResult.fileName}</CardTitle>
                <CardDescription>{testResult.explanation}</CardDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  navigator.clipboard.writeText(testResult.code);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                {copied ? "Copied!" : "Copy Test"}
              </Button>
            </CardHeader>
            <CardContent>
              <pre className="max-h-96 overflow-auto rounded-lg border border-slate-800 bg-[#050811] p-4 font-mono text-xs text-blue-200">
                {testResult.code}
              </pre>
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
