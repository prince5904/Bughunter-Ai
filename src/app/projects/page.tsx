import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { Globe, Plus } from "lucide-react";
import { requirePageAuth } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { websites } from "@/lib/db/schema";
import { AppShell } from "@/components/dashboard/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const user = await requirePageAuth();

  const rows = process.env.DATABASE_URL
    ? await getDb()
        .select()
        .from(websites)
        .where(eq(websites.userId, user.id))
        .orderBy(desc(websites.createdAt))
    : [];

  return (
    <AppShell
      title="Websites"
      subtitle="Monitored public websites and connected repositories"
      action={
        <Link
          href="/projects/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-500"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Website
        </Link>
      }
    >
      {rows.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <Globe className="h-8 w-8 text-slate-600" />
            <h2 className="mt-3 text-base font-semibold text-white">No websites added yet</h2>
            <p className="mt-1 max-w-md text-xs text-slate-400">
              Register a public website URL to run autonomous testing, track health scores,
              and connect a GitHub repository for AI-assisted code repair.
            </p>
            <Link
              href="/projects/new"
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Your First Website
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((site) => (
            <Card key={site.id}>
              <CardContent className="space-y-3 p-5">
                <div className="flex items-center justify-between">
                  <Link
                    href={`/projects/${site.id}`}
                    className="text-sm font-semibold text-white hover:text-blue-400"
                  >
                    {site.name}
                  </Link>
                  <Badge variant="success">{site.status}</Badge>
                </div>
                <p className="truncate text-xs text-slate-400">{site.url}</p>
                <div className="flex gap-2 pt-1">
                  <Link
                    href={`/projects/${site.id}`}
                    className="rounded-md border border-slate-800 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                  >
                    Overview
                  </Link>
                  <Link
                    href="/scans/new"
                    className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
                  >
                    New Scan
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
