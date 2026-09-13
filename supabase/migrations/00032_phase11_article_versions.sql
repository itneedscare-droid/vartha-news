-- ====================================================================
-- Migration: 00032_phase11_article_versions.sql
-- Description: Phase 11.2 Step 1: Editorial Version History & Corrections Foundation
-- ====================================================================

-- --------------------------------------------------------------------
-- SECTION 1: Extend article_versions Table Schema
-- --------------------------------------------------------------------

ALTER TABLE public.article_versions
  ADD COLUMN IF NOT EXISTS subtitle TEXT,
  ADD COLUMN IF NOT EXISTS slug TEXT,
  ADD COLUMN IF NOT EXISTS title_en TEXT,
  ADD COLUMN IF NOT EXISTS content_en JSONB,
  ADD COLUMN IF NOT EXISTS content_plain_en TEXT,
  ADD COLUMN IF NOT EXISTS category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS thumbnail_url TEXT,
  ADD COLUMN IF NOT EXISTS thumbnail_original_id UUID REFERENCES public.media(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS priority TEXT DEFAULT 'normal' CHECK (priority IS NULL OR priority IN ('breaking', 'high', 'normal', 'low')),
  ADD COLUMN IF NOT EXISTS is_featured BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_breaking BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS seo_title TEXT,
  ADD COLUMN IF NOT EXISTS seo_description TEXT,
  ADD COLUMN IF NOT EXISTS seo_keywords TEXT[],
  ADD COLUMN IF NOT EXISTS source TEXT,
  ADD COLUMN IF NOT EXISTS source_url TEXT,
  ADD COLUMN IF NOT EXISTS location_name TEXT,
  ADD COLUMN IF NOT EXISTS status_snapshot TEXT,
  ADD COLUMN IF NOT EXISTS created_by_role TEXT,
  ADD COLUMN IF NOT EXISTS change_reason TEXT,
  ADD COLUMN IF NOT EXISTS restored_from_version INTEGER;

CREATE INDEX IF NOT EXISTS idx_article_versions_article_num ON public.article_versions(article_id, version_number DESC);
CREATE INDEX IF NOT EXISTS idx_article_versions_created_at ON public.article_versions(created_at DESC);

-- --------------------------------------------------------------------
-- SECTION 2: Create article_corrections Table Schema
-- --------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.article_corrections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  version_id UUID REFERENCES public.article_versions(id) ON DELETE SET NULL,
  version_number INTEGER,
  title_kn TEXT NOT NULL DEFAULT 'ತಿದ್ದುಪಡಿ',
  title_en TEXT,
  correction_text_kn TEXT NOT NULL,
  correction_text_en TEXT,
  affected_field TEXT DEFAULT 'general',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'published', 'retracted')),
  is_public BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_by_role TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  published_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  published_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_article_corrections_article_id ON public.article_corrections(article_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_article_corrections_public ON public.article_corrections(article_id, published_at DESC) WHERE is_public = true AND status = 'published';

-- --------------------------------------------------------------------
-- SECTION 3: RLS Security, Immutability & PostgreSQL Table Privileges
-- --------------------------------------------------------------------

-- 3.1 article_versions RLS and Table Privileges
ALTER TABLE public.article_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.article_versions FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "versions_select" ON public.article_versions;
CREATE POLICY "versions_select" ON public.article_versions
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.articles
      WHERE id = article_versions.article_id
        AND (
          (status = 'published' AND public.has_permission((SELECT auth.uid()), 'article.read'))
          OR public.has_permission((SELECT auth.uid()), 'article.edit')
          OR (author_id = (SELECT auth.uid()) AND public.has_permission((SELECT auth.uid()), 'article.edit_own'))
          OR editor_id = (SELECT auth.uid())
        )
    )
  );

DROP POLICY IF EXISTS "versions_insert" ON public.article_versions;
CREATE POLICY "versions_insert" ON public.article_versions FOR INSERT TO anon, authenticated WITH CHECK (false);

