-- ====================================================================
-- Migration: 00034_phase11_duplicate_detection.sql
-- Description: Phase 11.4 Step 1 — Duplicate Detection & Editorial Intelligence Foundation
-- Tables:
--   1. public.duplicate_detection_results
-- Features:
--   - Granular RBAC permissions (duplicate_detection.view, duplicate_detection.run, duplicate_detection.review, duplicate_detection.manage)
--   - Role permissions seeded for reporter, editor, chief_editor
--   - Deterministic candidate selection RPC (get_duplicate_candidates)
--   - Secure idempotent results storage RPC (save_duplicate_detection_results)
--   - Editorial review RPC (review_duplicate_detection_result)
--   - Forced RLS and explicit privilege lockdown
--   - Audit log and analytics integration
-- ====================================================================

-- --------------------------------------------------------------------
-- SECTION 1: Table Definitions & Constraints
-- --------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.duplicate_detection_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  candidate_article_id UUID NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  score NUMERIC(5,4) NOT NULL CHECK (score >= 0.0000 AND score <= 1.0000),
  confidence_level TEXT NOT NULL CHECK (confidence_level IN ('high', 'medium', 'low')),
  matching_signals JSONB NOT NULL DEFAULT '{}'::jsonb,
  algorithm_version TEXT NOT NULL DEFAULT 'v1_deterministic',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  review_decision TEXT NOT NULL DEFAULT 'unreviewed' CHECK (
    review_decision IN ('unreviewed', 'not_duplicate', 'possible_duplicate', 'confirmed_duplicate')
  ),
  review_notes TEXT,
  CONSTRAINT chk_ddr_diff_articles CHECK (article_id <> candidate_article_id),
  CONSTRAINT uq_ddr_article_candidate_algo UNIQUE (article_id, candidate_article_id, algorithm_version)
);

-- Performance & Query Indexes
CREATE INDEX IF NOT EXISTS idx_ddr_article_id
  ON public.duplicate_detection_results (article_id);

CREATE INDEX IF NOT EXISTS idx_ddr_candidate_article_id
  ON public.duplicate_detection_results (candidate_article_id);

CREATE INDEX IF NOT EXISTS idx_ddr_article_score
  ON public.duplicate_detection_results (article_id, score DESC);

CREATE INDEX IF NOT EXISTS idx_ddr_review_decision
  ON public.duplicate_detection_results (review_decision);

CREATE INDEX IF NOT EXISTS idx_ddr_created_at
  ON public.duplicate_detection_results (created_at DESC);

-- --------------------------------------------------------------------
-- SECTION 2: Permissions Seeding
-- --------------------------------------------------------------------

INSERT INTO public.permissions (code, description, category)
VALUES
  ('duplicate_detection.view', 'View duplicate detection warnings and results in CMS', 'editorial_intelligence'),
  ('duplicate_detection.run', 'Execute duplicate detection algorithms on articles', 'editorial_intelligence'),
  ('duplicate_detection.review', 'Review, mark, or confirm duplicate detection findings', 'editorial_intelligence'),
  ('duplicate_detection.manage', 'Full administrative control over duplicate detection policies and settings', 'editorial_intelligence')
ON CONFLICT (code) DO UPDATE
  SET description = EXCLUDED.description,
      category = EXCLUDED.category;

-- Reporter permissions (L1: view own warnings, run on own articles)
INSERT INTO public.role_permissions (role, permission_code)
VALUES
  ('reporter', 'duplicate_detection.view'),
  ('reporter', 'duplicate_detection.run')
ON CONFLICT (role, permission_code) DO NOTHING;

-- Editor permissions (L2: reporter + view all, review decisions)
INSERT INTO public.role_permissions (role, permission_code)
VALUES
  ('editor', 'duplicate_detection.view'),
  ('editor', 'duplicate_detection.run'),
  ('editor', 'duplicate_detection.review')
ON CONFLICT (role, permission_code) DO NOTHING;

-- Chief Editor permissions (L3: all duplicate detection permissions)
INSERT INTO public.role_permissions (role, permission_code)
VALUES
  ('chief_editor', 'duplicate_detection.view'),
  ('chief_editor', 'duplicate_detection.run'),
  ('chief_editor', 'duplicate_detection.review'),
  ('chief_editor', 'duplicate_detection.manage')
