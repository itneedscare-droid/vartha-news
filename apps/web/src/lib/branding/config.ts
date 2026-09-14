import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';

/** Default branding values - used as fallbacks */
const DEFAULTS: Record<string, string> = {
  site_name_kn: 'ವಾರ್ತಾ',
  site_name_en: 'Vartha',
  site_tagline_kn: 'ಕೊಡಗಿನ ಧ್ವನಿ',
  site_tagline_en: 'The Voice of Kodagu',
  primary_color: '#1a365d',
  secondary_color: '#e53e3e',
  copyright_text_kn: '© 2026 ವಾರ್ತಾ',
  copyright_text_en: '© 2026 Vartha',
};

export type BrandingConfig = Record<string, string>;

/**
 * Fetches branding configuration from the database.
 * Falls back to defaults if the database is unavailable.
 * Memoized per server-render lifecycle with React cache().
 * 
 * Resolution order:
 * 1. Database site_settings (runtime-editable by Level 3)
 * 2. Environment variables (NEXT_PUBLIC_SITE_*)
 * 3. Default constants
 */
export const getBranding = cache(async function getBranding(): Promise<BrandingConfig> {
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from('site_settings')
      .select('key, value')
      .eq('is_public', true);

    const dbSettings: Record<string, string> = {};
    const rows = (data ?? []) as unknown as Array<{ key: string; value: unknown }>;
    for (const row of rows) {
      // value is stored as JSONB, extract the string
      dbSettings[row.key] = typeof row.value === 'string' 
        ? row.value 
        : JSON.stringify(row.value);
    }

    return { ...DEFAULTS, ...dbSettings };
  } catch {
    return { ...DEFAULTS };
  }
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