DROP POLICY IF EXISTS "versions_update" ON public.article_versions;
CREATE POLICY "versions_update" ON public.article_versions FOR UPDATE TO anon, authenticated USING (false);

DROP POLICY IF EXISTS "versions_delete" ON public.article_versions;
CREATE POLICY "versions_delete" ON public.article_versions FOR DELETE TO anon, authenticated USING (false);

REVOKE ALL ON TABLE public.article_versions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.article_versions TO authenticated;

-- 3.2 article_corrections RLS and Table Privileges
ALTER TABLE public.article_corrections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.article_corrections FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "corrections_select_staff" ON public.article_corrections;
CREATE POLICY "corrections_select_staff" ON public.article_corrections
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.articles
      WHERE id = article_corrections.article_id
        AND (
          (status = 'published' AND public.has_permission((SELECT auth.uid()), 'article.read'))
          OR public.has_permission((SELECT auth.uid()), 'article.edit')
          OR (author_id = (SELECT auth.uid()) AND public.has_permission((SELECT auth.uid()), 'article.edit_own'))
          OR editor_id = (SELECT auth.uid())
        )
    )
  );

DROP POLICY IF EXISTS "corrections_select_public" ON public.article_corrections;
CREATE POLICY "corrections_select_public" ON public.article_corrections
  FOR SELECT TO anon, authenticated
  USING (
    status = 'published' AND is_public = true
    AND EXISTS (
      SELECT 1 FROM public.articles
      WHERE id = article_corrections.article_id
        AND status = 'published'
        AND deleted_at IS NULL
    )
  );

DROP POLICY IF EXISTS "corrections_insert" ON public.article_corrections;
CREATE POLICY "corrections_insert" ON public.article_corrections FOR INSERT TO anon, authenticated WITH CHECK (false);

DROP POLICY IF EXISTS "corrections_update" ON public.article_corrections;
CREATE POLICY "corrections_update" ON public.article_corrections FOR UPDATE TO anon, authenticated USING (false);

DROP POLICY IF EXISTS "corrections_delete" ON public.article_corrections;
CREATE POLICY "corrections_delete" ON public.article_corrections FOR DELETE TO anon, authenticated USING (false);

REVOKE ALL ON TABLE public.article_corrections FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.article_corrections TO authenticated;
GRANT SELECT (
  id,
  article_id,
  version_number,
  title_kn,
  title_en,
  correction_text_kn,
  correction_text_en,
  affected_field,
  status,
  is_public,
  published_at
) ON TABLE public.article_corrections TO anon;

-- --------------------------------------------------------------------
-- SECTION 4: Version Creation Triggers (Initial Version & Incremental Versions)
-- --------------------------------------------------------------------

-- 4.1 Initial Version Trigger (fires AFTER INSERT ON articles)
CREATE OR REPLACE FUNCTION public.handle_article_initial_version()
RETURNS TRIGGER AS $$
DECLARE
  v_role TEXT;
  v_creator UUID := COALESCE((SELECT auth.uid()), NEW.author_id);
