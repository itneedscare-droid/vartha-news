import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { getPublicSupabaseClient } from '@/lib/supabase/public';

/** Default branding values - used as fallbacks */
const DEFAULTS: Record<string, string> = {
  site_name_kn: 'ವಾರ್ತಾ',
  site_name_en: 'Vartha',
  site_tagline_kn: 'ಕೊಡಗಿನ ಧ್ವನಿ',
  site_tagline_en: 'The Voice of Kodagu',
  primary_color: '#1a365d',
  secondary_color: '#e53e3e',
  logo_url: '',
  logo_mobile_url: '',
  copyright_text_kn: '© 2026 ವಾರ್ತಾ',
  copyright_text_en: '© 2026 Vartha',
};

export type BrandingConfig = Record<string, string>;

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
  return JSON.stringify(value);
}

const fetchBrandingFromDb = unstable_cache(
  async (): Promise<BrandingConfig> => {
    try {
      const supabase = getPublicSupabaseClient();
      const { data } = await supabase
        .from('site_settings')
        .select('key, value')
        .eq('is_public', true);

      const dbSettings: Record<string, string> = {};
      const rows = (data ?? []) as unknown as Array<{ key: string; value: unknown }>;
      for (const row of rows) {
        dbSettings[row.key] = cleanSettingValue(row.value);
      }

      // Self-healing fallback: if logo_url or logo_mobile_url were previously saved with is_public = false
      if ((!dbSettings.logo_url || !dbSettings.logo_mobile_url) && process.env.SUPABASE_SERVICE_ROLE_KEY) {
        try {
          const { createAdminClient } = await import('@/lib/supabase/admin');
          const admin = createAdminClient();
          const { data: adminRows } = await admin
            .from('site_settings')
            .select('key, value, is_public')
            .in('key', ['logo_url', 'logo_mobile_url']);

          if (adminRows && adminRows.length > 0) {
            for (const row of adminRows) {
              const val = cleanSettingValue(row.value);
              if (val && !dbSettings[row.key]) {
                dbSettings[row.key] = val;
              }
              if (row.is_public !== true) {
                admin
                  .from('site_settings')
                  .update({ is_public: true, group_name: 'branding', updated_at: new Date().toISOString() })
                  .eq('key', row.key)
                  .then(() => {});
              }
            }
          }
        } catch {
          // Graceful fallback if admin client unavailable
        }
      }

      return { ...DEFAULTS, ...dbSettings };
    } catch {
      return { ...DEFAULTS };
    }
  },
  ['public-branding-config'],
  {
    revalidate: 3600,
    tags: ['branding'],
  }
);

/**
 * Fetches branding configuration from the database.
 * Falls back to defaults if the database is unavailable.
 * Memoized per server-render lifecycle with React cache().
 */
export const getBranding = cache(async function getBranding(): Promise<BrandingConfig> {
  return fetchBrandingFromDb();
});

/**
 * Get a specific branding value synchronously from a pre-fetched config.
 */
export function getBrandValue(
  config: BrandingConfig,
  key: string,
  locale: string = 'kn'
): string {
  const localizedKey = `${key}_${locale}`;
  return config[localizedKey] || config[key] || DEFAULTS[localizedKey] || DEFAULTS[key] || '';
}
