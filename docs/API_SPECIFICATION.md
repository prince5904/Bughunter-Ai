# BugHunter AI — API Specification

## 1. Conventions

- **Base Path**: `/api`
- **Authentication**: All endpoints except `/api/health` and `/api/auth/*` require a valid Auth.js session. Unauthenticated requests return `401 Unauthorized`.
- **Authorization**: Every resource lookup scopes queries by `user_id = session.user.id`. Unauthorized access returns `404 Not Found` (or `403 Forbidden`) to prevent resource enumeration.
- **Validation**: All request bodies and query parameters are validated with Zod. Validation failures return `400 Bad Request` with structured field errors.
- **Response Envelope**:
  - Success: `{ "data": <payload> }` (with optional `"meta": { "page", "pageSize", "total" }`)
  - Error: `{ "error": { "code": "STRING_CODE", "message": "Human readable message", "details"?: [...] } }`

---

## 2. Endpoints by Domain

### 2.1 System & Auth
| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Liveness & DB connectivity check (returns `{ status: "ok", db: "connected" }`) |
| `GET/POST` | `/api/auth/[...nextauth]` | Auth.js GitHub OAuth sign-in, callback, sign-out, and session endpoints |

### 2.2 Projects
| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/projects` | List user's projects with latest scan score & issue count |
| `POST` | `/api/projects` | Create project (`name`, `baseUrl`, optional scan limits); runs SSRF validation on `baseUrl` |
| `GET` | `/api/projects/[id]` | Get project details, linked repo info, and recent scans |
| `PATCH` | `/api/projects/[id]` | Update project name, scan limits, or linked GitHub repo |
| `DELETE` | `/api/projects/[id]` | Delete project and cascade its scans/issues (logged in `audit_logs`) |

### 2.3 Scans
| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/scans` | List scans (filterable by `projectId`, `status`, paginated) |
| `POST` | `/api/scans` | Start a new scan (`projectId` or `targetUrl`, optional `maxPages`, `maxDepth`); validates SSRF and enqueues `scan_jobs` |
| `GET` | `/api/scans/[id]` | Get scan status, scores, pages scanned, and summary |
| `POST` | `/api/scans/[id]/cancel` | Cancel a `queued` or `running` scan and its pending job |
| `GET` | `/api/scans/[id]/events` | Server-Sent Events (SSE) stream of live scan progress, stage transitions, and completion |
| `GET` | `/api/scans/[id]/report` | Full structured scan report (category scores, executive summary, prioritized issues, page metrics) |

### 2.4 Issues & Diagnosis
| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/scans/[id]/issues` | List verified issues for a scan (filterable by `category`, `severity`, `status`) |
| `GET` | `/api/issues/[id]` | Get issue details, evidence, screenshot URL, diagnoses, and patches |
| `PATCH` | `/api/issues/[id]` | Update issue status (e.g. mark `false_positive`) |
| `POST` | `/api/issues/[id]/diagnose` | Enqueue a `repair` job (Agents 10 + 11) to diagnose root cause and generate a proposed code patch |

### 2.5 GitHub Integration
| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/github/repos` | List repositories accessible via the user's connected GitHub account |
| `GET` | `/api/github/repos/[owner]/[repo]/branches` | List branches for a selected repository |
| `PUT` | `/api/projects/[id]/github` | Link a GitHub repository and base branch to a project |
| `DELETE` | `/api/projects/[id]/github` | Unlink GitHub repository from a project |

### 2.6 Code Patches, Approval & Fix Verification
| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/issues/[id]/patches` | List generated patches for an issue |
| `GET` | `/api/patches/[id]` | Get patch unified diff, changed files, risk notes, and PR status |
| `POST` | `/api/patches/[id]/approve` | Explicitly approve a `pending_approval` patch (records `approved_by`, `approved_at`, `audit_logs`) |
| `POST` | `/api/patches/[id]/reject` | Reject a `pending_approval` patch |
| `POST` | `/api/patches/[id]/create-pr` | Create branch, commit patched files, and open GitHub PR. **Requires `status === 'approved'`** |
| `POST` | `/api/patches/[id]/verify` | Enqueue a `verify_fix` job (Agent 12) against a user-supplied preview or production URL (SSRF-validated) |
| `GET` | `/api/patches/[id]/verifications` | List verification runs and pass/fail evidence for a patch |

---

## 3. Rate Limiting & Quotas

- Scan creation (`POST /api/scans`): max 5 concurrent/queued scans per user; max 20 scans/hour.
- Diagnosis/repair (`POST /api/issues/[id]/diagnose`): max 10 requests/hour per user.
- PR creation (`POST /api/patches/[id]/create-pr`): idempotent per patch (`409 Conflict` if PR already exists).
