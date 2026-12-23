import {
  pgTable,
  text,
  timestamp,
  uuid,
  integer,
  real,
  boolean,
  jsonb,
  primaryKey,
  index,
} from "drizzle-orm/pg-core";
import type { AdapterAccountType } from "next-auth/adapters";

// 1. users
export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: timestamp("email_verified", { withTimezone: true }),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// 2. accounts (Auth.js)
export const accounts = pgTable(
  "accounts",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccountType>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (account) => [
    primaryKey({ columns: [account.provider, account.providerAccountId] }),
    index("accounts_user_id_idx").on(account.userId),
  ]
);

// 3. sessions (Auth.js)
export const sessions = pgTable(
  "sessions",
  {
    sessionToken: text("session_token").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expires: timestamp("expires", { withTimezone: true }).notNull(),
  },
  (session) => [index("sessions_user_id_idx").on(session.userId)]
);

// Auth.js verification tokens
export const verificationTokens = pgTable(
  "verification_tokens",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { withTimezone: true }).notNull(),
  },
  (vt) => [primaryKey({ columns: [vt.identifier, vt.token] })]
);

// 12. github_connections (defined before projects/websites that may reference it)
export const githubConnections = pgTable(
  "github_connections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    githubUserId: text("github_user_id").notNull(),
    githubUsername: text("github_username").notNull(),
    accessTokenEncrypted: text("access_token_encrypted").notNull(),
    refreshTokenEncrypted: text("refresh_token_encrypted"),
    tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }),
    scopes: text("scopes").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("github_connections_user_id_idx").on(t.userId)]
);

// 4. projects
export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    githubConnectionId: uuid("github_connection_id").references(
      () => githubConnections.id,
      { onDelete: "set null" }
    ),
    githubRepoOwner: text("github_repo_owner"),
    githubRepoName: text("github_repo_name"),
    githubDefaultBranch: text("github_default_branch").default("main"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("projects_user_id_idx").on(t.userId)]
);

// 5. websites
export const websites = pgTable(
  "websites",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    url: text("url").notNull(),
    status: text("status").default("active").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("websites_user_id_idx").on(t.userId),
    index("websites_project_id_idx").on(t.projectId),
  ]
);

// 6. scans
export const scans = pgTable(
  "scans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => websites.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: text("status").default("queued").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    pagesScanned: integer("pages_scanned").default(0).notNull(),
    totalIssues: integer("total_issues").default(0).notNull(),
    healthScore: integer("health_score"),
    errorMessage: text("error_message"),
    configJson: jsonb("config_json"),
    summaryJson: jsonb("summary_json"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("scans_website_id_idx").on(t.websiteId),
    index("scans_user_id_idx").on(t.userId),
    index("scans_status_idx").on(t.status),
  ]
);

// 7. scan_pages
export const scanPages = pgTable(
  "scan_pages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    scanId: uuid("scan_id")
      .notNull()
      .references(() => scans.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    httpStatus: integer("http_status"),
    title: text("title"),
    depth: integer("depth").default(0).notNull(),
    loadTimeMs: integer("load_time_ms"),
    screenshotPath: text("screenshot_path"),
    metricsJson: jsonb("metrics_json"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("scan_pages_scan_id_idx").on(t.scanId)]
);

// 8. issues
export const issues = pgTable(
  "issues",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    scanId: uuid("scan_id")
      .notNull()
      .references(() => scans.id, { onDelete: "cascade" }),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => websites.id, { onDelete: "cascade" }),
    pageUrl: text("page_url").notNull(),
    category: text("category").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    severity: text("severity").notNull(),
    confidence: real("confidence").default(1.0).notNull(),
    reproducible: boolean("reproducible").default(true).notNull(),
    status: text("status").default("open").notNull(),
    fingerprint: text("fingerprint"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("issues_scan_id_idx").on(t.scanId),
    index("issues_website_id_idx").on(t.websiteId),
    index("issues_severity_idx").on(t.severity),
    index("issues_fingerprint_idx").on(t.fingerprint),
  ]
);

