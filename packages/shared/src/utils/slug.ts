/**
 * URL Slug generation and normalization utilities.
 * Enforces clean, transliterated English URL slugs per platform decisions.
 */

/**
 * Normalizes a text string into an SEO-friendly, URL-safe English transliteration slug.
 * e.g., "Kodagu Rain Update 2026!" -> "kodagu-rain-update-2026"
 */
export function normalizeSlug(raw: string): string {
  if (!raw) return '';

  return raw
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '') // remove non-alphanumeric except spaces and hyphens
    .replace(/[\s_-]+/g, '-') // collapse whitespace and underscores to single hyphen
    .replace(/^-+|-+$/g, ''); // strip leading and trailing hyphens
}

export const slugify = normalizeSlug;

/**
 * Validates whether a slug conforms to URL standards (lowercase alphanumeric with hyphens).
 */
export function isValidSlug(slug: string): boolean {
  if (!slug || slug.length < 2 || slug.length > 150) return false;
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}

/**
 * Constructs the canonical public URL for an article.
 * Default preferred structure: /news/[slug] (or /en/news/[slug] for English).
 */
export function getArticleUrl(slug: string, locale: string = 'kn'): string {
  const cleanSlug = normalizeSlug(slug);
  if (locale === 'en') {
    return `/en/news/${cleanSlug}`;
  }
  return `/news/${cleanSlug}`;
}

/**
 * Constructs the canonical public URL for a category archive.
 */
export function getCategoryUrl(categorySlug: string, locale: string = 'kn'): string {
  const cleanSlug = normalizeSlug(categorySlug);
  if (locale === 'en') {
    return `/en/category/${cleanSlug}`;
  }
  return `/category/${cleanSlug}`;
}

/**
 * Constructs the canonical public URL for a live story / event coverage stream.
 * Default preferred structure: /live/[slug] (or /en/live/[slug] for English).
 */
export function getLiveStoryUrl(slug: string, locale: string = 'kn'): string {
  const cleanSlug = normalizeSlug(slug);
  if (locale === 'en') {
    return `/en/live/${cleanSlug}`;
  }
  return `/live/${cleanSlug}`;
}