ON CONFLICT (role, permission_code) DO NOTHING;

-- --------------------------------------------------------------------
-- SECTION 3: RLS Policies & Privilege Lockdown
-- --------------------------------------------------------------------

ALTER TABLE public.duplicate_detection_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.duplicate_detection_results FORCE ROW LEVEL SECURITY;

-- Explicit PostgreSQL Table Privilege Lockdown
REVOKE ALL ON TABLE public.duplicate_detection_results FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.duplicate_detection_results TO authenticated;

-- SELECT Policy
-- L2/L3 can view all results; L1 can only view results for their own articles
DROP POLICY IF EXISTS "duplicate_detection_results_select" ON public.duplicate_detection_results;
CREATE POLICY "duplicate_detection_results_select" ON public.duplicate_detection_results
  FOR SELECT TO authenticated
  USING (
    public.has_permission((SELECT auth.uid()), 'duplicate_detection.view')
    AND (
      public.has_permission((SELECT auth.uid()), 'duplicate_detection.review')
      OR public.has_permission((SELECT auth.uid()), 'duplicate_detection.manage')
      OR EXISTS (
        SELECT 1 FROM public.articles a
        WHERE a.id = duplicate_detection_results.article_id
          AND a.author_id = (SELECT auth.uid())
      )
    )
  );

-- Direct client mutations are strictly forbidden; all mutations route through RPCs
DROP POLICY IF EXISTS "duplicate_detection_results_no_direct_insert" ON public.duplicate_detection_results;
CREATE POLICY "duplicate_detection_results_no_direct_insert" ON public.duplicate_detection_results
  FOR INSERT TO anon, authenticated
  WITH CHECK (false);

DROP POLICY IF EXISTS "duplicate_detection_results_no_direct_update" ON public.duplicate_detection_results;
CREATE POLICY "duplicate_detection_results_no_direct_update" ON public.duplicate_detection_results
  FOR UPDATE TO anon, authenticated
  USING (false);

DROP POLICY IF EXISTS "duplicate_detection_results_no_direct_delete" ON public.duplicate_detection_results;
CREATE POLICY "duplicate_detection_results_no_direct_delete" ON public.duplicate_detection_results
  FOR DELETE TO anon, authenticated
  USING (false);

