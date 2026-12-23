# BugHunter AI

Autonomous website testing, issue detection, Gemini-powered root-cause diagnosis, and human-approved GitHub code repair.

## Architecture

BugHunter AI is built as a **modular monolith** (Next.js App Router + Neon PostgreSQL + Drizzle ORM) paired with **persistent Node.js workers** (Playwright, Lighthouse, axe-core, LangGraph.js, Google Gemini SDK).

See the full design documentation in `docs/`:
- [Project Architecture](docs/PROJECT_ARCHITECTURE.md)
- [Multi-Agent Architecture](docs/AGENT_ARCHITECTURE.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [API Specification](docs/API_SPECIFICATION.md)
- [Security Design](docs/SECURITY_DESIGN.md)
- [Implementation Roadmap](docs/IMPLEMENTATION_ROADMAP.md)
- [Development Status](docs/DEVELOPMENT_STATUS.md)

## Getting Started

1. Copy `.env.example` to `.env.local` and configure your environment variables:
   ```bash
   cp .env.example .env.local
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run database migrations (once `DATABASE_URL` is configured):
   ```bash
   npm run db:migrate
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```
5. Verify health endpoint:
   `GET http://localhost:3000/api/health`

## Scripts

- `npm run dev` — Start Next.js development server
- `npm run build` — Production build
- `npm run typecheck` — TypeScript type checking
- `npm run test` — Run Vitest unit & integration tests
- `npm run test:e2e` — Run Playwright end-to-end tests
- `npm run db:generate` — Generate Drizzle SQL migrations
- `npm run db:migrate` — Apply Drizzle SQL migrations
- `npm run worker:scanner` — Start persistent scanner worker
- `npm run worker:verification` — Start persistent fix-verification worker
