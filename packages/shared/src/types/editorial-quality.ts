/**
 * Shared types for Phase 11.5: Article Quality & Review Warnings.
 * Purely assistive editorial intelligence definitions.
 */

export type QualitySeverity = 'info' | 'warning' | 'high';

export type QualityCategory = 'headline' | 'body' | 'structure' | 'language' | 'formatting';

export type QualityRating = 'excellent' | 'good' | 'needs_review' | 'poor';

export interface QualityCheckResult {
  checkId: string;
  severity: QualitySeverity;
  category: QualityCategory;
  message: string;
  messageEn: string;
  field: 'title' | 'content' | 'excerpt' | 'category_id' | 'slug' | 'general';
  evidence?: string;
  scoreImpact: number;
}

export interface ArticleQualityReport {
  score: number;
  rating: QualityRating;
  ratingLabelKn: string;
  ratingLabelEn: string;
  severityCounts: {
    info: number;
    warning: number;
    high: number;
  };
  warnings: QualityCheckResult[];
  timestamp: string;
  algorithmVersion: string;
}

export interface ArticleDraftInput {
  id?: string;
  title?: string | null;
  content_plain?: string | null;
  excerpt?: string | null;
  category_id?: string | null;
  slug?: string | null;
  locale?: string | null;
  source?: string | null;
}
