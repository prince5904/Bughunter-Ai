import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { requireAuth } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { issues, websites } from "@/lib/db/schema";
import { toErrorResponse } from "@/lib/errors";

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const url = new URL(req.url);

    const search = url.searchParams.get("search")?.toLowerCase() ?? "";
    const category = url.searchParams.get("category") ?? "all";
    const severity = url.searchParams.get("severity") ?? "all";
    const status = url.searchParams.get("status") ?? "all";
    const websiteId = url.searchParams.get("websiteId") ?? "all";
    const sort = url.searchParams.get("sort") ?? "newest";
    const groupDuplicates = url.searchParams.get("groupDuplicates") === "true";
    const page = Math.max(1, Number(url.searchParams.get("page") ?? "1"));
    const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get("pageSize") ?? "20")));

    const db = getDb();
    const rows = await db
      .select({
        issue: issues,
        websiteName: websites.name,
      })
      .from(issues)
      .innerJoin(websites, eq(issues.websiteId, websites.id))
      .where(eq(websites.userId, user.id))
      .orderBy(desc(issues.createdAt));

    let items = rows
      .map((r) => ({
        ...r.issue,
        websiteName: r.websiteName,
        duplicateCount: 1,
      }))
      .filter((item) => {
        if (search) {
          const hit =
            item.title.toLowerCase().includes(search) ||
            item.pageUrl.toLowerCase().includes(search) ||
            item.description.toLowerCase().includes(search);
          if (!hit) return false;
        }
        if (category !== "all" && item.category !== category) return false;
        if (severity !== "all" && item.severity !== severity) return false;
        if (status !== "all" && item.status !== status) return false;
        if (websiteId !== "all" && item.websiteId !== websiteId) return false;
        return true;
      });

    if (groupDuplicates) {
      const grouped = new Map<string, (typeof items)[number]>();
      for (const item of items) {
        const key = item.fingerprint ?? `${item.category}|${item.title}`;
        const existing = grouped.get(key);
        if (existing) {
          existing.duplicateCount += 1;
        } else {
          grouped.set(key, { ...item });
        }
      }
      items = Array.from(grouped.values());
    }

    const sevRank: Record<string, number> = {
      critical: 5,
      high: 4,
      medium: 3,
      low: 2,
      info: 1,
    };
    if (sort === "oldest") {
      items.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    } else if (sort === "severity") {
      items.sort((a, b) => (sevRank[b.severity] ?? 0) - (sevRank[a.severity] ?? 0));
    }

    const total = items.length;
    const paged = items.slice((page - 1) * pageSize, page * pageSize);

    return NextResponse.json({
      data: paged,
      meta: { page, pageSize, total },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
