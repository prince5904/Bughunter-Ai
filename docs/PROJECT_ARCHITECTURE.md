# BugHunter AI — Project Architecture

## 1. Product Vision & System Overview

**BugHunter AI** is an autonomous website testing, issue detection, root-cause diagnosis, and code repair SaaS platform. Users submit a public website URL; BugHunter AI explores the site in an isolated browser, runs automated functional, UI, performance, accessibility, SEO, technical error, and security configuration checks, captures screenshots and evidence, verifies and prioritizes findings, diagnoses root causes with Google Gemini, generates proposed code patches against a connected GitHub repository, previews unified diffs, creates pull requests only after explicit user approval, and re-runs targeted verification scans to confirm fixes.

### Architectural Style: Modular Monolith + Persistent Worker

To avoid unnecessary microservices and operational complexity while supporting long-running Playwright/Lighthouse browser workloads that cannot run inside serverless function timeouts, BugHunter AI uses a **modular monolith** paired with a **separate persistent Node.js scanning worker**, sharing a single Neon PostgreSQL database and TypeScript codebase.

```mermaid
flowchart TB
    User["User Browser"]
    subgraph Vercel["Web Application (Vercel — Next.js App Router)"]
        UI["React + Tailwind + shadcn/ui"]
        API["Next.js Route Handlers (REST + SSE)"]
        Auth["Auth.js (GitHub OAuth)"]
        Domain["Shared Domain & Validation (Zod)"]
    end

    subgraph Data["Data & Storage Layer"]
        DB[("Neon PostgreSQL (Drizzle ORM)")]
        Blob[("Object Storage (Screenshots & Evidence)")]
    end

    subgraph Worker["Persistent Node.js Scanning Worker"]
        Poller["Job Runner (SKIP LOCKED)"]
        LG["LangGraph.js Orchestrator"]
        PW["Playwright + axe-core + Lighthouse"]
        Gemini["Google Gemini (@google/genai)"]
        GH["GitHub REST Client"]
    end

    User --> UI
    UI --> API
    API --> Auth
    API --> Domain
    API --> DB
    API --> Blob
    Poller --> DB
    Poller --> LG
    LG --> PW
    LG --> Gemini
    LG --> GH
    LG --> Blob
    PW --> Target["Public Target Website"]
    GH --> GitHubAPI["GitHub REST API"]
```

---

## 2. Technology Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | Next.js App Router, React, TypeScript | Server & Client Components, dashboards, diff viewer, live scan status |
| **Styling** | Tailwind CSS, shadcn/ui | Accessible, composable UI component system |
| **Backend API** | Next.js Route Handlers (`src/app/api`) | Authenticated REST APIs, SSE progress streaming, webhook/OAuth callbacks |
| **Database** | Neon PostgreSQL | Primary relational store + transactional job queue (`scan_jobs`) |
| **ORM & Migrations** | Drizzle ORM + `drizzle-kit` | Type-safe schema, queries, and versioned SQL migrations |
| **Authentication** | Auth.js (NextAuth v5) | GitHub OAuth sign-in, database sessions |
| **AI & Agents** | Google Gemini (`@google/genai`) + LangGraph.js | Structured-output reasoning, multi-agent workflow orchestration |
| **Browser & Audits** | Playwright, Lighthouse, axe-core | Isolated browser automation, performance, accessibility, DOM/network capture |
| **Repository Integration** | GitHub REST API (`@octokit/rest`) | Repo listing, file retrieval, branch creation, PR creation |
| **Validation** | Zod | Strict runtime validation for API payloads, env vars, tool inputs, and LLM outputs |
| **Evidence Storage** | Pluggable Storage Adapter (Vercel Blob / S3 / Local FS in dev) | Screenshots, DOM snapshots, and Lighthouse JSON reports |
| **Testing** | Vitest + Playwright Test | Unit, integration, security/SSRF, and end-to-end UI tests |
| **Deployment** | Vercel (Web App) + Persistent Node.js Host (Worker) | Web app on serverless edge/node; worker on Railway/Fly.io/Render/Docker |

---

## 3. Frontend & Backend Module Structure

