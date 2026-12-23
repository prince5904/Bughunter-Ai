import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { requireAuth } from "@/lib/auth/session";
import { assertScanOwner } from "@/lib/db/ownership";
import { getDb } from "@/lib/db";
import { issues, websites } from "@/lib/db/schema";
import { calculateHealthScore } from "@/services/reporting/health-score";
import {
  generateCsvReport,
  generatePdfReport,
  type ReportExportData,
} from "@/services/reporting/export";
import { toErrorResponse } from "@/lib/errors";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await params;
    const scan = await assertScanOwner(id, user.id);

    const db = getDb();
    const [[website], scanIssues] = await Promise.all([
      db.select().from(websites).where(eq(websites.id, scan.websiteId)).limit(1),
      db.select().from(issues).where(eq(issues.scanId, scan.id)),
    ]);

    const exportData: ReportExportData = {
      scanId: scan.id,
      websiteName: website?.name ?? "Unknown Website",
      websiteUrl: website?.url ?? "",
      scanDate: (scan.completedAt ?? scan.createdAt).toISOString(),
      pagesTested: scan.pagesScanned,
      issues: scanIssues.map((i) => ({
        id: i.id,
        title: i.title,
        category: i.category,
        severity: i.severity,
        status: i.status,
        pageUrl: i.pageUrl,
        description: i.description,
      })),
      verifiedCorrections: scanIssues
        .filter((i) => i.status === "fixed")
        .map((i) => i.title),
    };

    const format = new URL(req.url).searchParams.get("format") ?? "json";

    if (format === "csv") {
      const csv = generateCsvReport(exportData);
      return new Response(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="bughunter-report-${scan.id}.csv"`,
        },
      });
    }

    if (format === "pdf") {
      const pdf = generatePdfReport(exportData);
      return new Response(new Uint8Array(pdf), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="bughunter-report-${scan.id}.pdf"`,
        },
      });
    }

    const health = calculateHealthScore(exportData.issues);
    return NextResponse.json({
      data: {
        ...exportData,
        health,
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
