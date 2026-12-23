import { Bell } from "lucide-react";
import { requirePageAuth } from "@/lib/auth/session";
import { AppShell } from "@/components/dashboard/app-shell";
import { Card, CardContent } from "@/components/ui/card";

export default async function NotificationsPage() {
  await requirePageAuth();

  return (
    <AppShell
      title="Notifications"
      subtitle="Scan completions, critical issue alerts, and PR verification updates"
    >
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-16 text-center">
          <Bell className="h-8 w-8 text-slate-600" />
          <h2 className="mt-3 text-base font-semibold text-white">You&apos;re all caught up</h2>
          <p className="mt-1 max-w-md text-xs text-slate-400">
            Notifications for completed scans, critical findings, and verified fixes will
            appear here.
          </p>
        </CardContent>
      </Card>
    </AppShell>
  );
}
