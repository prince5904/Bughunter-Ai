import crypto from "node:crypto";
import { z } from "zod";
import { isPermittedSourcePath } from "@/lib/github/repository";

export const repairPatchRecordSchema = z.object({
  issueId: z.string().min(1),
  repositoryId: z.string().min(1),
  filePath: z.string().min(1),
  originalFileHash: z.string().regex(/^[0-9a-f]{64}$/),
  originalCode: z.string(),
  modifiedCode: z.string().min(1),
  unifiedDiff: z.string().min(1),
  explanation: z.string().min(1),
  potentialSideEffects: z.array(z.string()),
  requiredTests: z.array(z.string()),
});

export type RepairPatchRecord = z.infer<typeof repairPatchRecordSchema>;

const UNSAFE_CODE_PATTERNS: Array<{ name: string; regex: RegExp }> = [
  { name: "dynamic eval()", regex: /\beval\s*\(/ },
  { name: "child_process execution", regex: /\bchild_process\b/ },
  { name: "destructive shell rm -rf", regex: /\brm\s+-rf\b/ },
  { name: "piped shell execution", regex: /\bcurl\b[^|]*\|\s*(sh|bash)\b/ },
];

export function computeFileHash(content: string): string {
  return crypto.createHash("sha256").update(content, "utf8").digest("hex");
}

export function generateUnifiedDiff(
  filePath: string,
  originalCode: string,
  modifiedCode: string
): string {
  const origLines = originalCode.split(/\r?\n/);
  const modLines = modifiedCode.split(/\r?\n/);

  const header = [`--- a/${filePath}`, `+++ b/${filePath}`, `@@ -1,${origLines.length} +1,${modLines.length} @@`];
  const body: string[] = [];

  const maxLen = Math.max(origLines.length, modLines.length);
  for (let i = 0; i < maxLen; i++) {
    const o = origLines[i];
    const m = modLines[i];
    if (o === m && o !== undefined) {
      body.push(` ${o}`);
    } else {
      if (o !== undefined) body.push(`-${o}`);
      if (m !== undefined) body.push(`+${m}`);
    }
  }

  return [...header, ...body].join("\n");
}

export interface PatchValidationResult {
  valid: boolean;
  errors: string[];
}

export function validatePatchSafety(
  patch: RepairPatchRecord,
  currentFileContent: string
): PatchValidationResult {
  const errors: string[] = [];

  // 1. Path traversal & sensitive file protection
  if (
    patch.filePath.startsWith("/") ||
    patch.filePath.startsWith("\\") ||
    /^[a-zA-Z]:/.test(patch.filePath) ||
    patch.filePath.includes("\0") ||
    patch.filePath.includes("..") ||
    patch.filePath.startsWith(".git/") ||
    !isPermittedSourcePath(patch.filePath)
  ) {
    errors.push(`File path "${patch.filePath}" is outside the approved workspace or blocked.`);
  }

  // 2. Verify original file has not changed since patch generation
  const currentHash = computeFileHash(currentFileContent);
  if (currentHash !== patch.originalFileHash) {
    errors.push(
      "Original file hash mismatch: the file has changed since this patch was generated."
    );
  }

  // 3. Reject no-op patches
  if (patch.originalCode === patch.modifiedCode) {
    errors.push("Modified code is identical to original code.");
  }

  // 4. Reject unsafe generated code/commands introduced in modifiedCode
  for (const pattern of UNSAFE_CODE_PATTERNS) {
    if (pattern.regex.test(patch.modifiedCode) && !pattern.regex.test(patch.originalCode)) {
      errors.push(`Rejected unsafe generated pattern: ${pattern.name}`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