```text
bughunter/
├── docs/                          # Architecture, schema, API, security, roadmap, status
├── drizzle/                       # Generated SQL migrations (drizzle-kit)
├── public/                        # Static assets
├── src/
│   ├── app/                       # Next.js App Router
│   │   ├── (auth)/                # Sign-in / auth error pages
│   │   ├── (dashboard)/           # Authenticated SaaS workspace
│   │   │   ├── dashboard/         # Overview, recent scans, health trends
│   │   │   ├── projects/          # Monitored websites & GitHub repo settings
│   │   │   ├── scans/             # New scan form, scan list, live scan detail & report
│   │   │   ├── issues/            # Issue detail, evidence viewer, diagnosis, patch preview
│   │   │   └── settings/          # Account, GitHub connection, scan defaults
│   │   ├── api/                   # REST & SSE Route Handlers
│   │   │   ├── auth/[...nextauth]/
│   │   │   ├── health/
│   │   │   ├── projects/
│   │   │   ├── scans/
│   │   │   ├── issues/
│   │   │   ├── patches/
│   │   │   └── github/
│   │   ├── layout.tsx
│   │   └── page.tsx               # Landing page
│   ├── components/
│   │   ├── ui/                    # shadcn/ui primitives
│   │   ├── layout/                # Sidebar, topbar, breadcrumbs
│   │   ├── scans/                 # Scan launcher, progress timeline, scorecards
│   │   ├── issues/                # Issue table, severity badges, screenshot evidence modal
│   │   └── patches/               # Unified diff viewer, approval dialog, PR status card
│   ├── db/
│   │   ├── index.ts               # Neon + Drizzle client
│   │   ├── schema.ts              # All Drizzle table definitions & relations
│   │   └── queries/               # Domain-scoped query modules
│   ├── lib/
│   │   ├── env.ts                 # Zod-validated environment variables
│   │   ├── auth.ts                # Auth.js configuration
│   │   ├── crypto.ts              # AES-256-GCM encryption for stored OAuth tokens
│   │   ├── storage.ts             # Evidence/screenshot storage adapter
│   │   ├── security/
│   │   │   ├── ssrf.ts            # URL validation, DNS resolution, IP blocklist
│   │   │   └── sanitize.ts        # Untrusted content delimiting & redaction
│   │   ├── github/
│   │   │   ├── client.ts          # Scoped Octokit wrapper
│   │   │   └── patch.ts           # Unified diff parser, validator, and branch/PR creator
│   │   └── gemini/
│   │       └── client.ts          # @google/genai wrapper with Zod structured outputs
│   ├── agents/                    # LangGraph.js workflows & 13 agent implementations
│   │   ├── state.ts               # Shared graph state schemas
│   │   ├── scan-graph.ts          # Main scanning & reporting workflow
│   │   ├── repair-graph.ts        # On-demand diagnosis & code repair workflow
│   │   ├── verify-graph.ts        # On-demand fix validation workflow
│   │   └── nodes/                 # Individual agent modules (explorer, functional, etc.)
│   └── server/
│       └── jobs/                  # Job enqueueing & status helpers
├── worker/
│   ├── index.ts                   # Persistent worker entrypoint (graceful shutdown, heartbeat)
│   ├── runner.ts                  # PostgreSQL SKIP LOCKED job poller & dispatcher
│   └── browser.ts                 # Isolated Playwright browser context factory with SSRF hooks
├── tests/
│   ├── unit/                      # Vitest unit tests (SSRF, diffing, scoring, schemas)
│   ├── integration/               # Vitest API & DB integration tests
│   └── e2e/                       # Playwright Test end-to-end flows
├── drizzle.config.ts
├── next.config.ts
├── package.json
└── vitest.config.ts
```

---

## 4. End-to-End Scanning Workflow

