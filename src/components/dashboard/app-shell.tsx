"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Bell,
  Bug,
  FlaskConical,
  GitBranch,
  Globe,
  LayoutDashboard,
  Plus,
  Radar,
  Settings,
  ShieldCheck,
  Sparkles,
  Swords,
} from "lucide-react";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/projects", label: "Websites", icon: Globe },
  { href: "/scans", label: "Scan History", icon: Radar },
  { href: "/issues", label: "Issues Explorer", icon: Bug },
  { href: "/benchmark", label: "Benchmark", icon: Swords },
  { href: "/tester", label: "AI Tester", icon: Sparkles },
  { href: "/agents-lab", label: "AI Agents Lab", icon: FlaskConical },
  { href: "/settings/github", label: "GitHub", icon: GitBranch },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({
  children,
  title,
  subtitle,
  action,
}: {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-screen bg-[#07090f] text-slate-100">
      <aside className="hidden w-64 shrink-0 border-r border-slate-800/80 bg-[#0a0f1d] md:flex md:flex-col">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-800/80 px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600/20 text-blue-400 ring-1 ring-blue-500/40">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div>
            <Link href="/" className="text-sm font-semibold tracking-tight text-white">
              BugHunter AI
            </Link>
            <p className="text-[10px] tracking-wide text-slate-400">
              Detect. Diagnose. Repair. Verify.
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== "/settings" &&
                item.href !== "/dashboard" &&
                pathname.startsWith(`${item.href}/`));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-blue-500/15 text-blue-300 ring-1 ring-blue-500/30"
                    : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-100"
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 p-3">
          <Link
            href="/scans/new"
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500"
          >
            <Plus className="h-4 w-4" />
            New Scan
          </Link>
        </div>
      </aside>

      <div className="flex flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-slate-800/80 bg-[#090d1a]/80 px-6 backdrop-blur">
          <div className="flex items-center gap-3">
            <Activity className="h-4 w-4 text-blue-400 md:hidden" />
            <div>
              <h1 className="text-base font-semibold tracking-tight text-white">{title}</h1>
              {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
            </div>
          </div>
          <div className="flex items-center gap-3">{action}</div>
        </header>

        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
