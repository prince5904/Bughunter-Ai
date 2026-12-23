# BugHunter AI — Database Schema (Neon PostgreSQL + Drizzle ORM)

## 1. Entity Relationship Diagram

```mermaid
erDiagram
    users ||--o{ accounts : has
    users ||--o{ sessions : has
    users ||--o{ projects : owns
    users ||--o{ github_connections : connects
    users ||--o{ audit_logs : performs

    projects ||--o{ scans : runs
    projects }o--o| github_connections : uses

    scans ||--o{ scan_jobs : schedules
    scans ||--o{ scan_pages : discovers
    scans ||--o{ issues : detects
    scans ||--o{ agent_runs : traces

    scan_pages ||--o{ issues : contains

    issues ||--o{ issue_diagnoses : diagnosed_by
    issues ||--o{ code_patches : repaired_by
    issue_diagnoses ||--o{ code_patches : informs
    code_patches ||--o{ verification_runs : verified_by
```

---

## 2. Core Tables & Columns

All primary keys use `uuid` (`defaultRandom()`) except Auth.js standard composite keys where required. Timestamps use `timestamp(..., { withTimezone: true })`.

### 2.1 Auth.js Tables
- **`users`**: `id (uuid PK)`, `name (text)`, `email (text unique)`, `email_verified (timestamptz)`, `image (text)`, `created_at`, `updated_at`
- **`accounts`**: `user_id (uuid FK -> users.id cascade)`, `type`, `provider`, `provider_account_id`, `refresh_token`, `access_token`, `expires_at`, `token_type`, `scope`, `id_token`, `session_state` (composite PK on `provider, provider_account_id`)
- **`sessions`**: `session_token (text PK)`, `user_id (uuid FK -> users.id cascade)`, `expires (timestamptz)`
- **`verification_tokens`**: `identifier (text)`, `token (text)`, `expires (timestamptz)` (composite PK)

### 2.2 `github_connections`
Stores encrypted GitHub OAuth / App credentials separately from Auth.js login sessions for least-privilege repository operations.
- `id (uuid PK)`
- `user_id (uuid FK -> users.id cascade, indexed)`
- `github_user_id (text not null)`
- `github_username (text not null)`
- `access_token_encrypted (text not null)` — AES-256-GCM ciphertext (`iv:tag:ciphertext`)
- `refresh_token_encrypted (text)`
- `token_expires_at (timestamptz)`
- `scopes (text not null)`
- `created_at`, `updated_at`

### 2.3 `projects`
Represents a monitored website and its optional linked GitHub repository.
- `id (uuid PK)`
- `user_id (uuid FK -> users.id cascade, indexed)`
- `name (text not null)`
- `base_url (text not null)` — normalized public origin (`https://example.com`)
- `github_connection_id (uuid FK -> github_connections.id set null)`
- `github_repo_owner (text)`
- `github_repo_name (text)`
- `github_default_branch (text default 'main')`
- `default_max_pages (integer not null default 15)`
- `default_max_depth (integer not null default 2)`
- `created_at`, `updated_at`

### 2.4 `scans`
Tracks each website scan execution and its summary report.
- `id (uuid PK)`
- `project_id (uuid FK -> projects.id cascade, indexed)`
- `user_id (uuid FK -> users.id cascade, indexed)`
- `target_url (text not null)`
- `status (text not null)` — enum: `'queued' | 'running' | 'completed' | 'failed' | 'cancelled'`
- `progress_pct (integer not null default 0)`
- `current_stage (text)` — e.g., `'exploring'`, `'auditing'`, `'verifying'`, `'reporting'`
- `config_json (jsonb not null)` — `{ maxPages, maxDepth, timeoutMs }`
- `overall_score (integer)` — 0–100
- `category_scores_json (jsonb)` — `{ functional, ui, performance, accessibility, seo, technical, security }`
- `report_summary_json (jsonb)` — executive summary & prioritized action plan
- `pages_scanned (integer not null default 0)`
- `issues_count (integer not null default 0)`
- `error_message (text)`
- `started_at (timestamptz)`, `completed_at (timestamptz)`, `created_at`, `updated_at`

### 2.5 `scan_jobs` (PostgreSQL Job Queue)
Transactional queue consumed by the persistent Node.js worker using `SELECT ... FOR UPDATE SKIP LOCKED`.
- `id (uuid PK)`
- `job_type (text not null)` — enum: `'scan' | 'repair' | 'verify_fix'`
- `status (text not null default 'queued')` — enum: `'queued' | 'running' | 'completed' | 'failed' | 'cancelled'`
- `scan_id (uuid FK -> scans.id cascade)`
- `issue_id (uuid FK -> issues.id cascade)`
- `patch_id (uuid FK -> code_patches.id cascade)`
- `payload_json (jsonb not null)`
- `locked_by (text)` — worker instance ID
- `locked_at (timestamptz)`
- `heartbeat_at (timestamptz)`
- `attempts (integer not null default 0)`
- `max_attempts (integer not null default 3)`
- `last_error (text)`
- `run_after (timestamptz not null default now())`
- `created_at`, `updated_at`
- **Index**: `(status, run_after)` for fast worker polling.

