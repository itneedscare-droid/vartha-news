import type { QualityCheckResult, QualityRating } from '@vartha/shared';

export interface ScoreSummary {
  score: number;
  rating: QualityRating;
  ratingLabelKn: string;
  ratingLabelEn: string;
  deductions: number;
}

/**
 * Deterministically computes an article quality score from triggered warnings.
 *
 * Scoring Formula:
 * - Starts at 100 points
 * - Subtracts scoreImpact for each warning
 * - Result is clamped to [0, 100]
 * - Rating bands:
 *   - 90 - 100: excellent (ಅತ್ಯುತ್ತಮ)
 *   - 75 - 89:  good (ಉತ್ತಮ)
 *   - 50 - 74:  needs_review (ಪರಿಶೀಲನೆ ಅಗತ್ಯ)
 *   - 0  - 49:  poor (ಕಳಪೆ)
 *
 * Note: Assistive only. A score never overrides editorial judgment or blocks publication.
 */
export function calculateQualityScore(warnings: QualityCheckResult[]): ScoreSummary {
  const totalDeductions = warnings.reduce((sum, w) => sum + (w.scoreImpact || 0), 0);
  const rawScore = Math.max(0, Math.min(100, 100 - totalDeductions));

  let rating: QualityRating = 'excellent';
  let ratingLabelKn = 'ಅತ್ಯುತ್ತಮ';
  let ratingLabelEn = 'Excellent';

  if (rawScore >= 90) {
    rating = 'excellent';
    ratingLabelKn = 'ಅತ್ಯುತ್ತಮ';
    ratingLabelEn = 'Excellent';
  } else if (rawScore >= 75) {
    rating = 'good';
    ratingLabelKn = 'ಉತ್ತಮ';
    ratingLabelEn = 'Good';
  } else if (rawScore >= 50) {
    rating = 'needs_review';
    ratingLabelKn = 'ಪರಿಶೀಲನೆ ಅಗತ್ಯ';
    ratingLabelEn = 'Needs Review';
  } else {
    rating = 'poor';
    ratingLabelKn = 'ಕಳಪೆ';
    ratingLabelEn = 'Poor';
  }

  return {
    score: rawScore,
    rating,
    ratingLabelKn,
    ratingLabelEn,
    deductions: totalDeductions,
  };
}
