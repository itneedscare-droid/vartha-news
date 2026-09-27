'use server';

import { createClient } from '@/lib/supabase/server';
import { requireStaffUser } from './auth';
import { safeRevalidateTag } from '@/lib/cache';
import { ROLES, PERMISSIONS, type SiteSetting } from '@vartha/shared';

/**
 * Gets all site settings for admin configuration.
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
  for (const s of (data || []) as unknown as SiteSetting[]) {
    map[s.key] = s.value;
  }

  return map;
}

import { revalidatePath } from 'next/cache';
import { isSafePublicImageUrl } from '@/lib/media/safety';

const HEX_COLOR_REGEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/**
 * Updates a site setting key-value pair.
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

  const supabase = await createClient();
  const { error } = await (supabase
    .from('site_settings') as any)
    .upsert({
      key,
      value: value as any,
      updated_by: staff.user.id,
      updated_at: new Date().toISOString(),
    });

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
