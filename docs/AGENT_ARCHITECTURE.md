# BugHunter AI — Multi-Agent Architecture

## 1. Orchestration Philosophy (LangGraph.js + Google Gemini)

BugHunter AI uses **LangGraph.js** for deterministic, stateful, traceable orchestration and the official **Google Gen AI SDK (`@google/genai`)** with **Zod-validated structured outputs** for all LLM reasoning.

### Core Agent Rules
1. **Single Responsibility**: Every agent has a clearly bounded role, typed input schema, typed output schema, and least-privilege toolset.
2. **Untrusted Data Isolation**: Scanned website DOMs, HTTP headers, console logs, and GitHub repository source files are treated strictly as untrusted data—wrapped in explicit XML/data delimiters and never executed on the application server.
3. **Execution Limits**: Every agent enforces strict timeouts, max page/element budgets, max token budgets, and max retry counts.
4. **Traceability**: Every agent invocation writes a row to `agent_runs` (`trace_id`, `agent_name`, `status`, `duration_ms`, `token_usage`, `error_message`).

---

## 2. Independent vs. Combined Workflows

Not all 13 agents should be separate microservices or independent LLM loops. Running 8 separate browser sessions for one URL would be slow, expensive, and flaky. Instead, we partition the 13 agents into **3 LangGraph workflows** based on execution lifecycle and human-in-the-loop gates:

### Workflow A: Scan & Report Graph (`scan-graph.ts`) — Combined Workflow
Runs automatically when a user starts a scan. Combines **Agents 1–9 and 13**:
- **Agent 1 (Website Explorer)** runs first to discover pages, capture DOM snapshots, screenshots, and interactive element inventories.
- **Agents 2–8 (Testing & Audit Suite)** fan out in parallel (with controlled concurrency) over the discovered pages, reusing the worker's isolated Playwright browser pool:
  - **Deterministic/Tool-First Nodes**: Performance (Lighthouse), Accessibility (axe-core), SEO (DOM/meta extractor), Technical Error Detection (Playwright console/network/pageerror listeners), Security Configuration (HTTP header/TLS/cookie analyzer). These use deterministic tools first and only invoke Gemini when needed for nuanced classification.
  - **Hybrid Browser + AI Nodes**: Functional Testing Agent and UI Testing Agent combine Playwright interactions/layout checks with Gemini structured reasoning to evaluate broken flows and visual/layout defects.
- **Agent 9 (Issue Verification)** fans in all raw findings from Agents 2–8, deduplicates them, filters false positives, and persists verified issues.
- **Agent 13 (Report Generation)** synthesizes verified issues into health scores, executive summary, and prioritized recommendations.

### Workflow B: Diagnosis & Repair Graph (`repair-graph.ts`) — Independent On-Demand Workflow
Runs **independently** when a user requests diagnosis/repair for a specific verified issue (and has linked a GitHub repository). Combines **Agents 10 and 11**:
- **Agent 10 (Root Cause Diagnosis)** correlates issue evidence with repository source files (read-only via GitHub API).
- **Agent 11 (Code Repair)** generates a minimal unified diff patch and validates patch structure.
- **Hard Human-in-the-Loop Gate**: The graph terminates in `pending_approval`. PR creation is a deterministic API action triggered only after explicit user approval.

### Workflow C: Fix Validation Graph (`verify-graph.ts`) — Independent On-Demand Workflow
Runs **independently** after a user deploys a PR/fix and clicks **Verify Fix**. Uses **Agent 12**:
- **Agent 12 (Fix Validation)** re-executes the exact reproduction check(s) for the target issue against the preview or production URL and updates the issue status to `fixed` only if verification succeeds.

---

## 3. Agent Dependency Graph

```mermaid
flowchart TD
    subgraph ScanWorkflow["Workflow A: Scan & Report Graph (scan-graph.ts)"]
        A1["1. Website Explorer Agent"]
        A2["2. Functional Testing Agent"]
        A3["3. UI Testing Agent"]
        A4["4. Performance Testing Agent"]
        A5["5. Accessibility Testing Agent"]
        A6["6. SEO Testing Agent"]
        A7["7. Technical Error Detection Agent"]
        A8["8. Security Configuration Agent"]
        A9["9. Issue Verification Agent"]
        A13["13. Report Generation Agent"]

        A1 --> A2
        A1 --> A3
        A1 --> A4
        A1 --> A5
        A1 --> A6
        A1 --> A7
        A1 --> A8

        A2 --> A9
        A3 --> A9
        A4 --> A9
        A5 --> A9
        A6 --> A9
        A7 --> A9
        A8 --> A9

        A9 --> A13
    end

    subgraph RepairWorkflow["Workflow B: Diagnosis & Repair Graph (repair-graph.ts)"]
        A10["10. Root Cause Diagnosis Agent"]
        A11["11. Code Repair Agent"]
        Gate["User Approval Gate & PR Creation"]

        A10 --> A11
        A11 --> Gate
    end

    subgraph VerifyWorkflow["Workflow C: Fix Validation Graph (verify-graph.ts)"]
        A12["12. Fix Validation Agent"]
    end

    A9 -. "User triggers diagnosis on verified issue" .-> A10
    Gate -. "User deploys fix & triggers verification" .-> A12
```