BEGIN
  -- Idempotency check: don't create multiple version 1 rows
  IF NOT EXISTS (
    SELECT 1 FROM public.article_versions
    WHERE article_id = NEW.id AND version_number = 1
  ) THEN
    SELECT role INTO v_role FROM public.profiles WHERE id = v_creator;

    INSERT INTO public.article_versions (
      article_id,
      version_number,
      title,
      subtitle,
      slug,
      content,
      content_plain,
      excerpt,
      category_id,
      thumbnail_url,
      thumbnail_original_id,
      priority,
      is_featured,
      is_breaking,
      seo_title,
      seo_description,
      seo_keywords,
      source,
      source_url,
      location_name,
      status_snapshot,
      created_by,
      created_by_role,
      change_summary,
      change_reason,
      created_at
    ) VALUES (
      NEW.id,
      1,
      NEW.title,
      NEW.subtitle,
      NEW.slug,
      NEW.content,
      NEW.content_plain,
      NEW.excerpt,
      NEW.category_id,
      NEW.thumbnail_url,
      NEW.thumbnail_original_id,
      NEW.priority,
      NEW.is_featured,
      NEW.is_breaking,
      NEW.seo_title,
      NEW.seo_description,
      NEW.seo_keywords,
      NEW.source,
      NEW.source_url,
      NEW.location_name,
      NEW.status,
      v_creator,
      v_role,
      'Initial version',
      'Initial article creation',
      now()
    );

    -- Log audit event for initial version
    PERFORM public.log_audit_event(
      'ARTICLE_VERSION_CREATED',
      'article_versions',
      NEW.id,
      v_creator,
      NULL,
      jsonb_build_object(
        'article_id', NEW.id,
        'version_number', 1,
        'status', NEW.status,
        'reason', 'Initial article creation'
      )
    );
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trigger_article_initial_version ON public.articles;
CREATE TRIGGER trigger_article_initial_version
  AFTER INSERT ON public.articles
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_article_initial_version();

-- 4.2 Incremental Version Triggers (BEFORE UPDATE and AFTER UPDATE)

-- In BEFORE UPDATE: Check editorial changes and increment NEW.version safely
CREATE OR REPLACE FUNCTION public.handle_article_version_before()
RETURNS TRIGGER AS $$
DECLARE
  v_next_version INTEGER;
BEGIN
  -- Check if meaningful editorial fields changed
  IF (
    NEW.title IS DISTINCT FROM OLD.title OR
    NEW.subtitle IS DISTINCT FROM OLD.subtitle OR
    NEW.slug IS DISTINCT FROM OLD.slug OR
    NEW.content IS DISTINCT FROM OLD.content OR
    NEW.content_plain IS DISTINCT FROM OLD.content_plain OR
    NEW.excerpt IS DISTINCT FROM OLD.excerpt OR
    NEW.category_id IS DISTINCT FROM OLD.category_id OR
    NEW.thumbnail_url IS DISTINCT FROM OLD.thumbnail_url OR
    NEW.thumbnail_original_id IS DISTINCT FROM OLD.thumbnail_original_id OR
    NEW.priority IS DISTINCT FROM OLD.priority OR
    NEW.is_featured IS DISTINCT FROM OLD.is_featured OR
    NEW.is_breaking IS DISTINCT FROM OLD.is_breaking OR
    NEW.seo_title IS DISTINCT FROM OLD.seo_title OR
    NEW.seo_description IS DISTINCT FROM OLD.seo_description OR
    NEW.seo_keywords IS DISTINCT FROM OLD.seo_keywords OR
    NEW.source IS DISTINCT FROM OLD.source OR
    NEW.source_url IS DISTINCT FROM OLD.source_url OR
    NEW.location_name IS DISTINCT FROM OLD.location_name
  ) THEN
    SELECT COALESCE(MAX(version_number), 0) + 1 INTO v_next_version
    FROM public.article_versions
    WHERE article_id = OLD.id;

    IF v_next_version <= OLD.version THEN
      v_next_version := OLD.version + 1;
    END IF;

    NEW.version := v_next_version;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- In AFTER UPDATE: Insert the new version snapshot and write audit log
CREATE OR REPLACE FUNCTION public.handle_article_version_after()
RETURNS TRIGGER AS $$
DECLARE
  v_editor UUID := COALESCE((SELECT auth.uid()), NEW.editor_id, NEW.author_id);
  v_role TEXT;
  v_restored_from INTEGER := NULLIF(current_setting('vartha.restored_from_version', true), '')::integer;
  v_reason TEXT := COALESCE(nullif(current_setting('vartha.version_change_reason', true), ''), 'Editorial update');
