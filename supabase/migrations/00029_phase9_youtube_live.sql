-- ==========================================================
-- 00029_phase9_youtube_live.sql
-- Phase 9 Step 1: YouTube Live Manager — Database Foundation & Security Hardening
--
-- This migration is ADDITIVE, STRICT, and CONCURRENCY-SAFE.
-- Sections:
--  1. Concurrency-safe singleton constraint on youtube_live_config
--  2. DELETE prevention trigger for singleton protection
--  3. Automatic updated_at trigger
--  4. Audit trigger for YouTube Live lifecycle events (LIVE_CREATED, LIVE_UPDATED, LIVE_ACTIVATED, LIVE_DEACTIVATED)
--  5. RLS hardening with explicit WITH CHECK clause
-- ==========================================================

-- ==========================================================
-- SECTION 1: Concurrency-safe singleton constraint
-- Guarantees that at most 1 authoritative configuration row
-- can ever exist in the database, even under concurrent INSERT races.
-- ==========================================================

ALTER TABLE public.youtube_live_config
  ADD COLUMN IF NOT EXISTS is_singleton BOOLEAN NOT NULL DEFAULT true;

-- Enforce is_singleton must strictly be true
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_youtube_live_config_singleton'
  ) THEN
    ALTER TABLE public.youtube_live_config
      ADD CONSTRAINT chk_youtube_live_config_singleton CHECK (is_singleton = true);
  END IF;
END $$;

-- Concurrency-safe unique index at PostgreSQL transaction/MVCC/WAL level
CREATE UNIQUE INDEX IF NOT EXISTS uq_youtube_live_config_singleton
  ON public.youtube_live_config (is_singleton);

-- ==========================================================
-- SECTION 2: DELETE prevention trigger
-- Prevents deletion of the singleton configuration row
-- ==========================================================

CREATE OR REPLACE FUNCTION public.prevent_youtube_live_config_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Deleting the singleton youtube_live_config record is prohibited';
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trigger_prevent_youtube_live_config_delete ON public.youtube_live_config;
CREATE TRIGGER trigger_prevent_youtube_live_config_delete
  BEFORE DELETE ON public.youtube_live_config
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_youtube_live_config_delete();

-- ==========================================================
-- SECTION 3: Automatic updated_at trigger
-- ==========================================================

DROP TRIGGER IF EXISTS handle_youtube_live_config_updated_at ON public.youtube_live_config;
CREATE TRIGGER handle_youtube_live_config_updated_at
  BEFORE UPDATE ON public.youtube_live_config
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- ==========================================================
-- SECTION 4: Audit trigger for YouTube Live lifecycle events
-- SECURITY DEFINER with fixed search_path to prevent hijacking.
-- Determines actor from authenticated context, fallback to updated_by.
-- ==========================================================

CREATE OR REPLACE FUNCTION public.audit_youtube_live_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID;
BEGIN
  v_actor_id := COALESCE((SELECT auth.uid()), NEW.updated_by);

  IF TG_OP = 'INSERT' THEN
    PERFORM public.log_audit_event(
      'LIVE_CREATED',
      'youtube_live_config',
      NEW.id,
      v_actor_id,
      NULL,
      jsonb_build_object(
        'is_active', NEW.is_active,
        'youtube_url', NEW.youtube_url,
        'youtube_video_id', NEW.youtube_video_id,
        'title_kn', NEW.title_kn,
        'title_en', NEW.title_en
      )
    );
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    -- Activation state changes
    IF NEW.is_active = true AND (OLD.is_active IS NULL OR OLD.is_active = false) THEN
      PERFORM public.log_audit_event(
        'LIVE_ACTIVATED',
        'youtube_live_config',
        NEW.id,
        v_actor_id,
        jsonb_build_object('is_active', OLD.is_active),
        jsonb_build_object(
          'is_active', NEW.is_active,
          'youtube_url', NEW.youtube_url,
          'youtube_video_id', NEW.youtube_video_id,
          'title_kn', NEW.title_kn,
          'title_en', NEW.title_en
        )
      );
    ELSIF NEW.is_active = false AND OLD.is_active = true THEN
      PERFORM public.log_audit_event(
        'LIVE_DEACTIVATED',
        'youtube_live_config',
        NEW.id,
        v_actor_id,
        jsonb_build_object('is_active', OLD.is_active),
        jsonb_build_object('is_active', NEW.is_active)
      );
    ELSE
      -- Content or metadata updates while active state unchanged
      PERFORM public.log_audit_event(
        'LIVE_UPDATED',
        'youtube_live_config',
        NEW.id,
        v_actor_id,
        jsonb_build_object(
          'youtube_url', OLD.youtube_url,
          'youtube_video_id', OLD.youtube_video_id,
          'title_kn', OLD.title_kn,
          'title_en', OLD.title_en
        ),
        jsonb_build_object(
          'youtube_url', NEW.youtube_url,
          'youtube_video_id', NEW.youtube_video_id,
          'title_kn', NEW.title_kn,
          'title_en', NEW.title_en
        )
      );
    END IF;
    RETURN NEW;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trigger_audit_youtube_live_changes ON public.youtube_live_config;
CREATE TRIGGER trigger_audit_youtube_live_changes
  AFTER INSERT OR UPDATE ON public.youtube_live_config
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_youtube_live_changes();

-- ==========================================================
-- SECTION 5: RLS hardening
-- Explicit WITH CHECK ensures updating users must hold live.manage
-- ==========================================================

DROP POLICY IF EXISTS "youtube_update" ON public.youtube_live_config;
CREATE POLICY "youtube_update"
  ON public.youtube_live_config
  FOR UPDATE
  TO authenticated
  USING (public.has_permission((SELECT auth.uid()), 'live.manage'))
  WITH CHECK (public.has_permission((SELECT auth.uid()), 'live.manage'));
