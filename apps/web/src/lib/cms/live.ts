'use server';

import { createClient } from '@/lib/supabase/server';
import { requireStaffUser, type AuthenticatedStaff } from './auth';
import { PERMISSIONS, ROLES } from '@vartha/shared';
import { validateAndCanonicalizeYouTubeInput } from '../live/validation';
import { revalidatePath } from 'next/cache';
import { safeRevalidateTag } from '@/lib/cache';

export interface YouTubeLiveConfig {
  id: string;
  is_active: boolean;
  youtube_url: string | null;
  youtube_video_id: string | null;
  title_kn: string | null;
  title_en: string | null;
  updated_by: string | null;
  updated_at: string;
  updated_by_name?: string | null;
  updated_by_email?: string | null;
}

export interface SaveLiveConfigInput {
  youtubeInput: string;
  title_kn?: string | null;
  title_en?: string | null;
}

export interface LiveAuditLogEntry {
  id: string;
  event_type: string;
  entity_type: string | null;
  entity_id: string | null;
  actor_id: string | null;
  old_data: any;
  new_data: any;
  created_at: string;
  actor_name?: string | null;
  actor_email?: string | null;
}

/**
 * Server-side guard: Ensures the user is an active staff member with LIVE_MANAGE permissions.
 * L1 (Reporter) and L2 (Editor) without live.manage are strictly denied.
 */
export async function requireLiveAccess(): Promise<AuthenticatedStaff> {
  const staff = await requireStaffUser();

  const hasAccess =
    staff.role === ROLES.CHIEF_EDITOR ||
    staff.hasPermission(PERMISSIONS.LIVE_MANAGE);

  if (!hasAccess) {
    throw new Error('Unauthorized: Missing live stream management permissions');
  }

  return staff;
}

/**
 * Retrieves the authoritative YouTube Live configuration.
 * Only accessible to staff with live.manage permissions.
 */
export async function getLiveConfigAction(): Promise<YouTubeLiveConfig | null> {
  await requireLiveAccess();
  const supabase = await createClient();

  const { data, error } = await (supabase.from('youtube_live_config') as any)
    .select('id, is_active, youtube_url, youtube_video_id, title_kn, title_en, updated_by, updated_at')
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  const result: YouTubeLiveConfig = { ...data };

  if (data.updated_by) {
    try {
      const { data: profile } = await (supabase.from('profiles') as any)
        .select('full_name, email')
        .eq('id', data.updated_by)
        .maybeSingle();
      if (profile) {
        result.updated_by_name = profile.full_name;
        result.updated_by_email = profile.email;
      }
    } catch {
      // Non-fatal if profile lookup fails
    }
  }

  return result;
}

/**
 * Saves/updates the YouTube Live stream configuration.
 * MANDATORY: saveLiveConfig MUST NOT activate the live stream.
 * is_active remains untouched (or false).
 */
export async function saveLiveConfigAction(
  input: SaveLiveConfigInput
): Promise<{ success: boolean; data?: YouTubeLiveConfig; error?: string }> {
  const staff = await requireLiveAccess();

  // Validate YouTube input
  const validation = validateAndCanonicalizeYouTubeInput(input.youtubeInput);
  if (!validation.valid || !validation.videoId || !validation.canonicalUrl) {
    return { success: false, error: validation.error || 'Invalid YouTube URL or ID' };
  }

  const supabase = await createClient();

  // Fetch existing config ID
  const { data: existing, error: fetchErr } = await (supabase.from('youtube_live_config') as any)
    .select('id, is_active')
    .maybeSingle();

  if (fetchErr || !existing) {
    return { success: false, error: 'Failed to retrieve live configuration row' };
  }

  const { data, error } = await (supabase.from('youtube_live_config') as any)
    .update({
      youtube_url: validation.canonicalUrl,
      youtube_video_id: validation.videoId,
      title_kn: input.title_kn?.trim() || null,
      title_en: input.title_en?.trim() || null,
      updated_by: staff.user.id,
      updated_at: new Date().toISOString(),
      // CRITICAL: is_active is preserved and NEVER auto-activated by saveLiveConfig
      is_active: existing.is_active,
    })
    .eq('id', existing.id)
    .select('id, is_active, youtube_url, youtube_video_id, title_kn, title_en, updated_by, updated_at')
    .single();

  if (error || !data) {
    return { success: false, error: error?.message || 'Failed to update live configuration' };
  }

  try {
    revalidatePath('/', 'layout');
    safeRevalidateTag('youtube-live');
    safeRevalidateTag('public-youtube-live');
  } catch {
    // Gracefully ignored when invoked outside Next.js request context
  }

  return { success: true, data: data as YouTubeLiveConfig };
}

