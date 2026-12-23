import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { issues, scans } from "@/lib/db/schema";
import { calculateHealthScore } from "@/services/reporting/health-score";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ scanId: string }> }
) {
  const { scanId } = await params;

  let label = "N/A";
  let color = "#64748b";

  try {
    const db = getDb();
    const [scan] = await db.select().from(scans).where(eq(scans.id, scanId)).limit(1);
    if (scan) {
      const scanIssues = await db.select().from(issues).where(eq(issues.scanId, scan.id));
      const { score } = calculateHealthScore(scanIssues);
      label = `${score}/100`;
      color = score >= 85 ? "#10b981" : score >= 60 ? "#f59e0b" : "#ef4444";
    }
  } catch {
    label = "offline";
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="168" height="24" role="img" aria-label="BugHunter AI: ${label}">
  <rect width="104" height="24" rx="4" fill="#0f172a"/>
  <rect x="100" width="68" height="24" rx="4" fill="${color}"/>
  <rect x="100" width="6" height="24" fill="${color}"/>
  <g fill="#f8fafc" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11" font-weight="600">
    <text x="10" y="16">BugHunter AI</text>
    <text x="112" y="16">${label}</text>
  </g>
</svg>`;

  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=60",
    },
  });
}