// 9. issue_evidence
export const issueEvidence = pgTable(
  "issue_evidence",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    issueId: uuid("issue_id")
      .notNull()
      .references(() => issues.id, { onDelete: "cascade" }),
    screenshotPath: text("screenshot_path"),
    consoleError: text("console_error"),
    networkDetails: jsonb("network_details"),
    selector: text("selector"),
    viewport: text("viewport"),
    additionalMetadata: jsonb("additional_metadata"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("issue_evidence_issue_id_idx").on(t.issueId)]
);

// 10. fix_suggestions
export const fixSuggestions = pgTable(
  "fix_suggestions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    issueId: uuid("issue_id")
      .notNull()
      .references(() => issues.id, { onDelete: "cascade" }),
    explanation: text("explanation").notNull(),
    proposedSolution: text("proposed_solution").notNull(),
    confidence: real("confidence").default(0.8).notNull(),
    status: text("status").default("proposed").notNull(),
    modelUsed: text("model_used"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("fix_suggestions_issue_id_idx").on(t.issueId)]
);

// 11. code_patches
export const codePatches = pgTable(
  "code_patches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    issueId: uuid("issue_id")
      .notNull()
      .references(() => issues.id, { onDelete: "cascade" }),
    fixSuggestionId: uuid("fix_suggestion_id").references(() => fixSuggestions.id, {
      onDelete: "set null",
    }),
    repository: text("repository").notNull(),
    filePath: text("file_path").notNull(),
    originalCode: text("original_code").notNull(),
    modifiedCode: text("modified_code").notNull(),
    diff: text("diff").notNull(),
    branchName: text("branch_name"),
    pullRequestUrl: text("pull_request_url"),
    status: text("status").default("pending_approval").notNull(),
    approvedBy: uuid("approved_by").references(() => users.id, {
      onDelete: "set null",
    }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("code_patches_issue_id_idx").on(t.issueId),
    index("code_patches_status_idx").on(t.status),
  ]
);

// 13. fix_verifications
export const fixVerifications = pgTable(
  "fix_verifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    codePatchId: uuid("code_patch_id")
      .notNull()
      .references(() => codePatches.id, { onDelete: "cascade" }),
    issueId: uuid("issue_id")
      .notNull()
      .references(() => issues.id, { onDelete: "cascade" }),
    targetUrl: text("target_url").notNull(),
    status: text("status").default("queued").notNull(),
    verifiedFixed: boolean("verified_fixed").default(false).notNull(),
    evidenceJson: jsonb("evidence_json"),
    screenshotPath: text("screenshot_path"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("fix_verifications_code_patch_id_idx").on(t.codePatchId),
    index("fix_verifications_issue_id_idx").on(t.issueId),
  ]
);

// 14. scan_schedules
export const scanSchedules = pgTable(
  "scan_schedules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => websites.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    cronExpression: text("cron_expression").notNull(),
    enabled: boolean("enabled").default(true).notNull(),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    nextRunAt: timestamp("next_run_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("scan_schedules_website_id_idx").on(t.websiteId),
    index("scan_schedules_user_id_idx").on(t.userId),
  ]
);

// 15. agent_execution_logs
export const agentExecutionLogs = pgTable(
  "agent_execution_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    traceId: uuid("trace_id").notNull(),
    scanId: uuid("scan_id").references(() => scans.id, { onDelete: "cascade" }),
    issueId: uuid("issue_id").references(() => issues.id, { onDelete: "cascade" }),
    agentName: text("agent_name").notNull(),
    status: text("status").notNull(),
    durationMs: integer("duration_ms"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    summaryJson: jsonb("summary_json"),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("agent_execution_logs_trace_id_idx").on(t.traceId),
    index("agent_execution_logs_scan_id_idx").on(t.scanId),
  ]
);

// 16. notifications
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    message: text("message").notNull(),
    read: boolean("read").default(false).notNull(),
    resourceUrl: text("resource_url"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("notifications_user_id_idx").on(t.userId)]
);
