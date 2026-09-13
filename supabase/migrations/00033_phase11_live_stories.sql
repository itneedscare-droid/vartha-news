-- ====================================================================
-- Migration: 00033_phase11_live_stories.sql
-- Description: Phase 11.3 Step 1 — Live Stories / Event Coverage Foundation
-- Tables:
--   1. public.live_stories
--   2. public.live_story_updates
--   3. public.live_story_update_versions (Immutable Edit History)
-- Features:
--   - Granular RBAC Permissions (live_story.view, live_story.create, etc.)
--   - Concurrency locking with monotonic sequence numbers (FOR UPDATE on parent story)
--   - Idempotency protection for rapid updates
--   - Full Audit Log & Analytics events integration
--   - Secure RLS policies & Application-role privileges (anti-tampering)
-- ====================================================================

-- --------------------------------------------------------------------
-- SECTION 1: Table Definitions & Foreign Key Constraints
-- --------------------------------------------------------------------

-- 1.1 Main Live Stories Table
CREATE TABLE IF NOT EXISTS public.live_stories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID REFERENCES public.articles(id) ON DELETE SET NULL,
  title_kn TEXT NOT NULL,
  title_en TEXT,
  slug TEXT UNIQUE NOT NULL,
  description_kn TEXT NOT NULL,
  description_en TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'live', 'closed', 'archived', 'deleted')),
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  thumbnail_url TEXT,
  is_featured BOOLEAN NOT NULL DEFAULT false,
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  archived_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  updated_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1.2 Public Metadata Allowlist Filter (Strips internal notes, tokens, phone numbers, and staff IDs)
CREATE OR REPLACE FUNCTION public.filter_public_metadata(p_meta JSONB)
RETURNS JSONB
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT COALESCE(
    (
      SELECT jsonb_object_agg(key, value)
      FROM jsonb_each(p_meta)
      WHERE key IN ('public_label', 'source_credit', 'quote_author', 'fact_source')
    ),
    '{}'::jsonb
  );
$$;