/**
 * Explicitly activates the YouTube Live stream indicator.
 * Fails if no valid video ID is configured.
 */
export async function activateLiveAction(): Promise<{
  success: boolean;
  data?: YouTubeLiveConfig;
  error?: string;
}> {
  const staff = await requireLiveAccess();
  const supabase = await createClient();

  const { data: existing, error: fetchErr } = await (supabase.from('youtube_live_config') as any)
    .select('id, youtube_video_id, is_active')
    .maybeSingle();

  if (fetchErr || !existing) {
    return { success: false, error: 'Live configuration record not found' };
  }

  if (!existing.youtube_video_id) {
    return {
      success: false,
      error: 'Cannot activate live stream without a valid YouTube video ID or URL configured',
    };
  }

  const { data, error } = await (supabase.from('youtube_live_config') as any)
    .update({
      is_active: true,
      updated_by: staff.user.id,
      updated_at: new Date().toISOString(),
    })
    .eq('id', existing.id)
    .select('id, is_active, youtube_url, youtube_video_id, title_kn, title_en, updated_by, updated_at')
    .single();

  if (error || !data) {
    return { success: false, error: error?.message || 'Failed to activate live stream' };
  }

  try {
    revalidatePath('/', 'layout');
    safeRevalidateTag('youtube-live');
    safeRevalidateTag('public-youtube-live');
  } catch {
    // Gracefully ignored when invoked outside Next.js request context
  }

  return { success: true, data: data as YouTubeLiveConfig };
}

/**
 * Explicitly deactivates the YouTube Live stream indicator.
 */
export async function deactivateLiveAction(): Promise<{
  success: boolean;
  data?: YouTubeLiveConfig;
  error?: string;
}> {
  const staff = await requireLiveAccess();
  const supabase = await createClient();

  const { data: existing, error: fetchErr } = await (supabase.from('youtube_live_config') as any)
    .select('id, is_active')
    .maybeSingle();

  if (fetchErr || !existing) {
    return { success: false, error: 'Live configuration record not found' };
  }

  const { data, error } = await (supabase.from('youtube_live_config') as any)
    .update({
      is_active: false,
      updated_by: staff.user.id,
      updated_at: new Date().toISOString(),
    })
    .eq('id', existing.id)
    .select('id, is_active, youtube_url, youtube_video_id, title_kn, title_en, updated_by, updated_at')
    .single();

  if (error || !data) {
    return { success: false, error: error?.message || 'Failed to deactivate live stream' };
  }

  try {
    revalidatePath('/', 'layout');
    safeRevalidateTag('youtube-live');
    safeRevalidateTag('public-youtube-live');
  } catch {
    // Gracefully ignored when invoked outside Next.js request context
  }

  return { success: true, data: data as YouTubeLiveConfig };
}

/**
 * Retrieves recent audit history for YouTube Live configuration changes.
 * Strictly scoped to entity_type = 'youtube_live_config'.
 */
export async function getLiveAuditHistoryAction(): Promise<LiveAuditLogEntry[]> {
  await requireLiveAccess();
  const supabase = await createClient();

  const { data, error } = await (supabase.from('audit_log') as any)
    .select('id, event_type, entity_type, entity_id, actor_id, old_data, new_data, created_at')
    .eq('entity_type', 'youtube_live_config')
    .order('created_at', { ascending: false })
    .limit(10);

  if (error || !data) {
    return [];
  }

  // Populate actor names if actor_id is present
  const actorIds = Array.from(new Set(data.map((d: any) => d.actor_id).filter(Boolean))) as string[];
  const actorMap = new Map<string, { full_name: string; email: string }>();

  if (actorIds.length > 0) {
    try {
      const { data: profiles } = await (supabase.from('profiles') as any)
        .select('id, full_name, email')
        .in('id', actorIds);
      if (profiles) {
        for (const p of profiles) {
          actorMap.set(p.id, { full_name: p.full_name, email: p.email });
        }
      }
    } catch {
      // Non-fatal if profiles lookup fails
    }
  }

  return data.map((d: any) => ({
    ...d,
    actor_name: d.actor_id ? actorMap.get(d.actor_id)?.full_name || null : null,
    actor_email: d.actor_id ? actorMap.get(d.actor_id)?.email || null : null,
  }));
}

// Aliases matching prompt requirements
export const getLiveConfig = getLiveConfigAction;
export const saveLiveConfig = saveLiveConfigAction;
export const activateLive = activateLiveAction;
export const deactivateLive = deactivateLiveAction;
export const getLiveAuditHistory = getLiveAuditHistoryAction;
