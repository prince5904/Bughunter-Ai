import { z } from "zod";

export const scanCategorySchema = z.enum([
  "functional",
  "ui",
  "performance",
  "accessibility",
  "seo",
  "technical",
  "security",
]);

export const issueSeveritySchema = z.enum([
  "critical",
  "high",
  "medium",
  "low",
  "info",
]);

export const scanStatusSchema = z.enum([
  "queued",
  "running",
  "completed",
  "failed",
  "cancelled",
]);

export const issueStatusSchema = z.enum([
  "detected",
  "investigating",
  "fix_available",
  "awaiting_approval",
  "fixing",
  "fixed",
  "verification_failed",
  "reopened",
  "ignored",
]);

export type ScanCategory = z.infer<typeof scanCategorySchema>;
export type IssueSeverity = z.infer<typeof issueSeveritySchema>;
export type ScanStatus = z.infer<typeof scanStatusSchema>;
export type IssueStatus = z.infer<typeof issueStatusSchema>;
