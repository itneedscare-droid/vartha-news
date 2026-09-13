/**
 * Tokenizer & N-gram Generator for Phase 11.4 Duplicate Detection.
 *
 * Implements:
 * - Word tokenization with Kannada & English stopword filtering
 * - Character 3-gram generation for morphological variant matching (Kannada agglutination)
 * - Key phrase / term extraction for semantic overlap calculation
 */

import { normalizeForComparison } from './normalizer';

/** High-frequency grammatical particles & auxiliary words in Kannada */
export const KANNADA_STOPWORDS = new Set<string>([
  'ಮತ್ತು',
  'ಆದರೆ',
  'ಎಂದು',
  'ಈ',
  'ಆ',
  'ಒಂದು',
  'ರಲ್ಲಿ',
  'ರಿಂದ',
  'ಗೆ',
  'ಅನ್ನು',
  'ನಲ್ಲಿ',
  'ಇತ್ಯಾದಿ',
  'ಕೂಡ',
  'ಬಗ್ಗೆ',
  'ಮೇಲೆ',
  'ಹಾಗೂ',
  'ಇವರ',
  'ಅವರ',
  'ಇದು',
  'ಅದು',
  'ಇಲ್ಲಿ',
  'ಅಲ್ಲಿ',
  'ಯಾವ',
  'ಏಕೆ',
  'ಹೇಗೆ',
  'ತನ್ನ',
  'ತಮ್ಮ',
  'ಆಗಿ',
  'ಇದೆ',
  'ಇಲ್ಲ',
  'ಮಾಡಿದ್ದಾರೆ',
  'ಹೇಳಿದ್ದಾರೆ',
]);

/** Common English stopwords */
export const ENGLISH_STOPWORDS = new Set<string>([
  'the',
  'a',
  'an',
  'and',
  'or',
  'in',
  'on',
  'at',
  'to',
  'for',
  'of',
  'with',
  'is',
  'was',
  'by',
  'as',
  'it',
  'that',
  'from',
  'be',
  'are',
  'this',
  'has',
  'have',
  'had',
  'been',
  'not',
  'were',
]);

/**
 * Splits normalized text into word tokens, optionally filtering out stopwords.
 */
export function tokenizeWords(text: string, removeStopwords = true): string[] {
  const normalized = normalizeForComparison(text);
  if (!normalized) return [];

  const rawTokens = normalized.split(/\s+/).filter((token) => token.length > 0);

  if (!removeStopwords) {
    return rawTokens;
  }

  return rawTokens.filter((token) => !KANNADA_STOPWORDS.has(token) && !ENGLISH_STOPWORDS.has(token));
}

/**
 * Extracts character trigrams (3-grams) across tokens.
 * This captures Kannada morphological inflection variants deterministically
 * (e.g., 'ಮಡಿಕೇರಿ', 'ಮಡಿಕೇರಿಯಲ್ಲಿ', 'ಮಡಿಕೇರಿಯಿಂದ' share character trigrams).
 */
export function extractCharacterTrigrams(text: string): string[] {
  const normalized = normalizeForComparison(text);
  if (!normalized) return [];

  const tokens = tokenizeWords(normalized, true);
  const trigrams: string[] = [];

  for (const token of tokens) {
    // If token has at least 3 characters, slide a window of size 3
    if (token.length >= 3) {
      for (let i = 0; i <= token.length - 3; i++) {
        trigrams.push(token.slice(i, i + 3));
      }
    } else {
      // Short token retained as whole
      trigrams.push(token);
    }
  }

  return trigrams;
}

/**
 * Extracts top unique content terms (key phrases) ordered by term frequency.
 */
export function extractKeyTerms(text: string, maxTerms = 10): string[] {
  const tokens = tokenizeWords(text, true).filter((t) => t.length > 2);
  if (tokens.length === 0) return [];

  const freqMap = new Map<string, number>();
  for (const token of tokens) {
    freqMap.set(token, (freqMap.get(token) || 0) + 1);
  }

  return Array.from(freqMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxTerms)
    .map(([term]) => term);
}