BEGIN
  -- Only create snapshot if version actually changed
  IF NEW.version > OLD.version THEN
    SELECT role INTO v_role FROM public.profiles WHERE id = v_editor;

    INSERT INTO public.article_versions (
      article_id,
      version_number,
      title,
      subtitle,
      slug,
      content,
      content_plain,
      excerpt,
      category_id,
      thumbnail_url,
      thumbnail_original_id,
      priority,
      is_featured,
      is_breaking,
      seo_title,
      seo_description,
      seo_keywords,
      source,
      source_url,
      location_name,
      status_snapshot,
      created_by,
      created_by_role,
      change_summary,
      change_reason,
      restored_from_version,
      created_at
    ) VALUES (
      NEW.id,
      NEW.version,
      NEW.title,
      NEW.subtitle,
      NEW.slug,
      NEW.content,
      NEW.content_plain,
      NEW.excerpt,
      NEW.category_id,
      NEW.thumbnail_url,
      NEW.thumbnail_original_id,
      NEW.priority,
      NEW.is_featured,
      NEW.is_breaking,
      NEW.seo_title,
      NEW.seo_description,
      NEW.seo_keywords,
      NEW.source,
      NEW.source_url,
      NEW.location_name,
      NEW.status,
      v_editor,
      v_role,
      v_reason,
      v_reason,
      v_restored_from,
      now()
    );

    -- Log appropriate audit event
    IF v_restored_from IS NOT NULL THEN
      PERFORM public.log_audit_event(
        'ARTICLE_VERSION_RESTORED',
        'articles',
        NEW.id,
        v_editor,
        jsonb_build_object('restored_from_version', v_restored_from),
        jsonb_build_object('new_version', NEW.version, 'reason', v_reason)
      );
    ELSE
      PERFORM public.log_audit_event(
        'ARTICLE_VERSION_CREATED',
        'article_versions',
        NEW.id,
        v_editor,
        jsonb_build_object('previous_version', OLD.version),
        jsonb_build_object('version_number', NEW.version, 'status', NEW.status, 'reason', v_reason)
      );
    END IF;
  END IF;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Drop legacy trigger from migration 00008
DROP TRIGGER IF EXISTS on_article_content_changed ON public.articles;
DROP FUNCTION IF EXISTS public.handle_article_version();

DROP TRIGGER IF EXISTS trigger_article_version_before ON public.articles;
CREATE TRIGGER trigger_article_version_before
  BEFORE UPDATE ON public.articles
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_article_version_before();

DROP TRIGGER IF EXISTS trigger_article_version_after ON public.articles;
CREATE TRIGGER trigger_article_version_after
  AFTER UPDATE ON public.articles
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_article_version_after();

