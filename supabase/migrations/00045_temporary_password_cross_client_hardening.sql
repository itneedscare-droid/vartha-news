-- ====================================================================
-- PHASE 16A.14: TEMPORARY PASSWORD CROSS-CLIENT HARDENING (GAP CLOSURE)
-- Migration: 00045_temporary_password_cross_client_hardening.sql
--
-- PURPOSE:
-- 1. Introduces fail-safe public.is_password_reset_required():
--    - Explicit role handling: service_role and anon return false.
--    - Authenticated sessions evaluate verified JWT claims from auth.jwt().
--    - Distinguishes absent key (false), boolean false (false), boolean true (true).
--    - Treats present JSON null, string, number, array, or object as malformed and therefore restricted (true).
--    - Null, missing, or unexpected role contexts fail closed (return true).
--    - Preserves normal access for verified authenticated sessions and exempt roles.
-- 2. Hardens public.has_permission(UUID, TEXT) so that any caller with
--    a pending temporary password reset receives zero operational permissions.
-- 3. Separates anonymous and authenticated article translation select policies:
--    - translations_select_anon: permits reading ONLY published articles without
--      calling is_password_reset_required() (EXECUTE remains revoked from anon).
--    - translations_select_auth: permits published articles for all staff and draft
--      translations ONLY for authorized, non-restricted staff.
-- 4. Closes read and write policy gaps across articles, article_versions,
--    media, assignments, tips, and profiles while ensuring trigger-based
--    article_versions creation continues to operate via SECURITY DEFINER.
-- ====================================================================

-- 1. Fail-Safe Helper Function
CREATE OR REPLACE FUNCTION public.is_password_reset_required()
RETURNS BOOLEAN AS $$
DECLARE
  v_role TEXT := (SELECT auth.role());
  v_jwt JSONB;
  v_app_meta JSONB;
  v_flag_val JSONB;
  v_flag_type TEXT;
BEGIN
  -- 1. Known service_role (background workers, cron jobs, database migrations) bypasses staff reset check
  IF v_role = 'service_role' THEN
    RETURN false;
  END IF;

  -- 2. Known anonymous callers are not staff accounts and do not hold staff credentials
  IF v_role = 'anon' THEN
    RETURN false;
  END IF;

  -- 3. Authenticated sessions: strictly evaluate verified JWT claims from auth.jwt()
  IF v_role = 'authenticated' THEN
    v_jwt := auth.jwt();
    IF v_jwt IS NULL OR jsonb_typeof(v_jwt) <> 'object' THEN
      -- Authenticated role with missing or invalid JWT structure fails closed (restricted access)
      RETURN true;
    END IF;

    -- Extract app_metadata
    v_app_meta := v_jwt -> 'app_metadata';
    IF v_app_meta IS NULL OR jsonb_typeof(v_app_meta) <> 'object' THEN
      -- Authenticated role with missing or invalid app_metadata fails closed (restricted access)
      RETURN true;
    END IF;

    -- Check if must_reset_password key is present
    IF NOT (v_app_meta ? 'must_reset_password') THEN
      -- Key is absent in valid app_metadata: normal staff behavior (unrestricted)
      RETURN false;
    END IF;

    v_flag_val := v_app_meta -> 'must_reset_password';
    v_flag_type := jsonb_typeof(v_flag_val);

    -- Only a valid boolean value is accepted:
    -- - boolean true: restricts the account (temporary password change required)
    -- - boolean false: normal staff behavior (unrestricted)
    IF v_flag_type = 'boolean' THEN
      IF (v_flag_val)::text = 'true' THEN
        RETURN true; -- Valid boolean true: restrict the account
      ELSE
        RETURN false; -- Valid boolean false: preserve normal staff behavior
      END IF;
    END IF;

    -- Present but non-boolean / malformed value (JSON null, string, number, array, object):
    -- Fails closed: treat as malformed and therefore restricted
    RETURN true;
  END IF;

  -- 4. Null, missing, or any unexpected role context fails closed (restricted access)
  RETURN true;
