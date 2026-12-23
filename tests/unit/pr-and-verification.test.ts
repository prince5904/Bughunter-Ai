import { describe, expect, it } from "vitest";
import {
  assertNotDefaultBranch,
  buildFixBranchName,
} from "@/lib/github/pull-request";
import { classifyVerificationOutcome } from "@/agents/verification/verify-fix";
import { createDetectedIssue } from "@/agents/testing/types";

describe("GitHub PR Safety & Fix Verification Outcomes", () => {
  it("builds safe fix branch names and blocks pushing to default branch", () => {
    expect(buildFixBranchName("abc-123-def-456")).toBe("bughunter/fix-abc123def456");
    expect(() => assertNotDefaultBranch("main", "main")).toThrow(/prohibited/);
    expect(() => assertNotDefaultBranch("bughunter/fix-123", "main")).not.toThrow();
  });

  it("classifies all 5 verification outcomes accurately without misleading success", () => {
    const original = createDetectedIssue({
      pageUrl: "https://example.com/",
      category: "accessibility",
      severity: "high",
      title: "Images must have alternate text",
      description: "Missing alt",
      evidence: {},
      detectionMethod: "axe-core",
      confidence: 0.99,
      reproducible: true,
      suggestedNextAction: "Add alt",
    });

    // 1. verified_fixed
    const fixed = classifyVerificationOutcome({
      originalFingerprint: original.fingerprint,
      originalCategory: original.category,
      originalTitle: original.title,
      postFixIssues: [],
    });
    expect(fixed.outcome).toBe("verified_fixed");
    expect(fixed.verifiedFixed).toBe(true);

    // 2. still_failing
    const stillFailing = classifyVerificationOutcome({
      originalFingerprint: original.fingerprint,
      originalCategory: original.category,
      originalTitle: original.title,
      postFixIssues: [original],
    });
    expect(stillFailing.outcome).toBe("still_failing");
    expect(stillFailing.verifiedFixed).toBe(false);

    // 3. regression_detected
    const newCritical = createDetectedIssue({
      pageUrl: "https://example.com/",
      category: "technical",
      severity: "critical",
      title: "Browser pageerror detected",
      description: "TypeError",
      evidence: {},
      detectionMethod: "playwright-runtime",
      confidence: 0.98,
      reproducible: true,
      suggestedNextAction: "Fix crash",
    });
    const regression = classifyVerificationOutcome({
      originalFingerprint: original.fingerprint,
      originalCategory: original.category,
      originalTitle: original.title,
      postFixIssues: [newCritical],
    });
    expect(regression.outcome).toBe("regression_detected");
    expect(regression.verifiedFixed).toBe(false);

    // 4. partially_fixed
    const relatedA11y = createDetectedIssue({
      pageUrl: "https://example.com/",
      category: "accessibility",
      severity: "medium",
      title: "Color contrast violation",
      description: "Low contrast",
      evidence: {},
      detectionMethod: "axe-core",
      confidence: 0.95,
      reproducible: true,
      suggestedNextAction: "Increase contrast",
    });
    const partial = classifyVerificationOutcome({
      originalFingerprint: original.fingerprint,
      originalCategory: original.category,
      originalTitle: original.title,
      postFixIssues: [relatedA11y],
    });
    expect(partial.outcome).toBe("partially_fixed");
    expect(partial.verifiedFixed).toBe(false);

    // 5. verification_unavailable
    const unavailable = classifyVerificationOutcome({
      originalFingerprint: original.fingerprint,
      originalCategory: original.category,
      originalTitle: original.title,
      postFixIssues: null,
      executionError: "Preview URL unreachable",
    });
    expect(unavailable.outcome).toBe("verification_unavailable");
    expect(unavailable.verifiedFixed).toBe(false);
  });
});
