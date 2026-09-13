/**
 * Duplicate Detection types for Phase 11.4 Editorial Intelligence.
 */

export type DuplicateConfidenceLevel = 'high' | 'medium' | 'low' | 'none';

export type DuplicateReviewDecision =
  | 'unreviewed'
  | 'not_duplicate'
  | 'possible_duplicate'
  | 'confirmed_duplicate';

export interface MatchingSignals {
  headline_sim: number;
  body_sim: number;
  phrases_sim: number;
  shared_key_terms: string[];
  candidate_title: string;
  candidate_slug?: string;
  candidate_status: string;
  candidate_published_at?: string | null;
}

export interface DuplicateDetectionResult {
  id: string;
  article_id: string;
  candidate_article_id: string;
  score: number;
  confidence_level: DuplicateConfidenceLevel;
  matching_signals: MatchingSignals;
  algorithm_version: string;
  created_at: string;
  updated_at: string;
  reviewed_at?: string | null;
  reviewed_by?: string | null;
  review_decision: DuplicateReviewDecision;
  review_notes?: string | null;
}

export interface DuplicateCandidate {
  id: string;
  title: string;
  content_plain: string;
  excerpt: string | null;
  category_id: string | null;
  status: string;
  published_at: string | null;
  created_at: string;
}

export interface DuplicateDetectionRunOptions {
  algorithmVersion?: string;
  candidateLimit?: number;
  recencyDays?: number;
}
