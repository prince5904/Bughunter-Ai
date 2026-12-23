# BugHunter AI — Implementation Roadmap & MVP Scope

## 1. System Dependency Graph

```mermaid
flowchart LR
    P1["Phase 1: Foundation\n(Next.js, Tailwind, shadcn/ui,\nDrizzle, Neon, Env, SSRF)"]
    P2["Phase 2: Auth & Projects\n(Auth.js GitHub OAuth,\nProjects CRUD, Dashboard Shell)"]
    P3["Phase 3: Worker & Core Scan\n(PG Job Queue, Playwright,\nAgents 1, 5, 6, 7, 8, 9, 13)"]
    P4["Phase 4: Advanced Audits\n(Agents 2 Functional, 3 UI,\n4 Lighthouse Performance + SSE)"]
    P5["Phase 5: GitHub & Repair\n(Repo Linking, Agents 10 & 11,\nDiff Viewer, Approval & PR)"]
    P6["Phase 6: Fix Verification & QA\n(Agent 12 Verify Fix,\nE2E Tests, Hardening)"]

    P1 --> P2
    P1 --> P3
    P2 --> P3
    P3 --> P4
    P2 --> P5
    P3 --> P5
    P4 --> P6
    P5 --> P6
```

---

## 2. MVP Feature Identification

### MVP (Must-Have for v1.0 Production Launch)
1. **Authentication & Projects**: GitHub OAuth sign-in (Auth.js), create/manage website projects, link a GitHub repository.
2. **Secure Public URL Scanning**: SSRF-protected URL submission, PostgreSQL job queue (`scan_jobs`), persistent Playwright worker with crawl limits.
3. **Full Audit Suite & Evidence**:
   - Website Explorer (page discovery + screenshots)
   - Technical Error Detection (console/network/JS errors)
   - Accessibility Testing (`axe-core`)
   - Performance Testing (Lighthouse)
   - SEO & Security Configuration checks
   - Functional & UI Testing
   - Issue Verification & Deduplication
   - Health Score & Report Generation
4. **Live Scan Progress & History**: Real-time scan status updates (SSE), scan history per project, filterable issue explorer with screenshots and evidence.
5. **AI Root Cause Diagnosis & Code Repair**: Gemini-powered diagnosis + unified diff patch generation using read-only GitHub source inspection.
6. **Human-Approved GitHub PRs**: Unified diff preview UI, explicit Approve/Reject gate, automated branch + commit + PR creation.
7. **Fix Verification**: Re-run targeted verification scan against preview/production URL and mark issue `fixed` only upon verified pass.

### Post-MVP Enhancements (v1.1+)
- Scheduled recurring scans (cron) & regression alerts (email/Slack).
- Multi-user team workspaces & RBAC.
- GitHub App installation (in addition to OAuth) for org-wide fine-grained short-lived installation tokens.
- Custom authentication/cookie profiles for staging environments.

---

## 3. Phased Implementation Plan

| Phase | Deliverables | Verification Gate |
| :--- | :--- | :--- |
| **Phase 1: Foundation** | Next.js App Router scaffold, TypeScript, Tailwind + shadcn/ui, Drizzle ORM + initial migration, Zod `env.ts`, `ssrf.ts`, `crypto.ts`, Vitest setup | `npm run build`, SSRF & crypto unit tests pass |
| **Phase 2: Auth & Projects** | Auth.js GitHub OAuth, dashboard layout, Projects CRUD API & UI, `/api/health` | Authenticated API integration tests pass |
| **Phase 3: Worker & Core Scan** | Persistent worker (`SKIP LOCKED` poller), isolated Playwright context, LangGraph `scan-graph.ts` with Agents 1, 5, 6, 7, 8, 9, 13, Scan UI & Report page | Real public URL scan persists pages, screenshots, verified issues, and health score |
| **Phase 4: Advanced Audits & SSE** | Agents 2 (Functional), 3 (UI), 4 (Lighthouse Performance), SSE `/api/scans/[id]/events`, live progress UI | Full 8-audit scan completes within limits; SSE streams live updates |
| **Phase 5: GitHub & Repair** | Encrypted GitHub connections, repo/branch picker, LangGraph `repair-graph.ts` (Agents 10 & 11), unified diff viewer, Approve/Reject & Create PR APIs | Diff applies cleanly; PR creation blocked unless explicitly approved |
| **Phase 6: Verification & E2E** | LangGraph `verify-graph.ts` (Agent 12), verification UI, Playwright E2E test suite, security audit & final docs update | All Vitest + Playwright E2E tests pass; Definition of Done met |
