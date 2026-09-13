'use server';

import { getPublicLiveStoryUpdates } from '@/lib/public-data';
import type { PublicLiveStoryUpdate } from '@vartha/shared';

/**
 * Public server action to safely fetch published updates for a live story.
 * Strictly adheres to kernel-level Row Level Security and allowlisted public fields.
 * Exposes NO staff IDs, NO internal retraction reasons, NO idempotency keys, and NO raw metadata.
 */
export async function fetchPublicLiveUpdatesAction(
  storyId: string,
  options: { limit?: number; offset?: number } = {}
): Promise<PublicLiveStoryUpdate[]> {
  if (!storyId || typeof storyId !== 'string') {
    return [];
  }
  return getPublicLiveStoryUpdates(storyId, options);
}