-- --------------------------------------------------------------------
-- SECTION 5: Safe Version Restoration RPC
-- --------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.restore_article_version(
  p_article_id UUID,
  p_target_version INTEGER,
  p_change_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_article public.articles%ROWTYPE;
  v_target public.article_versions%ROWTYPE;
  v_next_version INTEGER;
BEGIN
  -- 1. Authentication check
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: Version restoration requires an authenticated staff session.';
  END IF;

  -- 2. Lock and retrieve current article
  SELECT * INTO v_article
  FROM public.articles
  WHERE id = p_article_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Article not found: %', p_article_id;
  END IF;

  IF v_article.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot restore version of a deleted article. Restore the article from trash first.';
  END IF;

  -- 3. RBAC validation
  IF v_article.status = 'published' THEN
    IF NOT public.has_permission(v_caller_id, 'article.publish') THEN
      RAISE EXCEPTION 'Forbidden: Restoring a published article immediately alters live content and requires article.publish permission (Chief Editor).';
    END IF;
  ELSIF v_article.status IN ('draft', 'changes_requested') THEN
    IF NOT (
      public.has_permission(v_caller_id, 'article.edit')
      OR (public.has_permission(v_caller_id, 'article.edit_own') AND v_article.author_id = v_caller_id)
    ) THEN
      RAISE EXCEPTION 'Forbidden: Insufficient permission to restore draft article.';
    END IF;
  ELSE -- submitted, in_review, approved, scheduled
    IF NOT (
      public.has_permission(v_caller_id, 'article.edit')
      OR public.has_permission(v_caller_id, 'article.publish')
    ) THEN
      RAISE EXCEPTION 'Forbidden: Restoring article under review/approval requires editor privileges.';
    END IF;
  END IF;

  -- 4. Retrieve target version
  SELECT * INTO v_target
  FROM public.article_versions
  WHERE article_id = p_article_id AND version_number = p_target_version;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target version % does not exist for article %.', p_target_version, p_article_id;
  END IF;

  IF v_article.version = p_target_version THEN
    RAISE EXCEPTION 'Article is already at version %.', p_target_version;
  END IF;

  -- 5. Set transaction-local context for triggers
  PERFORM set_config('vartha.restored_from_version', p_target_version::text, true);
  PERFORM set_config(
    'vartha.version_change_reason',
    COALESCE(p_change_reason, 'Restored from Version ' || p_target_version),
    true
  );

  -- 6. Apply restorable editorial fields to article
  -- Operational fields (id, author_id, published_at, created_at, status, push flags) are STRICTLY preserved!
  UPDATE public.articles
  SET
    title = v_target.title,
    subtitle = v_target.subtitle,
    slug = v_target.slug,
    content = v_target.content,
    content_plain = v_target.content_plain,
    excerpt = v_target.excerpt,
    category_id = v_target.category_id,
    thumbnail_url = v_target.thumbnail_url,
    thumbnail_original_id = v_target.thumbnail_original_id,
    priority = v_target.priority,
    is_featured = v_target.is_featured,
    is_breaking = v_target.is_breaking,
    seo_title = v_target.seo_title,
    seo_description = v_target.seo_description,
    seo_keywords = v_target.seo_keywords,
    source = v_target.source,
    source_url = v_target.source_url,
    location_name = v_target.location_name,
    editor_id = v_caller_id,
    updated_at = now()
  WHERE id = p_article_id;

  SELECT version INTO v_next_version FROM public.articles WHERE id = p_article_id;

  RETURN jsonb_build_object(
    'success', true,
    'article_id', p_article_id,
    'restored_from_version', p_target_version,
    'new_version', v_next_version
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.restore_article_version(UUID, INTEGER, TEXT) TO authenticated;

-- --------------------------------------------------------------------
-- SECTION 6: Controlled Editorial Corrections Ingestion RPCs
-- --------------------------------------------------------------------

-- 6.1 Create Correction
CREATE OR REPLACE FUNCTION public.create_article_correction(
  p_article_id UUID,
  p_correction_text_kn TEXT,
  p_title_kn TEXT DEFAULT 'ತಿದ್ದುಪಡಿ',
  p_correction_text_en TEXT DEFAULT NULL,
  p_title_en TEXT DEFAULT NULL,
  p_affected_field TEXT DEFAULT 'general',
  p_version_number INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_article public.articles%ROWTYPE;
  v_version_id UUID := NULL;
  v_correction_id UUID;
  v_caller_role TEXT;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: Creating corrections requires an authenticated staff session.';
  END IF;

  SELECT * INTO v_article FROM public.articles WHERE id = p_article_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Article not found: %', p_article_id;
  END IF;

  IF NOT (
    public.has_permission(v_caller_id, 'article.edit')
    OR (public.has_permission(v_caller_id, 'article.edit_own') AND v_article.author_id = v_caller_id)
  ) THEN
    RAISE EXCEPTION 'Forbidden: Insufficient permission to create editorial correction.';
  END IF;

  IF p_correction_text_kn IS NULL OR length(trim(p_correction_text_kn)) < 5 THEN
    RAISE EXCEPTION 'Correction text in Kannada is required (minimum 5 characters).';
  END IF;

  IF p_version_number IS NOT NULL THEN
    SELECT id INTO v_version_id
    FROM public.article_versions
    WHERE article_id = p_article_id AND version_number = p_version_number;
  END IF;

  SELECT role INTO v_caller_role FROM public.profiles WHERE id = v_caller_id;

  INSERT INTO public.article_corrections (
    article_id,
    version_id,
    version_number,
    title_kn,
    title_en,
    correction_text_kn,
    correction_text_en,
    affected_field,
    status,
    is_public,
    created_by,
    created_by_role,
    created_at,
    updated_at
  )
  VALUES (
    p_article_id,
    v_version_id,
    COALESCE(p_version_number, v_article.version),
    COALESCE(p_title_kn, 'ತಿದ್ದುಪಡಿ'),
    p_title_en,
    trim(p_correction_text_kn),
    p_correction_text_en,
    COALESCE(p_affected_field, 'general'),
    'draft',
    false,
    v_caller_id,
    v_caller_role,
    now(),
    now()
  )
  RETURNING id INTO v_correction_id;

  PERFORM public.log_audit_event(
    'ARTICLE_CORRECTION_CREATED',
    'article_corrections',
    v_correction_id,
    v_caller_id,
    NULL,
    jsonb_build_object(
      'article_id', p_article_id,
      'title_kn', p_title_kn,
      'affected_field', p_affected_field,
      'status', 'draft'
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'id', v_correction_id
  );
END;
$$;

-- 6.2 Update Correction
CREATE OR REPLACE FUNCTION public.update_article_correction(
  p_correction_id UUID,
  p_correction_text_kn TEXT,
  p_title_kn TEXT DEFAULT NULL,
  p_correction_text_en TEXT DEFAULT NULL,
  p_title_en TEXT DEFAULT NULL,
  p_affected_field TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_correction public.article_corrections%ROWTYPE;
  v_article public.articles%ROWTYPE;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: Updating corrections requires an authenticated staff session.';
  END IF;

  SELECT * INTO v_correction FROM public.article_corrections WHERE id = p_correction_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Correction not found: %', p_correction_id;
  END IF;

  SELECT * INTO v_article FROM public.articles WHERE id = v_correction.article_id;

  IF NOT (
    public.has_permission(v_caller_id, 'article.edit')
    OR (public.has_permission(v_caller_id, 'article.edit_own') AND v_article.author_id = v_caller_id)
  ) THEN
    RAISE EXCEPTION 'Forbidden: Insufficient permission to update editorial correction.';
  END IF;

  -- If already published, only Chief Editor with article.publish can modify it
  IF v_correction.status = 'published' AND NOT public.has_permission(v_caller_id, 'article.publish') THEN
    RAISE EXCEPTION 'Forbidden: Only Chief Editor (article.publish) can modify a published correction.';
  END IF;

  UPDATE public.article_corrections
  SET
    correction_text_kn = COALESCE(trim(p_correction_text_kn), correction_text_kn),
    title_kn = COALESCE(p_title_kn, title_kn),
    correction_text_en = COALESCE(p_correction_text_en, correction_text_en),
    title_en = COALESCE(p_title_en, title_en),
    affected_field = COALESCE(p_affected_field, affected_field),
    updated_at = now()
  WHERE id = p_correction_id;

  PERFORM public.log_audit_event(
    'ARTICLE_CORRECTION_UPDATED',
    'article_corrections',
    p_correction_id,
    v_caller_id,
    jsonb_build_object('status', v_correction.status),
    jsonb_build_object('affected_field', COALESCE(p_affected_field, v_correction.affected_field))
  );

  RETURN jsonb_build_object('success', true, 'id', p_correction_id);
END;
$$;

-- 6.3 Publish Correction
CREATE OR REPLACE FUNCTION public.publish_article_correction(
  p_correction_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_correction public.article_corrections%ROWTYPE;
  v_article public.articles%ROWTYPE;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: Publishing corrections requires an authenticated staff session.';
  END IF;

  IF NOT public.has_permission(v_caller_id, 'article.publish') THEN
    RAISE EXCEPTION 'Forbidden: Publishing an editorial correction requires article.publish permission (Chief Editor).';
  END IF;

  SELECT * INTO v_correction FROM public.article_corrections WHERE id = p_correction_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Correction not found: %', p_correction_id;
  END IF;

  SELECT * INTO v_article FROM public.articles WHERE id = v_correction.article_id;
  IF v_article.status <> 'published' THEN
    RAISE EXCEPTION 'Cannot publish correction on an unpublished article (article status is %).', v_article.status;
  END IF;

  UPDATE public.article_corrections
  SET
    status = 'published',
    is_public = true,
    published_by = v_caller_id,
    published_at = now(),
    updated_at = now()
  WHERE id = p_correction_id;

  PERFORM public.log_audit_event(
    'ARTICLE_CORRECTION_PUBLISHED',
    'article_corrections',
    p_correction_id,
    v_caller_id,
    jsonb_build_object('status', v_correction.status, 'is_public', v_correction.is_public),
    jsonb_build_object('status', 'published', 'is_public', true, 'published_at', now())
  );

  RETURN jsonb_build_object('success', true, 'id', p_correction_id, 'published', true);
END;
$$;

-- 6.4 Retract Correction
CREATE OR REPLACE FUNCTION public.retract_article_correction(
  p_correction_id UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_correction public.article_corrections%ROWTYPE;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: Retracting corrections requires an authenticated staff session.';
  END IF;

  IF NOT public.has_permission(v_caller_id, 'article.publish') THEN
    RAISE EXCEPTION 'Forbidden: Retracting an editorial correction requires article.publish permission (Chief Editor).';
  END IF;

  SELECT * INTO v_correction FROM public.article_corrections WHERE id = p_correction_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Correction not found: %', p_correction_id;
  END IF;

  UPDATE public.article_corrections
  SET
    status = 'retracted',
    is_public = false,
    updated_at = now()
  WHERE id = p_correction_id;

  PERFORM public.log_audit_event(
    'ARTICLE_CORRECTION_UNPUBLISHED',
    'article_corrections',
    p_correction_id,
    v_caller_id,
    jsonb_build_object('status', v_correction.status, 'is_public', v_correction.is_public),
    jsonb_build_object('status', 'retracted', 'is_public', false, 'reason', p_reason)
  );

  RETURN jsonb_build_object('success', true, 'id', p_correction_id, 'retracted', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_article_correction(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_article_correction(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.publish_article_correction(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.retract_article_correction(UUID, TEXT) TO authenticated;

-- --------------------------------------------------------------------
-- SECTION 7: Backfill Baseline Version 1 for Existing Articles
-- --------------------------------------------------------------------

INSERT INTO public.article_versions (
  article_id,
  version_number,
  title,
  subtitle,
  slug,
  content,
  content_plain,
  excerpt,
  category_id,
  thumbnail_url,
  thumbnail_original_id,
  priority,
  is_featured,
  is_breaking,
  seo_title,
  seo_description,
  seo_keywords,
  source,
  source_url,
  location_name,
  status_snapshot,
  created_by,
  created_by_role,
  change_summary,
  change_reason,
  created_at
)
SELECT
  a.id,
  1,
  a.title,
  a.subtitle,
  a.slug,
  a.content,
  a.content_plain,
  a.excerpt,
  a.category_id,
  a.thumbnail_url,
  a.thumbnail_original_id,
  a.priority,
  a.is_featured,
  a.is_breaking,
  a.seo_title,
  a.seo_description,
  a.seo_keywords,
  a.source,
  a.source_url,
  a.location_name,
  a.status,
  a.author_id,
  p.role,
  'Initial version (baseline)',
  'Initial version baseline',
  a.created_at
FROM public.articles a
LEFT JOIN public.profiles p ON p.id = a.author_id
WHERE NOT EXISTS (
  SELECT 1 FROM public.article_versions v WHERE v.article_id = a.id
)
ON CONFLICT (article_id, version_number) DO NOTHING;
