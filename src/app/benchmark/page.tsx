"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Sparkles, Swords, Trophy } from "lucide-react";
import { AppShell } from "@/components/dashboard/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface SiteScore {
  url: string;
  title: string;
  loadTimeMs: number;
  healthScore: number;
  totalIssues: number;
  byCategory: Record<string, number>;
  detectedIssues: Array<{
    title: string;
    category: string;
    severity: string;
    description: string;
  }>;
  uiStats: {
    buttonsCount: number;
    linksCount: number;
    imagesCount: number;
    formsCount: number;
    hasDarkTheme: boolean;
  };
}

interface AiComparison {
  verdict: string;
  uiUxComparison: string;
  primaryStrengths: string[];
  competitorStrengths: string[];
  featureComparison: Array<{
    feature: string;
    primary: string;
    competitor: string;
  }>;
  actionableRecommendations: string[];
}

interface BenchmarkResult {
  primary: SiteScore;
  competitor: SiteScore;
  winner: "primary" | "competitor" | "tie";
  aiComparison: AiComparison | null;
}

export default function BenchmarkPage() {
  const [primaryUrl, setPrimaryUrl] = useState("");
  const [competitorUrl, setCompetitorUrl] = useState("");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<BenchmarkResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleRun(e: React.FormEvent) {
    e.preventDefault();
    setRunning(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetch("/api/benchmark", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ primaryUrl, competitorUrl }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Benchmark failed");
        return;
      }
      setResult(json.data);
    } catch {
      setError("Network error while running benchmark");
    } finally {
      setRunning(false);
    }
  }

  return (
    <AppShell
      title="Competitor Benchmark"
      subtitle="Detailed live comparison of features, tools, UI/UX, speed, accessibility, SEO, and security"
    >
      <div className="mx-auto max-w-5xl space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Swords className="h-4 w-4 text-violet-400" />
              Compare Two Websites Live
            </CardTitle>
            <CardDescription>
              Runs Playwright + axe-core + SEO + Security + Gemini Product/UX analysis on both sites.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRun} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Your Website URL</label>
                  <Input
                    type="url"
                    placeholder="https://yoursite.com"
                    value={primaryUrl}
                    onChange={(e) => setPrimaryUrl(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Competitor URL</label>
                  <Input
                    type="url"
                    placeholder="https://competitor.com"
                    value={competitorUrl}
                    onChange={(e) => setCompetitorUrl(e.target.value)}
                    required
                  />
                </div>
              </div>

              {error && (
                <div className="rounded-md border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                  {error}
                </div>
              )}

              <Button
                type="submit"
                disabled={running}
                className="bg-violet-600 text-white hover:bg-violet-500"
              >
                {running ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Running Deep Head-to-Head Analysis...
                  </>
                ) : (
                  <>
                    <Swords className="h-4 w-4" />
                    Run Detailed Benchmark
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {result && (
          <div className="space-y-6">
            {result.aiComparison && (
              <Card className="border-violet-500/40">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-violet-400" />
                    Executive Product &amp; UX Verdict
                  </CardTitle>
                  <CardDescription>{result.aiComparison.verdict}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-5 text-xs">
                  <div className="rounded-lg border border-slate-800 bg-[#070b16] p-4">
                    <p className="font-semibold text-slate-200">UI / UX Comparison</p>
                    <p className="mt-1 leading-relaxed text-slate-400">
                      {result.aiComparison.uiUxComparison}
                    </p>
                  </div>

                  {result.aiComparison.featureComparison.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-800 text-slate-400">
                            <th className="py-2 pr-4">Feature / Tool / Capability</th>
                            <th className="py-2 pr-4 text-blue-300">Your Website</th>
                            <th className="py-2 text-violet-300">Competitor</th>
                          </tr>
                        </thead>
                        <tbody>
                          {result.aiComparison.featureComparison.map((row, idx) => (
                            <tr key={idx} className="border-b border-slate-800/60">
                              <td className="py-2 pr-4 font-medium text-white">{row.feature}</td>
                              <td className="py-2 pr-4 text-slate-300">{row.primary}</td>
                              <td className="py-2 text-slate-300">{row.competitor}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-lg border border-slate-800 bg-[#070b16] p-4">
                      <p className="font-semibold text-blue-300">Your Website Strengths</p>
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-slate-300">
                        {result.aiComparison.primaryStrengths.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-[#070b16] p-4">
                      <p className="font-semibold text-violet-300">Competitor Strengths</p>
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-slate-300">
                        {result.aiComparison.competitorStrengths.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4">
                    <p className="flex items-center gap-1.5 font-semibold text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      How to Beat the Competitor
                    </p>
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-emerald-200/90">
                      {result.aiComparison.actionableRecommendations.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                </CardContent>
              </Card>
            )}

            <div className="grid gap-6 md:grid-cols-2">
              {[
                { label: "Your Website", site: result.primary, isWinner: result.winner === "primary" },
                {
                  label: "Competitor",
                  site: result.competitor,
                  isWinner: result.winner === "competitor",
                },
              ].map(({ label, site, isWinner }) => (
                <Card key={label} className={isWinner ? "border-emerald-500/50" : ""}>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                      <CardTitle>{label}</CardTitle>
                      <CardDescription className="truncate">{site.url}</CardDescription>
                    </div>
                    {isWinner && (
                      <Badge variant="success">
                        <Trophy className="mr-1 h-3 w-3" />
                        Winner
                      </Badge>
                    )}
                  </CardHeader>
                  <CardContent className="space-y-4 text-xs">
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg border border-slate-800 bg-[#070b16] p-3">
                        <p className="text-slate-400">Health</p>
                        <p className="mt-1 text-xl font-bold text-white">{site.healthScore}</p>
                      </div>
                      <div className="rounded-lg border border-slate-800 bg-[#070b16] p-3">
                        <p className="text-slate-400">Load</p>
                        <p className="mt-1 text-xl font-bold text-blue-300">{site.loadTimeMs}ms</p>
                      </div>
                      <div className="rounded-lg border border-slate-800 bg-[#070b16] p-3">
                        <p className="text-slate-400">Issues</p>
                        <p className="mt-1 text-xl font-bold text-amber-300">{site.totalIssues}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
                      <div className="rounded border border-slate-800/80 bg-[#070b16] p-2">
                        <span className="text-slate-400">Buttons</span>
                        <p className="font-semibold text-white">{site.uiStats.buttonsCount}</p>
                      </div>
                      <div className="rounded border border-slate-800/80 bg-[#070b16] p-2">
                        <span className="text-slate-400">Links</span>
                        <p className="font-semibold text-white">{site.uiStats.linksCount}</p>
                      </div>
                      <div className="rounded border border-slate-800/80 bg-[#070b16] p-2">
                        <span className="text-slate-400">Images</span>
                        <p className="font-semibold text-white">{site.uiStats.imagesCount}</p>
                      </div>
                      <div className="rounded border border-slate-800/80 bg-[#070b16] p-2">
                        <span className="text-slate-400">Forms</span>
                        <p className="font-semibold text-white">{site.uiStats.formsCount}</p>
                      </div>
                    </div>

                    {site.detectedIssues.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="font-semibold text-slate-300">Specific Detected Issues</p>
                        {site.detectedIssues.map((issue, i) => (
                          <div
                            key={i}
                            className="rounded border border-slate-800/80 bg-[#070b16] p-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-white">{issue.title}</span>
                              <Badge variant="violet">{issue.category}</Badge>
                            </div>
                            <p className="mt-1 text-[11px] text-slate-400">{issue.description}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
