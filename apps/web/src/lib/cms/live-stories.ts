'use server';

import { createClient } from '@/lib/supabase/server';
import { requireStaffUser } from './auth';
import { safeRevalidateTag } from '@/lib/cache';
import {
  type LiveStory,
  type LiveStoryUpdateEntry,
  type LiveStoryUpdateVersion,
} from '@vartha/shared';

/**
 * Server actions and staff data queries for Phase 11.3 Live Stories / Event Coverage.
 * All mutations strictly route through SECURITY DEFINER RPCs with database-level
 * RBAC authorization, concurrency locking, and audit trail logging.
 */

export interface CreateLiveStoryInput {
  title_kn: string;
  title_en?: string | null;
  slug?: string | null;
  description_kn: string;
  description_en?: string | null;
  category_id?: string | null;
  article_id?: string | null;
  thumbnail_url?: string | null;
  is_featured?: boolean;
}

export interface UpdateLiveStoryInput {
  title_kn?: string;
  title_en?: string | null;
  slug?: string | null;
  description_kn?: string;
  description_en?: string | null;
  category_id?: string | null;
  article_id?: string | null;
  thumbnail_url?: string | null;
  is_featured?: boolean;
}

export interface CreateLiveStoryUpdateInput {
  body_kn: string;
  body_en?: string | null;
  title_kn?: string | null;
  title_en?: string | null;
  update_type?: 'text' | 'photo' | 'video' | 'quote' | 'alert' | 'fact_update' | 'correction';
  is_breaking?: boolean;
  is_pinned?: boolean;
  publish_immediately?: boolean;
  media_id?: string | null;
  idempotency_key?: string | null;
}

export interface UpdateLiveStoryUpdateInput {
  body_kn?: string;
  body_en?: string | null;
  title_kn?: string | null;
  title_en?: string | null;
  update_type?: 'text' | 'photo' | 'video' | 'quote' | 'alert' | 'fact_update' | 'correction';
  is_breaking?: boolean;
  is_pinned?: boolean;
  media_id?: string | null;
  change_reason?: string | null;
}

/**
 * Lists live stories for staff CMS management.
 */
