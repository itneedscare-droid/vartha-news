-- ====================================================================
-- Migration: 00031_phase11_audit_analytics.sql
-- Description: Phase 11.1 Audit Log & Analytics Foundation
-- Author: Vartha Newsroom Architecture
-- ====================================================================

-- --------------------------------------------------------------------
-- SECTION 1: Audit Metadata Sanitization Engine
-- --------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.sanitize_audit_metadata(p_data JSONB)
RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_banned_keys TEXT[] := ARRAY[
    'password', 'passwd', 'secret', 'token', 'access_token', 'refresh_token',
    'api_key', 'apikey', 'service_role_key', 'authorization', 'cookie',
    'session', 'voter_token', 'voter_token_hash', 'credit_card', 'card_number'
  ];
  v_type TEXT;
BEGIN
  IF p_data IS NULL THEN
    RETURN NULL;
  END IF;

  v_type := jsonb_typeof(p_data);

  IF v_type = 'object' THEN
    RETURN (
      SELECT COALESCE(
        jsonb_object_agg(
          key,
          CASE
            WHEN lower(key) = ANY(v_banned_keys) THEN '"[REDACTED]"'::jsonb
            ELSE public.sanitize_audit_metadata(value)
          END
        ),
        '{}'::jsonb
      )
      FROM jsonb_each(p_data)
    );
  ELSIF v_type = 'array' THEN
    RETURN (
      SELECT COALESCE(
        jsonb_agg(public.sanitize_audit_metadata(elem)),
        '[]'::jsonb
      )
      FROM jsonb_array_elements(p_data) elem
    );
  ELSE
    RETURN p_data;
  END IF;
END;
$$;

-- --------------------------------------------------------------------
-- SECTION 2: Audit Log Table Extensions, Indexes & Table Privileges
-- --------------------------------------------------------------------

ALTER TABLE public.audit_log
  ADD COLUMN IF NOT EXISTS occurred_at TIMESTAMPTZ DEFAULT now(),
  ADD COLUMN IF NOT EXISTS actor_role TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'success',
  ADD COLUMN IF NOT EXISTS request_path TEXT;

-- Backfill occurred_at for existing rows
UPDATE public.audit_log
SET occurred_at = created_at
WHERE occurred_at IS NULL;