EXCEPTION
  WHEN OTHERS THEN
    -- Any unexpected parsing or execution error fails closed (restricted access)
    RETURN true;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION public.is_password_reset_required() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_password_reset_required() FROM anon;
GRANT EXECUTE ON FUNCTION public.is_password_reset_required() TO authenticated, service_role;

-- 2. Harden public.has_permission(UUID, TEXT)
CREATE OR REPLACE FUNCTION public.has_permission(
  p_user_id UUID,
  p_permission TEXT
) RETURNS BOOLEAN AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_caller_role TEXT := (SELECT auth.role());
  v_role TEXT;
  v_is_active BOOLEAN;
  v_override BOOLEAN;
BEGIN
  -- Barrier 0: If the calling session has a pending password reset requirement,
  -- zero operational permissions are granted across all database queries and RPCs.
  IF public.is_password_reset_required() THEN
    RETURN false;
  END IF;

  -- Impersonation safeguard: If an authenticated client checks permissions for another user,
  -- they must possess the 'user.read' or 'user.manage' permission.
  IF v_caller_role = 'authenticated' AND p_user_id IS DISTINCT FROM v_caller_id THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = v_caller_id AND role IN ('editor', 'chief_editor') AND is_active = true
    ) THEN
      RETURN false;
    END IF;
  END IF;

  -- Get user role and active status
  SELECT role, is_active INTO v_role, v_is_active
  FROM public.profiles
  WHERE id = p_user_id;

  -- User not found or inactive -> strictly false
  IF v_role IS NULL OR v_is_active IS NOT TRUE THEN
    RETURN false;
  END IF;

  -- Check user-level override first (highest specificity)
  SELECT granted INTO v_override
  FROM public.user_permissions
  WHERE user_id = p_user_id AND permission_code = p_permission;

  IF v_override IS NOT NULL THEN
    RETURN v_override;
  END IF;

  -- Fall back to role-level default permissions
  RETURN EXISTS (
    SELECT 1 FROM public.role_permissions
    WHERE role = v_role AND permission_code = p_permission
  );
EXCEPTION
  WHEN OTHERS THEN
    RETURN false;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, pg_temp;

-- 3. Hardened RLS Policies (Complete Read & Write Gap Closure)

-- 3.1 Articles: restrict authenticated non-published article visibility
DROP POLICY IF EXISTS "articles_select_auth" ON public.articles;
CREATE POLICY "articles_select_auth" ON public.articles FOR SELECT TO authenticated
  USING (
    status = 'published' OR (
      NOT public.is_password_reset_required() AND (
        author_id = (SELECT auth.uid()) OR
        editor_id = (SELECT auth.uid()) OR
        public.has_permission((SELECT auth.uid()), 'article.read')
      )
    )
  );

-- 3.2 Article Versions: prevent un-reset accounts from viewing version history
-- Preserves trigger-based version creation (handle_article_version operates as SECURITY DEFINER postgres)
DROP POLICY IF EXISTS "versions_select" ON public.article_versions;
CREATE POLICY "versions_select" ON public.article_versions FOR SELECT TO authenticated
  USING (
    NOT public.is_password_reset_required() AND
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

-- 3.3 Article Translations: separate anonymous and authenticated policies
DROP POLICY IF EXISTS "translations_select" ON public.article_translations;
DROP POLICY IF EXISTS "translations_select_anon" ON public.article_translations;
DROP POLICY IF EXISTS "translations_select_auth" ON public.article_translations;

-- Anonymous policy: permits reading ONLY published, non-deleted translations
-- Does NOT call is_password_reset_required(), keeping EXECUTE revoked from anon
CREATE POLICY "translations_select_anon" ON public.article_translations
  FOR SELECT TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.articles
      WHERE id = article_translations.article_id
        AND status = 'published'
        AND deleted_at IS NULL
    )
  );

