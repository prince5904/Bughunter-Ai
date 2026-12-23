# BugHunter AI — Production Deployment Guide

## 1. Architecture Topology

- **Web Application & API**: Vercel (Next.js 15 App Router, `vercel.json`)
- **Database**: Neon PostgreSQL (Drizzle ORM migrations in `drizzle/`)
- **Persistent Workers**: Render (Docker workers via `render.yaml` + `Dockerfile.worker`)
  - `bughunter-scanner-worker` (`npm run worker:scanner`)
  - `bughunter-verification-worker` (`npm run worker:verification`)

---

## 2. Production Environment Variables

Configure all secrets in Vercel Project Settings and Render Worker Environment Groups (never commit `.env.local` or expose secrets with `NEXT_PUBLIC_`):

| Variable | Required In | Description |
| :--- | :--- | :--- |
| `NODE_ENV` | Web + Workers | `production` |
| `NEXT_PUBLIC_APP_URL` | Web | Public HTTPS URL of your Vercel deployment |
| `DATABASE_URL` | Web + Workers | Neon PostgreSQL pooled connection string (`?sslmode=require`) |
| `AUTH_SECRET` | Web | Random 32+ byte secret (`openssl rand -base64 32`) |
| `AUTH_GITHUB_ID` | Web | GitHub OAuth App Client ID |
| `AUTH_GITHUB_SECRET` | Web | GitHub OAuth App Client Secret |
| `ENCRYPTION_KEY` | Web + Workers | 64-character hex string (32 bytes) for AES-256-GCM token encryption |
| `GEMINI_API_KEY` | Web + Scanner Worker | Google Gemini API key |
| `GEMINI_MODEL` | Web + Scanner Worker | Default model ID (e.g., `gemini-2.5-flash`) |
| `SCAN_MAX_PAGES` | Scanner Worker | Default max pages per scan (default `25`, hard cap `50`) |
| `SCAN_MAX_DEPTH` | Scanner Worker | Default crawl depth (default `3`, hard cap `4`) |
| `WORKER_POLL_INTERVAL_MS` | Workers | Job poll interval in ms (default `2000`) |

---

## 3. Database Migrations (Neon)

Run migrations before deploying new application code:
```bash
DATABASE_URL="postgresql://..." npm run db:migrate
```
Never run `src/lib/db/seed.ts` in production (it is hard-blocked when `NODE_ENV === "production"`).

---

## 4. Health Checks & Monitoring

- **Web/DB Health Check**: `GET /api/health` returns `200 OK` when healthy and `503 Service Unavailable` on database connectivity failure.
- **Structured Logging**: Pino JSON logs with automatic redaction of `authorization`, `cookie`, `accessToken`, `refreshToken`, `apiKey`, `password`, and `secret`.
- **Worker Monitoring**: Both workers handle `SIGINT`/`SIGTERM` gracefully and log every scan/verification lifecycle transition.