---

## 4. Detailed Specification of All 13 Agents

| # | Agent | Workflow | Mode | Primary Tools | Limits |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Website Explorer** | Scan | Deterministic + Playwright | Playwright, SSRF Validator, Storage | Default 15 pages (hard cap 50), depth 2 (hard cap 4), 60s timeout |
| 2 | **Functional Testing** | Scan | Hybrid (Playwright + Gemini) | Playwright (safe click/nav/form), Gemini | Max 15 interactions/page, blocks payment/destructive forms |
| 3 | **UI Testing** | Scan | Hybrid (Playwright + Gemini Vision) | Playwright (desktop + mobile viewports), Gemini | Max 5 key pages for vision, 30s/page |
| 4 | **Performance Testing** | Scan | Deterministic (Lighthouse) | Lighthouse CLI/API | Max 5 key pages, 45s/page |
| 5 | **Accessibility Testing** | Scan | Deterministic (axe-core) | `@axe-core/playwright` | All discovered pages, 15s/page |
| 6 | **SEO Testing** | Scan | Deterministic (DOM/HTTP) | Playwright DOM inspector, `robots.txt`/`sitemap.xml` fetch | All discovered pages, 15s/page |
| 7 | **Technical Error Detection** | Scan | Deterministic (Playwright) | Console, `pageerror`, network response listeners | Passive capture during crawl + check |
| 8 | **Security Configuration** | Scan | Deterministic (HTTP/TLS) | HTTP header/cookie/CSP/HSTS/mixed-content analyzer | All discovered pages, 10s/page |
| 9 | **Issue Verification** | Scan | Hybrid (Rules + Gemini) | Deduplicator, Fingerprinter, Gemini | 1 pass per scan, max 100 raw findings |
| 10 | **Root Cause Diagnosis** | Repair | AI + Read-Only GitHub | GitHub REST (tree/file read), Gemini | Max 10 files read, 100KB/file, 60s timeout |
| 11 | **Code Repair** | Repair | AI + Diff Validator | Gemini, Unified Diff Parser/Validator | Max 5 files modified, 60s timeout |
| 12 | **Fix Validation** | Verify | Deterministic + Playwright | Playwright, axe-core, Lighthouse (targeted) | Single issue repro, 60s timeout |
| 13 | **Report Generation** | Scan | Deterministic Scoring + Gemini | Score calculator, Gemini | 1 pass per scan, 30s timeout |

### Detailed Per-Agent Contracts

#### 1. Website Explorer Agent
- **Responsibility**: Crawl the authorized target origin safely, discover accessible pages, map interactive elements (links, buttons, forms), and capture baseline screenshots.
- **Inputs**: `targetUrl`, `maxPages`, `maxDepth`, `scanId`.
- **Outputs**: `discoveredPages[]` (`url`, `status`, `title`, `depth`, `screenshotUrl`, `interactiveElements[]`, `loadTimeMs`).
- **Error Handling**: Skips unreachable/blocked URLs with logged warnings; aborts only if the entry URL fails SSRF validation or is completely unreachable.

#### 2. Functional Testing Agent
- **Responsibility**: Test safe interactive flows (navigation links, broken internal links, non-destructive buttons, search/filter inputs, client-side routing). Never submits payment, checkout, delete, or account-mutating forms.
- **Inputs**: `discoveredPages[]`, `interactiveElements[]`.
- **Outputs**: `rawIssues[]` (`category: 'functional'`, reproduction steps, screenshot).
- **Error Handling**: Isolates each interaction in a try/catch with 5s action timeout.

#### 3. UI Testing Agent
- **Responsibility**: Detect visual/layout defects across desktop (1440×900) and mobile (390×844) viewports: horizontal overflow, overlapping elements, clipped text, broken images, and visual anomalies via Gemini multimodal analysis.
- **Inputs**: `discoveredPages[]`, viewport screenshots, computed layout metrics.
- **Outputs**: `rawIssues[]` (`category: 'ui'`, viewport, bounding boxes, screenshot).
- **Error Handling**: Falls back to deterministic CSS/overflow/broken-image checks if Gemini Vision times out.

#### 4. Performance Testing Agent
- **Responsibility**: Run Lighthouse audits to measure Core Web Vitals (LCP, CLS, INP/TBT, FCP, TTFB) and identify render-blocking resources or oversized assets.
- **Inputs**: Top `discoveredPages[]` (entry page + representative templates).
- **Outputs**: `performanceMetrics` per page + `rawIssues[]` (`category: 'performance'`).
- **Error Handling**: Retries once on Lighthouse protocol timeout; marks page audit partial on failure.

