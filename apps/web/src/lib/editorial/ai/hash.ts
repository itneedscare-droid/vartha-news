import crypto from 'crypto';

/**
 * Normalizes article text components for stable hash computation.
 */
function normalizeHashInput(str?: string | null): string {
  if (!str) return '';
  return str.trim().replace(/\r\n/g, '\n').replace(/\s+/g, ' ');
}

/**
 * Computes a deterministic SHA-256 source hash for an article content snapshot.
 * Used for detecting when an article has changed since AI suggestions were generated.
 */
export function computeArticleContentHash(
  title?: string | null,
  contentPlain?: string | null,
  locale?: string | null,
  subtitle?: string | null,
  excerpt?: string | null
): string {
  const normTitle = normalizeHashInput(title);
  const normContent = normalizeHashInput(contentPlain);
  const normLocale = (locale || 'kn').trim().toLowerCase();
  const normSubtitle = normalizeHashInput(subtitle);
  const normExcerpt = normalizeHashInput(excerpt);

  const payload = `${normLocale}::${normTitle}::${normSubtitle}::${normExcerpt}::${normContent}`;
  return crypto.createHash('sha256').update(payload, 'utf8').digest('hex');
}

/**
 * Checks whether an AI suggestion is stale compared to the current content hash.
 */
export function isSuggestionStale(currentHash: string, suggestionHash: string): boolean {
  if (!currentHash || !suggestionHash) return true;
  return currentHash !== suggestionHash;
}
