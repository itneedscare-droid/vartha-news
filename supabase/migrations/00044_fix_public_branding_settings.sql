-- Migration 00044: Fix public branding settings is_public flag and group_name
--
-- Ensures all public branding and metadata settings are accessible by anonymous public queries
-- via RLS policy "settings_select" (which requires is_public = true).

UPDATE public.site_settings
SET is_public = true,
    group_name = COALESCE(group_name, 'branding'),
    updated_at = now()
WHERE key IN (
  'logo_url',
  'logo_mobile_url',
  'site_name_kn',
  'site_name_en',
  'site_tagline_kn',
  'site_tagline_en',
  'primary_color',
  'secondary_color',
  'copyright_text_kn',
  'copyright_text_en'
);

UPDATE public.site_settings
SET is_public = true,
    group_name = COALESCE(group_name, 'contact'),
    updated_at = now()
WHERE key IN (
  'contact_email',
  'contact_phone'
);