### 2.6 `scan_pages`
- `id (uuid PK)`
- `scan_id (uuid FK -> scans.id cascade, indexed)`
- `url (text not null)`
- `http_status (integer)`
- `title (text)`
- `depth (integer not null default 0)`
- `load_time_ms (integer)`
- `screenshot_url (text)`
- `metrics_json (jsonb)` — Core Web Vitals, console/network counts
- `created_at`

### 2.7 `issues`
- `id (uuid PK)`
- `scan_id (uuid FK -> scans.id cascade, indexed)`
- `project_id (uuid FK -> projects.id cascade, indexed)`
- `page_id (uuid FK -> scan_pages.id set null)`
- `fingerprint (text not null, indexed)` — SHA-256 of normalized `(category, ruleId, pagePath, selector)` for cross-scan tracking
- `category (text not null)` — `'functional' | 'ui' | 'performance' | 'accessibility' | 'seo' | 'technical' | 'security'`
- `severity (text not null)` — `'critical' | 'high' | 'medium' | 'low' | 'info'`
- `status (text not null default 'open')` — `'open' | 'verified' | 'false_positive' | 'in_progress' | 'fixed' | 'regressed'`
- `title (text not null)`
- `description (text not null)`
- `confidence (real not null default 1.0)`
- `selector (text)`
- `evidence_json (jsonb not null)` — repro steps, console/network logs, axe/Lighthouse rule data, header values
- `screenshot_url (text)`
- `created_at`, `updated_at`

### 2.8 `issue_diagnoses`
- `id (uuid PK)`
- `issue_id (uuid FK -> issues.id cascade, indexed)`
- `root_cause (text not null)`
- `recommended_fix (text not null)`
- `affected_files_json (jsonb not null)` — array of `{ path, reason }`
- `confidence (real not null)`
- `model_used (text not null)`
- `prompt_version (text not null)`
- `structured_output_json (jsonb not null)`
- `created_at`

### 2.9 `code_patches`
- `id (uuid PK)`
- `issue_id (uuid FK -> issues.id cascade, indexed)`
- `diagnosis_id (uuid FK -> issue_diagnoses.id set null)`
- `repo_owner (text not null)`
- `repo_name (text not null)`
- `base_branch (text not null)`
- `target_branch (text)`
- `diff_unified (text not null)`
- `files_changed_json (jsonb not null)` — array of `{ path, action, additions, deletions }`
- `explanation (text not null)`
- `risk_notes (text)`
- `status (text not null default 'pending_approval')` — `'pending_approval' | 'approved' | 'rejected' | 'pr_created' | 'failed'`
- `approved_by (uuid FK -> users.id set null)`
- `approved_at (timestamptz)`
- `pr_number (integer)`
- `pr_url (text)`
- `error_message (text)`
- `created_at`, `updated_at`

### 2.10 `verification_runs`
- `id (uuid PK)`
- `patch_id (uuid FK -> code_patches.id cascade, indexed)`
- `issue_id (uuid FK -> issues.id cascade, indexed)`
- `target_url (text not null)`
- `status (text not null)` — `'queued' | 'running' | 'passed' | 'failed' | 'inconclusive'`
- `verified_fixed (boolean not null default false)`
- `evidence_json (jsonb)`
- `screenshot_url (text)`
- `started_at`, `completed_at`, `created_at`

### 2.11 `agent_runs`
Observability and traceability for every LangGraph node execution.
- `id (uuid PK)`
- `trace_id (uuid not null, indexed)`
- `scan_id (uuid FK -> scans.id cascade)`
- `issue_id (uuid FK -> issues.id cascade)`
- `agent_name (text not null)`
- `status (text not null)` — `'running' | 'completed' | 'failed' | 'skipped'`
- `duration_ms (integer)`
- `input_tokens (integer)`
- `output_tokens (integer)`
- `summary_json (jsonb)`
- `error_message (text)`
- `created_at`

### 2.12 `audit_logs`
Immutable security audit log for sensitive operations (GitHub linking, patch approval, PR creation, scan cancellation).
- `id (uuid PK)`
- `user_id (uuid FK -> users.id set null, indexed)`
- `action (text not null)` — e.g., `'patch.approved'`, `'github.pr_created'`, `'project.deleted'`
- `resource_type (text not null)`
- `resource_id (text not null)`
- `metadata_json (jsonb)`
- `created_at`

---

## 3. Migration Strategy

- All schema changes are authored in `src/db/schema.ts`.
- Migrations are generated with `npx drizzle-kit generate` into `drizzle/` and committed to version control.
- Migrations are applied via `npx drizzle-kit migrate` in CI/CD and local setup—never `db:push` in production.
