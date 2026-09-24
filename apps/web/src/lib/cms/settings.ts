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

/**
 * Updates a site setting key-value pair.
 */
export async function updateSiteSettingAction(key: string, value: unknown) {
  const staff = await requireStaffUser();
  if (staff.role !== ROLES.CHIEF_EDITOR && !staff.hasPermission(PERMISSIONS.SETTINGS_MANAGE)) {
    throw new Error('Unauthorized: Missing settings management permission');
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

  safeRevalidateTag('branding');

  return { success: true };
}