-- Additional performance indexes for multi-faceted querying
CREATE INDEX IF NOT EXISTS idx_audit_log_occurred_at ON public.audit_log(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_entity_time ON public.audit_log(entity_type, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_actor_time ON public.audit_log(actor_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_event_time ON public.audit_log(event_type, occurred_at DESC);

-- Explicit PostgreSQL table privilege lockdown (application-role append-only protection)
REVOKE ALL ON TABLE public.audit_log FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.audit_log TO authenticated;

-- --------------------------------------------------------------------
-- SECTION 3: Upgrade Central log_audit_event Function
-- --------------------------------------------------------------------

-- Drop obsolete 7-parameter signature to prevent ambiguous function resolution
DROP FUNCTION IF EXISTS public.log_audit_event(TEXT, TEXT, UUID, UUID, JSONB, JSONB, JSONB);

CREATE OR REPLACE FUNCTION public.log_audit_event(
  p_event_type TEXT,
  p_entity_type TEXT,
  p_entity_id UUID,
  p_actor_id UUID,
  p_old_data JSONB DEFAULT NULL,
  p_new_data JSONB DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb,
  p_actor_role TEXT DEFAULT NULL,
  p_status TEXT DEFAULT 'success',
  p_request_path TEXT DEFAULT NULL
) RETURNS UUID AS $$
DECLARE
  v_id UUID;
  v_actor_role TEXT := p_actor_role;
  v_clean_path TEXT := NULL;
  v_sanitized_meta JSONB;
  v_sanitized_old JSONB;
  v_sanitized_new JSONB;
BEGIN
  -- Automatically capture actor role snapshot from profiles if not explicitly supplied
  IF v_actor_role IS NULL AND p_actor_id IS NOT NULL THEN
    SELECT role INTO v_actor_role
    FROM public.profiles
    WHERE id = p_actor_id;
  END IF;

  -- Ensure metadata, old_data, and new_data are stripped of sensitive keys
  v_sanitized_meta := public.sanitize_audit_metadata(COALESCE(p_metadata, '{}'::jsonb));
  v_sanitized_old := public.sanitize_audit_metadata(p_old_data);
  v_sanitized_new := public.sanitize_audit_metadata(p_new_data);

  -- Sanitize request path: retain only pathname, stripping any query string and fragments
  IF p_request_path IS NOT NULL THEN
    v_clean_path := substring(split_part(split_part(p_request_path, '?', 1), '#', 1) from 1 for 500);
  END IF;

  INSERT INTO public.audit_log (
    event_type,
    entity_type,
    entity_id,
    actor_id,
    actor_role,
    old_data,
    new_data,
    metadata,
    status,
    request_path,
    occurred_at,
    created_at
  )
  VALUES (
    p_event_type,
    p_entity_type,
    p_entity_id,
    p_actor_id,
    v_actor_role,
    v_sanitized_old,
    v_sanitized_new,
    v_sanitized_meta,
    COALESCE(p_status, 'success'),
    v_clean_path,
    now(),
    now()
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Revoke direct execution from public/anon/authenticated to prevent audit forgery
REVOKE EXECUTE ON FUNCTION public.log_audit_event(TEXT, TEXT, UUID, UUID, JSONB, JSONB, JSONB, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

-- --------------------------------------------------------------------
-- SECTION 4: Comprehensive Audit Triggers (Article Lifecycle, Media, Social)
-- --------------------------------------------------------------------

-- 4.1 Enhanced Article Audit Trigger
CREATE OR REPLACE FUNCTION public.audit_article_changes() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.log_audit_event('ARTICLE_CREATED', 'articles', NEW.id, (SELECT auth.uid()), NULL, row_to_json(NEW)::jsonb);
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.status IS DISTINCT FROM NEW.status THEN
      PERFORM public.log_audit_event(
        CASE NEW.status
          WHEN 'submitted' THEN 'ARTICLE_SUBMITTED'
          WHEN 'approved' THEN 'ARTICLE_APPROVED'
          WHEN 'changes_requested' THEN 'ARTICLE_CHANGES_REQUESTED'
          WHEN 'scheduled' THEN 'ARTICLE_SCHEDULED'
          WHEN 'published' THEN 'ARTICLE_PUBLISHED'
          WHEN 'unpublished' THEN 'ARTICLE_UNPUBLISHED'
          WHEN 'archived' THEN 'ARTICLE_ARCHIVED'
          WHEN 'deleted' THEN 'ARTICLE_DELETED'
          WHEN 'retracted' THEN 'ARTICLE_RETRACTED'
          ELSE 'ARTICLE_STATUS_CHANGED'
        END,
        'articles', NEW.id, (SELECT auth.uid()), jsonb_build_object('status', OLD.status), jsonb_build_object('status', NEW.status)
      );
    ELSIF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
      PERFORM public.log_audit_event('ARTICLE_DELETED', 'articles', NEW.id, (SELECT auth.uid()));
    ELSIF OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL THEN
      PERFORM public.log_audit_event('ARTICLE_RESTORED', 'articles', NEW.id, (SELECT auth.uid()));
    ELSIF OLD.title IS DISTINCT FROM NEW.title OR OLD.content IS DISTINCT FROM NEW.content THEN
      PERFORM public.log_audit_event('ARTICLE_EDITED', 'articles', NEW.id, (SELECT auth.uid()));
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM public.log_audit_event('ARTICLE_PERMANENTLY_DELETED', 'articles', OLD.id, (SELECT auth.uid()));
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 4.2 Enhanced Media Audit Trigger (Upload & Delete)
CREATE OR REPLACE FUNCTION public.audit_media_changes() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.log_audit_event(
      'MEDIA_UPLOADED',
      'media',
      NEW.id,
      COALESCE(NEW.uploaded_by, (SELECT auth.uid())),
      NULL,
      jsonb_build_object('file_name', NEW.file_name, 'media_type', NEW.media_type, 'file_size', NEW.file_size)
    );
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM public.log_audit_event('MEDIA_DELETED', 'media', OLD.id, (SELECT auth.uid()), row_to_json(OLD)::jsonb, NULL);
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trigger_audit_media_changes ON public.media;
CREATE TRIGGER trigger_audit_media_changes
  AFTER INSERT OR DELETE ON public.media
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_media_changes();

-- 4.3 Social Posts Audit Trigger
CREATE OR REPLACE FUNCTION public.audit_social_post_changes() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.log_audit_event(
      'SOCIAL_POST_CREATED',
      'social_posts',
      NEW.id,
      COALESCE(NEW.created_by, (SELECT auth.uid())),
      NULL,
      jsonb_build_object('status', NEW.status, 'article_id', NEW.article_id, 'social_account_id', NEW.social_account_id)
    );
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.status IS DISTINCT FROM NEW.status THEN
      PERFORM public.log_audit_event(
        CASE UPPER(NEW.status)
          WHEN 'APPROVED' THEN 'SOCIAL_POST_APPROVED'
          WHEN 'PUBLISHED' THEN 'SOCIAL_POST_PUBLISHED'
          WHEN 'FAILED' THEN 'SOCIAL_POST_FAILED'
          WHEN 'SCHEDULED' THEN 'SOCIAL_POST_SCHEDULED'
          ELSE 'SOCIAL_POST_STATUS_CHANGED'
        END,
        'social_posts',
        NEW.id,
        (SELECT auth.uid()),
        jsonb_build_object('status', OLD.status),
        jsonb_build_object('status', NEW.status, 'failure_message_safe', NEW.failure_message_safe)
      );
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM public.log_audit_event('SOCIAL_POST_DELETED', 'social_posts', OLD.id, (SELECT auth.uid()));
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trigger_audit_social_post_changes ON public.social_posts;
CREATE TRIGGER trigger_audit_social_post_changes
  AFTER INSERT OR UPDATE OR DELETE ON public.social_posts
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_social_post_changes();

-- --------------------------------------------------------------------
-- SECTION 5: Operational Analytics Events Table
-- --------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.analytics_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  event_name TEXT NOT NULL,
  entity_type TEXT,
  entity_id UUID,
  session_id TEXT,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  locale TEXT NOT NULL DEFAULT 'kn',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  source TEXT NOT NULL DEFAULT 'web',

  CONSTRAINT check_analytics_event_name CHECK (
    event_name IN (
      -- Public events
      'page_view', 'article_view', 'article_share', 'article_open', 'search',
      'poll_view', 'poll_vote', 'citizen_tip_started', 'citizen_tip_submitted',
      -- Editorial / internal events
      'article_created', 'article_published', 'article_updated', 'article_status_changed'
    )
  ),
  CONSTRAINT check_analytics_entity_type CHECK (
    entity_type IS NULL OR entity_type IN (
      'article', 'poll', 'tip', 'ad', 'category', 'search', 'page', 'social'
    )
  ),
  CONSTRAINT check_analytics_locale CHECK (locale IN ('kn', 'en')),
  CONSTRAINT check_analytics_source CHECK (source IN ('web', 'android', 'system', 'mobile', 'admin')),
  CONSTRAINT check_analytics_session_id CHECK (
    session_id IS NULL OR (length(session_id) <= 64 AND session_id ~ '^[a-zA-Z0-9_\-]+$')
  )
);

-- Ensure source constraint includes mobile and admin
ALTER TABLE public.analytics_events DROP CONSTRAINT IF EXISTS check_analytics_source;
ALTER TABLE public.analytics_events ADD CONSTRAINT check_analytics_source CHECK (source IN ('web', 'android', 'system', 'mobile', 'admin'));

-- Indexes tailored for operational aggregations and query performance
CREATE INDEX IF NOT EXISTS idx_analytics_events_occurred_at ON public.analytics_events(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_name_time ON public.analytics_events(event_name, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_entity_time ON public.analytics_events(entity_id, occurred_at DESC) WHERE entity_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_analytics_events_user_time ON public.analytics_events(user_id, occurred_at DESC) WHERE user_id IS NOT NULL;

-- --------------------------------------------------------------------
-- SECTION 6: Analytics RLS Security, Table Privileges & Immutability Policies
-- --------------------------------------------------------------------

ALTER TABLE public.analytics_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analytics_events FORCE ROW LEVEL SECURITY;

-- SELECT: Only authorized staff with analytics.view permission (Chief Editor)
DROP POLICY IF EXISTS "analytics_events_select" ON public.analytics_events;
CREATE POLICY "analytics_events_select" ON public.analytics_events
  FOR SELECT TO authenticated
  USING (public.has_permission((SELECT auth.uid()), 'analytics.view'));

-- Direct INSERT: Denied for both anon and authenticated to prevent forgery
DROP POLICY IF EXISTS "analytics_events_insert" ON public.analytics_events;
CREATE POLICY "analytics_events_insert" ON public.analytics_events
  FOR INSERT TO anon, authenticated
  WITH CHECK (false);

-- Explicit PostgreSQL table privilege lockdown (application-role append-only protection)
REVOKE ALL ON TABLE public.analytics_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.analytics_events TO authenticated;

-- --------------------------------------------------------------------
-- SECTION 7: Controlled Analytics Event Ingestion RPC
-- --------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.record_analytics_event(
  p_event_name TEXT,
  p_entity_type TEXT DEFAULT NULL,
  p_entity_id UUID DEFAULT NULL,
  p_session_id TEXT DEFAULT NULL,
  p_locale TEXT DEFAULT 'kn',
  p_metadata JSONB DEFAULT '{}'::jsonb,
  p_source TEXT DEFAULT 'web'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_caller_role TEXT := auth.role();
  v_is_service BOOLEAN := (v_caller_role = 'service_role');
  v_sanitized_meta JSONB;
  v_id UUID;
  v_public_whitelist TEXT[] := ARRAY[
    'page_view', 'article_view', 'article_share', 'article_open', 'search',
    'poll_view', 'poll_vote', 'citizen_tip_started', 'citizen_tip_submitted'
  ];
  v_editorial_whitelist TEXT[] := ARRAY[
    'article_created', 'article_published', 'article_updated', 'article_status_changed'
  ];
BEGIN
  -- 1. Whitelist & Strict Role-Based Authorization
  IF p_event_name = ANY(v_public_whitelist) THEN
    -- Public events are allowed for all callers (anonymous and authenticated)
    NULL;
  ELSIF p_event_name = ANY(v_editorial_whitelist) THEN
    -- Editorial events strictly require authenticated staff identity or service role
    IF v_caller_id IS NULL AND NOT v_is_service THEN
      RAISE EXCEPTION 'Unauthorized: Editorial analytics events require authenticated staff session.';
    END IF;

    -- If called by an authenticated user, enforce granular least-privilege permissions
    IF NOT v_is_service THEN
      IF p_event_name = 'article_published' THEN
        IF NOT public.has_permission(v_caller_id, 'article.publish') THEN
          RAISE EXCEPTION 'Forbidden: Insufficient permission to record article_published (requires article.publish).';
        END IF;
      ELSIF p_event_name = 'article_created' THEN
        IF NOT public.has_permission(v_caller_id, 'article.create') THEN
          RAISE EXCEPTION 'Forbidden: Insufficient permission to record article_created (requires article.create).';
        END IF;
      ELSIF p_event_name = 'article_updated' THEN
        IF NOT (
          public.has_permission(v_caller_id, 'article.edit') OR
          public.has_permission(v_caller_id, 'article.edit_own')
        ) THEN
          RAISE EXCEPTION 'Forbidden: Insufficient permission to record article_updated (requires article.edit or article.edit_own).';
        END IF;
      ELSIF p_event_name = 'article_status_changed' THEN
        IF NOT (
          public.has_permission(v_caller_id, 'article.edit') OR
          public.has_permission(v_caller_id, 'article.edit_own') OR
          public.has_permission(v_caller_id, 'article.publish')
        ) THEN
          RAISE EXCEPTION 'Forbidden: Insufficient permission to record article_status_changed (requires editorial privileges).';
        END IF;
      END IF;
    END IF;
  ELSE
    RAISE EXCEPTION 'Invalid analytics event name: %', p_event_name;
  END IF;

  -- 2. String lengths and payload size limits
  IF length(p_event_name) > 64 THEN
    RAISE EXCEPTION 'Event name exceeds maximum allowed length (64 characters).';
  END IF;

  IF p_metadata IS NOT NULL AND length(p_metadata::text) > 4096 THEN
    RAISE EXCEPTION 'Analytics metadata exceeds maximum allowed payload of 4096 bytes.';
  END IF;

  -- 3. Session ID validation (max 64 chars, safe characters only)
  IF p_session_id IS NOT NULL THEN
    IF length(p_session_id) > 64 OR p_session_id !~ '^[a-zA-Z0-9_\-]+$' THEN
      RAISE EXCEPTION 'Invalid session identifier format.';
    END IF;
  END IF;

  -- 4. Entity type validation & semantic matching
  IF p_entity_type IS NOT NULL THEN
    IF length(p_entity_type) > 32 OR p_entity_type NOT IN ('article', 'poll', 'tip', 'ad', 'category', 'search', 'page', 'social') THEN
      RAISE EXCEPTION 'Invalid entity type: %', p_entity_type;
    END IF;

    -- Enforce semantic matching between event name and entity type
    IF p_event_name IN ('article_view', 'article_share', 'article_open', 'article_created', 'article_published', 'article_updated', 'article_status_changed') AND p_entity_type <> 'article' THEN
      RAISE EXCEPTION 'Mismatched entity type % for event %', p_entity_type, p_event_name;
    END IF;

    IF p_event_name IN ('poll_view', 'poll_vote') AND p_entity_type <> 'poll' THEN
      RAISE EXCEPTION 'Mismatched entity type % for event %', p_entity_type, p_event_name;
    END IF;

    IF p_event_name IN ('citizen_tip_started', 'citizen_tip_submitted') AND p_entity_type <> 'tip' THEN
      RAISE EXCEPTION 'Mismatched entity type % for event %', p_entity_type, p_event_name;
    END IF;
  END IF;

  -- 5. Locale and Source validation & Spoofing Guards
  IF p_locale IS NOT NULL AND p_locale NOT IN ('kn', 'en') THEN
    RAISE EXCEPTION 'Invalid locale: %. Only kn and en are supported.', p_locale;
  END IF;

  IF p_source IS NOT NULL AND p_source NOT IN ('web', 'android', 'system', 'mobile', 'admin') THEN
    RAISE EXCEPTION 'Invalid source: %', p_source;
  END IF;

  -- Source spoofing protection: source='admin' requires authenticated staff session
  IF p_source = 'admin' AND (v_caller_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = v_caller_id AND role IN ('reporter', 'editor', 'chief_editor') AND is_active = true
  )) THEN
    RAISE EXCEPTION 'Forbidden: admin source requires active authenticated staff session.';
  END IF;

  -- Source spoofing protection: source='system' is reserved for backend/service role execution
  IF p_source = 'system' AND NOT v_is_service THEN
    RAISE EXCEPTION 'Forbidden: system source is reserved for backend service operations.';
  END IF;

  -- 6. Sanitize metadata to strip any sensitive keys
  v_sanitized_meta := public.sanitize_audit_metadata(COALESCE(p_metadata, '{}'::jsonb));

  -- 7. Insert event (user_id is strictly derived from auth.uid(), preventing impersonation)
  INSERT INTO public.analytics_events (
    event_name,
    entity_type,
    entity_id,
    session_id,
    user_id,
    locale,
    metadata,
    source,
    occurred_at
  )
  VALUES (
    p_event_name,
    p_entity_type,
    p_entity_id,
    p_session_id,
    v_caller_id,
    COALESCE(p_locale, 'kn'),
    v_sanitized_meta,
    COALESCE(p_source, 'web'),
    now()
  )
  RETURNING id INTO v_id;

  RETURN jsonb_build_object(
    'success', true,
    'id', v_id
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_analytics_event TO anon, authenticated;
