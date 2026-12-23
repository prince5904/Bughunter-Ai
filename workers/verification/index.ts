import { loadLocalEnv } from "@/lib/validation/load-env";
loadLocalEnv();

import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { fixVerifications, issues } from "@/lib/db/schema";
import { runLiveFixVerification } from "@/agents/verification/verify-fix";
import { createLogger } from "@/lib/logger";
import { getEnv } from "@/lib/validation/env";

const log = createLogger("worker:verification");
let shuttingDown = false;

async function processNextVerification(): Promise<boolean> {
  const db = getDb();
  const [job] = await db
    .select()
    .from(fixVerifications)
    .where(eq(fixVerifications.status, "queued"))
    .orderBy(asc(fixVerifications.createdAt))
    .limit(1);

  if (!job) return false;

  await db
    .update(fixVerifications)
    .set({ status: "running", startedAt: new Date() })
    .where(eq(fixVerifications.id, job.id));

  const [issue] = await db
    .select()
    .from(issues)
    .where(eq(issues.id, job.issueId))
    .limit(1);

  if (!issue) {
    await db
      .update(fixVerifications)
      .set({ status: "verification_unavailable", completedAt: new Date() })
      .where(eq(fixVerifications.id, job.id));
    return true;
  }

  const result = await runLiveFixVerification({
    verificationId: job.id,
    targetUrl: job.targetUrl,
    originalFingerprint: issue.fingerprint,
    originalCategory: issue.category,
    originalTitle: issue.title,
  });

  await db
    .update(fixVerifications)
    .set({
      status: result.outcome,
      verifiedFixed: result.verifiedFixed,
      screenshotPath: result.screenshotPath,
      evidenceJson: {
        summary: result.summary,
        regressionTitles: result.regressionTitles,
        remainingTitles: result.remainingTitles,
      },
      completedAt: new Date(),
    })
    .where(eq(fixVerifications.id, job.id));

  // Only mark issue "fixed" when outcome === "verified_fixed"
  const nextIssueStatus =
    result.outcome === "verified_fixed"
      ? "fixed"
      : result.outcome === "still_failing" || result.outcome === "regression_detected"
      ? "verification_failed"
      : issue.status;

  await db
    .update(issues)
    .set({ status: nextIssueStatus, updatedAt: new Date() })
    .where(eq(issues.id, issue.id));

  log.info(
    { verificationId: job.id, outcome: result.outcome, verifiedFixed: result.verifiedFixed },
    "Fix verification completed"
  );
  return true;
}

async function main() {
  const env = getEnv();
  log.info({ pollIntervalMs: env.WORKER_POLL_INTERVAL_MS }, "Verification worker started");

  process.on("SIGINT", () => {
    shuttingDown = true;
  });
  process.on("SIGTERM", () => {
    shuttingDown = true;
  });

  while (!shuttingDown) {
    try {
      const processed = await processNextVerification();
      if (!processed) {
        await new Promise((r) => setTimeout(r, env.WORKER_POLL_INTERVAL_MS));
      }
    } catch (err) {
      log.error({ err }, "Verification worker poll error");
      await new Promise((r) => setTimeout(r, env.WORKER_POLL_INTERVAL_MS));
    }
  }
}

main().catch((err) => {
  log.fatal({ err }, "Verification worker crashed");
  process.exit(1);
});
