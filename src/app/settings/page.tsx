import Link from "next/link";
import { GitBranch, Shield, User } from "lucide-react";
import { requirePageAuth } from "@/lib/auth/session";
import { AppShell } from "@/components/dashboard/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default async function SettingsPage() {
  const user = await requirePageAuth();

  return (
    <AppShell title="Settings" subtitle="Account, scan defaults, and integrations">
      <div className="max-w-2xl space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-4 w-4 text-blue-400" />
              Account Profile
            </CardTitle>
            <CardDescription>Authenticated via Auth.js GitHub OAuth</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-slate-300">
            <div className="flex justify-between border-b border-slate-800/80 py-2">
              <span className="text-slate-400">User ID</span>
              <span className="font-mono">{user.id}</span>
            </div>
            <div className="flex justify-between border-b border-slate-800/80 py-2">
              <span className="text-slate-400">Name</span>
              <span>{user.name ?? "—"}</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-slate-400">Email</span>
              <span>{user.email ?? "—"}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-emerald-400" />
              Default Scan Guardrails
            </CardTitle>
            <CardDescription>Enforced by server environment configuration</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-slate-300">
            <div className="flex justify-between border-b border-slate-800/80 py-2">
              <span className="text-slate-400">Max Pages per Scan</span>
              <span>15 (hard cap 50)</span>
            </div>
            <div className="flex justify-between border-b border-slate-800/80 py-2">
              <span className="text-slate-400">Max Crawl Depth</span>
              <span>2 (hard cap 4)</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-slate-400">GitHub Integrations</span>
              <Link
                href="/settings/github"
                className="inline-flex items-center gap-1 text-blue-400 hover:underline"
              >
                <GitBranch className="h-3 w-3" />
                Manage Connections
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
