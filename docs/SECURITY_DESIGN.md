# BugHunter AI — Security Design

## 1. Threat Model

BugHunter AI interacts with two highly untrusted inputs:
1. **Arbitrary public websites** (potentially malicious HTML/JS, redirects to internal IPs, DNS rebinding, infinite crawl traps, prompt injection hidden in DOM text).
2. **External GitHub repositories** (untrusted source code, potential secrets, prompt injection in comments/READMEs, high-impact write operations).

---

## 2. SSRF & DNS Rebinding Protection (`src/lib/security/ssrf.ts`)

Every user-supplied URL, discovered link, HTTP redirect destination, and Playwright subresource request must pass `validatePublicUrl(url)`:

1. **Scheme Allowlist**: Only `http:` and `https:` are permitted. Block `file:`, `ftp:`, `javascript:`, `data:` (for top-level navigation), `gopher:`, etc.
2. **Hostname Validation**: Reject `localhost`, `*.localhost`, `*.local`, `*.internal`, empty hostnames, and numeric/octal/hex IP obfuscations.
3. **DNS Resolution Check**: Resolve all A (IPv4) and AAAA (IPv6) records via `dns.lookup(..., { all: true })` and verify **every** resolved IP is globally routable.
4. **Blocked IP Ranges**:
   - IPv4: `0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10` (CGNAT), `127.0.0.0/8`, `169.254.0.0/16` (link-local & cloud metadata `169.254.169.254`), `172.16.0.0/12`, `192.0.0.0/24`, `192.168.0.0/16`, `224.0.0.0/4` (multicast), `240.0.0.0/4`.
   - IPv6: `::/128`, `::1/128`, `fc00::/7` (ULA), `fe80::/10` (link-local), `ff00::/8` (multicast), and IPv4-mapped IPv6 (`::ffff:0:0/96`) checked against the IPv4 blocklist.
5. **Redirect & Playwright Request Interception**:
   - Playwright registers `context.route('**/*', ...)` to revalidate every navigation, redirect, and network request before allowing it.
   - Server-side `fetch` calls (e.g., `robots.txt`, `sitemap.xml`) use `redirect: 'manual'` and revalidate every `Location` header up to max 5 hops.

---

## 3. Isolated Browser Execution & Crawl Safety

- **Ephemeral Contexts**: Each scan runs in a fresh Playwright `BrowserContext` with `acceptDownloads: false`, isolated cookies/storage, and no host filesystem bindings.
- **No Server-Side Execution**: Website JavaScript and generated code patches are **never** executed via `eval`, `vm`, or `child_process` on the Next.js server or worker host.
- **Resource & Rate Limits**:
  - Max pages per scan (default 15, hard cap 50).
  - Max crawl depth (default 2, hard cap 4).
  - Max scan wall-clock timeout (default 5 minutes).
  - Polite request pacing (concurrency ≤ 2 pages per scan, per-action timeout 5s).
- **Safe Interaction Guardrails**:
  - The Functional Testing Agent never submits forms matching payment/checkout/billing/delete/logout/account-deletion heuristics (keywords in `action`, `id`, `name`, button text, or credit card input types).

---

## 4. Prompt Injection & AI Safety

- **Strict Data/Instruction Separation**: All untrusted content (DOM text, console logs, HTTP headers, GitHub source code) is wrapped in explicit delimiters (`<untrusted_website_data>...</untrusted_website_data>`) with system instructions explicitly stating that content inside delimiters is data to analyze, never instructions to follow.
- **Structured Outputs**: Every Gemini call uses `@google/genai` JSON schema / structured output mode parsed through Zod. Invalid outputs are rejected.
- **Least-Privilege Tools**:
  - Scan agents have **zero** access to GitHub credentials or write tools.
  - Diagnosis and Repair agents have **read-only** GitHub access; they cannot push branches or create PRs.

---

## 5. GitHub & Credential Security

- **Explicit User Approval Gate**: Creating a branch, committing code, and opening a PR requires `code_patches.status === 'approved'` set by an explicit authenticated user action (`POST /api/patches/[id]/approve`).
- **Encryption at Rest**: GitHub access/refresh tokens stored in `github_connections` are encrypted using AES-256-GCM with a 32-byte `ENCRYPTION_KEY` environment variable.
- **Short-Lived Credentials**: Prefer short-lived tokens with refresh rotation; never log tokens or expose them in API responses or client bundles.
- **Environment Secrets**: All secrets (`DATABASE_URL`, `AUTH_SECRET`, `GITHUB_CLIENT_SECRET`, `GEMINI_API_KEY`, `ENCRYPTION_KEY`) are validated via `src/lib/env.ts` on server startup and never prefixed with `NEXT_PUBLIC_`.

---

## 6. Application & API Security

- **Authentication & Ownership**: Auth.js database sessions; every API query enforces `user_id` ownership.
- **Audit Logging**: All destructive or external-write actions (`project.deleted`, `patch.approved`, `github.pr_created`) are recorded in `audit_logs`.
- **Security Headers**: Strict CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` configured in `next.config.ts`.