#### 5. Accessibility Testing Agent
- **Responsibility**: Run `axe-core` against discovered pages to detect WCAG 2.1 A/AA violations (contrast, missing alt text, ARIA misuse, form labels, heading hierarchy).
- **Inputs**: `discoveredPages[]`.
- **Outputs**: `rawIssues[]` (`category: 'accessibility'`, WCAG tags, CSS selectors, DOM snippets).
- **Error Handling**: Continues across remaining pages if one page fails axe injection.

#### 6. SEO Testing Agent
- **Responsibility**: Audit title tags, meta descriptions, canonical URLs, Open Graph tags, heading structure (`h1`), `robots.txt`, `sitemap.xml`, and structured data (JSON-LD).
- **Inputs**: `discoveredPages[]`, origin root.
- **Outputs**: `rawIssues[]` (`category: 'seo'`).
- **Error Handling**: Handles missing `robots.txt`/`sitemap.xml` as findings rather than crashes.

#### 7. Technical Error Detection Agent
- **Responsibility**: Capture uncaught JS exceptions (`pageerror`), `console.error` messages, failed network requests (`4xx`/`5xx`), CORS errors, and broken asset loads.
- **Inputs**: Captured Playwright event logs per page.
- **Outputs**: `rawIssues[]` (`category: 'technical'`, stack trace, failing URL, HTTP status).
- **Error Handling**: Truncates oversized stack traces/payloads to 4KB before storage.

#### 8. Security Configuration Agent
- **Responsibility**: Inspect passive HTTP security posture: HTTPS enforcement, HSTS, CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, cookie flags (`Secure`, `HttpOnly`, `SameSite`), and mixed content. (Passive checks only—no active exploitation.)
- **Inputs**: HTTP response headers, cookies, and resource URLs per page.
- **Outputs**: `rawIssues[]` (`category: 'security'`, header evidence, severity).
- **Error Handling**: Flags missing headers deterministically; never attempts intrusive probes.

#### 9. Issue Verification Agent
- **Responsibility**: Deduplicate identical issues across pages, compute stable `fingerprint` hashes, filter false positives/noise, assign final severity (`critical`, `high`, `medium`, `low`, `info`) and confidence scores.
- **Inputs**: Aggregated `rawIssues[]` from Agents 2–8.
- **Outputs**: `verifiedIssues[]` persisted to the `issues` table.
- **Error Handling**: If Gemini verification fails, falls back to deterministic deduplication and rule-based severity mapping.

#### 10. Root Cause Diagnosis Agent
- **Responsibility**: Analyze a verified issue alongside read-only GitHub repository files to pinpoint the likely root cause, affected file paths, and recommended fix strategy.
- **Inputs**: `issue` (with evidence), `project` repo metadata, read-only GitHub file search/fetch tool.
- **Outputs**: `IssueDiagnosis` (`rootCause`, `affectedFiles[]`, `recommendedFix`, `confidence`).
- **Error Handling**: Explicitly reports "insufficient repository context" if relevant files cannot be located rather than hallucinating file paths.

#### 11. Code Repair Agent
- **Responsibility**: Generate a minimal, clean unified diff patch addressing the diagnosed root cause, respecting repository conventions and safety constraints.
- **Inputs**: `IssueDiagnosis`, target file contents from GitHub.
- **Outputs**: `CodePatch` (`diffUnified`, `filesChanged[]`, `explanation`, `riskNotes`) stored as `pending_approval`.
- **Error Handling**: Validates that every hunk applies cleanly to the fetched base file contents; rejects and retries once if diff application fails.

#### 12. Fix Validation Agent
- **Responsibility**: Re-run targeted Playwright/axe-core/Lighthouse/header checks for a specific issue against a preview or production URL to confirm whether the issue is genuinely resolved.
- **Inputs**: `issue`, `codePatch`, `verificationTargetUrl`.
- **Outputs**: `VerificationRun` (`verifiedFixed: boolean`, before/after evidence, screenshot).
- **Error Handling**: Never marks an issue `fixed` if the check errors out or is inconclusive; sets status to `inconclusive` or `failed`.

#### 13. Report Generation Agent
- **Responsibility**: Compute deterministic category scores (0–100) and overall Website Health Score, then generate an executive summary and prioritized remediation roadmap.
- **Inputs**: `scan`, `discoveredPages[]`, `verifiedIssues[]`, `performanceMetrics`.
- **Outputs**: `ScanReport` (`overallScore`, `categoryScores`, `executiveSummary`, `topPriorities[]`).
- **Error Handling**: Category scores are always computed deterministically; if Gemini summary fails, a structured fallback summary is generated.
