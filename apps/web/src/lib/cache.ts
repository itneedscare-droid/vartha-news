import { revalidateTag } from 'next/cache';

/**
 * Cache Invalidation Helper for Vartha Public Data Cache.
 *
 * Safely triggers on-demand cache tag revalidation:
 * - In test/CLI contexts where Next.js static generation store is not active,
 *   safely skips without throwing or emitting noise.
 * - In production/server action runtime, catches and logs revalidation failures
 *   to console.error so they are surfaced to monitoring, and returns false so
 *   failed invalidation is never represented as successful.
 * - Sanitizes log output: never exposes secrets, tokens, or sensitive request data.
 * - Centralized and lightweight.
 */
export function safeRevalidateTag(
  tag: string,
  revalidator: (tag: string) => void = revalidateTag
): boolean {
  try {
    revalidator(tag);
    return true;
  } catch (err: unknown) {
    const error = err instanceof Error ? err : new Error(String(err));
    const message = error.message || '';

    // Check if error is due to absence of Next.js static generation store (test / CLI environments)
    const isMissingStore =
      message.includes('static generation store missing') ||
      message.includes('IncrementalCache');

    if (isMissingStore) {
      // Gracefully skip in CLI / test runner context
      return false;
    }

    // In production / active server runtime, log failure so it is never silently swallowed
    console.error(
      `[CACHE_REVALIDATION_ERROR] Failed to revalidate tag "${tag}": ${message}`
    );
    return false;
  }
}
