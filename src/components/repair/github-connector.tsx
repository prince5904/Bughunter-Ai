"use client";

import { useEffect, useState } from "react";
import {
  Bug,
  CheckCircle2,
  FolderGit2,
  GitBranch,
  GitPullRequest,
  Loader2,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface RepoItem {
  id: number;
  owner: string;
  name: string;
  fullName: string;
  defaultBranch: string;
  private: boolean;
  canPush: boolean;
}

interface RepoAnalysisResult {
  defaultBranch: string;
  fileCount: number;
  analysis: {
    framework: string;
    routerType?: string;
    hasTypeScript: boolean;
    keyDirectories: string[];
  };
}

interface RepoCodeIssue {
  id: string;
  filePath: string;
  severity: "critical" | "high" | "medium" | "low";
  title: string;
  description: string;
  suggestion: string;
}

interface ProposedFix {
  patchId: string;
  issueTitle: string;
  filePath: string;
  originalCode: string;
  modifiedCode: string;
  unifiedDiff: string;
  explanation: string;
  potentialSideEffects: string[];
  prUrl?: string;
  branchName?: string;
}

export function GitHubConnector() {
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [username, setUsername] = useState<string | null>(null);
  const [repos, setRepos] = useState<RepoItem[]>([]);
  const [selectedFullName, setSelectedFullName] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<RepoAnalysisResult | null>(null);

  const [scanningCode, setScanningCode] = useState(false);
  const [auditSummary, setAuditSummary] = useState<string | null>(null);
  const [codeIssues, setCodeIssues] = useState<RepoCodeIssue[]>([]);

  const [fixingIssueId, setFixingIssueId] = useState<string | null>(null);
  const [activeIssue, setActiveIssue] = useState<RepoCodeIssue | null>(null);
  const [proposedFix, setProposedFix] = useState<ProposedFix | null>(null);
  const [creatingPr, setCreatingPr] = useState(false);
  const [conflictDetected, setConflictDetected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/github/repos")
      .then((res) => res.json())
      .then((json) => {
        if (json?.data) {
          setConnected(Boolean(json.data.connected));
          setUsername(json.data.username ?? null);
          setRepos(json.data.repositories ?? []);
        }
      })
      .catch(() => setError("Unable to load GitHub connection status"))
      .finally(() => setLoading(false));
  }, []);

  async function handleAnalyze() {
    if (!selectedFullName) return;
    const [owner, repo] = selectedFullName.split("/");
    setAnalyzing(true);
    setError(null);
    setAnalysis(null);
    setCodeIssues([]);
    setAuditSummary(null);
    setProposedFix(null);

    try {
      const res = await fetch("/api/github/repos/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ owner, repo }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Repository analysis failed");
        return;
      }
      setAnalysis(json.data);
    } catch {
      setError("Network error while analyzing repository");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleScanCode() {
    if (!selectedFullName) return;
    const [owner, repo] = selectedFullName.split("/");
    setScanningCode(true);
    setError(null);
    setCodeIssues([]);
    setAuditSummary(null);
    setProposedFix(null);

    try {
      const res = await fetch("/api/github/repos/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ owner, repo }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Repository code scan failed");
        return;
      }
      setAuditSummary(json.data.summary);
      setCodeIssues(json.data.issues ?? []);
    } catch {
      setError("Network error while scanning repository code");
    } finally {
      setScanningCode(false);
    }
  }

  async function handleGenerateFix(issue: RepoCodeIssue) {
    if (!selectedFullName) return;
    const [owner, repo] = selectedFullName.split("/");
    setFixingIssueId(issue.id);
    setActiveIssue(issue);
    setConflictDetected(false);
    setError(null);
    setProposedFix(null);

    try {
      const res = await fetch("/api/github/repos/fix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          owner,
          repo,
          filePath: issue.filePath,
          issueTitle: issue.title,
          issueDescription: issue.description,
          suggestion: issue.suggestion,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Failed to generate AI fix");
        return;
      }
      setProposedFix({
        ...json.data,
        issueTitle: issue.title,
      });
    } catch {
      setError("Network error while generating fix");
    } finally {
      setFixingIssueId(null);
    }
  }

  async function handleApproveAndCreatePr() {
    if (!selectedFullName || !proposedFix) return;
    const [owner, repo] = selectedFullName.split("/");
    setCreatingPr(true);
    setError(null);

    try {
      const res = await fetch("/api/github/repos/create-pr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          owner,
          repo,
          patchId: proposedFix.patchId,
          issueTitle: proposedFix.issueTitle,
          filePath: proposedFix.filePath,
          originalCode: proposedFix.originalCode,
          modifiedCode: proposedFix.modifiedCode,
          explanation: proposedFix.explanation,
          approved: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (res.status === 409) {
          setConflictDetected(true);
        }
        setError(json?.error?.message ?? "Failed to create pull request");
        return;
      }
      setConflictDetected(false);
      setProposedFix({
        ...proposedFix,
        prUrl: json.data.pullRequestUrl,
        branchName: json.data.branchName,
      });
    } catch {
      setError("Network error while creating pull request");
    } finally {
      setCreatingPr(false);
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-violet-400" />
              GitHub OAuth Connection
            </CardTitle>
            <CardDescription>
              Tokens are encrypted at rest with AES-256-GCM and never exposed to the browser.
            </CardDescription>
          </div>
          {loading ? (
            <Badge variant="neutral">Checking...</Badge>
          ) : connected ? (
            <Badge variant="success">Connected (@{username})</Badge>
          ) : (
            <Badge variant="neutral">Not Connected</Badge>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          <a
            href="/api/github/connect"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-500"
          >
            <GitBranch className="h-3.5 w-3.5" />
            {connected ? "Reconnect GitHub Account" : "Connect GitHub Account"}
          </a>

          {connected && (
            <div className="space-y-3 border-t border-slate-800/80 pt-4">
              <label htmlFor="repo-select" className="block text-xs font-medium text-slate-300">
                Select Authorized Repository
              </label>
              <div className="flex flex-wrap gap-3">
                <select
                  id="repo-select"
                  value={selectedFullName}
                  onChange={(e) => setSelectedFullName(e.target.value)}
                  className="h-9 flex-1 rounded-md border border-slate-800 bg-[#070b16] px-3 text-xs text-slate-200"
                >
                  <option value="">Choose a repository...</option>
                  {repos.map((r) => (
                    <option key={r.id} value={r.fullName}>
                      {r.fullName} ({r.defaultBranch}) {r.private ? "• private" : "• public"}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  disabled={!selectedFullName || analyzing}
                  onClick={handleAnalyze}
                  className="bg-violet-600 text-white hover:bg-violet-500"
                >
                  {analyzing ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Analyzing...
                    </>
                  ) : (
                    "Inspect Repository"
                  )}
                </Button>
              </div>
            </div>
          )}

          {error && (
            <div className="space-y-2 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
              <p>{error}</p>
              {conflictDetected && activeIssue && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleGenerateFix(activeIssue)}
                  className="bg-amber-600 text-white hover:bg-amber-500"
                >
                  Resolve Conflict &amp; Rebase onto Latest Branch
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {analysis && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <FolderGit2 className="h-4 w-4 text-blue-400" />
                Repository Details: {selectedFullName}
              </CardTitle>
              <CardDescription>Detected framework and project structure</CardDescription>
            </div>
            <Button
              type="button"
              disabled={scanningCode}
              onClick={handleScanCode}
              className="bg-blue-600 text-white hover:bg-blue-500"
            >
              {scanningCode ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Scanning Code...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  Scan Code for Bugs
                </>
              )}
            </Button>
          </CardHeader>
          <CardContent className="grid gap-3 text-xs sm:grid-cols-2">
            <div className="rounded-lg border border-slate-800 bg-[#070b16] p-3">
              <span className="text-slate-400">Framework</span>
              <p className="mt-1 font-semibold text-white">{analysis.analysis.framework}</p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#070b16] p-3">
              <span className="text-slate-400">Default Branch</span>
              <p className="mt-1 font-mono text-white">{analysis.defaultBranch}</p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#070b16] p-3">
              <span className="text-slate-400">TypeScript</span>
              <p className="mt-1 text-white">
                {analysis.analysis.hasTypeScript ? "Detected" : "JavaScript"}
              </p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#070b16] p-3">
              <span className="text-slate-400">Indexed Files</span>
              <p className="mt-1 text-white">{analysis.fileCount} files</p>
            </div>
          </CardContent>
        </Card>
      )}

      {auditSummary && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bug className="h-4 w-4 text-red-400" />
              Detected Code Issues ({codeIssues.length})
            </CardTitle>
            <CardDescription>{auditSummary}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {codeIssues.length === 0 ? (
              <p className="text-xs text-slate-400">No issues reported in scanned files.</p>
            ) : (
              codeIssues.map((issue) => (
                <div
                  key={issue.id}
                  className="space-y-2 rounded-lg border border-slate-800 bg-[#070b16] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant={issue.severity}>{issue.severity}</Badge>
                      <span className="font-mono text-xs text-blue-300">{issue.filePath}</span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={fixingIssueId === issue.id}
                      onClick={() => handleGenerateFix(issue)}
                      className="bg-violet-600 text-white hover:bg-violet-500"
                    >
                      {fixingIssueId === issue.id ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Fixing...
                        </>
                      ) : (
                        <>
                          <Wrench className="h-3.5 w-3.5" />
                          Fix with AI Agent
                        </>
                      )}
                    </Button>
                  </div>
                  <p className="text-sm font-semibold text-white">{issue.title}</p>
                  <p className="text-xs text-slate-400">{issue.description}</p>
                  <p className="text-xs text-emerald-300">Suggestion: {issue.suggestion}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {proposedFix && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <GitPullRequest className="h-4 w-4 text-blue-400" />
                Proposed Fix Diff — {proposedFix.filePath}
              </CardTitle>
              <CardDescription>{proposedFix.explanation}</CardDescription>
            </div>
            {!proposedFix.prUrl && (
              <Button
                type="button"
                disabled={creatingPr}
                onClick={handleApproveAndCreatePr}
                className="bg-emerald-600 text-white hover:bg-emerald-500"
              >
                {creatingPr ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Creating PR...
                  </>
                ) : (
                  <>
                    <GitPullRequest className="h-3.5 w-3.5" />
                    Approve &amp; Create Pull Request
                  </>
                )}
              </Button>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            <pre className="max-h-96 overflow-auto rounded-lg border border-slate-800 bg-[#050811] p-4 font-mono text-xs leading-relaxed">
              {proposedFix.unifiedDiff.split("\n").map((line, idx) => (
                <div
                  key={idx}
                  className={
                    line.startsWith("+") && !line.startsWith("+++")
                      ? "bg-emerald-500/10 text-emerald-300"
                      : line.startsWith("-") && !line.startsWith("---")
                      ? "bg-red-500/10 text-red-300"
                      : "text-slate-400"
                  }
                >
                  {line}
                </div>
              ))}
            </pre>

            {proposedFix.prUrl && (
              <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
                Pushed to branch <code className="font-mono">{proposedFix.branchName}</code> and
                opened Pull Request:{" "}
                <a
                  href={proposedFix.prUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold underline"
                >
                  {proposedFix.prUrl}
                </a>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="flex items-start gap-3 p-4 text-xs text-slate-400">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <div className="space-y-1">
            <p className="font-medium text-slate-200">
              <CheckCircle2 className="mr-1 inline h-3.5 w-3.5 text-emerald-400" />
              Strict Repository Safety Controls Active
            </p>
            <p>
              Sensitive files (.env, .pem, .key) are blocked from reading, README instructions
              are treated strictly as untrusted data, and BugHunter AI never pushes to your
              default branch automatically.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
