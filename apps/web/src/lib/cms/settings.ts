'use server';

import { createClient } from '@/lib/supabase/server';
import { requireStaffUser } from './auth';
import { safeRevalidateTag } from '@/lib/cache';
import { ROLES, PERMISSIONS, type SiteSetting } from '@vartha/shared';

export const KNOWN_PUBLIC_SETTINGS: Record<string, { group_name: string; is_public: boolean }> = {
  logo_url: { group_name: 'branding', is_public: true },
  logo_mobile_url: { group_name: 'branding', is_public: true },
  site_name_kn: { group_name: 'branding', is_public: true },
  site_name_en: { group_name: 'branding', is_public: true },
  site_tagline_kn: { group_name: 'branding', is_public: true },
  site_tagline_en: { group_name: 'branding', is_public: true },
  primary_color: { group_name: 'branding', is_public: true },
  secondary_color: { group_name: 'branding', is_public: true },
  copyright_text_kn: { group_name: 'branding', is_public: true },
  copyright_text_en: { group_name: 'branding', is_public: true },
  contact_email: { group_name: 'contact', is_public: true },
  contact_phone: { group_name: 'contact', is_public: true },
};

function cleanSettingValue(value: unknown): string {
  if (typeof value === 'string') {
    let trimmed = value.trim();
    if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
      try {
        const parsed = JSON.parse(trimmed);
        if (typeof parsed === 'string') trimmed = parsed;
      } catch {
        // Keep trimmed as-is
      }
    }
    return trimmed;
  }
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return '';
}

/**
 * Gets all site settings for admin configuration.
 * Self-heals any known public settings that are missing is_public = true or group_name.
 */
export async function getAdminSiteSettings() {
  const staff = await requireStaffUser();
  if (staff.role !== ROLES.CHIEF_EDITOR && !staff.hasPermission(PERMISSIONS.SETTINGS_MANAGE)) {
    throw new Error('Unauthorized: Missing settings management permission');
  }

  const supabase = await createClient();
  const { data, error } = await supabase.from('site_settings').select('*');

  if (error) {
    throw new Error(`Failed to load site settings: ${error.message}`);
  }

  const map: Record<string, unknown> = {};
  const rows = (data || []) as unknown as Array<{ key: string; value: unknown; is_public?: boolean; group_name?: string }>;
  let needsRevalidate = false;

  for (const s of rows) {
    map[s.key] = cleanSettingValue(s.value);

    const meta = KNOWN_PUBLIC_SETTINGS[s.key];
    if (meta && (s.is_public !== meta.is_public || s.group_name !== meta.group_name)) {
      await (supabase.from('site_settings') as any)
        .update({
          is_public: meta.is_public,
          group_name: meta.group_name,
          updated_at: new Date().toISOString(),
        })
        .eq('key', s.key);
      needsRevalidate = true;
    }
  }

  if (needsRevalidate) {
    try {
      revalidatePath('/', 'layout');
      safeRevalidateTag('branding');
    } catch {
      // Non-fatal if invoked outside request lifecycle
    }
  }

  return map;
}

import { revalidatePath } from 'next/cache';
import { isSafePublicImageUrl } from '@/lib/media/safety';

const HEX_COLOR_REGEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/**
 * Updates a site setting key-value pair.
 * Guarantees public settings are persisted with is_public = true and proper group_name.
 */
export async function updateSiteSettingAction(key: string, value: unknown) {
  const staff = await requireStaffUser();
  if (staff.role !== ROLES.CHIEF_EDITOR && !staff.hasPermission(PERMISSIONS.SETTINGS_MANAGE)) {
    throw new Error('Unauthorized: Missing settings management permission');
  }

  // Strict validation for primary_color to prevent raw CSS injection
  if (key === 'primary_color') {
    if (typeof value !== 'string' || !HEX_COLOR_REGEX.test(value.trim())) {
      throw new Error('Invalid primary color format. Must be a valid hex color code (e.g. #1a365d)');
    }
  }

  // Strict validation for logo_url and logo_mobile_url to prevent malicious URL schemes
  if ((key === 'logo_url' || key === 'logo_mobile_url') && value && typeof value === 'string' && value.trim()) {
    if (!isSafePublicImageUrl(value.trim())) {
      throw new Error(`Invalid ${key}: dangerous protocol or invalid URL scheme`);
    }
  }

  const meta = KNOWN_PUBLIC_SETTINGS[key];
  const payload: Record<string, unknown> = {
    key,
    value: value as any,
    updated_by: staff.user.id,
    updated_at: new Date().toISOString(),
  };

  if (meta) {
    payload.group_name = meta.group_name;
    payload.is_public = meta.is_public;
  }

  const supabase = await createClient();
  const { error } = await (supabase
    .from('site_settings') as any)
    .upsert(payload);

  if (error) {
    throw new Error(`Failed to update setting ${key}: ${error.message}`);
  }

  try {
    revalidatePath('/', 'layout');
    safeRevalidateTag('branding');
  } catch {
    // Non-fatal if invoked outside request lifecycle
  }

  return { success: true };
}
