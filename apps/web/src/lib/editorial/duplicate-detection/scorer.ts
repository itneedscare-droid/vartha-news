/**
 * Deterministic Duplicate Scorer for Phase 11.4 Editorial Intelligence.
 *
 * Implements:
 * - Word token Jaccard similarity
 * - Character 3-gram Dice/Sørensen similarity
 * - Blended linguistic text similarity
 * - Composite weighted scoring (45% headline + 40% body + 15% key phrases)
 * - Mandatory headline-only safeguard (caps score <= 0.40 if body sim < 0.10)
 * - Deterministic confidence classification (HIGH, MEDIUM, LOW, NONE)
 */

import { DuplicateConfidenceLevel } from '@vartha/shared';
import {
  tokenizeWords,
  extractCharacterTrigrams,
  extractKeyTerms,
} from './tokenizer';

/**
 * Calculates Jaccard similarity between two token sets.
 * J(A, B) = |A ∩ B| / |A ∪ B|
 */
export function calculateJaccard(tokensA: string[], tokensB: string[]): number {
  if (tokensA.length === 0 && tokensB.length === 0) return 0;
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const setA = new Set(tokensA);
  const setB = new Set(tokensB);

  let intersectionCount = 0;
  for (const item of setA) {
    if (setB.has(item)) {
      intersectionCount++;
    }
  }

  const unionCount = new Set([...setA, ...setB]).size;
  if (unionCount === 0) return 0;

  return intersectionCount / unionCount;
}

/**
 * Calculates Dice/Sørensen coefficient on character trigrams.
 * D(A, B) = 2 * |A ∩ B| / (|A| + |B|)
 */
export function calculateDiceTrigrams(trigramsA: string[], trigramsB: string[]): number {
  if (trigramsA.length === 0 && trigramsB.length === 0) return 0;
  if (trigramsA.length === 0 || trigramsB.length === 0) return 0;

  const setA = new Set(trigramsA);
  const setB = new Set(trigramsB);

  let intersectionCount = 0;
  for (const item of setA) {
    if (setB.has(item)) {
      intersectionCount++;
    }
  }

  const total = setA.size + setB.size;
  if (total === 0) return 0;

  return (2 * intersectionCount) / total;
}

/**
 * Blends word Jaccard (50%) and character 3-gram Dice (50%) to capture both
 * vocabulary overlap and morphological inflection variants in Kannada.
 */
export function calculateBlendedSimilarity(textA: string, textB: string): number {
  const wordsA = tokenizeWords(textA, true);
  const wordsB = tokenizeWords(textB, true);

  const triA = extractCharacterTrigrams(textA);
  const triB = extractCharacterTrigrams(textB);

  const jaccard = calculateJaccard(wordsA, wordsB);
  const dice = calculateDiceTrigrams(triA, triB);

  return 0.5 * jaccard + 0.5 * dice;
}

export interface ScoreBreakdown {
  score: number;
  headlineSim: number;
  bodySim: number;
  phrasesSim: number;
  confidenceLevel: DuplicateConfidenceLevel;
  sharedKeyTerms: string[];
}

/**
 * Computes the composite duplicate score between a target article and candidate article.
 */
export function scoreDuplicateMatch(
  targetHeadline: string,
  targetBody: string,
  candidateHeadline: string,
  candidateBody: string
): ScoreBreakdown {
  // 1. Headline similarity
  const headlineSim = calculateBlendedSimilarity(targetHeadline, candidateHeadline);

  // 2. Body similarity
  const bodySim = calculateBlendedSimilarity(targetBody, candidateBody);

  // 3. Key phrase / term overlap
  const targetTerms = extractKeyTerms(targetHeadline + ' ' + targetBody, 10);
  const candidateTerms = extractKeyTerms(candidateHeadline + ' ' + candidateBody, 10);
  const phrasesSim = calculateJaccard(targetTerms, candidateTerms);

  // Shared terms between both articles
  const sharedKeyTerms = targetTerms.filter((term) => candidateTerms.includes(term));

  // 4. Raw Composite Score: 45% headline + 40% body + 15% phrases
  let compositeScore = 0.45 * headlineSim + 0.40 * bodySim + 0.15 * phrasesSim;

  // 5. MANDATORY SAFEGUARD:
  // Headline similarity alone must NOT classify an article as a duplicate.
  // Breaking news frequently shares identical headlines (e.g., 'ಮಡಿಕೇರಿಯಲ್ಲಿ ಭಾರಿ ಮಳೆ').
  // If body similarity is minimal (< 0.10), cap the score at 0.4000 (LOW maximum).
  if (bodySim < 0.10) {
    compositeScore = Math.min(compositeScore, 0.40);
  }

  // Round to 4 decimal places
  const finalScore = Number(compositeScore.toFixed(4));

  // 6. Deterministic Confidence Level Classification
  let confidenceLevel: DuplicateConfidenceLevel = 'none';
  if (finalScore >= 0.70 && bodySim >= 0.40) {
    confidenceLevel = 'high';
  } else if (finalScore >= 0.45) {
    confidenceLevel = 'medium';
  } else if (finalScore >= 0.25) {
    confidenceLevel = 'low';
  } else {
    confidenceLevel = 'none';
  }

  return {
    score: finalScore,
    headlineSim: Number(headlineSim.toFixed(4)),
    bodySim: Number(bodySim.toFixed(4)),
    phrasesSim: Number(phrasesSim.toFixed(4)),
    confidenceLevel,
    sharedKeyTerms,
  };
}
