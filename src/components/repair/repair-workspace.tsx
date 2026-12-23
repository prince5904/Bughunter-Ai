"use client";

import { useState } from "react";
import {
  CheckCircle2,
  GitPullRequest,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  XCircle,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface GeneratedPatchState {
  id: string;
  repository: string;
  filePath: string;
  diff: string;
  status: string;
  pullRequestUrl?: string | null;
  explanation: string;
  originalFileHash: string;
  potentialSideEffects: string[];
  requiredTests: string[];
}

export function RepairWorkspace({ issueId }: { issueId: string }) {
  const [owner, setOwner] = useState("");
  const [repo, setRepo] = useState("");
  const [filePath, setFilePath] = useState("");
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [patch, setPatch] = useState<GeneratedPatchState | null>(null);
  const [verifyUrl, setVerifyUrl] = useState("");
  const [verifyStatus, setVerifyStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleGenerate() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/issues/${issueId}/repair`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ owner, repo, filePath }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Failed to generate AI fix");
        return;
      }
      setPatch({
        id: json.data.patch.id,
        repository: json.data.patch.repository,
        filePath: json.data.patch.filePath,
        diff: json.data.patch.diff,
        status: json.data.patch.status,
        explanation: json.data.explanation,
        originalFileHash: json.data.originalFileHash,
        potentialSideEffects: json.data.potentialSideEffects ?? [],
        requiredTests: json.data.requiredTests ?? [],
      });
    } catch {
      setError("Network error while generating patch");
    } finally {
      setLoading(false);
    }
  }

  async function handleDecision(decision: "approve" | "reject") {
    if (!patch) return;
    setActionLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/patches/${patch.id}/${decision}`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? `Failed to ${decision} patch`);
        return;
      }
      setPatch({ ...patch, status: json.data.status });
    } catch {
      setError(`Network error during ${decision}`);
    } finally {
      setActionLoading(false);
    }
  }

  async function handleCreatePr() {
    if (!patch) return;
    setActionLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/patches/${patch.id}/create-pr`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Failed to create pull request");
        return;
      }
      setPatch({
        ...patch,
        status: json.data.status,
        pullRequestUrl: json.data.pullRequestUrl,
      });
    } catch {
      setError("Network error while creating pull request");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleVerifyFix() {
    if (!patch || !verifyUrl) return;
    setActionLoading(true);
    setError(null);
    setVerifyStatus(null);
    try {
      const res = await fetch(`/api/patches/${patch.id}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUrl: verifyUrl }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Failed to queue verification");
        return;
      }
      setVerifyStatus(`Verification queued (status: ${json.data.status})`);
    } catch {
      setError("Network error while queueing verification");
    } finally {
      setActionLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-violet-400" />
            Generate AI Code Repair
          </CardTitle>
          <CardDescription>
            Generating a patch never modifies production or pushes to your default branch.
            Explicit approval and post-deployment verification are required.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
            <Input
              placeholder="GitHub Owner (e.g. acme)"
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
            />
            <Input
              placeholder="Repository (e.g. web-app)"
              value={repo}
              onChange={(e) => setRepo(e.target.value)}
            />
            <Input
              placeholder="File path (e.g. src/app/page.tsx)"
              value={filePath}
              onChange={(e) => setFilePath(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              disabled={!owner || !repo || !filePath || loading}
              onClick={handleGenerate}
              className="bg-blue-600 text-white hover:bg-blue-500"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Diagnosing &amp; Generating Patch...
                </>
              ) : patch ? (
                <>
                  <RefreshCw className="h-4 w-4" />
                  Regenerate Fix
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Generate AI Fix
                </>
              )}
            </Button>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}
        </CardContent>
      </Card>

      {patch && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <GitPullRequest className="h-4 w-4 text-blue-400" />
                Unified Diff Preview — {patch.filePath}
              </CardTitle>
              <CardDescription>
                Repo: {patch.repository} • Base SHA-256: {patch.originalFileHash.slice(0, 12)}…
              </CardDescription>
            </div>
            <Badge
              variant={
                patch.status === "approved"
                  ? "success"
                  : patch.status === "rejected"
                  ? "critical"
                  : "violet"
              }
            >
              {patch.status.replace(/_/g, " ")}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-xs text-slate-300">{patch.explanation}</p>

            <pre className="max-h-96 overflow-auto rounded-lg border border-slate-800 bg-[#050811] p-4 font-mono text-xs leading-relaxed">
              {patch.diff.split("\n").map((line, idx) => (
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

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button
                type="button"
                disabled={actionLoading || patch.status !== "pending_approval"}
                onClick={() => handleDecision("approve")}
                className="bg-emerald-600 text-white hover:bg-emerald-500"
              >
                <CheckCircle2 className="h-4 w-4" />
                Approve Fix
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={actionLoading || patch.status !== "pending_approval"}
                onClick={() => handleDecision("reject")}
              >
                <XCircle className="h-4 w-4" />
                Reject Fix
              </Button>
              <Button
                type="button"
                disabled={actionLoading || patch.status !== "approved"}
                onClick={handleCreatePr}
                className="bg-blue-600 text-white hover:bg-blue-500"
              >
                <GitPullRequest className="h-4 w-4" />
                Create Pull Request
              </Button>
            </div>

            {patch.pullRequestUrl && (
              <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
                Pull Request created (never auto-merged):{" "}
                <a
                  href={patch.pullRequestUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="underline"
                >
                  {patch.pullRequestUrl}
                </a>
              </div>
            )}

            <div className="space-y-2 border-t border-slate-800/80 pt-4">
              <p className="text-xs font-medium text-slate-300">
                Post-Deployment Fix Verification
              </p>
              <div className="flex flex-wrap gap-2">
                <Input
                  type="url"
                  placeholder="https://preview-url.example.com"
                  value={verifyUrl}
                  onChange={(e) => setVerifyUrl(e.target.value)}
                  className="flex-1"
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={actionLoading || !verifyUrl}
                  onClick={handleVerifyFix}
                >
                  Verify / Retry Fix
                </Button>
              </div>
              {verifyStatus && <p className="text-xs text-blue-300">{verifyStatus}</p>}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
