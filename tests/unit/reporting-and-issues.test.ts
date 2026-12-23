import { describe, expect, it } from "vitest";
import { calculateHealthScore } from "@/services/reporting/health-score";
import { generateCsvReport, generatePdfReport } from "@/services/reporting/export";

describe("Health Score & CSV/PDF Report Generation", () => {
  const sampleIssues = [
    {
      id: "i-1",
      title: "Exposed secret key",
      category: "security",
      severity: "critical",
      status: "detected",
      pageUrl: "https://example.com/",
      description: 'Found "AKIA..." in script, line 4',
      recommendation: "Rotate key",
    },
    {
      id: "i-2",
      title: "Missing alt text",
      category: "accessibility",
      severity: "high",
      status: "fixed",
      pageUrl: "https://example.com/about",
      description: "Hero image missing alt",
      recommendation: "Add alt attribute",
    },
  ];

  it("computes deterministic health score excluding fixed/ignored issues and includes disclaimer", () => {
    const result = calculateHealthScore(sampleIssues);
    // 100 - 20 (critical detected) = 80; fixed high issue does not penalize
    expect(result.score).toBe(80);
    expect(result.bySeverity.critical).toBe(1);
    expect(result.bySeverity.high).toBe(1);
    expect(result.disclaimer).toContain("does not imply that the website is fully secure");
  });

  it("generates RFC 4180 escaped CSV report with metadata and issues", () => {
    const csv = generateCsvReport({
      scanId: "scan-123",
      websiteName: "Example",
      websiteUrl: "https://example.com",
      scanDate: "2026-12-19T00:00:00.000Z",
      pagesTested: 5,
      issues: sampleIssues,
      verifiedCorrections: ["Missing alt text"],
    });

    expect(csv).toContain("# Health Score,80/100");
    expect(csv).toContain('""AKIA...""');
    expect(csv).toContain("Exposed secret key");
  });

  it("generates a valid PDF 1.4 binary buffer with header and EOF", () => {
    const pdf = generatePdfReport({
      scanId: "scan-123",
      websiteName: "Example",
      websiteUrl: "https://example.com",
      scanDate: "2026-12-19T00:00:00.000Z",
      pagesTested: 5,
      issues: sampleIssues,
      verifiedCorrections: ["Missing alt text"],
    });

    const text = pdf.toString("utf8");
    expect(text.startsWith("%PDF-1.4\n")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(text).toContain("Health Score: 80/100");
  });
});
