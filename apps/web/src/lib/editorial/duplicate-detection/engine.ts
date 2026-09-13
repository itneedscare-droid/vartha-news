/**
 * Duplicate Detection Engine for Phase 11.4 Editorial Intelligence.
 *
 * Orchestrates candidate evaluation, deterministic scoring, confidence level
 * assignment, and generation of public-safe structured matching signals.
 */

import {
  DuplicateCandidate,
  DuplicateConfidenceLevel,
  MatchingSignals,
} from '@vartha/shared';
import { scoreDuplicateMatch } from './scorer';

export interface EvaluatedDuplicateMatch {
  candidate_article_id: string;
  score: number;
  confidence_level: DuplicateConfidenceLevel;
  matching_signals: MatchingSignals;
}

export interface DuplicateDetectionEvaluationResult {
  target_article_id?: string;
  candidates_evaluated: number;
  matches: EvaluatedDuplicateMatch[];
}

/**
 * Compares a target article against candidate articles and returns matches
 * scoring at or above the minimum threshold (score >= 0.25).
 *
 * Stored matching signals contain ONLY structured metrics and public candidate metadata;
 * raw candidate bodies are NEVER persisted in matching signals.
 */
export function evaluateDuplicateCandidates(
  target: {
    id?: string;
    title: string;
    content_plain?: string | null;
    excerpt?: string | null;
  },
  candidates: DuplicateCandidate[]
): DuplicateDetectionEvaluationResult {
  const targetHeadline = target.title || '';
  const targetBody = target.content_plain || target.excerpt || '';

  const matches: EvaluatedDuplicateMatch[] = [];

  for (const candidate of candidates) {
    // Avoid self-comparison
    if (target.id && candidate.id === target.id) {
      continue;
    }

    const candidateHeadline = candidate.title || '';
    const candidateBody = candidate.content_plain || candidate.excerpt || '';

    const breakdown = scoreDuplicateMatch(
      targetHeadline,
      targetBody,
      candidateHeadline,
      candidateBody
    );

    // Only record results with meaningful similarity (score >= 0.25)
    if (breakdown.confidenceLevel !== 'none') {
      const signals: MatchingSignals = {
        headline_sim: breakdown.headlineSim,
        body_sim: breakdown.bodySim,
        phrases_sim: breakdown.phrasesSim,
        shared_key_terms: breakdown.sharedKeyTerms,
        candidate_title: candidate.title,
        candidate_status: candidate.status,
        candidate_published_at: candidate.published_at,
      };

      matches.push({
        candidate_article_id: candidate.id,
        score: breakdown.score,
        confidence_level: breakdown.confidenceLevel,
        matching_signals: signals,
      });
    }
  }

  // Sort matches by score descending
  matches.sort((a, b) => b.score - a.score);

  return {
    target_article_id: target.id,
    candidates_evaluated: candidates.length,
    matches,
  };
}
