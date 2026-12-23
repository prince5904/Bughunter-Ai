export interface HealthScoreResult {
  score: number;
  methodology: string;
  disclaimer: string;
  bySeverity: Record<string, number>;
  byCategory: Record<string, number>;
}

const SEVERITY_PENALTY: Record<string, number> = {
  critical: 20,
  high: 10,
  medium: 5,
  low: 2,
  info: 0,
};

export const HEALTH_SCORE_METHODOLOGY =
  "Starts at 100 and subtracts weighted penalties per open/unfixed verified issue: Critical (-20), High (-10), Medium (-5), Low (-2), Info (0), clamped to [0, 100].";

export const HEALTH_SCORE_DISCLAIMER =
  "This health score reflects only the automated checks executed during this scan and does not imply that the website is fully secure or error-free.";

export function calculateHealthScore(
  issues: Array<{ severity: string; category: string; status: string }>
): HealthScoreResult {
  const bySeverity: Record<string, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    info: 0,
  };
  const byCategory: Record<string, number> = {
    functional: 0,
    ui: 0,
    performance: 0,
    accessibility: 0,
    seo: 0,
    technical: 0,
    security: 0,
  };

  let penalty = 0;
  for (const issue of issues) {
    bySeverity[issue.severity] = (bySeverity[issue.severity] ?? 0) + 1;
    byCategory[issue.category] = (byCategory[issue.category] ?? 0) + 1;

    if (issue.status !== "fixed" && issue.status !== "ignored") {
      penalty += SEVERITY_PENALTY[issue.severity] ?? 0;
    }
  }

  return {
    score: Math.max(0, Math.min(100, 100 - penalty)),
    methodology: HEALTH_SCORE_METHODOLOGY,
    disclaimer: HEALTH_SCORE_DISCLAIMER,
    bySeverity,
    byCategory,
  };
}
