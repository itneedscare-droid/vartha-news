import type { ArticleDraftInput, ArticleQualityReport, QualitySeverity } from '@vartha/shared';
import { runQualityChecks } from './checks';
import { calculateQualityScore } from './scorer';

const ALGORITHM_VERSION = 'v1_deterministic';

const SEVERITY_ORDER: Record<QualitySeverity, number> = {
  high: 1,
  warning: 2,
  info: 3,
};

/**
 * Main deterministic engine function to evaluate article quality.
 * Accepts article draft input and returns a structured ArticleQualityReport.
 *
 * Guarantees:
 * - 100% deterministic and offline
 * - Zero external AI API calls
 * - Zero raw article text persistence in report
 * - Explanatory warnings ordered by severity
 */
export function evaluateArticleQuality(draft: ArticleDraftInput): ArticleQualityReport {
  // 1. Run all deterministic checks
  const rawWarnings = runQualityChecks(draft);

  // 2. Sort warnings by severity (high -> warning -> info)
  const sortedWarnings = [...rawWarnings].sort((a, b) => {
    return (SEVERITY_ORDER[a.severity] || 99) - (SEVERITY_ORDER[b.severity] || 99);
  });

  // 3. Count severities
  const severityCounts = {
    info: 0,
    warning: 0,
    high: 0,
  };
  for (const w of sortedWarnings) {
    if (w.severity in severityCounts) {
      severityCounts[w.severity]++;
    }
  }

  // 4. Compute deterministic score and rating
  const scoreSummary = calculateQualityScore(sortedWarnings);

  return {
    score: scoreSummary.score,
    rating: scoreSummary.rating,
    ratingLabelKn: scoreSummary.ratingLabelKn,
    ratingLabelEn: scoreSummary.ratingLabelEn,
    severityCounts,
    warnings: sortedWarnings,
    timestamp: new Date().toISOString(),
    algorithmVersion: ALGORITHM_VERSION,
  };
}
