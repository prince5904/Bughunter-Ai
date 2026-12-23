import { requirePageAuth } from "@/lib/auth/session";
import { AppShell } from "@/components/dashboard/app-shell";
import { GitHubConnector } from "@/components/repair/github-connector";

export default async function GitHubConnectionsPage() {
  await requirePageAuth();

  return (
    <AppShell
      title="GitHub Connections"
      subtitle="Connect repositories for framework analysis, diagnosis, and user-approved pull requests"
    >
      <GitHubConnector />
    </AppShell>
  );
}
