import Link from "next/link";
import {
  ArrowRight,
  Bug,
  CheckCircle2,
  GitPullRequest,
  Radar,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

const STAGES = [
  {
    step: "01",
    title: "Detect",
    icon: Radar,
    description:
      "Isolated Playwright workers crawl your public pages and run functional, UI, Lighthouse performance, axe-core accessibility, SEO, technical error, and security configuration audits.",
  },
  {
    step: "02",
    title: "Diagnose",
    icon: Sparkles,
    description:
      "Gemini correlates verified screenshots, DOM/network evidence, and read-only GitHub source files to pinpoint root causes with structured confidence scores.",
  },
  {
    step: "03",
    title: "Repair",
    icon: GitPullRequest,
    description:
      "Generates minimal unified diffs against your repository. Review before-and-after changes and approve explicitly before any branch or Pull Request is created.",
  },
  {
    step: "04",
    title: "Verify",
    icon: CheckCircle2,
    description:
      "Re-runs targeted verification checks against your preview or production deployment—marking issues fixed only when evidence confirms resolution.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#07090f] text-slate-100">
      <header className="border-b border-slate-800/80 bg-[#07090f]/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600/20 text-blue-400 ring-1 ring-blue-500/40">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold tracking-tight text-white">
              BugHunter AI
            </span>
          </Link>

          <nav className="flex items-center gap-4 text-sm">
            <Link
              href="/api/health"
              className="text-slate-400 transition-colors hover:text-slate-100"
            >
              System Status
            </Link>
            <Link
              href="/sign-in"
              className="text-slate-300 transition-colors hover:text-white"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-sm font-medium text-white transition-colors hover:bg-blue-500"
            >
              Get Started
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-20">
        <section className="max-w-3xl space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300">
            <Bug className="h-3.5 w-3.5" />
            Autonomous QA &amp; Code Repair Platform
          </div>
          <h1 className="text-4xl font-bold tracking-tight text-white sm:text-6xl">
            Detect. Diagnose.
            <br />
            <span className="text-blue-400">Repair.</span>{" "}
            <span className="text-violet-400">Verify.</span>
          </h1>
          <p className="text-base leading-relaxed text-slate-400 sm:text-lg">
            Submit any public website URL. BugHunter AI tests real user journeys in an
            isolated browser, verifies issues with screenshot and network evidence,
            diagnoses root causes with Gemini, and proposes human-approved GitHub pull
            requests.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500"
            >
              Open Workspace
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/sign-in"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-[#0d1324] px-5 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-slate-700 hover:bg-[#111930]"
            >
              Sign in with GitHub
            </Link>
          </div>
        </section>

        <section className="mt-20 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {STAGES.map((stage) => {
            const Icon = stage.icon;
            return (
              <div
                key={stage.step}
                className="rounded-xl border border-slate-800/90 bg-[#0d1324] p-5 transition-colors hover:border-blue-500/40"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-slate-500">{stage.step}</span>
                  <Icon className="h-4 w-4 text-blue-400" />
                </div>
                <h2 className="mt-4 text-base font-semibold text-white">{stage.title}</h2>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">
                  {stage.description}
                </p>
              </div>
            );
          })}
        </section>

        <section className="mt-16 rounded-xl border border-slate-800/90 bg-[#0a0f1d] p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Security-First Execution Model
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                SSRF &amp; DNS-rebinding protection on every redirect, ephemeral browser
                sandboxes, zero server-side execution of untrusted code, and mandatory
                human approval before any GitHub write.
              </p>
            </div>
            <Link
              href="/register"
              className="shrink-0 rounded-lg border border-violet-500/40 bg-violet-500/10 px-4 py-2 text-xs font-medium text-violet-300 transition-colors hover:bg-violet-500/20"
            >
              Create Account
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
