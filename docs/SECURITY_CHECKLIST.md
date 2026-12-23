# BugHunter AI — Security Audit Checklist

| Domain | Control Implemented | Status |
| :--- | :--- | :--- |
| **Authentication** | Auth.js v5 GitHub OAuth + database sessions (`src/lib/auth/config.ts`) | Verified |
| **Authorization / Ownership** | `requireAuth()`, `requirePageAuth()`, and DB ownership guards (`src/lib/db/ownership.ts`) | Verified |
| **SSRF & DNS Rebinding** | `validatePublicUrl()` blocks private/loopback/link-local/cloud metadata IPs (IPv4 & IPv6 + IPv4-mapped IPv6) on initial submission AND every Playwright navigation/redirect via `context.route("**/*", ...)` | Verified |
| **SQL Injection** | Drizzle ORM parameterized queries throughout; zero raw string SQL interpolation | Verified |
| **XSS & Headers** | React automatic escaping + `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy` in `next.config.ts` | Verified |
| **CSRF** | Auth.js built-in CSRF + `HttpOnly`, `SameSite=Lax` `gh_oauth_state` cookie validation on GitHub OAuth callback | Verified |
| **Secret Handling** | Zod env validation (`src/lib/validation/env.ts`), Pino log redaction (`src/lib/logger.ts`), zero secrets in client bundles | Verified |
| **GitHub Token Security** | AES-256-GCM encryption at rest (`src/lib/security/crypto.ts`), tokens never returned to browser | Verified |
| **Repository Path Restrictions** | `isPermittedSourcePath()` & `validatePatchSafety()` block `.env*`, `.pem`, `.key`, `.git/`, `..`, absolute paths, and unsafe `eval`/`child_process` patterns | Verified |
| **Default Branch Protection** | `assertNotDefaultBranch()` + mandatory `patch.status === "approved"` gate; never auto-merges | Verified |
| **Browser Sandbox Isolation** | Ephemeral Playwright `BrowserContext` per scan (`acceptDownloads: false`), no server-side execution of scanned JS or generated patches | Verified |
| **Prompt Injection Defense** | `<untrusted_data>` XML delimiting + hardened system instructions in `src/lib/gemini/structured.ts` + Zod output validation | Verified |
| **Rate Limiting & Abuse** | Sliding-window `assertRateLimit()` (`src/lib/security/rate-limit.ts`) on scan and website creation | Verified |