-- --------------------------------------------------------------------
-- SECTION 4: Candidate Selection RPC
-- --------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_duplicate_candidates(
  p_article_id UUID,
  p_limit INTEGER DEFAULT 50
)
RETURNS TABLE (
  id UUID,
  title TEXT,
  slug TEXT,
  content_plain TEXT,
  excerpt TEXT,
  category_id UUID,
  status TEXT,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ,
  similarity_score REAL
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_caller_role TEXT := COALESCE(auth.role(), 'authenticated');
  v_is_service BOOLEAN := (v_caller_role = 'service_role');
  v_target_title TEXT;
  v_target_category_id UUID;
  v_target_author_id UUID;
  v_limit INTEGER := LEAST(COALESCE(p_limit, 50), 100);
BEGIN
  -- 1. Authentication check
  IF v_caller_id IS NULL AND NOT v_is_service THEN
    RAISE EXCEPTION 'Unauthorized: authenticated staff session required.';
  END IF;

  -- 2. Permission check
  IF NOT v_is_service THEN
    IF NOT public.has_permission(v_caller_id, 'duplicate_detection.run') THEN
      RAISE EXCEPTION 'Forbidden: duplicate_detection.run permission required.';
    END IF;
  END IF;

  -- 3. Target article resolution
  SELECT a.title, a.category_id, a.author_id
  INTO v_target_title, v_target_category_id, v_target_author_id
  FROM public.articles a
  WHERE a.id = p_article_id;

  IF v_target_title IS NULL THEN
    RAISE EXCEPTION 'Article not found: %', p_article_id;
  END IF;

  -- 4. Scope authorization: L1 reporters can only run detection on their own articles
  IF NOT v_is_service THEN
    IF NOT public.has_permission(v_caller_id, 'duplicate_detection.review') AND v_target_author_id <> v_caller_id THEN
      RAISE EXCEPTION 'Forbidden: Reporters may only run duplicate detection on their own articles.';
    END IF;
  END IF;

  -- 5. Candidate selection
  -- Exclude:
  --   a. Target article itself (id <> p_article_id)
  --   b. Deleted articles (deleted_at IS NULL AND status <> 'deleted')
  --   c. Restrict to candidate editorial statuses
  -- Match filters:
  --   - Same category within 90 days, OR
  --   - Recent articles within 30 days, OR
  --   - Title trigram similarity > 0.15
  RETURN QUERY
  SELECT
    a.id,
    a.title,
    a.slug,
    COALESCE(a.content_plain, ''),
    a.excerpt,
    a.category_id,
    a.status,
    a.published_at,
    a.created_at,
    similarity(a.title, v_target_title) AS similarity_score
  FROM public.articles a
  WHERE a.id <> p_article_id
    AND a.deleted_at IS NULL
    AND a.status <> 'deleted'
    AND (
      -- If caller has duplicate_detection.review (Editor L2, Chief Editor L3) or is service_role:
      -- they can compare against all active editorial pipeline articles:
      (
        (v_is_service OR public.has_permission(v_caller_id, 'duplicate_detection.review'))
        AND a.status IN ('published', 'submitted', 'in_review', 'approved', 'scheduled', 'archived')
      )
      OR
      -- If caller is L1 Reporter (does NOT have duplicate_detection.review):
      -- they can ONLY compare against PUBLISHED articles, OR their own authored articles:
      (
        NOT (v_is_service OR public.has_permission(v_caller_id, 'duplicate_detection.review'))
        AND (
          a.status = 'published'
          OR (a.author_id = v_caller_id AND a.status IN ('draft', 'submitted', 'in_review', 'approved', 'scheduled', 'changes_requested'))
        )
      )
    )
    AND (
      (v_target_category_id IS NOT NULL AND a.category_id = v_target_category_id AND a.created_at >= now() - INTERVAL '90 days')
      OR a.created_at >= now() - INTERVAL '30 days'
      OR similarity(a.title, v_target_title) > 0.15
    )
  ORDER BY similarity(a.title, v_target_title) DESC, a.created_at DESC
  LIMIT v_limit;
END;
$$;

-- --------------------------------------------------------------------
-- SECTION 5: Idempotent Save Results RPC
-- --------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.save_duplicate_detection_results(
  p_article_id UUID,
  p_results JSONB,
  p_algorithm_version TEXT DEFAULT 'v1_deterministic'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_caller_role TEXT := COALESCE(auth.role(), 'authenticated');
  v_is_service BOOLEAN := (v_caller_role = 'service_role');
  v_target_author_id UUID;
  v_item JSONB;
  v_cand_id UUID;
  v_score NUMERIC(5,4);
  v_conf TEXT;
  v_signals JSONB;
  v_saved_count INTEGER := 0;
BEGIN
  -- 1. Authentication check
  IF v_caller_id IS NULL AND NOT v_is_service THEN
    RAISE EXCEPTION 'Unauthorized: authenticated staff session required.';
  END IF;

  -- 2. Permission check
  IF NOT v_is_service THEN
    IF NOT public.has_permission(v_caller_id, 'duplicate_detection.run') THEN
      RAISE EXCEPTION 'Forbidden: duplicate_detection.run permission required.';
    END IF;
  END IF;

  -- 3. Verify target article
  SELECT a.author_id INTO v_target_author_id
  FROM public.articles a
  WHERE a.id = p_article_id;

  IF v_target_author_id IS NULL THEN
    RAISE EXCEPTION 'Article not found: %', p_article_id;
  END IF;

  -- 4. Scope authorization for L1
  IF NOT v_is_service THEN
    IF NOT public.has_permission(v_caller_id, 'duplicate_detection.review') AND v_target_author_id <> v_caller_id THEN
      RAISE EXCEPTION 'Forbidden: Reporters may only save duplicate detection results for their own articles.';
    END IF;
  END IF;

  -- 5. Upsert each detection match
  IF p_results IS NOT NULL AND jsonb_typeof(p_results) = 'array' THEN
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_results)
    LOOP
      v_cand_id := (v_item->>'candidate_article_id')::UUID;
      v_score := (v_item->>'score')::NUMERIC(5,4);
      v_conf := v_item->>'confidence_level';
      v_signals := COALESCE(v_item->'matching_signals', '{}'::jsonb);

      -- Basic data integrity & candidate visibility checks
      IF v_cand_id IS NOT NULL AND v_cand_id <> p_article_id AND v_score IS NOT NULL AND v_conf IN ('high', 'medium', 'low') THEN
        IF EXISTS (
          SELECT 1 FROM public.articles ca
          WHERE ca.id = v_cand_id
            AND ca.deleted_at IS NULL
            AND ca.status <> 'deleted'
            AND (
              v_is_service
              OR public.has_permission(v_caller_id, 'duplicate_detection.review')
              OR ca.status = 'published'
              OR ca.author_id = v_caller_id
            )
        ) THEN
          INSERT INTO public.duplicate_detection_results (
          article_id,
          candidate_article_id,
          score,
          confidence_level,
          matching_signals,
          algorithm_version,
          created_at,
          updated_at
        ) VALUES (
          p_article_id,
          v_cand_id,
          v_score,
          v_conf,
          v_signals,
          COALESCE(p_algorithm_version, 'v1_deterministic'),
          now(),
          now()
        )
        ON CONFLICT (article_id, candidate_article_id, algorithm_version)
        DO UPDATE SET
          score = EXCLUDED.score,
          confidence_level = EXCLUDED.confidence_level,
          matching_signals = EXCLUDED.matching_signals,
          updated_at = now(),
          -- Retain existing human review decisions (human authority preservation)
          review_decision = CASE
            WHEN duplicate_detection_results.review_decision <> 'unreviewed'
            THEN duplicate_detection_results.review_decision
            ELSE EXCLUDED.review_decision
          END,
          reviewed_at = CASE
            WHEN duplicate_detection_results.review_decision <> 'unreviewed'
            THEN duplicate_detection_results.reviewed_at
            ELSE EXCLUDED.reviewed_at
          END,
          reviewed_by = CASE
            WHEN duplicate_detection_results.review_decision <> 'unreviewed'
            THEN duplicate_detection_results.reviewed_by
            ELSE EXCLUDED.reviewed_by
          END,
          review_notes = CASE
            WHEN duplicate_detection_results.review_decision <> 'unreviewed'
            THEN duplicate_detection_results.review_notes
            ELSE EXCLUDED.review_notes
          END;

        v_saved_count := v_saved_count + 1;
        END IF;
      END IF;
    END LOOP;
  END IF;

  -- 6. Audit log entry
  PERFORM public.log_audit_event(
    'DUPLICATE_DETECTION_RUN',
    'article',
    p_article_id,
    v_caller_id,
    NULL,
    jsonb_build_object(
      'algorithm_version', COALESCE(p_algorithm_version, 'v1_deterministic'),
      'matches_saved', v_saved_count
    ),
    '{}'::jsonb
  );

  RETURN jsonb_build_object(
    'success', true,
    'article_id', p_article_id,
    'saved_count', v_saved_count,
    'algorithm_version', COALESCE(p_algorithm_version, 'v1_deterministic')
  );
END;
$$;

-- --------------------------------------------------------------------
-- SECTION 6: Review Decision RPC
-- --------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.review_duplicate_detection_result(
  p_result_id UUID,
  p_decision TEXT,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_caller_role TEXT := COALESCE(auth.role(), 'authenticated');
  v_is_service BOOLEAN := (v_caller_role = 'service_role');
  v_row RECORD;
BEGIN
  -- 1. Authentication check
  IF v_caller_id IS NULL AND NOT v_is_service THEN
    RAISE EXCEPTION 'Unauthorized: authenticated staff session required.';
  END IF;

  -- 2. Permission check: requires duplicate_detection.review
  IF NOT v_is_service THEN
    IF NOT public.has_permission(v_caller_id, 'duplicate_detection.review') THEN
      RAISE EXCEPTION 'Forbidden: duplicate_detection.review permission required.';
    END IF;
  END IF;

  -- 3. Decision validation
  IF p_decision NOT IN ('not_duplicate', 'possible_duplicate', 'confirmed_duplicate', 'unreviewed') THEN
    RAISE EXCEPTION 'Invalid review decision: %', p_decision;
  END IF;

  -- 3b. Notes length validation
  IF p_notes IS NOT NULL AND length(p_notes) > 2000 THEN
    RAISE EXCEPTION 'Review notes cannot exceed 2000 characters.';
  END IF;

  -- 4. Fetch target result
  SELECT * INTO v_row
  FROM public.duplicate_detection_results
  WHERE id = p_result_id;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Duplicate detection result not found: %', p_result_id;
  END IF;

  -- 5. Update record
  UPDATE public.duplicate_detection_results
  SET
    review_decision = p_decision,
    reviewed_at = CASE WHEN p_decision = 'unreviewed' THEN NULL ELSE now() END,
    reviewed_by = CASE WHEN p_decision = 'unreviewed' THEN NULL ELSE v_caller_id END,
    review_notes = p_notes,
    updated_at = now()
  WHERE id = p_result_id;

  -- 6. Audit log entry
  PERFORM public.log_audit_event(
    'DUPLICATE_DETECTION_REVIEWED',
    'duplicate_detection_result',
    p_result_id,
    v_caller_id,
    jsonb_build_object('old_decision', v_row.review_decision),
    jsonb_build_object(
      'new_decision', p_decision,
      'article_id', v_row.article_id,
      'candidate_article_id', v_row.candidate_article_id,
      'notes', p_notes
    ),
    '{}'::jsonb
  );

  RETURN jsonb_build_object(
    'success', true,
    'result_id', p_result_id,
    'decision', p_decision,
    'reviewed_by', v_caller_id,
    'reviewed_at', now()
  );
END;
$$;

-- --------------------------------------------------------------------
-- SECTION 7: Execution Grants on RPCs
-- --------------------------------------------------------------------

REVOKE ALL ON FUNCTION public.get_duplicate_candidates(UUID, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_duplicate_candidates(UUID, INTEGER) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.save_duplicate_detection_results(UUID, JSONB, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_duplicate_detection_results(UUID, JSONB, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.review_duplicate_detection_result(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_duplicate_detection_result(UUID, TEXT, TEXT) TO authenticated, service_role;

-- --------------------------------------------------------------------
-- SECTION 8: Analytics Event Ingestion Update (Editorial Whitelist)
-- --------------------------------------------------------------------

ALTER TABLE public.analytics_events DROP CONSTRAINT IF EXISTS check_analytics_event_name;
ALTER TABLE public.analytics_events ADD CONSTRAINT check_analytics_event_name CHECK (
  event_name IN (
    'page_view', 'article_view', 'article_share', 'article_open',
    'article_created', 'article_published', 'article_updated', 'article_status_changed',
    'search', 'poll_view', 'poll_vote', 'citizen_tip_started', 'citizen_tip_submitted',
    'live_story_view', 'live_story_update_view', 'live_story_open', 'live_story_share',
    'live_story_created', 'live_story_published', 'live_story_closed',
    'duplicate_detection_run'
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
  v_caller_role TEXT := COALESCE(auth.role(), 'authenticated');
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
    'live_story_created', 'live_story_published', 'live_story_closed',
    'duplicate_detection_run'
  ];
BEGIN
  -- 1. Whitelist & Strict Role-Based Authorization
  IF p_event_name = ANY(v_public_whitelist) THEN
    NULL;
  ELSIF p_event_name = ANY(v_editorial_whitelist) THEN
    IF v_caller_id IS NULL AND NOT v_is_service THEN
      RAISE EXCEPTION 'Unauthorized: Editorial analytics events require authenticated staff session.';
    END IF;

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
      ELSIF p_event_name = 'duplicate_detection_run' THEN
        IF NOT public.has_permission(v_caller_id, 'duplicate_detection.run') THEN
          RAISE EXCEPTION 'Forbidden: Insufficient permission to record duplicate_detection_run (requires duplicate_detection.run).';
        END IF;
      END IF;
    END IF;
  ELSE
    RAISE EXCEPTION 'Invalid or unapproved analytics event: %', p_event_name;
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
    IF p_event_name IN ('article_view', 'article_share', 'article_open', 'article_created', 'article_published', 'article_updated', 'article_status_changed', 'duplicate_detection_run') AND p_entity_type <> 'article' THEN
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
  ) VALUES (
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
