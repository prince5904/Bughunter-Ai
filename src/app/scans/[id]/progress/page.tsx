import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requirePageAuth } from "@/lib/auth/session";
import { AppShell } from "@/components/dashboard/app-shell";
import { ScanProgressLive } from "@/components/scanner/scan-progress-live";

export default async function ScanProgressPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePageAuth();
  const { id } = await params;

  return (
    <AppShell
      title="Scan Progress"
      subtitle={`Live pipeline telemetry for scan ${id}`}
      action={
        <Link
          href={`/scans/${id}`}
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Scan Results
        </Link>
      }
    >
      <ScanProgressLive scanId={id} />
    </AppShell>
  );
}
