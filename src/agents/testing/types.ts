import crypto from "node:crypto";
import type { IssueSeverity, ScanCategory } from "@/schemas";

export interface IssueEvidencePayload {
  screenshotPath?: string | null;
  consoleError?: string | null;
  networkDetails?: Record<string, unknown> | null;
  selector?: string | null;
  viewport?: string | null;
  additionalMetadata?: Record<string, unknown> | null;
}

export interface DetectedIssue {
  id: string;
  fingerprint: string;
  pageUrl: string;
  category: ScanCategory;
  severity: IssueSeverity;
  title: string;
  description: string;
  evidence: IssueEvidencePayload;
  detectionMethod: string;
  confidence: number;
  reproducible: boolean;
  suggestedNextAction: string;
}

export function createDetectedIssue(
  input: Omit<DetectedIssue, "id" | "fingerprint">
): DetectedIssue {
  const pathKey = (() => {
    try {
      return new URL(input.pageUrl).pathname;
    } catch {
      return input.pageUrl;
    }
  })();

  const fingerprint = crypto
    .createHash("sha256")
    .update(
      `${input.category}|${input.detectionMethod}|${input.title}|${pathKey}|${input.evidence.selector ?? ""}`
    )
    .digest("hex")
    .slice(0, 32);

  return {
    id: crypto.randomUUID(),
    fingerprint,
    ...input,
  };
}
