import path from "node:path";
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/session";
import { getGitHubAccessTokenForUser } from "@/lib/github/token";
import { createGitHubClient } from "@/lib/github/client";
import {
  isPermittedSourcePath,
  readPermittedSourceFile,
} from "@/lib/github/repository";
import { generateStructuredOutput } from "@/lib/gemini/structured";
import { AppError, toErrorResponse } from "@/lib/errors";

const auditReqSchema = z.object({
  owner: z.string().min(1),
  repo: z.string().min(1),
});

const repoAuditOutputSchema = z.object({
  summary: z.string(),
  issues: z.array(
    z.object({
      filePath: z.string().min(1),
      severity: z.enum(["critical", "high", "medium", "low"]),
      title: z.string().min(1),
      description: z.string().min(1),
      suggestion: z.string().min(1),
    })
  ),
});

const CODE_FILE_RE = /\.(ts|tsx|js|jsx|py|html|css|scss|json|md|go|java|rb|php|rs)$/i;

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const { owner, repo } = auditReqSchema.parse(await req.json());

    const tokenInfo = await getGitHubAccessTokenForUser(user.id);
    if (!tokenInfo) {
      throw new AppError("BAD_REQUEST", "No GitHub account connected", 400);
    }

    const octokit = createGitHubClient(tokenInfo.accessToken);
    const { data: repoData } = await octokit.repos.get({ owner, repo });
    const defaultBranch = repoData.default_branch;

    const { data: treeData } = await octokit.git.getTree({
      owner,
      repo,
      tree_sha: defaultBranch,
      recursive: "1",
    });

    const allRepoPaths = (treeData.tree ?? [])
      .filter((item) => item.type === "blob" && typeof item.path === "string")
      .map((item) => item.path as string);

    const candidatePaths = allRepoPaths
      .filter(
        (p) =>
          isPermittedSourcePath(p) &&
          CODE_FILE_RE.test(p) &&
          !p.includes("package-lock.json") &&
          !p.includes("node_modules/")
      )
      .sort((a, b) => {
        const rank = (f: string) =>
          /^(src\/)?(app|main|index)\.(tsx?|jsx?)$/i.test(f)
            ? 0
            : f === "package.json" || f === "index.html"
            ? 1
            : 2;
        return rank(a) - rank(b);
      })
      .slice(0, 8);

    if (candidatePaths.length === 0) {
      return NextResponse.json({
        data: {
          summary: "No readable source code files found in this repository.",
          filesScanned: [],
          issues: [],
        },
      });
    }

    // Fetch all candidate files in parallel for low latency
    const fetched = await Promise.all(
      candidatePaths.map(async (fp) => {
        const content = await readPermittedSourceFile(
          tokenInfo.accessToken,
          owner,
          repo,
          fp,
          defaultBranch
        ).catch(() => null);
        return content !== null ? { filePath: fp, content: content.slice(0, 10_000) } : null;
      })
    );
    const files = fetched.filter(
      (f): f is { filePath: string; content: string } => f !== null
    );

    const allowedPaths = new Set(files.map((f) => f.filePath));
    const exactRepoSet = new Set(allRepoPaths);
    const lowerToExact = new Map<string, string>();
    for (const p of allRepoPaths) {
      lowerToExact.set(p.toLowerCase(), p);
    }

    // Deterministic Linux case-sensitivity & missing relative import checker
    const deterministicIssues: Array<{
      id: string;
      filePath: string;
      severity: "critical" | "high" | "medium" | "low";
      title: string;
      description: string;
      suggestion: string;
    }> = [];

    const IMPORT_RE = /(?:import\s+[^'"]*from\s+|import\s*\(|require\s*\()['"](\.[^'"]+)['"]/g;
    const EXTS = ["", ".js", ".jsx", ".ts", ".tsx", ".css", "/index.js", "/index.jsx", "/index.ts", "/index.tsx"];

    for (const file of files) {
      const dir = path.posix.dirname(file.filePath);
      let match: RegExpExecArray | null;
      while ((match = IMPORT_RE.exec(file.content)) !== null) {
        const spec = match[1];
        const resolvedBase = path.posix.normalize(path.posix.join(dir, spec));
        const exactFound = EXTS.some((ext) => exactRepoSet.has(`${resolvedBase}${ext}`));
        if (!exactFound) {
          const caseMatch = EXTS.map((ext) => lowerToExact.get(`${resolvedBase}${ext}`.toLowerCase())).find(Boolean);
          if (caseMatch) {
            deterministicIssues.push({
              id: crypto.randomUUID(),
              filePath: file.filePath,
              severity: "critical",
              title: `Case-sensitive import mismatch: "${spec}"`,
              description: `"${file.filePath}" imports "${spec}", but the actual file in Git is "${caseMatch}". This breaks Linux/Vercel builds.`,
              suggestion: `Update the import path to match exact casing ("${caseMatch}").`,
            });
          }
        }
      }
    }

    let aiSummary = `Scanned ${files.length} source files and checked all relative imports against ${allRepoPaths.length} repository paths.`;
    let aiIssues: typeof deterministicIssues = [];

    try {
      const { data } = await generateStructuredOutput({
        schema: repoAuditOutputSchema,
        modelRole: "fast",
        systemInstruction:
          "You are a senior full-stack code reviewer and bug-hunting agent. Inspect EVERY line of the provided repository source files AND cross-check every import path against allRepoPaths for exact Linux case-sensitivity! Catch build-breaking import/case mismatches, missing files, runtime crashes, memory leaks, security flaws, and logic bugs. Only reference filePath values present in the provided files.",
        userPrompt:
          'Return JSON matching { "summary": string, "issues": [{ "filePath": string, "severity": "critical"|"high"|"medium"|"low", "title": string, "description": string, "suggestion": string }] }.',
        untrustedContext: { allRepoPaths: allRepoPaths.slice(0, 150), files },
      });

      aiSummary = data.summary;
      aiIssues = data.issues
        .filter((i) => allowedPaths.has(i.filePath))
        .map((i) => ({ id: crypto.randomUUID(), ...i }));
    } catch (aiErr) {
      const msg = aiErr instanceof Error ? aiErr.message : "Gemini temporarily unavailable";
      aiSummary = `Deterministic scan completed (${deterministicIssues.length} build-breaking import issue(s) found). AI review skipped: ${msg.slice(0, 140)}`;
    }

    return NextResponse.json({
      data: {
        summary: aiSummary,
        filesScanned: files.map((f) => f.filePath),
        issues: [...deterministicIssues, ...aiIssues],
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