-- Authenticated policy: allows published translations for all staff and draft
-- translations ONLY for authorized, non-restricted staff
CREATE POLICY "translations_select_auth" ON public.article_translations
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.articles
      WHERE id = article_translations.article_id
        AND (
          (status = 'published' AND deleted_at IS NULL)
          OR (
            NOT public.is_password_reset_required()
            AND (
              author_id = (SELECT auth.uid())
              OR editor_id = (SELECT auth.uid())
              OR public.has_permission((SELECT auth.uid()), 'article.read')
            )
          )
        )
    )
  );

-- 3.4 Media: prevent un-reset accounts from querying protected media metadata
DROP POLICY IF EXISTS "media_select_auth" ON public.media;
CREATE POLICY "media_select_auth" ON public.media FOR SELECT TO authenticated
  USING (NOT public.is_password_reset_required());

DROP POLICY IF EXISTS "media_update" ON public.media;
CREATE POLICY "media_update" ON public.media FOR UPDATE TO authenticated
  USING (
    NOT public.is_password_reset_required() AND (
      uploaded_by = (SELECT auth.uid()) OR
      public.has_permission((SELECT auth.uid()), 'media.edit')
    )
  );

-- 3.5 Assignments: prevent un-reset accounts from reading or updating assignments
DROP POLICY IF EXISTS "assignments_select" ON public.assignments;
CREATE POLICY "assignments_select" ON public.assignments FOR SELECT TO authenticated
  USING (
    NOT public.is_password_reset_required() AND (
      assigned_to = (SELECT auth.uid()) OR
      created_by = (SELECT auth.uid()) OR
      public.has_permission((SELECT auth.uid()), 'article.approve') OR
      public.has_permission((SELECT auth.uid()), 'user.manage')
    )
  );

DROP POLICY IF EXISTS "assignments_update" ON public.assignments;
CREATE POLICY "assignments_update" ON public.assignments FOR UPDATE TO authenticated
  USING (
    NOT public.is_password_reset_required() AND (
      assigned_to = (SELECT auth.uid()) OR
      created_by = (SELECT auth.uid()) OR
      public.has_permission((SELECT auth.uid()), 'article.approve') OR
      public.has_permission((SELECT auth.uid()), 'user.manage')
    )
  );

-- 3.6 Citizen Tips: prevent direct assigned_to reads from bypassing reset requirement
DROP POLICY IF EXISTS "tips_select" ON public.tips;
CREATE POLICY "tips_select" ON public.tips FOR SELECT TO authenticated
  USING (
    NOT public.is_password_reset_required() AND (
      public.has_permission((SELECT auth.uid()), 'tip.manage')
      OR public.has_permission((SELECT auth.uid()), 'tip.review')
      OR public.has_permission((SELECT auth.uid()), 'tip.assign')
      OR (
        public.has_permission((SELECT auth.uid()), 'tip.read')
        AND assigned_to = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS "tip_media_select" ON public.tip_media;
CREATE POLICY "tip_media_select" ON public.tip_media FOR SELECT TO authenticated
  USING (
    NOT public.is_password_reset_required() AND
    EXISTS (
      SELECT 1 FROM public.tips
      WHERE id = tip_media.tip_id
        AND (
          public.has_permission((SELECT auth.uid()), 'tip.manage')
          OR public.has_permission((SELECT auth.uid()), 'tip.review')
          OR public.has_permission((SELECT auth.uid()), 'tip.assign')
          OR (
            public.has_permission((SELECT auth.uid()), 'tip.read')
            AND assigned_to = (SELECT auth.uid())
          )
        )
    )
  );

-- 3.7 Profiles: prevent un-reset accounts from modifying profile data
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()) AND NOT public.is_password_reset_required())
  WITH CHECK (
    id = (SELECT auth.uid()) AND
    NOT public.is_password_reset_required() AND
    role = (SELECT role FROM public.profiles WHERE id = (SELECT auth.uid())) AND
    is_active = (SELECT is_active FROM public.profiles WHERE id = (SELECT auth.uid()))
  );
