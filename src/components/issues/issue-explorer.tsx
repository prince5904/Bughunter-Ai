"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Bug,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ImageIcon,
  Layers,
  Search,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { IssueStatus } from "@/schemas";

export interface IssueListItem {
  id: string;
  fingerprint?: string | null;
  title: string;
  pageUrl: string;
  websiteName: string;
  severity: "critical" | "high" | "medium" | "low" | "info";
  category:
    | "functional"
    | "ui"
    | "performance"
    | "accessibility"
    | "seo"
    | "technical"
    | "security";
  status: IssueStatus;
  detectedAt: string;
  screenshotUrl?: string | null;
}

const SEVERITY_VARIANT: Record<
  IssueListItem["severity"],
  "critical" | "high" | "medium" | "low" | "neutral"
> = {
  critical: "critical",
  high: "high",
  medium: "medium",
  low: "low",
  info: "neutral",
};

const SEVERITY_RANK: Record<IssueListItem["severity"], number> = {
  critical: 5,
  high: 4,
  medium: 3,
  low: 2,
  info: 1,
};

const ALL_STATUSES: Array<{ value: IssueStatus; label: string }> = [
  { value: "detected", label: "Detected" },
  { value: "investigating", label: "Investigating" },
  { value: "fix_available", label: "Fix Available" },
  { value: "awaiting_approval", label: "Awaiting Approval" },
  { value: "fixing", label: "Fixing" },
  { value: "fixed", label: "Fixed" },
  { value: "verification_failed", label: "Verification Failed" },
  { value: "reopened", label: "Reopened" },
  { value: "ignored", label: "Ignored" },
];

const PAGE_SIZE = 10;

export function IssueExplorer({ issues }: { issues: IssueListItem[] }) {
  const [query, setQuery] = useState("");
  const [severity, setSeverity] = useState("all");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [website, setWebsite] = useState("all");
  const [scanDate, setScanDate] = useState("");
  const [sort, setSort] = useState<"newest" | "oldest" | "severity">("newest");
  const [groupDuplicates, setGroupDuplicates] = useState(false);
  const [page, setPage] = useState(1);

  const websites = useMemo(
    () => Array.from(new Set(issues.map((i) => i.websiteName))),
    [issues]
  );

  const processed = useMemo(() => {
    let list = issues
      .filter((issue) => {
        if (query) {
          const q = query.toLowerCase();
          if (
            !issue.title.toLowerCase().includes(q) &&
            !issue.pageUrl.toLowerCase().includes(q) &&
            !issue.category.toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        if (severity !== "all" && issue.severity !== severity) return false;
        if (category !== "all" && issue.category !== category) return false;
        if (status !== "all" && issue.status !== status) return false;
        if (website !== "all" && issue.websiteName !== website) return false;
        if (scanDate && !issue.detectedAt.startsWith(scanDate)) return false;
        return true;
      })
      .map((item) => ({ ...item, duplicateCount: 1 }));

    if (groupDuplicates) {
      const map = new Map<string, (typeof list)[number]>();
      for (const item of list) {
        const key = item.fingerprint ?? `${item.category}|${item.title}`;
        const existing = map.get(key);
        if (existing) existing.duplicateCount += 1;
        else map.set(key, { ...item });
      }
      list = Array.from(map.values());
    }

    if (sort === "oldest") {
      list.sort((a, b) => a.detectedAt.localeCompare(b.detectedAt));
    } else if (sort === "severity") {
      list.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);
    } else {
      list.sort((a, b) => b.detectedAt.localeCompare(a.detectedAt));
    }

    return list;
  }, [issues, query, severity, category, status, website, scanDate, sort, groupDuplicates]);

  const totalPages = Math.max(1, Math.ceil(processed.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paged = processed.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-6">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <Input
                placeholder="Search title, URL, or category..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                className="pl-9"
              />
            </div>

            <select
              aria-label="Filter by severity"
              value={severity}
              onChange={(e) => {
                setSeverity(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-md border border-slate-800 bg-[#070b16] px-2.5 text-xs text-slate-200"
            >
              <option value="all">All Severities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
              <option value="info">Info</option>
            </select>

            <select
              aria-label="Filter by category"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-md border border-slate-800 bg-[#070b16] px-2.5 text-xs text-slate-200"
            >
              <option value="all">All Categories</option>
              <option value="functional">Functional</option>
              <option value="ui">UI</option>
              <option value="performance">Performance</option>
              <option value="accessibility">Accessibility</option>
              <option value="seo">SEO</option>
              <option value="technical">Technical</option>
              <option value="security">Security</option>
            </select>

            <select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-md border border-slate-800 bg-[#070b16] px-2.5 text-xs text-slate-200"
            >
              <option value="all">All Statuses</option>
              {ALL_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort issues"
              value={sort}
              onChange={(e) => setSort(e.target.value as "newest" | "oldest" | "severity")}
              className="h-9 rounded-md border border-slate-800 bg-[#070b16] px-2.5 text-xs text-slate-200"
            >
              <option value="newest">Sort: Newest</option>
              <option value="oldest">Sort: Oldest</option>
              <option value="severity">Sort: Highest Severity</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/70 pt-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Filter by website"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                className="h-8 rounded-md border border-slate-800 bg-[#070b16] px-2 text-xs text-slate-200"
              >
                <option value="all">All Websites</option>
                {websites.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>

              <Input
                aria-label="Filter by scan date"
                type="date"
                value={scanDate}
                onChange={(e) => setScanDate(e.target.value)}
                className="h-8 w-40 text-xs"
              />

              <label className="inline-flex cursor-pointer items-center gap-2 text-slate-300">
                <input
                  type="checkbox"
                  checked={groupDuplicates}
                  onChange={(e) => setGroupDuplicates(e.target.checked)}
                  className="rounded border-slate-700 bg-[#070b16]"
                />
                <Layers className="h-3.5 w-3.5 text-violet-400" />
                Group duplicate issues
              </label>
            </div>

            <span className="text-slate-400">
              {processed.length} issue{processed.length === 1 ? "" : "s"}
            </span>
          </div>
        </CardContent>
      </Card>

      {paged.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <Bug className="h-8 w-8 text-slate-600" />
            <h2 className="mt-3 text-base font-semibold text-white">No matching issues</h2>
            <p className="mt-1 max-w-md text-xs text-slate-400">
              {issues.length === 0
                ? "Run a website scan to detect and verify real issues. No simulated findings are displayed."
                : "Adjust your search or filter criteria to see issues."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {paged.map((issue) => (
            <Card key={issue.id} className="overflow-hidden">
              <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                <div className="flex h-20 w-32 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-800 bg-[#070b16]">
                  {issue.screenshotUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={issue.screenshotUrl}
                      alt={issue.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="h-5 w-5 text-slate-600" />
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={SEVERITY_VARIANT[issue.severity]}>{issue.severity}</Badge>
                    <Badge variant="violet">{issue.category}</Badge>
                    <Badge variant="neutral">{issue.status.replace(/_/g, " ")}</Badge>
                    {issue.duplicateCount > 1 && (
                      <Badge variant="default">{issue.duplicateCount} occurrences</Badge>
                    )}
                  </div>
                  <Link
                    href={`/issues/${issue.id}`}
                    className="block truncate text-sm font-semibold text-white hover:text-blue-400"
                  >
                    {issue.title}
                  </Link>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1 truncate">
                      <ExternalLink className="h-3 w-3" />
                      {issue.pageUrl}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {issue.detectedAt}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-slate-400">
              <span>
                Page {currentPage} of {totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