-- 1.3 Live Story Updates (Chronological timeline entries)
CREATE TABLE IF NOT EXISTS public.live_story_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  live_story_id UUID NOT NULL REFERENCES public.live_stories(id) ON DELETE CASCADE,
  sequence_number INTEGER NOT NULL,
  title_kn TEXT,
  title_en TEXT,
  body_kn TEXT NOT NULL,
  body_en TEXT,
  update_type TEXT NOT NULL DEFAULT 'text' CHECK (update_type IN ('text', 'photo', 'video', 'quote', 'alert', 'fact_update', 'correction')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'retracted')),
  is_breaking BOOLEAN NOT NULL DEFAULT false,
  is_pinned BOOLEAN NOT NULL DEFAULT false,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at TIMESTAMPTZ,
  retracted_at TIMESTAMPTZ,
  retracted_by UUID REFERENCES public.profiles(id),
  retraction_reason TEXT,
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  updated_by UUID REFERENCES public.profiles(id),
  media_id UUID REFERENCES public.media(id) ON DELETE SET NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  idempotency_key TEXT,
  public_metadata JSONB GENERATED ALWAYS AS (public.filter_public_metadata(metadata)) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_live_story_updates_seq UNIQUE (live_story_id, sequence_number)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_live_story_updates_idempotency
  ON public.live_story_updates (live_story_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- 1.4 Immutable Live Story Update Versions (Revision history when published updates are edited)
CREATE TABLE IF NOT EXISTS public.live_story_update_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  update_id UUID NOT NULL REFERENCES public.live_story_updates(id) ON DELETE CASCADE,
  live_story_id UUID NOT NULL REFERENCES public.live_stories(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  title_kn TEXT,
  title_en TEXT,
  body_kn TEXT NOT NULL,
  body_en TEXT,
  update_type TEXT NOT NULL,
  is_breaking BOOLEAN NOT NULL DEFAULT false,
  is_pinned BOOLEAN NOT NULL DEFAULT false,
  media_id UUID REFERENCES public.media(id) ON DELETE SET NULL,
  edited_by UUID NOT NULL REFERENCES public.profiles(id),
  change_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_live_story_update_versions UNIQUE (update_id, version_number)
);

-- --------------------------------------------------------------------
-- SECTION 2: Triggers & Performance Indexes
-- --------------------------------------------------------------------

-- Apply updated_at trigger
DROP TRIGGER IF EXISTS trigger_handle_updated_at_live_stories ON public.live_stories;
CREATE TRIGGER trigger_handle_updated_at_live_stories
  BEFORE UPDATE ON public.live_stories
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trigger_handle_updated_at_live_story_updates ON public.live_story_updates;
CREATE TRIGGER trigger_handle_updated_at_live_story_updates
  BEFORE UPDATE ON public.live_story_updates
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- Indexes for live_stories
CREATE INDEX IF NOT EXISTS idx_live_stories_slug ON public.live_stories(slug);
CREATE INDEX IF NOT EXISTS idx_live_stories_status ON public.live_stories(status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_live_stories_featured ON public.live_stories(is_featured, published_at DESC) WHERE status IN ('live', 'closed', 'archived') AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_live_stories_category ON public.live_stories(category_id);
CREATE INDEX IF NOT EXISTS idx_live_stories_article ON public.live_stories(article_id) WHERE article_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_live_stories_created_by ON public.live_stories(created_by);

-- Indexes for live_story_updates
CREATE INDEX IF NOT EXISTS idx_live_story_updates_story_seq ON public.live_story_updates(live_story_id, sequence_number DESC);
CREATE INDEX IF NOT EXISTS idx_live_story_updates_public ON public.live_story_updates(live_story_id, occurred_at DESC) WHERE status = 'published';
CREATE INDEX IF NOT EXISTS idx_live_story_updates_pinned ON public.live_story_updates(live_story_id, is_pinned) WHERE is_pinned = true;
CREATE INDEX IF NOT EXISTS idx_live_story_updates_created_by ON public.live_story_updates(created_by);

-- Indexes for live_story_update_versions
CREATE INDEX IF NOT EXISTS idx_live_story_update_versions_lookup ON public.live_story_update_versions(update_id, version_number DESC);
CREATE INDEX IF NOT EXISTS idx_live_story_update_versions_story ON public.live_story_update_versions(live_story_id);

-- --------------------------------------------------------------------
-- SECTION 3: Permissions Seeding
-- --------------------------------------------------------------------

INSERT INTO public.permissions (code, description, category)
VALUES
  ('live_story.view', 'View live stories and update streams in CMS', 'live_stories'),
  ('live_story.create', 'Create live story drafts', 'live_stories'),
  ('live_story.edit', 'Edit live story metadata and configuration', 'live_stories'),
  ('live_story.publish', 'Publish, start, close, and archive live stories', 'live_stories'),
  ('live_story.delete', 'Soft-delete live stories', 'live_stories'),
  ('live_story.manage', 'Full management oversight over live stories and events', 'live_stories'),
  ('live_story.update_create', 'Create draft updates for live stories', 'live_stories'),
  ('live_story.update_edit', 'Edit draft or published live story updates', 'live_stories'),
  ('live_story.update_publish', 'Publish updates immediately to live stream', 'live_stories'),
  ('live_story.retract', 'Retract published live story updates', 'live_stories')
ON CONFLICT (code) DO UPDATE
  SET description = EXCLUDED.description,
      category = EXCLUDED.category;

-- Reporter permissions (L1: draft story, draft update, view)
INSERT INTO public.role_permissions (role, permission_code)
VALUES
  ('reporter', 'live_story.view'),
  ('reporter', 'live_story.create'),
  ('reporter', 'live_story.update_create')
ON CONFLICT (role, permission_code) DO NOTHING;

-- Editor permissions (L2: reporter + edit story, edit update, publish updates)
INSERT INTO public.role_permissions (role, permission_code)
VALUES
  ('editor', 'live_story.view'),
  ('editor', 'live_story.create'),
  ('editor', 'live_story.update_create'),
  ('editor', 'live_story.edit'),
  ('editor', 'live_story.update_edit'),
  ('editor', 'live_story.update_publish')
ON CONFLICT (role, permission_code) DO NOTHING;

-- Chief Editor permissions (L3: all live story permissions)
INSERT INTO public.role_permissions (role, permission_code)
VALUES
  ('chief_editor', 'live_story.view'),
  ('chief_editor', 'live_story.create'),
  ('chief_editor', 'live_story.edit'),
  ('chief_editor', 'live_story.publish'),
  ('chief_editor', 'live_story.delete'),
  ('chief_editor', 'live_story.manage'),
  ('chief_editor', 'live_story.update_create'),
  ('chief_editor', 'live_story.update_edit'),
  ('chief_editor', 'live_story.update_publish'),
  ('chief_editor', 'live_story.retract')
ON CONFLICT (role, permission_code) DO NOTHING;

-- --------------------------------------------------------------------
-- SECTION 4: Analytics Constraints & Event Ingestion Expansion
-- --------------------------------------------------------------------

ALTER TABLE public.analytics_events DROP CONSTRAINT IF EXISTS check_analytics_event_name;
ALTER TABLE public.analytics_events ADD CONSTRAINT check_analytics_event_name CHECK (
  event_name IN (
    'page_view', 'article_view', 'article_share', 'article_open',
    'article_created', 'article_published', 'article_updated', 'article_status_changed',
    'search', 'poll_view', 'poll_vote', 'citizen_tip_started', 'citizen_tip_submitted',
    'live_story_view', 'live_story_update_view', 'live_story_open', 'live_story_share',
    'live_story_created', 'live_story_published', 'live_story_closed'
  )
);

ALTER TABLE public.analytics_events DROP CONSTRAINT IF EXISTS check_analytics_entity_type;
ALTER TABLE public.analytics_events ADD CONSTRAINT check_analytics_entity_type CHECK (
  entity_type IS NULL OR entity_type IN (
    'article', 'poll', 'tip', 'ad', 'category', 'search', 'page', 'social',
    'live_story', 'live_story_update'
  )
);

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
    'poll_view', 'poll_vote', 'citizen_tip_started', 'citizen_tip_submitted',
    'live_story_view', 'live_story_update_view', 'live_story_open', 'live_story_share'
  ];
  v_editorial_whitelist TEXT[] := ARRAY[
    'article_created', 'article_published', 'article_updated', 'article_status_changed',
    'live_story_created', 'live_story_published', 'live_story_closed'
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
      ELSIF p_event_name = 'live_story_created' THEN
        IF NOT public.has_permission(v_caller_id, 'live_story.create') THEN
          RAISE EXCEPTION 'Forbidden: Insufficient permission to record live_story_created (requires live_story.create).';
        END IF;
      ELSIF p_event_name IN ('live_story_published', 'live_story_closed') THEN
        IF NOT public.has_permission(v_caller_id, 'live_story.publish') THEN
          RAISE EXCEPTION 'Forbidden: Insufficient permission to record % (requires live_story.publish).', p_event_name;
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
    IF length(p_entity_type) > 32 OR p_entity_type NOT IN ('article', 'poll', 'tip', 'ad', 'category', 'search', 'page', 'social', 'live_story', 'live_story_update') THEN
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

    IF p_event_name IN ('live_story_view', 'live_story_open', 'live_story_share', 'live_story_created', 'live_story_published', 'live_story_closed') AND p_entity_type <> 'live_story' THEN
      RAISE EXCEPTION 'Mismatched entity type % for event %', p_entity_type, p_event_name;
    END IF;

    IF p_event_name = 'live_story_update_view' AND p_entity_type <> 'live_story_update' THEN
      RAISE EXCEPTION 'Mismatched entity type % for event %', p_entity_type, p_event_name;
    END IF;
  END IF;

  -- 5. Locale and Source validation & Spoofing Guards
  IF p_locale NOT IN ('kn', 'en') THEN
    RAISE EXCEPTION 'Invalid locale: %. Only "kn" or "en" allowed.', p_locale;
  END IF;

  IF p_source NOT IN ('web', 'android', 'system', 'mobile', 'admin') THEN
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

  -- 6. PII & Sensitive Key Sanitization
  v_sanitized_meta := public.sanitize_audit_metadata(p_metadata);

  -- 7. Persist Event with Immutable Server Timestamps & Kernel Identity Derivation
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
    COALESCE(v_sanitized_meta, '{}'::jsonb),
    COALESCE(p_source, 'web'),
    now()
  )
  RETURNING id INTO v_id;

  RETURN jsonb_build_object('success', true, 'id', v_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_analytics_event TO anon, authenticated;


-- --------------------------------------------------------------------
-- SECTION 5: Row Level Security & Application Privileges Lockdown
-- --------------------------------------------------------------------

ALTER TABLE public.live_stories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_stories FORCE ROW LEVEL SECURITY;

ALTER TABLE public.live_story_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_story_updates FORCE ROW LEVEL SECURITY;

ALTER TABLE public.live_story_update_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_story_update_versions FORCE ROW LEVEL SECURITY;

-- Revoke direct modification privileges from application roles
REVOKE ALL ON TABLE public.live_stories FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.live_story_updates FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.live_story_update_versions FROM PUBLIC, anon, authenticated;

-- Grant selective SELECT privileges
GRANT SELECT ON TABLE public.live_stories TO authenticated;
GRANT SELECT ON TABLE public.live_story_updates TO authenticated;
GRANT SELECT ON TABLE public.live_story_update_versions TO authenticated;

GRANT SELECT (
  id, article_id, title_kn, title_en, slug, description_kn, description_en,
  status, category_id, thumbnail_url, is_featured, starts_at, ends_at,
  published_at, closed_at, archived_at, deleted_at, created_at, updated_at
) ON TABLE public.live_stories TO anon;

GRANT SELECT (
  id, live_story_id, sequence_number, title_kn, title_en, body_kn, body_en,
  update_type, status, is_breaking, is_pinned, occurred_at, published_at,
  media_id, public_metadata, created_at, updated_at
) ON TABLE public.live_story_updates TO anon;

-- Note: live_story_update_versions is NOT granted to anon (strictly private edit history)

-- Policies for public.live_stories
DROP POLICY IF EXISTS "live_stories_select_staff" ON public.live_stories;
CREATE POLICY "live_stories_select_staff" ON public.live_stories
  FOR SELECT TO authenticated
  USING (
    public.has_permission((SELECT auth.uid()), 'live_story.view')
    OR (status IN ('live', 'closed', 'archived') AND deleted_at IS NULL)
  );

DROP POLICY IF EXISTS "live_stories_select_public" ON public.live_stories;
CREATE POLICY "live_stories_select_public" ON public.live_stories
  FOR SELECT TO anon
  USING (status IN ('live', 'closed', 'archived') AND deleted_at IS NULL);

DROP POLICY IF EXISTS "live_stories_insert_block" ON public.live_stories;
CREATE POLICY "live_stories_insert_block" ON public.live_stories
  FOR INSERT TO anon, authenticated
  WITH CHECK (false);

DROP POLICY IF EXISTS "live_stories_update_block" ON public.live_stories;
CREATE POLICY "live_stories_update_block" ON public.live_stories
  FOR UPDATE TO anon, authenticated
  USING (false);

DROP POLICY IF EXISTS "live_stories_delete_block" ON public.live_stories;
CREATE POLICY "live_stories_delete_block" ON public.live_stories
  FOR DELETE TO anon, authenticated
  USING (false);

-- Policies for public.live_story_updates
DROP POLICY IF EXISTS "live_story_updates_select_staff" ON public.live_story_updates;
CREATE POLICY "live_story_updates_select_staff" ON public.live_story_updates
  FOR SELECT TO authenticated
  USING (
    public.has_permission((SELECT auth.uid()), 'live_story.view')
    OR (
      status = 'published'
      AND EXISTS (
        SELECT 1 FROM public.live_stories s
        WHERE s.id = live_story_updates.live_story_id
          AND s.status IN ('live', 'closed', 'archived')
          AND s.deleted_at IS NULL
      )
    )
  );

DROP POLICY IF EXISTS "live_story_updates_select_public" ON public.live_story_updates;
CREATE POLICY "live_story_updates_select_public" ON public.live_story_updates
  FOR SELECT TO anon
  USING (
    status = 'published'
    AND EXISTS (
      SELECT 1 FROM public.live_stories s
      WHERE s.id = live_story_updates.live_story_id
        AND s.status IN ('live', 'closed', 'archived')
        AND s.deleted_at IS NULL
    )
  );

DROP POLICY IF EXISTS "live_story_updates_insert_block" ON public.live_story_updates;
CREATE POLICY "live_story_updates_insert_block" ON public.live_story_updates
  FOR INSERT TO anon, authenticated
  WITH CHECK (false);

DROP POLICY IF EXISTS "live_story_updates_update_block" ON public.live_story_updates;
CREATE POLICY "live_story_updates_update_block" ON public.live_story_updates
  FOR UPDATE TO anon, authenticated
  USING (false);

DROP POLICY IF EXISTS "live_story_updates_delete_block" ON public.live_story_updates;
CREATE POLICY "live_story_updates_delete_block" ON public.live_story_updates
  FOR DELETE TO anon, authenticated
  USING (false);

-- Policies for public.live_story_update_versions
DROP POLICY IF EXISTS "live_story_update_versions_select_staff" ON public.live_story_update_versions;
CREATE POLICY "live_story_update_versions_select_staff" ON public.live_story_update_versions
  FOR SELECT TO authenticated
  USING (public.has_permission((SELECT auth.uid()), 'live_story.view'));

DROP POLICY IF EXISTS "live_story_update_versions_insert_block" ON public.live_story_update_versions;
CREATE POLICY "live_story_update_versions_insert_block" ON public.live_story_update_versions
  FOR INSERT TO anon, authenticated
  WITH CHECK (false);

DROP POLICY IF EXISTS "live_story_update_versions_update_block" ON public.live_story_update_versions;
CREATE POLICY "live_story_update_versions_update_block" ON public.live_story_update_versions
  FOR UPDATE TO anon, authenticated
  USING (false);

DROP POLICY IF EXISTS "live_story_update_versions_delete_block" ON public.live_story_update_versions;
CREATE POLICY "live_story_update_versions_delete_block" ON public.live_story_update_versions
  FOR DELETE TO anon, authenticated
  USING (false);

-- --------------------------------------------------------------------
-- SECTION 6: Controlled RPCs for Live Stories & Updates
-- --------------------------------------------------------------------

-- 6.1 Create Live Story (Draft)
CREATE OR REPLACE FUNCTION public.create_live_story(
  p_title_kn TEXT,
  p_title_en TEXT DEFAULT NULL,
  p_slug TEXT DEFAULT NULL,
  p_description_kn TEXT DEFAULT '',
  p_description_en TEXT DEFAULT NULL,
  p_category_id UUID DEFAULT NULL,
  p_article_id UUID DEFAULT NULL,
  p_thumbnail_url TEXT DEFAULT NULL,
  p_is_featured BOOLEAN DEFAULT false
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_story_id UUID;
  v_slug TEXT;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: Creating a live story requires an authenticated staff session.';
  END IF;

  IF NOT public.has_permission(v_caller_id, 'live_story.create') THEN
    RAISE EXCEPTION 'Forbidden: Insufficient permission to create a live story (requires live_story.create).';
  END IF;

  IF p_title_kn IS NULL OR trim(p_title_kn) = '' THEN
    RAISE EXCEPTION 'Kannada title is required.';
  END IF;

  -- Generate clean transliterated slug if not provided
  v_slug := trim(COALESCE(p_slug, 'live-' || extract(epoch from now())::bigint::text));

  INSERT INTO public.live_stories (
    title_kn,
    title_en,
    slug,
    description_kn,
    description_en,
    category_id,
    article_id,
    thumbnail_url,
    is_featured,
    status,
    created_by,
    updated_by,
    created_at,
    updated_at
  )
  VALUES (
    p_title_kn,
    p_title_en,
    v_slug,
    p_description_kn,
    p_description_en,
    p_category_id,
    p_article_id,
    p_thumbnail_url,
    COALESCE(p_is_featured, false),
    'draft',
    v_caller_id,
    v_caller_id,
    now(),
    now()
  )
  RETURNING id INTO v_story_id;

  -- Audit log entry
  PERFORM public.log_audit_event(
    'LIVE_STORY_CREATED',
    'live_story',
    v_story_id,
    v_caller_id,
    NULL,
    jsonb_build_object(
      'title_kn', p_title_kn,
      'title_en', p_title_en,
      'slug', v_slug,
      'status', 'draft'
    )
  );

  RETURN v_story_id;
END;
$$;

-- 6.2 Update Live Story Details
CREATE OR REPLACE FUNCTION public.update_live_story(
  p_live_story_id UUID,
  p_title_kn TEXT,
  p_title_en TEXT DEFAULT NULL,
  p_slug TEXT DEFAULT NULL,
  p_description_kn TEXT DEFAULT NULL,
  p_description_en TEXT DEFAULT NULL,
  p_category_id UUID DEFAULT NULL,
  p_article_id UUID DEFAULT NULL,
  p_thumbnail_url TEXT DEFAULT NULL,
  p_is_featured BOOLEAN DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_story RECORD;
  v_old_data JSONB;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: Updating a live story requires an authenticated staff session.';
  END IF;

  IF NOT (
    public.has_permission(v_caller_id, 'live_story.edit') OR
    public.has_permission(v_caller_id, 'live_story.manage')
  ) THEN
    RAISE EXCEPTION 'Forbidden: Insufficient permission to edit live stories (requires live_story.edit).';
  END IF;

  SELECT * INTO v_story FROM public.live_stories WHERE id = p_live_story_id FOR UPDATE;

  IF v_story IS NULL THEN
    RAISE EXCEPTION 'Live story not found.';
  END IF;

  IF v_story.status = 'deleted' OR v_story.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot update a deleted live story.';
  END IF;

  v_old_data := jsonb_build_object(
    'title_kn', v_story.title_kn,
    'title_en', v_story.title_en,
    'slug', v_story.slug,
    'description_kn', v_story.description_kn,
    'description_en', v_story.description_en,
    'is_featured', v_story.is_featured
  );

  UPDATE public.live_stories
  SET
    title_kn = COALESCE(p_title_kn, title_kn),
    title_en = COALESCE(p_title_en, title_en),
    slug = COALESCE(p_slug, slug),
    description_kn = COALESCE(p_description_kn, description_kn),
    description_en = COALESCE(p_description_en, description_en),
    category_id = COALESCE(p_category_id, category_id),
    article_id = COALESCE(p_article_id, article_id),
    thumbnail_url = COALESCE(p_thumbnail_url, thumbnail_url),
    is_featured = COALESCE(p_is_featured, is_featured),
    updated_by = v_caller_id,
    updated_at = now()
  WHERE id = p_live_story_id;

  PERFORM public.log_audit_event(
    'LIVE_STORY_UPDATED',
    'live_story',
    p_live_story_id,
    v_caller_id,
    v_old_data,
    jsonb_build_object(
      'title_kn', COALESCE(p_title_kn, v_story.title_kn),
      'title_en', COALESCE(p_title_en, v_story.title_en),
      'slug', COALESCE(p_slug, v_story.slug)
    )
  );

  RETURN true;
END;
$$;

-- 6.3 Transition Live Story Lifecycle Status
CREATE OR REPLACE FUNCTION public.transition_live_story_status(
  p_live_story_id UUID,
  p_new_status TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_story RECORD;
  v_now TIMESTAMPTZ := now();
  v_published_at TIMESTAMPTZ;
  v_closed_at TIMESTAMPTZ;
  v_archived_at TIMESTAMPTZ;
  v_deleted_at TIMESTAMPTZ;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: Transitioning live story status requires an authenticated staff session.';
  END IF;

  IF NOT (
    public.has_permission(v_caller_id, 'live_story.publish') OR
    public.has_permission(v_caller_id, 'live_story.manage')
  ) THEN
    RAISE EXCEPTION 'Forbidden: Insufficient permission to change live story status (requires live_story.publish).';
  END IF;

  IF p_new_status NOT IN ('draft', 'scheduled', 'live', 'closed', 'archived', 'deleted') THEN
    RAISE EXCEPTION 'Invalid status transition: %', p_new_status;
  END IF;

  SELECT * INTO v_story FROM public.live_stories WHERE id = p_live_story_id FOR UPDATE;

  IF v_story IS NULL THEN
    RAISE EXCEPTION 'Live story not found.';
  END IF;

  -- Idempotent no-op if already in desired status
  IF v_story.status = p_new_status THEN
    RETURN true;
  END IF;

  -- Terminal state: deleted live stories cannot transition to any status
  IF v_story.status = 'deleted' THEN
    RAISE EXCEPTION 'Invalid status transition: deleted live stories cannot be modified or restored.';
  END IF;

  -- Authoritative State Machine Transition Validation
  CASE v_story.status
    WHEN 'draft' THEN
      IF p_new_status NOT IN ('scheduled', 'live', 'deleted') THEN
        RAISE EXCEPTION 'Invalid status transition: cannot transition live story from draft to %.', p_new_status;
      END IF;
    WHEN 'scheduled' THEN
      IF p_new_status NOT IN ('live', 'draft', 'deleted') THEN
        RAISE EXCEPTION 'Invalid status transition: cannot transition live story from scheduled to %.', p_new_status;
      END IF;
    WHEN 'live' THEN
      IF p_new_status NOT IN ('closed', 'deleted') THEN
        RAISE EXCEPTION 'Invalid status transition: cannot transition live story from live to %.', p_new_status;
      END IF;
    WHEN 'closed' THEN
      IF p_new_status NOT IN ('archived', 'live', 'deleted') THEN
        RAISE EXCEPTION 'Invalid status transition: cannot transition live story from closed to %.', p_new_status;
      END IF;
    WHEN 'archived' THEN
      IF p_new_status NOT IN ('deleted') THEN
        RAISE EXCEPTION 'Invalid status transition: cannot transition live story from archived to %.', p_new_status;
      END IF;
    ELSE
      RAISE EXCEPTION 'Invalid current story status: %', v_story.status;
  END CASE;

  v_published_at := v_story.published_at;
  v_closed_at := v_story.closed_at;
  v_archived_at := v_story.archived_at;
  v_deleted_at := v_story.deleted_at;

  IF p_new_status = 'live' THEN
    IF v_published_at IS NULL THEN
      v_published_at := v_now;
    END IF;
    v_closed_at := NULL;
  ELSIF p_new_status = 'closed' THEN
    v_closed_at := v_now;
  ELSIF p_new_status = 'archived' THEN
    v_archived_at := v_now;
  ELSIF p_new_status = 'deleted' THEN
    IF NOT public.has_permission(v_caller_id, 'live_story.delete') THEN
      RAISE EXCEPTION 'Forbidden: Insufficient permission to delete live story (requires live_story.delete).';
    END IF;
    v_deleted_at := v_now;
  END IF;

  UPDATE public.live_stories
  SET
    status = p_new_status,
    published_at = v_published_at,
    closed_at = v_closed_at,
    archived_at = v_archived_at,
    deleted_at = v_deleted_at,
    updated_by = v_caller_id,
    updated_at = v_now
  WHERE id = p_live_story_id;

  PERFORM public.log_audit_event(
    CASE p_new_status
      WHEN 'live' THEN 'LIVE_STORY_PUBLISHED'
      WHEN 'closed' THEN 'LIVE_STORY_CLOSED'
      WHEN 'archived' THEN 'LIVE_STORY_ARCHIVED'
      WHEN 'deleted' THEN 'LIVE_STORY_DELETED'
      ELSE 'LIVE_STORY_STATUS_CHANGED'
    END,
    'live_story',
    p_live_story_id,
    v_caller_id,
    jsonb_build_object('status', v_story.status),
    jsonb_build_object('status', p_new_status)
  );

  RETURN true;
END;
$$;

-- 6.4 Create Live Story Update (Monotonic Sequential Number Generation + Concurrency Lock)
CREATE OR REPLACE FUNCTION public.create_live_story_update(
  p_live_story_id UUID,
  p_body_kn TEXT,
  p_body_en TEXT DEFAULT NULL,
  p_title_kn TEXT DEFAULT NULL,
  p_title_en TEXT DEFAULT NULL,
  p_update_type TEXT DEFAULT 'text',
  p_is_breaking BOOLEAN DEFAULT false,
  p_is_pinned BOOLEAN DEFAULT false,
  p_publish_immediately BOOLEAN DEFAULT false,
  p_media_id UUID DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_story RECORD;
  v_next_seq INTEGER;
  v_status TEXT := 'draft';
  v_published_at TIMESTAMPTZ := NULL;
  v_update_id UUID;
  v_existing_id UUID;
  v_meta JSONB := '{}'::jsonb;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: Creating live story updates requires an authenticated staff session.';
  END IF;

  IF NOT (
    public.has_permission(v_caller_id, 'live_story.update_create') OR
    public.has_permission(v_caller_id, 'live_story.update_publish')
  ) THEN
    RAISE EXCEPTION 'Forbidden: Insufficient permission to create live story updates (requires live_story.update_create).';
  END IF;

  IF p_body_kn IS NULL OR trim(p_body_kn) = '' THEN
    RAISE EXCEPTION 'Kannada body is required for live story updates.';
  END IF;

  IF p_publish_immediately THEN
    IF NOT public.has_permission(v_caller_id, 'live_story.update_publish') THEN
      RAISE EXCEPTION 'Forbidden: Insufficient permission to publish updates directly (requires live_story.update_publish).';
    END IF;
    v_status := 'published';
    v_published_at := now();
  END IF;

  -- 1. Concurrency Lock: Lock the parent live_story row FIRST to strictly serialize sequence assignment & update creation
  SELECT * INTO v_story
  FROM public.live_stories
  WHERE id = p_live_story_id
  FOR UPDATE;

  IF v_story IS NULL THEN
    RAISE EXCEPTION 'Live story not found.';
  END IF;

  IF v_story.status = 'deleted' OR v_story.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot add updates to a deleted live story.';
  END IF;

  -- 2. Idempotency Check UNDER THE EXCLUSIVE STORY LOCK:
  -- If duplicate requests are sent concurrently, the second will block on the parent story row.
  -- Once unblocked, it checks the committed updates under the lock and immediately returns the existing ID.
  IF p_idempotency_key IS NOT NULL AND trim(p_idempotency_key) <> '' THEN
    v_meta := jsonb_build_object('idempotency_key', trim(p_idempotency_key));
    SELECT id INTO v_existing_id
    FROM public.live_story_updates
    WHERE live_story_id = p_live_story_id
      AND (idempotency_key = trim(p_idempotency_key) OR metadata->>'idempotency_key' = trim(p_idempotency_key))
    LIMIT 1;

    IF v_existing_id IS NOT NULL THEN
      RETURN v_existing_id;
    END IF;
  END IF;

  -- 3. Calculate next monotonic sequence number within the exclusive story lock
  SELECT COALESCE(MAX(sequence_number), 0) + 1 INTO v_next_seq
  FROM public.live_story_updates
  WHERE live_story_id = p_live_story_id;

  -- 4. Insert update row (with database-level unique constraint guard)
  BEGIN
    INSERT INTO public.live_story_updates (
      live_story_id,
      sequence_number,
      title_kn,
      title_en,
      body_kn,
      body_en,
      update_type,
      status,
      is_breaking,
      is_pinned,
      occurred_at,
      published_at,
      created_by,
      updated_by,
      media_id,
      metadata,
      idempotency_key,
      created_at,
      updated_at
    )
    VALUES (
      p_live_story_id,
      v_next_seq,
      p_title_kn,
      p_title_en,
      p_body_kn,
      p_body_en,
      COALESCE(p_update_type, 'text'),
      v_status,
      COALESCE(p_is_breaking, false),
      COALESCE(p_is_pinned, false),
      now(),
      v_published_at,
      v_caller_id,
      v_caller_id,
      p_media_id,
      v_meta,
      CASE WHEN p_idempotency_key IS NOT NULL AND trim(p_idempotency_key) <> '' THEN trim(p_idempotency_key) ELSE NULL END,
      now(),
      now()
    )
    RETURNING id INTO v_update_id;
  EXCEPTION WHEN unique_violation THEN
    -- If duplicate idempotency key collided at the DB index level, return the existing update
    IF p_idempotency_key IS NOT NULL AND trim(p_idempotency_key) <> '' THEN
      SELECT id INTO v_existing_id
      FROM public.live_story_updates
      WHERE live_story_id = p_live_story_id
        AND idempotency_key = trim(p_idempotency_key)
      LIMIT 1;
      IF v_existing_id IS NOT NULL THEN
        RETURN v_existing_id;
      END IF;
    END IF;
    RAISE;
  END;

  -- 5. Audit log
  PERFORM public.log_audit_event(
    CASE WHEN v_status = 'published' THEN 'LIVE_STORY_UPDATE_PUBLISHED' ELSE 'LIVE_STORY_UPDATE_CREATED' END,
    'live_story_update',
    v_update_id,
    v_caller_id,
    NULL,
    jsonb_build_object(
      'live_story_id', p_live_story_id,
      'sequence_number', v_next_seq,
      'status', v_status,
      'is_breaking', p_is_breaking,
      'is_pinned', p_is_pinned
    )
  );

  RETURN v_update_id;
END;
$$;

-- 6.5 Update Existing Live Story Update (With Immutable Version Snapshot if Published)
CREATE OR REPLACE FUNCTION public.update_live_story_update(
  p_update_id UUID,
  p_body_kn TEXT,
  p_body_en TEXT DEFAULT NULL,
  p_title_kn TEXT DEFAULT NULL,
  p_title_en TEXT DEFAULT NULL,
  p_update_type TEXT DEFAULT NULL,
  p_is_breaking BOOLEAN DEFAULT NULL,
  p_is_pinned BOOLEAN DEFAULT NULL,
  p_media_id UUID DEFAULT NULL,
  p_change_reason TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_update RECORD;
  v_next_ver INTEGER;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: Editing updates requires an authenticated staff session.';
  END IF;

  IF NOT (
    public.has_permission(v_caller_id, 'live_story.update_edit') OR
    public.has_permission(v_caller_id, 'live_story.update_publish')
  ) THEN
    RAISE EXCEPTION 'Forbidden: Insufficient permission to edit live story updates (requires live_story.update_edit).';
  END IF;

  SELECT * INTO v_update
  FROM public.live_story_updates
  WHERE id = p_update_id
  FOR UPDATE;

  IF v_update IS NULL THEN
    RAISE EXCEPTION 'Live story update not found.';
  END IF;

  IF v_update.status = 'retracted' THEN
    RAISE EXCEPTION 'Cannot edit a retracted live story update.';
  END IF;

  -- If this update was already published, capture an immutable version snapshot
  IF v_update.status = 'published' THEN
    SELECT COALESCE(MAX(version_number), 0) + 1 INTO v_next_ver
    FROM public.live_story_update_versions
    WHERE update_id = p_update_id;

    INSERT INTO public.live_story_update_versions (
      update_id,
      live_story_id,
      version_number,
      title_kn,
      title_en,
      body_kn,
      body_en,
      update_type,
      is_breaking,
      is_pinned,
      media_id,
      edited_by,
      change_reason,
      created_at
    )
    VALUES (
      v_update.id,
      v_update.live_story_id,
      v_next_ver,
      v_update.title_kn,
      v_update.title_en,
      v_update.body_kn,
      v_update.body_en,
      v_update.update_type,
      v_update.is_breaking,
      v_update.is_pinned,
      v_update.media_id,
      v_caller_id,
      p_change_reason,
      now()
    );
  END IF;

  UPDATE public.live_story_updates
  SET
    body_kn = COALESCE(p_body_kn, body_kn),
    body_en = COALESCE(p_body_en, body_en),
    title_kn = COALESCE(p_title_kn, title_kn),
    title_en = COALESCE(p_title_en, title_en),
    update_type = COALESCE(p_update_type, update_type),
    is_breaking = COALESCE(p_is_breaking, is_breaking),
    is_pinned = COALESCE(p_is_pinned, is_pinned),
    media_id = COALESCE(p_media_id, media_id),
    updated_by = v_caller_id,
    updated_at = now()
  WHERE id = p_update_id;

  PERFORM public.log_audit_event(
    'LIVE_STORY_UPDATE_UPDATED',
    'live_story_update',
    p_update_id,
    v_caller_id,
    jsonb_build_object(
      'body_kn', v_update.body_kn,
      'title_kn', v_update.title_kn,
      'is_breaking', v_update.is_breaking,
      'is_pinned', v_update.is_pinned
    ),
    jsonb_build_object(
      'body_kn', COALESCE(p_body_kn, v_update.body_kn),
      'title_kn', COALESCE(p_title_kn, v_update.title_kn),
      'is_breaking', COALESCE(p_is_breaking, v_update.is_breaking),
      'is_pinned', COALESCE(p_is_pinned, v_update.is_pinned),
      'change_reason', p_change_reason
    )
  );

  RETURN true;
END;
$$;

-- 6.6 Publish Draft Update to Live Stream
CREATE OR REPLACE FUNCTION public.publish_live_story_update(
  p_update_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_update RECORD;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: Publishing updates requires an authenticated staff session.';
  END IF;

  IF NOT public.has_permission(v_caller_id, 'live_story.update_publish') THEN
    RAISE EXCEPTION 'Forbidden: Insufficient permission to publish updates (requires live_story.update_publish).';
  END IF;

  SELECT * INTO v_update
  FROM public.live_story_updates
  WHERE id = p_update_id
  FOR UPDATE;

  IF v_update IS NULL THEN
    RAISE EXCEPTION 'Live story update not found.';
  END IF;

  IF v_update.status = 'retracted' THEN
    RAISE EXCEPTION 'Cannot publish a retracted live story update.';
  END IF;

  IF v_update.status = 'published' THEN
    RETURN true; -- Already published, idempotent
  END IF;

  UPDATE public.live_story_updates
  SET
    status = 'published',
    published_at = now(),
    updated_by = v_caller_id,
    updated_at = now()
  WHERE id = p_update_id;

  PERFORM public.log_audit_event(
    'LIVE_STORY_UPDATE_PUBLISHED',
    'live_story_update',
    p_update_id,
    v_caller_id,
    jsonb_build_object('status', 'draft'),
    jsonb_build_object('status', 'published')
  );

  RETURN true;
END;
$$;

-- 6.7 Retract Published Update
CREATE OR REPLACE FUNCTION public.retract_live_story_update(
  p_update_id UUID,
  p_retraction_reason TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_update RECORD;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: Retracting updates requires an authenticated staff session.';
  END IF;

  IF NOT (
    public.has_permission(v_caller_id, 'live_story.retract') OR
    public.has_permission(v_caller_id, 'live_story.manage')
  ) THEN
    RAISE EXCEPTION 'Forbidden: Insufficient permission to retract updates (requires live_story.retract).';
  END IF;

  IF p_retraction_reason IS NULL OR trim(p_retraction_reason) = '' THEN
    RAISE EXCEPTION 'Retraction reason is required.';
  END IF;

  SELECT * INTO v_update
  FROM public.live_story_updates
  WHERE id = p_update_id
  FOR UPDATE;

  IF v_update IS NULL THEN
    RAISE EXCEPTION 'Live story update not found.';
  END IF;

  IF v_update.status = 'retracted' THEN
    RETURN true; -- Idempotent
  END IF;

  UPDATE public.live_story_updates
  SET
    status = 'retracted',
    retracted_at = now(),
    retracted_by = v_caller_id,
    retraction_reason = trim(p_retraction_reason),
    updated_by = v_caller_id,
    updated_at = now()
  WHERE id = p_update_id;

  PERFORM public.log_audit_event(
    'LIVE_STORY_UPDATE_RETRACTED',
    'live_story_update',
    p_update_id,
    v_caller_id,
    jsonb_build_object('status', v_update.status),
    jsonb_build_object(
      'status', 'retracted',
      'retraction_reason', trim(p_retraction_reason)
    )
  );

  RETURN true;
END;
$$;

-- 6.8 Delete Live Story (Soft Delete)
CREATE OR REPLACE FUNCTION public.delete_live_story(
  p_live_story_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_story RECORD;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: Deleting a live story requires an authenticated staff session.';
  END IF;

  IF NOT (
    public.has_permission(v_caller_id, 'live_story.delete') OR
    public.has_permission(v_caller_id, 'live_story.manage')
  ) THEN
    RAISE EXCEPTION 'Forbidden: Insufficient permission to delete live stories (requires live_story.delete).';
  END IF;

  SELECT * INTO v_story
  FROM public.live_stories
  WHERE id = p_live_story_id
  FOR UPDATE;

  IF v_story IS NULL THEN
    RAISE EXCEPTION 'Live story not found.';
  END IF;

  UPDATE public.live_stories
  SET
    status = 'deleted',
    deleted_at = now(),
    updated_by = v_caller_id,
    updated_at = now()
  WHERE id = p_live_story_id;

  PERFORM public.log_audit_event(
    'LIVE_STORY_DELETED',
    'live_story',
    p_live_story_id,
    v_caller_id,
    jsonb_build_object('status', v_story.status),
    jsonb_build_object('status', 'deleted')
  );

  RETURN true;
END;
$$;

-- Revoke default PUBLIC and anon EXECUTE privileges from all editorial live story RPCs
REVOKE EXECUTE ON FUNCTION public.create_live_story(TEXT, TEXT, TEXT, TEXT, TEXT, UUID, UUID, TEXT, BOOLEAN) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.update_live_story(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, UUID, UUID, TEXT, BOOLEAN) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.transition_live_story_status(UUID, TEXT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.create_live_story_update(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, BOOLEAN, BOOLEAN, UUID, TEXT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.update_live_story_update(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, BOOLEAN, UUID, TEXT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.publish_live_story_update(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.retract_live_story_update(UUID, TEXT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.delete_live_story(UUID) FROM PUBLIC, anon;

-- Grant EXECUTE privileges on RPCs exclusively to authenticated users
GRANT EXECUTE ON FUNCTION public.create_live_story(TEXT, TEXT, TEXT, TEXT, TEXT, UUID, UUID, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_live_story(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, UUID, UUID, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transition_live_story_status(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_live_story_update(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, BOOLEAN, BOOLEAN, UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_live_story_update(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, BOOLEAN, UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.publish_live_story_update(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.retract_live_story_update(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_live_story(UUID) TO authenticated;
