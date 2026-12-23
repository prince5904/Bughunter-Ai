import { createGitHubClient } from "./client";
import { computeFileHash } from "@/services/repair/patch-validator";
import { AppError } from "@/lib/errors";

export function buildFixBranchName(patchId: string, suffix?: string): string {
  const shortId = patchId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 12);
  return suffix ? `bughunter/fix-${shortId}-${suffix}` : `bughunter/fix-${shortId}`;
}

export function assertNotDefaultBranch(branchName: string, defaultBranch: string): void {
  if (branchName.trim().toLowerCase() === defaultBranch.trim().toLowerCase()) {
    throw new AppError(
      "FORBIDDEN",
      "Direct pushes to the default branch are strictly prohibited",
      403
    );
  }
}

export interface CreateApprovedPullRequestInput {
  accessToken: string;
  owner: string;
  repo: string;
  patchId: string;
  issueTitle: string;
  filePath: string;
  originalCode: string;
  modifiedCode: string;
  explanation: string;
}

export async function createApprovedPullRequest(
  input: CreateApprovedPullRequestInput
): Promise<{
  branchName: string;
  pullRequestUrl: string;
  pullRequestNumber: number;
  conflictStatus: "clean" | "checked";
}> {
  const octokit = createGitHubClient(input.accessToken);

  const { data: repoData } = await octokit.repos.get({
    owner: input.owner,
    repo: input.repo,
  });
  const defaultBranch = repoData.default_branch;

  // 1. Get latest base branch HEAD SHA
  const { data: refData } = await octokit.git.getRef({
    owner: input.owner,
    repo: input.repo,
    ref: `heads/${defaultBranch}`,
  });
  const baseSha = refData.object.sha;

  // 2. Verify target file has not changed since patch generation (conflict detection)
  const { data: fileData } = await octokit.repos.getContent({
    owner: input.owner,
    repo: input.repo,
    path: input.filePath,
    ref: defaultBranch,
  });

  if (Array.isArray(fileData) || fileData.type !== "file" || !fileData.content) {
    throw new AppError("BAD_REQUEST", `Target file "${input.filePath}" could not be read`, 400);
  }

  const currentContent = Buffer.from(fileData.content, "base64").toString("utf8");
  const expectedHash = computeFileHash(input.originalCode);
  const actualHash = computeFileHash(currentContent);

  if (actualHash !== expectedHash) {
    throw new AppError(
      "CONFLICT",
      `Merge conflict detected: "${input.filePath}" changed on "${defaultBranch}" since this patch was generated. Click "Resolve Conflict & Regenerate" to rebase onto the latest file.`,
      409,
      {
        conflictType: "file_modified_on_base",
        filePath: input.filePath,
        baseBranch: defaultBranch,
        expectedHash,
        actualHash,
      }
    );
  }

  // 3. Create separate branch (handle 422 branch-name collision automatically)
  let branchName = buildFixBranchName(input.patchId);
  assertNotDefaultBranch(branchName, defaultBranch);

  try {
    await octokit.git.createRef({
      owner: input.owner,
      repo: input.repo,
      ref: `refs/heads/${branchName}`,
      sha: baseSha,
    });
  } catch (err: unknown) {
    const status = (err as { status?: number })?.status;
    if (status === 422) {
      branchName = buildFixBranchName(input.patchId, Date.now().toString(36).slice(-4));
      assertNotDefaultBranch(branchName, defaultBranch);
      await octokit.git.createRef({
        owner: input.owner,
        repo: input.repo,
        ref: `refs/heads/${branchName}`,
        sha: baseSha,
      });
    } else {
      throw err;
    }
  }

  // 4. Commit validated patch to the new branch
  await octokit.repos.createOrUpdateFileContents({
    owner: input.owner,
    repo: input.repo,
    path: input.filePath,
    branch: branchName,
    message: `fix: ${input.issueTitle} (BugHunter AI)`,
    content: Buffer.from(input.modifiedCode, "utf8").toString("base64"),
    sha: fileData.sha,
  });

  // 5. Open Pull Request with accurate pre-PR checks completed & post-deploy checks pending
  const { data: pr } = await octokit.pulls.create({
    owner: input.owner,
    repo: input.repo,
    title: `[BugHunter AI] Fix: ${input.issueTitle}`,
    head: branchName,
    base: defaultBranch,
    body: [
      `## Automated Repair Proposal (Human-Approved)`,
      ``,
      `**Issue**: ${input.issueTitle}`,
      `**Modified File**: \`${input.filePath}\``,
      `**Base Branch**: \`${defaultBranch}\` (\`${baseSha.slice(0, 7)}\`)`,
      `**Conflict Check**: Passed — SHA-256 base file hash verified (\`${actualHash.slice(0, 12)}\`)`,
      ``,
      `### Explanation`,
      input.explanation,
      ``,
      `### Verification Checklist`,
      `- [x] Patch safety validation passed (path, hash, and unsafe-code checks)`,
      `- [x] Base branch conflict check passed against \`${defaultBranch}\``,
      `- [x] Unified diff reviewed and explicitly approved by user`,
      `- [ ] Deploy preview environment & verify live fix in BugHunter AI`,
    ].join("\n"),
  });

  return {
    branchName,
    pullRequestUrl: pr.html_url,
    pullRequestNumber: pr.number,
    conflictStatus: "clean",
  };
}