1. **Submission & Validation**: User submits a public URL (or selects an existing Project) via the UI. The API validates the URL format, scheme (`http`/`https`), and runs initial SSRF/DNS checks.
2. **Job Enqueue**: The API creates a `scans` record (`status = 'queued'`) and inserts a `scan_jobs` row (`type = 'scan'`, `status = 'queued'`) in a single database transaction.
3. **Worker Claim**: The persistent worker polls `scan_jobs` using `SELECT ... FOR UPDATE SKIP LOCKED`, marks the job `running`, records `locked_by` and `heartbeat_at`, and updates `scans.status = 'running'`.
4. **Isolated Browser Crawl (Website Explorer)**: The worker launches an isolated Playwright `BrowserContext` with SSRF request interception on every navigation and redirect, discovers same-origin pages up to configured `maxPages` and `maxDepth`, and captures screenshots and interactive element maps.
5. **Parallel Audit Suite**: For discovered pages, the LangGraph Scan Workflow executes Functional, UI, Performance (Lighthouse), Accessibility (axe-core), SEO, Technical Error Detection, and Security Configuration agents.
6. **Issue Verification & Deduplication**: The Issue Verification Agent deduplicates findings, filters low-confidence noise, assigns deterministic fingerprints, and persists verified `issues` with screenshots and evidence references.
7. **Report Generation**: The Report Generation Agent computes category and overall health scores, generates an executive summary and prioritized remediation plan, and marks the scan `completed`.
8. **Live Updates**: The frontend subscribes to `/api/scans/[id]/events` (SSE backed by DB polling) to display real-time progress and renders the completed report.

---

## 5. GitHub Integration Workflow

1. **OAuth Connection**: Users sign in with GitHub via Auth.js or connect their GitHub account in Project Settings. Access tokens are encrypted at rest with AES-256-GCM and refreshed/rotated as short-lived credentials where supported.
2. **Repository Linking**: The user selects a GitHub repository and default base branch for a Project via `/api/github/repos`.
3. **Read-Only Code Inspection**: During diagnosis and repair, BugHunter AI fetches only relevant repository tree metadata and candidate source files via the GitHub REST API (never executing repository code on the server).
4. **Explicit Approval Gate**: No branch is created and no commit or pull request is pushed until the user inspects the generated unified diff in the UI and explicitly clicks **Approve & Create PR** (`POST /api/patches/[id]/approve` -> `POST /api/patches/[id]/create-pr`).
5. **Audit Trail**: Every repository write operation is recorded in `audit_logs` with user ID, timestamp, repository, branch, and PR URL.

---

## 6. Automated Repair & Verification Workflow

1. **Root Cause Diagnosis**: User triggers diagnosis on a verified issue (or batch of high-severity issues). The **Root Cause Diagnosis Agent** inspects the issue evidence, DOM/network traces, and relevant repository files to produce a structured root-cause analysis.
2. **Code Patch Generation**: The **Code Repair Agent** generates a minimal, targeted unified diff against the repository's base branch, validated for syntax/patch applicability and checked against safety rules (no secrets, no unrelated deletions).
3. **Diff Preview & User Approval**: The patch is saved in `code_patches` (`status = 'pending_approval'`). The user reviews the side-by-side/unified diff in the UI and either approves, rejects, or requests regeneration.
4. **PR Creation**: Upon explicit approval, the backend creates a new branch (`bughunter/fix-<issue-short-id>`), commits the patched files via the GitHub REST API, opens a Pull Request with issue evidence and root-cause summary, and stores `pr_number` and `pr_url`.
5. **Fix Verification**: Once the fix is deployed to a preview or production URL, the user triggers **Verify Fix**. The **Fix Validation Agent** re-runs the specific failing check(s) against the target URL, captures new evidence, and marks the issue `fixed` only if verification passes.

---

## 7. Testing Strategy

| Test Tier | Tool | Scope |
| :--- | :--- | :--- |
| **Unit Tests** | Vitest | SSRF IP/DNS validator, URL normalizer, issue fingerprinting, health score calculator, unified diff validator, Zod schemas |
| **Agent Contract Tests** | Vitest (mocked Gemini & Playwright) | Verify each LangGraph node validates inputs, enforces limits, handles errors, and emits schema-compliant structured outputs |
| **Integration Tests** | Vitest + test Neon/Postgres DB | API route handlers, Auth/ownership guards, `scan_jobs` locking/retry semantics, GitHub client error handling |
| **Security Tests** | Vitest | SSRF bypass attempts (IPv4-mapped IPv6, redirects to `169.254.169.254`, `localhost`, DNS rebinding mocks), prompt-injection payload delimiting |
| **End-to-End Tests** | Playwright Test | Core user journeys: sign-in, create project, submit scan, view report, inspect issue, preview patch diff |
