import Link from "next/link";
import { ArrowLeft, Eye } from "lucide-react";
import { requirePageAuth } from "@/lib/auth/session";
import { AppShell } from "@/components/dashboard/app-shell";
import { RepairWorkspace } from "@/components/repair/repair-workspace";

export default async function AIRepairWorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePageAuth();
  const { id } = await params;

  return (
    <AppShell
      title="AI Repair Workspace"
      subtitle={`Diagnosis & unified diff review for issue ${id}`}
      action={
        <div className="flex items-center gap-3">
          <Link
            href={`/issues/${id}/preview`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
          >
            <Eye className="h-3.5 w-3.5" />
            Before &amp; After
          </Link>
          <Link
            href={`/issues/${id}`}
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Issue
          </Link>
        </div>
      }
    >
      <RepairWorkspace issueId={id} />
    </AppShell>
  );
}
