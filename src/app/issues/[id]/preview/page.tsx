import Link from "next/link";
import { ArrowLeft, CheckCircle2, ImageIcon } from "lucide-react";
import { requirePageAuth } from "@/lib/auth/session";
import { AppShell } from "@/components/dashboard/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default async function BeforeAfterPreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePageAuth();
  const { id } = await params;

  return (
    <AppShell
      title="Before & After Preview"
      subtitle={`Verification comparison for issue ${id}`}
      action={
        <Link
          href={`/issues/${id}`}
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Issue
        </Link>
      }
    >
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Before (Detected Issue)</CardTitle>
            <CardDescription>Original screenshot &amp; evidence captured during scan</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex h-64 flex-col items-center justify-center rounded-lg border border-dashed border-slate-800 bg-[#070b16] text-xs text-slate-500">
              <ImageIcon className="mb-2 h-6 w-6 text-slate-600" />
              Awaiting original issue screenshot
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              After (Fix Verification)
            </CardTitle>
            <CardDescription>Post-fix screenshot &amp; verification result</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex h-64 flex-col items-center justify-center rounded-lg border border-dashed border-slate-800 bg-[#070b16] text-xs text-slate-500">
              <ImageIcon className="mb-2 h-6 w-6 text-slate-600" />
              Run Fix Verification after deploying your PR to capture post-fix evidence
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
