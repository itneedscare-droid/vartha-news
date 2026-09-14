/**
 * Normalizer & Text Analysis Utilities for Editorial Quality Checks.
 *
 * Deterministic, offline analysis functions.
 * NEVER alters or mutates article content.
 */

export function countWords(text: string | null | undefined): number {
  if (!text) return 0;
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function countKannadaCharacters(text: string | null | undefined): number {
  if (!text) return 0;
  const matches = text.match(/[\u0C80-\u0CFF]/g);
  return matches ? matches.length : 0;
}

export function countLatinCharacters(text: string | null | undefined): number {
  if (!text) return 0;
  const matches = text.match(/[a-zA-Z]/g);
  return matches ? matches.length : 0;
}

export function hasKannadaNumerals(text: string | null | undefined): boolean {
  if (!text) return false;
  return /[೦-೯]/.test(text);
}

export function extractKannadaNumerals(text: string | null | undefined): string[] {
  if (!text) return [];
  const matches = text.match(/[೦-೯]+/g);
  return matches ? Array.from(new Set(matches)) : [];
}

export function splitParagraphs(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .split(/\n+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

export function splitSentences(text: string | null | undefined): string[] {
  if (!text) return [];
  // Split on Latin or Indic sentence boundaries (. ! ? । ॥) followed by whitespace or end of string
  return text
    .split(/(?<=[.!?।॥])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function isAllUpperLatin(text: string | null | undefined): boolean {
  if (!text) return false;
  const latinOnly = text.replace(/[^a-zA-Z]/g, '');
  if (latinOnly.length < 8) return false;
  return latinOnly === latinOnly.toUpperCase();
}

export function hasRepeatedPunctuation(text: string | null | undefined, threshold = 2): boolean {
  if (!text) return false;
  const regex = new RegExp(`([!?.,;:।॥])\\1{${threshold - 1},}`);
  return regex.test(text);
}

export function hasExcessiveWhitespace(text: string | null | undefined): boolean {
  if (!text) return false;
  if (/^\s+|\s+$/.test(text)) return true; // leading or trailing
  return /\s{3,}/.test(text); // 3 or more spaces
}

export function extractSignificantKeywords(text: string | null | undefined): string[] {
  if (!text) return [];
  // Extract alphanumeric or Indic words with length >= 3
  const words = text
    .toLowerCase()
    .replace(/[^\w\u0C80-\u0CFF\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  return Array.from(new Set(words));
}
