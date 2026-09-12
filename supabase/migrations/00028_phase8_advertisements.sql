-- ==========================================================
-- 00028_phase8_advertisements.sql
-- Phase 8 Step 2: Advertisement Management — Database Foundation & Security Hardening
--
-- This migration is ADDITIVE and SAFE.
-- It extends the existing advertisement infrastructure without replacing it.
-- Preserves full backward compatibility with getPublicActiveAd().
--
-- Sections:
--  1. Seed ad_placements with standard placement codes (idempotent)
--  2. Extend advertisements with lifecycle and metadata columns
--  3. Performance indexes for new columns
--  4. Extend ad_impressions with tracking context columns
--  5. Extend ad_clicks with tracking context columns
--  6. Fix advertisements_select_auth RLS (was too narrow)
--  7. Fix advertisements_select_public RLS (add deleted_at IS NULL)
--  8. Remove insecure anonymous INSERT on tracking tables
--  9. Add advertisement lifecycle audit trigger
-- ==========================================================

-- ==========================================================
-- SECTION 1: Seed ad_placements (idempotent upsert)
-- ==========================================================

INSERT INTO ad_placements (code, label_kn, label_en, width, height, is_active, max_ads)
VALUES
  ('header_banner',    'ಹೆಡರ್ ಬ್ಯಾನರ್',            'Header Banner',      728,  90,  true, 1),
  ('homepage_top',     'ಮುಖಪುಟ ಮೇಲ್ಭಾಗ',            'Homepage Top',       970,  250, true, 1),
  ('homepage_middle',  'ಮುಖಪುಟ ಮಧ್ಯಭಾಗ',            'Homepage Middle',    728,  90,  true, 1),
  ('homepage_sidebar', 'ಮುಖಪುಟ ಸೈಡ್‌ಬಾರ್',          'Homepage Sidebar',   300,  250, true, 1),
  ('sidebar_top',      'ಸೈಡ್‌ಬಾರ್ ಮೇಲ್ಭಾಗ',         'Sidebar Top',        300,  250, true, 1),
  ('article_top',      'ಲೇಖನ ಮೇಲ್ಭಾಗ',             'Article Top',        728,  90,  true, 1),
  ('in_feed',          'ಲೇಖನ ಮಧ್ಯ (ಇನ್-ಫೀಡ್)',     'Article In-Feed',    300,  250, true, 1),
  ('article_middle',   'ಲೇಖನ ಮಧ್ಯಭಾಗ',             'Article Middle',     728,  90,  true, 1),
  ('article_bottom',   'ಲೇಖನ ಕೆಳಭಾಗ',               'Article Bottom',     728,  90,  true, 1),
  ('footer',           'ಅಡಿಟಿಪ್ಪಣಿ ಬ್ಯಾನರ್',        'Footer',             728,  90,  true, 1),
  ('mobile_top',       'ಮೊಬೈಲ್ ಮೇಲ್ಭಾಗ',            'Mobile Top',         320,  100, true, 1),
  ('mobile_middle',    'ಮೊಬೈಲ್ ಮಧ್ಯಭಾಗ',            'Mobile Middle',      320,  250, true, 1)
ON CONFLICT (code) DO UPDATE SET
  label_kn  = EXCLUDED.label_kn,
  label_en  = EXCLUDED.label_en,
  width     = EXCLUDED.width,
  height    = EXCLUDED.height;
-- Intentionally DO NOT overwrite is_active or max_ads to preserve operator overrides.

-- ==========================================================
-- SECTION 2: Extend advertisements — lifecycle and metadata
-- All additions are nullable to preserve all existing rows.
-- ==========================================================

ALTER TABLE advertisements
  ADD COLUMN IF NOT EXISTS deleted_at       TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_by       UUID REFERENCES profiles(id),
  ADD COLUMN IF NOT EXISTS advertiser_name  TEXT,
  ADD COLUMN IF NOT EXISTS advertiser_contact TEXT,
  ADD COLUMN IF NOT EXISTS internal_notes   TEXT,
  ADD COLUMN IF NOT EXISTS alt_text         TEXT,
  ADD COLUMN IF NOT EXISTS size_code        TEXT;

-- ==========================================================
-- SECTION 3: Performance indexes
-- ==========================================================

-- Soft-delete filter: fast check for non-deleted ads
CREATE INDEX IF NOT EXISTS idx_advertisements_deleted
  ON advertisements(deleted_at)
  WHERE deleted_at IS NULL;

-- Combined public-eligibility covering index
CREATE INDEX IF NOT EXISTS idx_advertisements_public_eligible
  ON advertisements(is_active, placement, start_date, end_date, deleted_at)
  WHERE is_active = true AND deleted_at IS NULL;

-- ==========================================================
-- SECTION 4: Extend ad_impressions — tracking context
-- All nullable for backward compatibility.
-- ==========================================================

ALTER TABLE ad_impressions
  ADD COLUMN IF NOT EXISTS session_id   TEXT,
  ADD COLUMN IF NOT EXISTS referrer     TEXT,
  ADD COLUMN IF NOT EXISTS locale       TEXT,
  ADD COLUMN IF NOT EXISTS device_type  TEXT;

-- ==========================================================
-- SECTION 5: Extend ad_clicks — tracking context
-- Mirrors ad_impressions additions.
-- ==========================================================

ALTER TABLE ad_clicks
  ADD COLUMN IF NOT EXISTS session_id   TEXT,
  ADD COLUMN IF NOT EXISTS referrer     TEXT,
  ADD COLUMN IF NOT EXISTS locale       TEXT,
  ADD COLUMN IF NOT EXISTS device_type  TEXT;

