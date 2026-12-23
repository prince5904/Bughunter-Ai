import { calculateHealthScore } from "./health-score";

export interface ReportExportData {
  scanId: string;
  websiteName: string;
  websiteUrl: string;
  scanDate: string;
  pagesTested: number;
  issues: Array<{
    id: string;
    title: string;
    category: string;
    severity: string;
    status: string;
    pageUrl: string;
    description: string;
    recommendation?: string;
  }>;
  verifiedCorrections: string[];
}

function escapeCsv(val: string | number | null | undefined): string {
  const str = String(val ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateCsvReport(data: ReportExportData): string {
  const health = calculateHealthScore(data.issues);
  const lines: string[] = [
    `# BugHunter AI Scan Report`,
    `# Website,${escapeCsv(data.websiteName)},${escapeCsv(data.websiteUrl)}`,
    `# Scan Date,${escapeCsv(data.scanDate)}`,
    `# Pages Tested,${data.pagesTested}`,
    `# Health Score,${health.score}/100`,
    `# Methodology,${escapeCsv(health.methodology)}`,
    `# Disclaimer,${escapeCsv(health.disclaimer)}`,
    "",
    ["Issue ID", "Severity", "Category", "Status", "Title", "Page URL", "Description", "Recommendation"].join(","),
  ];

  for (const issue of data.issues) {
    lines.push(
      [
        issue.id,
        issue.severity,
        issue.category,
        issue.status,
        issue.title,
        issue.pageUrl,
        issue.description,
        issue.recommendation ?? "",
      ]
        .map(escapeCsv)
        .join(",")
    );
  }

  return lines.join("\n");
}

function escapePdfText(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .slice(0, 95);
}

/**
 * Generates a valid, self-contained PDF 1.4 binary document from actual scan data.
 */
export function generatePdfReport(data: ReportExportData): Buffer {
  const health = calculateHealthScore(data.issues);

  const reportLines: string[] = [
    "BugHunter AI - Website Audit Report",
    `Website: ${data.websiteName} (${data.websiteUrl})`,
    `Scan ID: ${data.scanId} | Date: ${data.scanDate}`,
    `Pages Tested: ${data.pagesTested} | Health Score: ${health.score}/100`,
    `Methodology: ${health.methodology}`,
    `Note: ${health.disclaimer}`,
    `Severity Breakdown: Critical=${health.bySeverity.critical}, High=${health.bySeverity.high}, Medium=${health.bySeverity.medium}, Low=${health.bySeverity.low}`,
    `Verified Corrections: ${data.verifiedCorrections.length}`,
    "--- Detected Issues ---",
    ...data.issues.slice(0, 35).map(
      (i, idx) =>
        `${idx + 1}. [${i.severity.toUpperCase()}] (${i.category}/${i.status}) ${i.title} - ${i.pageUrl}`
    ),
  ];

  const streamOps = [
    "BT",
    "/F1 10 Tf",
    "40 760 Td",
    "14 TL",
    ...reportLines.map((line, idx) =>
      idx === 0 ? `(${escapePdfText(line)}) Tj` : `T* (${escapePdfText(line)}) Tj`
    ),
    "ET",
  ].join("\n");

  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamOps, "utf8")} >>\nstream\n${streamOps}\nendstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, "utf8");
}