export async function listLiveStories(options: {
  status?: string;
  limit?: number;
  offset?: number;
} = {}): Promise<LiveStory[]> {
  await requireStaffUser();
  const supabase = await createClient();

  const { status, limit = 50, offset = 0 } = options;

  let query = supabase
    .from('live_stories')
    .select(`
      *,
      category:categories(name_kn, name_en, slug),
      creator:profiles!live_stories_created_by_fkey(full_name, display_name_kn)
    `)
    .neq('status', 'deleted')
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (status) {
    query = query.eq('status', status);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Failed to list live stories: ${error.message}`);
  }

  return (data || []) as unknown as LiveStory[];
}

/**
 * Fetches a single live story by its UUID for staff CMS view.
 */
export async function getLiveStoryById(id: string): Promise<LiveStory | null> {
  await requireStaffUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('live_stories')
    .select(`
      *,
      category:categories(name_kn, name_en, slug),
      creator:profiles!live_stories_created_by_fkey(full_name, display_name_kn)
    `)
    .eq('id', id)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return data as unknown as LiveStory;
}

/**
 * Lists timeline updates for a specific live story.
 */
export async function getLiveStoryUpdates(
  storyId: string,
  options: { limit?: number; offset?: number } = {}
): Promise<LiveStoryUpdateEntry[]> {
  await requireStaffUser();
  const supabase = await createClient();

  const { limit = 100, offset = 0 } = options;

  const { data, error } = await supabase
    .from('live_story_updates')
    .select(`
      *,
      creator:profiles!live_story_updates_created_by_fkey(full_name, display_name_kn),
      media:media(storage_path_public, thumbnail_path, caption_kn, alt_text_kn)
    `)
    .eq('live_story_id', storyId)
    .order('sequence_number', { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) {
    throw new Error(`Failed to list live story updates: ${error.message}`);
  }

  return (data || []) as unknown as LiveStoryUpdateEntry[];
}

/**
 * Fetches edit history versions for a published live story update.
 */
export async function getLiveStoryUpdateVersions(
  updateId: string
): Promise<LiveStoryUpdateVersion[]> {
  await requireStaffUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('live_story_update_versions')
    .select(`
      *,
      editor:profiles!live_story_update_versions_edited_by_fkey(full_name, display_name_kn)
    `)
    .eq('update_id', updateId)
    .order('version_number', { ascending: false });

  if (error) {
    throw new Error(`Failed to list update versions: ${error.message}`);
  }

  return (data || []) as unknown as LiveStoryUpdateVersion[];
}

/**
 * Server action to create a new live story draft.
 */
export async function createLiveStoryAction(
  input: CreateLiveStoryInput
): Promise<{ success: boolean; error?: string; id?: string }> {
  await requireStaffUser();
  const supabase = await createClient();

  const { data, error } = await (supabase as any).rpc('create_live_story', {
    p_title_kn: input.title_kn,
    p_title_en: input.title_en || null,
    p_slug: input.slug || null,
    p_description_kn: input.description_kn,
    p_description_en: input.description_en || null,
    p_category_id: input.category_id || null,
    p_article_id: input.article_id || null,
    p_thumbnail_url: input.thumbnail_url || null,
    p_is_featured: Boolean(input.is_featured),
  });

  if (error) {
    return { success: false, error: error.message };
  }

  safeRevalidateTag('live-stories');
  if (input.slug) safeRevalidateTag(`live-story:${input.slug}`);

  return { success: true, id: data as string };
}

/**
 * Server action to update live story metadata.
 */
export async function updateLiveStoryAction(
  storyId: string,
  input: UpdateLiveStoryInput
): Promise<{ success: boolean; error?: string }> {
  await requireStaffUser();
  const supabase = await createClient();

  const { data, error } = await (supabase as any).rpc('update_live_story', {
    p_live_story_id: storyId,
    p_title_kn: input.title_kn || null,
    p_title_en: input.title_en !== undefined ? input.title_en : null,
    p_slug: input.slug || null,
    p_description_kn: input.description_kn || null,
    p_description_en: input.description_en !== undefined ? input.description_en : null,
    p_category_id: input.category_id !== undefined ? input.category_id : null,
    p_article_id: input.article_id !== undefined ? input.article_id : null,
    p_thumbnail_url: input.thumbnail_url !== undefined ? input.thumbnail_url : null,
    p_is_featured: input.is_featured !== undefined ? input.is_featured : null,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  safeRevalidateTag('live-stories');
  if (input.slug) safeRevalidateTag(`live-story:${input.slug}`);

  return { success: Boolean(data) };
}

/**
 * Server action to transition live story status.
 */
export async function transitionLiveStoryStatusAction(
  storyId: string,
  newStatus: string
): Promise<{ success: boolean; error?: string }> {
  await requireStaffUser();
  const supabase = await createClient();

  const { data, error } = await (supabase as any).rpc('transition_live_story_status', {
    p_live_story_id: storyId,
    p_new_status: newStatus,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  safeRevalidateTag('live-stories');

  return { success: Boolean(data) };
}

/**
 * Server action to create a live story update.
 */
export async function createLiveStoryUpdateAction(
  storyId: string,
  input: CreateLiveStoryUpdateInput
): Promise<{ success: boolean; error?: string; update_id?: string }> {
  await requireStaffUser();
  const supabase = await createClient();

  const { data, error } = await (supabase as any).rpc('create_live_story_update', {
    p_live_story_id: storyId,
    p_body_kn: input.body_kn,
    p_body_en: input.body_en || null,
    p_title_kn: input.title_kn || null,
    p_title_en: input.title_en || null,
    p_update_type: input.update_type || 'text',
    p_is_breaking: Boolean(input.is_breaking),
    p_is_pinned: Boolean(input.is_pinned),
    p_publish_immediately: Boolean(input.publish_immediately),
    p_media_id: input.media_id || null,
    p_idempotency_key: input.idempotency_key || null,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  safeRevalidateTag('live-stories');
  safeRevalidateTag(`live-story-updates:${storyId}`);

  return { success: true, update_id: data as string };
}

/**
 * Server action to update an existing update.
 */
export async function updateLiveStoryUpdateAction(
  updateId: string,
  input: UpdateLiveStoryUpdateInput
): Promise<{ success: boolean; error?: string }> {
  await requireStaffUser();
  const supabase = await createClient();

  const { data, error } = await (supabase as any).rpc('update_live_story_update', {
    p_update_id: updateId,
    p_body_kn: input.body_kn || null,
    p_body_en: input.body_en !== undefined ? input.body_en : null,
    p_title_kn: input.title_kn !== undefined ? input.title_kn : null,
    p_title_en: input.title_en !== undefined ? input.title_en : null,
    p_update_type: input.update_type || null,
    p_is_breaking: input.is_breaking !== undefined ? input.is_breaking : null,
    p_is_pinned: input.is_pinned !== undefined ? input.is_pinned : null,
    p_media_id: input.media_id !== undefined ? input.media_id : null,
    p_change_reason: input.change_reason || null,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  safeRevalidateTag('live-stories');

  return { success: Boolean(data) };
}

/**
 * Server action to publish a draft update.
 */
export async function publishLiveStoryUpdateAction(
  updateId: string
): Promise<{ success: boolean; error?: string }> {
  await requireStaffUser();
  const supabase = await createClient();

  const { data, error } = await (supabase as any).rpc('publish_live_story_update', {
    p_update_id: updateId,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  safeRevalidateTag('live-stories');

  return { success: Boolean(data) };
}

/**
 * Server action to retract a published update.
 */
export async function retractLiveStoryUpdateAction(
  updateId: string,
  reason: string
): Promise<{ success: boolean; error?: string }> {
  await requireStaffUser();
  const supabase = await createClient();

  const { data, error } = await (supabase as any).rpc('retract_live_story_update', {
    p_update_id: updateId,
    p_retraction_reason: reason,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  safeRevalidateTag('live-stories');

  return { success: Boolean(data) };
}

/**
 * Server action to soft-delete a live story.
 */
export async function deleteLiveStoryAction(
  storyId: string
): Promise<{ success: boolean; error?: string }> {
  await requireStaffUser();
  const supabase = await createClient();

  const { data, error } = await (supabase as any).rpc('delete_live_story', {
    p_live_story_id: storyId,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  safeRevalidateTag('live-stories');
  safeRevalidateTag(`live-story-updates:${storyId}`);

  return { success: Boolean(data) };
}
