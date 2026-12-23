"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Globe, ShieldAlert } from "lucide-react";
import { AppShell } from "@/components/dashboard/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export default function AddWebsitePage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/websites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, url }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Failed to register website");
        return;
      }
      router.push(`/projects/${json.data.id}`);
    } catch {
      setError("Network error while registering website");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell
      title="Add Website"
      subtitle="Register a public website URL for autonomous testing"
      action={
        <Link
          href="/projects"
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Websites
        </Link>
      }
    >
      <div className="mx-auto max-w-xl">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-blue-400" />
              Website Details
            </CardTitle>
            <CardDescription>
              Localhost, private IPs, and internal cloud metadata endpoints are blocked by
              SSRF security controls.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="site-name" className="text-xs font-medium text-slate-300">
                  Website Name
                </label>
                <Input
                  id="site-name"
                  placeholder="Marketing Site"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="site-url" className="text-xs font-medium text-slate-300">
                  Public URL
                </label>
                <Input
                  id="site-url"
                  type="url"
                  placeholder="https://example.com"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  required
                />
              </div>

              {error && (
                <div className="flex items-center gap-2 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Link
                  href="/projects"
                  className="inline-flex h-9 items-center rounded-md border border-slate-800 px-4 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </Link>
                <Button
                  type="submit"
                  disabled={submitting}
                  className="bg-blue-600 text-white hover:bg-blue-500"
                >
                  {submitting ? "Registering..." : "Register Website"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
