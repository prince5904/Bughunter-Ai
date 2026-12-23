import type {
  ConsoleErrorRecord,
  FailedRequestRecord,
} from "@/agents/explorer/website-explorer";
import { createDetectedIssue, type DetectedIssue } from "./types";

export function runTechnicalErrorAgent(
  pageUrl: string,
  consoleErrors: ConsoleErrorRecord[],
  failedRequests: FailedRequestRecord[]
): DetectedIssue[] {
  const findings: DetectedIssue[] = [];

  for (const err of consoleErrors) {
    findings.push(
      createDetectedIssue({
        pageUrl,
        category: "technical",
        severity: err.type === "pageerror" ? "critical" : "high",
        title: `Browser ${err.type} detected`,
        description: err.text,
        evidence: { consoleError: err.text },
        detectionMethod: "playwright-runtime",
        confidence: 0.98,
        reproducible: true,
        suggestedNextAction:
          "Inspect the browser console stack trace and fix the unhandled exception or runtime error.",
      })
    );
  }

  for (const req of failedRequests) {
    const isServerErr = typeof req.status === "number" && req.status >= 500;
    findings.push(
      createDetectedIssue({
        pageUrl,
        category: "technical",
        severity: isServerErr ? "critical" : "medium",
        title: `Failed ${req.method} request (${req.status ?? "network error"})`,
        description: `Request to ${req.url} failed: ${req.failureText ?? `HTTP ${req.status}`}`,
        evidence: {
          networkDetails: {
            url: req.url,
            method: req.method,
            status: req.status,
            failureText: req.failureText,
          },
        },
        detectionMethod: "playwright-network",
        confidence: 0.97,
        reproducible: true,
        suggestedNextAction:
          "Verify the endpoint URL, server response status, CORS headers, or missing static asset.",
      })
    );
  }

  return findings;
}
