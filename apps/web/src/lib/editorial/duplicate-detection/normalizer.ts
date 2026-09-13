/**
 * Content Normalizer for Phase 11.4 Duplicate Detection Engine.
 *
 * Implements deterministic text normalization:
 * - Unicode NFC canonical decomposition/composition
 * - Strips Latin & Indic punctuation (danda ।, double danda ॥)
 * - Removes zero-width joiners / non-joiners
 * - Normalizes Latin to lowercase
 * - Maps any stray Kannada digits [೦-೯] to Western [0-9] for comparison consistency
 * - Preserves native Kannada script (\u0C80-\u0CFF) completely intact
 * - Collapses whitespace
 * - NEVER modifies the underlying article in the database
 */

const KANNADA_NUMERAL_MAP: Record<string, string> = {
  '೦': '0',
  '೧': '1',
  '೨': '2',
  '೩': '3',
  '೪': '4',
  '೫': '5',
  '೬': '6',
  '೭': '7',
  '೮': '8',
  '೯': '9',
};

/**
 * Normalizes article text deterministically for comparison purposes only.
 */
export function normalizeForComparison(text: string | null | undefined): string {
  if (!text) return '';

  // 1. Unicode NFC Canonical Normalization
  let normalized = text.normalize('NFC');

  // 2. Remove Zero-Width and Hidden Characters (\u200B-\u200D, \uFEFF)
  normalized = normalized.replace(/[\u200B-\u200D\uFEFF]/g, '');

  // 3. Map any stray Kannada numerals to Western numerals (Western numerals strictly enforced)
  normalized = normalized.replace(/[೦-೯]/g, (digit) => KANNADA_NUMERAL_MAP[digit] || digit);

  // 4. Strip Latin punctuation, symbols, dashes, curly quotes, and Indic punctuation (danda \u0964, double danda \u0965)
  // Preserves Kannada range (\u0C80-\u0CFF), Latin alphanumeric (a-z0-9), and whitespace
  normalized = normalized.replace(/[।॥.,/#!$%^&*;:{}=\-_`~()?"'<>@+[\]\\|\u2013\u2014\u2018\u2019\u201C\u201D]/g, ' ');

  // 5. Lowercase Latin characters
  normalized = normalized.toLowerCase();

  // 6. Collapse consecutive whitespace characters into a single space and trim
  normalized = normalized.replace(/\s+/g, ' ').trim();

  return normalized;
}