-- ==========================================================
-- SECTION 6: RLS — Fix advertisements_select_auth
-- Previous policy only granted SELECT for ad.create holders.
-- Extended to cover all ad management permissions.
-- ==========================================================

DROP POLICY IF EXISTS "advertisements_select_auth" ON advertisements;

CREATE POLICY "advertisements_select_auth"
  ON advertisements
  FOR SELECT
  TO authenticated
  USING (
    public.has_permission((SELECT auth.uid()), 'ad.create')     OR
    public.has_permission((SELECT auth.uid()), 'ad.edit')       OR
    public.has_permission((SELECT auth.uid()), 'ad.activate')   OR
    public.has_permission((SELECT auth.uid()), 'ad.deactivate') OR
    public.has_permission((SELECT auth.uid()), 'ad.delete')
  );

-- ==========================================================
-- SECTION 7: RLS — Fix advertisements_select_public
-- Existing policy did not exclude soft-deleted ads.
-- Rebuilt to include deleted_at IS NULL as canonical eligibility.
-- ==========================================================

DROP POLICY IF EXISTS "advertisements_select_public" ON advertisements;

CREATE POLICY "advertisements_select_public"
  ON advertisements
  FOR SELECT
  TO anon, authenticated
  USING (
    is_active   = true
    AND deleted_at IS NULL
    AND (start_date IS NULL OR start_date <= now())
    AND (end_date   IS NULL OR end_date   >= now())
  );

-- ==========================================================
-- SECTION 8: SECURITY — Remove insecure anonymous tracking INSERT
-- Replaces WITH CHECK (true) policies that allowed any anon client
-- to forge arbitrary impression/click events.
-- Server-side tracking API route (Step 3) will use service-role key.
-- ==========================================================

DROP POLICY IF EXISTS "ad_impressions_insert" ON ad_impressions;
DROP POLICY IF EXISTS "ad_clicks_insert"      ON ad_clicks;

-- ==========================================================
-- SECTION 9: Audit trigger for advertisement lifecycle events
-- Follows exact pattern of audit_article_changes() in 00019.
-- SECURITY DEFINER + explicit search_path to prevent hijacking.
-- ==========================================================

CREATE OR REPLACE FUNCTION public.audit_advertisement_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.log_audit_event(
      'AD_CREATED',
      'advertisements',
      NEW.id,
      (SELECT auth.uid()),
      NULL,
      jsonb_build_object(
        'title',     NEW.title,
        'placement', NEW.placement,
        'is_active', NEW.is_active
      )
    );

  ELSIF TG_OP = 'UPDATE' THEN

    -- Soft-delete: deleted_at transitioned NULL -> non-NULL
    IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
      PERFORM public.log_audit_event(
        'AD_DELETED',
        'advertisements',
        NEW.id,
        (SELECT auth.uid()),
        jsonb_build_object('deleted_at', OLD.deleted_at),
        jsonb_build_object('deleted_at', NEW.deleted_at)
      );

    -- Restore: deleted_at transitioned non-NULL -> NULL
    ELSIF OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL THEN
      PERFORM public.log_audit_event(
        'AD_RESTORED',
        'advertisements',
        NEW.id,
        (SELECT auth.uid()),
        jsonb_build_object('deleted_at', OLD.deleted_at),
        jsonb_build_object('deleted_at', NEW.deleted_at)
      );

    -- Activated
    ELSIF OLD.is_active = false AND NEW.is_active = true THEN
      PERFORM public.log_audit_event(
        'AD_ACTIVATED',
        'advertisements',
        NEW.id,
        (SELECT auth.uid()),
        jsonb_build_object('is_active', false),
        jsonb_build_object('is_active', true)
      );

    -- Deactivated
    ELSIF OLD.is_active = true AND NEW.is_active = false THEN
      PERFORM public.log_audit_event(
        'AD_DEACTIVATED',
        'advertisements',
        NEW.id,
        (SELECT auth.uid()),
        jsonb_build_object('is_active', true),
        jsonb_build_object('is_active', false)
      );

    -- Schedule change (start_date or end_date changed)
    ELSIF OLD.start_date IS DISTINCT FROM NEW.start_date
       OR OLD.end_date   IS DISTINCT FROM NEW.end_date THEN
      PERFORM public.log_audit_event(
        'AD_SCHEDULED',
        'advertisements',
        NEW.id,
        (SELECT auth.uid()),
        jsonb_build_object('start_date', OLD.start_date, 'end_date', OLD.end_date),
        jsonb_build_object('start_date', NEW.start_date, 'end_date', NEW.end_date)
      );

    -- Generic update (title, images, destination, etc.)
    ELSE
      PERFORM public.log_audit_event(
        'AD_UPDATED',
        'advertisements',
        NEW.id,
        (SELECT auth.uid()),
        jsonb_build_object('title', OLD.title, 'placement', OLD.placement),
        jsonb_build_object('title', NEW.title, 'placement', NEW.placement)
      );
    END IF;

  ELSIF TG_OP = 'DELETE' THEN
    -- Hard delete (should not normally occur with soft-delete in place)
    PERFORM public.log_audit_event(
      'AD_HARD_DELETED',
      'advertisements',
      OLD.id,
      (SELECT auth.uid()),
      jsonb_build_object('title', OLD.title, 'placement', OLD.placement),
      NULL
    );
  END IF;

  RETURN NULL;
END;
$$;

CREATE TRIGGER trigger_audit_advertisement_changes
  AFTER INSERT OR UPDATE OR DELETE
  ON advertisements
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_advertisement_changes();
