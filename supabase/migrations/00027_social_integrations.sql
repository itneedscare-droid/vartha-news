-- 00027_social_integrations.sql
-- Phase 7: Social Media Integrations

-- 1. Clean up old schema
DROP TABLE IF EXISTS public.social_posts CASCADE;

-- 2. Create tables
CREATE TABLE public.social_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  platform TEXT NOT NULL CHECK (platform IN ('facebook', 'instagram', 'x', 'youtube')),
  account_type TEXT NOT NULL CHECK (account_type IN ('facebook_page', 'instagram_business', 'x_user', 'youtube_channel')),
  external_account_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  username TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REAUTH_REQUIRED', 'DISCONNECTED', 'ERROR')),
  provider TEXT NOT NULL,
  scopes TEXT[] NOT NULL DEFAULT '{}',
  token_expires_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  connected_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  disconnected_at TIMESTAMPTZ,
  UNIQUE(platform, external_account_id)
);

CREATE TABLE public.social_account_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  social_account_id UUID NOT NULL REFERENCES social_accounts(id) ON DELETE CASCADE UNIQUE,
  encrypted_credentials TEXT NOT NULL,
  key_version TEXT NOT NULL DEFAULT 'v1',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public.social_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID REFERENCES articles(id) ON DELETE SET NULL,
  social_account_id UUID NOT NULL REFERENCES social_accounts(id) ON DELETE RESTRICT,
  created_by UUID NOT NULL REFERENCES profiles(id),
  approved_by UUID REFERENCES profiles(id),
  approved_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'READY_FOR_REVIEW', 'APPROVED', 'SCHEDULED', 'PUBLISHING', 'PUBLISHED', 'FAILED', 'CANCELLED', 'REJECTED')),
  caption TEXT NOT NULL,
  title TEXT,
  description TEXT,
  hashtags JSONB NOT NULL DEFAULT '[]'::jsonb,
  creative_id UUID REFERENCES ai_creatives(id) ON DELETE SET NULL,
  media_id UUID REFERENCES media(id) ON DELETE SET NULL,
  external_post_id TEXT,
  external_url TEXT,
  scheduled_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ,
  failed_at TIMESTAMPTZ,
  failure_code TEXT,
  failure_message_safe TEXT,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  worker_claim_id UUID,
  claimed_at TIMESTAMPTZ,
  idempotency_key TEXT NOT NULL UNIQUE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public.social_post_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  social_post_id UUID NOT NULL REFERENCES social_posts(id) ON DELETE CASCADE,
  attempt_number INTEGER NOT NULL,
  started_at TIMESTAMPTZ DEFAULT now(),
  completed_at TIMESTAMPTZ,
  result TEXT NOT NULL CHECK (result IN ('SUCCESS', 'FAILED', 'RATE_LIMITED', 'TIMEOUT', 'UNKNOWN', 'RECONCILED_SUCCESS')),
  provider TEXT NOT NULL,
  provider_request_id TEXT,
  external_post_id TEXT,
  safe_error_code TEXT,
  safe_error_message TEXT
);

CREATE TABLE public.social_post_execution_state (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  social_post_id UUID NOT NULL REFERENCES social_posts(id) ON DELETE CASCADE,
  attempt_id UUID REFERENCES social_post_attempts(id) ON DELETE SET NULL,
  provider TEXT NOT NULL,
  execution_state TEXT NOT NULL,
  resumable_upload_uri TEXT,
  provider_session_id TEXT,
  provider_request_id TEXT,
  last_known_offset BIGINT,
  expires_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE public.social_account_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  social_account_id UUID NOT NULL REFERENCES social_accounts(id) ON DELETE CASCADE,
  permission_code TEXT NOT NULL,
  granted BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(social_account_id, permission_code)
);

CREATE TABLE public.oauth_states (
  state TEXT PRIMARY KEY,
  platform TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES profiles(id),
  redirect_uri TEXT NOT NULL,
  code_verifier TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 3. Grants and RLS
-- social_accounts
REVOKE ALL ON public.social_accounts FROM anon, authenticated;
GRANT SELECT ON public.social_accounts TO authenticated;
GRANT ALL ON public.social_accounts TO service_role;
ALTER TABLE public.social_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_accounts FORCE ROW LEVEL SECURITY;
CREATE POLICY "social_accounts_select" ON public.social_accounts
  FOR SELECT TO authenticated
  USING (public.has_permission((SELECT auth.uid()), 'social.account.read'));

-- social_account_credentials
REVOKE ALL ON public.social_account_credentials FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.social_account_credentials TO service_role;
ALTER TABLE public.social_account_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_account_credentials FORCE ROW LEVEL SECURITY;
CREATE POLICY "social_account_credentials_deny" ON public.social_account_credentials
  FOR ALL TO PUBLIC USING (false) WITH CHECK (false);

-- social_post_execution_state
REVOKE ALL ON public.social_post_execution_state FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.social_post_execution_state TO service_role;
ALTER TABLE public.social_post_execution_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_post_execution_state FORCE ROW LEVEL SECURITY;
CREATE POLICY "social_post_execution_state_deny" ON public.social_post_execution_state
  FOR ALL TO PUBLIC USING (false) WITH CHECK (false);

-- oauth_states
REVOKE ALL ON public.oauth_states FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.oauth_states TO service_role;

-- social_account_permissions
REVOKE ALL ON public.social_account_permissions FROM anon, authenticated;
GRANT SELECT ON public.social_account_permissions TO authenticated;
GRANT ALL ON public.social_account_permissions TO service_role;
ALTER TABLE public.social_account_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_account_permissions FORCE ROW LEVEL SECURITY;
CREATE POLICY "social_account_permissions_select" ON public.social_account_permissions
  FOR SELECT TO authenticated
  USING (public.has_permission((SELECT auth.uid()), 'social.account.read'));

-- social_posts
REVOKE ALL ON public.social_posts FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.social_posts FROM authenticated;
GRANT SELECT ON public.social_posts TO authenticated;
GRANT ALL ON public.social_posts TO service_role;
ALTER TABLE public.social_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_posts FORCE ROW LEVEL SECURITY;

CREATE POLICY "social_posts_select" ON public.social_posts
  FOR SELECT TO authenticated
  USING (
    public.has_permission((SELECT auth.uid()), 'social.post.approve')
    OR (
      public.has_permission((SELECT auth.uid()), 'social.post.review')
      AND (created_by = (SELECT auth.uid()) OR status = 'READY_FOR_REVIEW')
    )
    OR (
      public.has_permission((SELECT auth.uid()), 'social.post.create')
      AND created_by = (SELECT auth.uid())
    )
  );

-- social_post_attempts
REVOKE ALL ON public.social_post_attempts FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.social_post_attempts FROM authenticated;
GRANT SELECT ON public.social_post_attempts TO authenticated;
GRANT ALL ON public.social_post_attempts TO service_role;
ALTER TABLE public.social_post_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_post_attempts FORCE ROW LEVEL SECURITY;

CREATE POLICY "social_post_attempts_select" ON public.social_post_attempts
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.social_posts sp
      WHERE sp.id = social_post_id
      AND (
        public.has_permission((SELECT auth.uid()), 'social.post.approve')
        OR (
          public.has_permission((SELECT auth.uid()), 'social.post.review')
          AND (sp.created_by = (SELECT auth.uid()) OR sp.status = 'READY_FOR_REVIEW')
        )
        OR (
          public.has_permission((SELECT auth.uid()), 'social.post.create')
          AND sp.created_by = (SELECT auth.uid())
        )
      )
    )
  );

-- 4. Human-Authorized SECURITY DEFINER Functions

-- create_social_post_draft
CREATE OR REPLACE FUNCTION public.create_social_post_draft(
  p_social_account_id UUID,
  p_caption TEXT,
  p_title TEXT,
  p_description TEXT,
  p_hashtags JSONB,
  p_article_id UUID,
  p_creative_id UUID,
  p_media_id UUID,
  p_metadata JSONB,
  p_idempotency_key TEXT
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_post_id UUID;
BEGIN
  IF NOT public.has_permission((SELECT auth.uid()), 'social.post.create') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  INSERT INTO public.social_posts (
    social_account_id, caption, title, description, hashtags, article_id, creative_id, media_id, metadata, idempotency_key, created_by, status
  ) VALUES (
    p_social_account_id, p_caption, p_title, p_description, p_hashtags, p_article_id, p_creative_id, p_media_id, p_metadata, p_idempotency_key, (SELECT auth.uid()), 'DRAFT'
  ) RETURNING id INTO v_post_id;

  RETURN v_post_id;
END;
$$;
REVOKE ALL ON FUNCTION public.create_social_post_draft(UUID, TEXT, TEXT, TEXT, JSONB, UUID, UUID, UUID, JSONB, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_social_post_draft(UUID, TEXT, TEXT, TEXT, JSONB, UUID, UUID, UUID, JSONB, TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.create_social_post_draft(UUID, TEXT, TEXT, TEXT, JSONB, UUID, UUID, UUID, JSONB, TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.create_social_post_draft(UUID, TEXT, TEXT, TEXT, JSONB, UUID, UUID, UUID, JSONB, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_social_post_draft(UUID, TEXT, TEXT, TEXT, JSONB, UUID, UUID, UUID, JSONB, TEXT) TO service_role;

-- update_social_post_content
CREATE OR REPLACE FUNCTION public.update_social_post_content(
  p_post_id UUID,
  p_caption TEXT,
  p_title TEXT,
  p_description TEXT,
  p_hashtags JSONB,
  p_creative_id UUID,
  p_media_id UUID,
  p_metadata JSONB
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_post RECORD;
BEGIN
  SELECT * INTO v_post FROM public.social_posts WHERE id = p_post_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Post not found';
  END IF;

  IF NOT (v_post.created_by = (SELECT auth.uid()) OR public.has_permission((SELECT auth.uid()), 'social.post.edit')) THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  IF v_post.status IN ('PUBLISHING', 'PUBLISHED') THEN
    RAISE EXCEPTION 'Cannot edit published or publishing posts';
  END IF;

  UPDATE public.social_posts SET
    caption = p_caption,
    title = p_title,
    description = p_description,
    hashtags = p_hashtags,
    creative_id = p_creative_id,
    media_id = p_media_id,
    metadata = p_metadata,
    updated_at = now()
  WHERE id = p_post_id;

  IF v_post.status IN ('APPROVED', 'SCHEDULED') THEN
    UPDATE public.social_posts SET
      status = 'READY_FOR_REVIEW',
      approved_by = NULL,
      approved_at = NULL
    WHERE id = p_post_id;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.update_social_post_content(UUID, TEXT, TEXT, TEXT, JSONB, UUID, UUID, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.update_social_post_content(UUID, TEXT, TEXT, TEXT, JSONB, UUID, UUID, JSONB) FROM anon;
REVOKE ALL ON FUNCTION public.update_social_post_content(UUID, TEXT, TEXT, TEXT, JSONB, UUID, UUID, JSONB) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.update_social_post_content(UUID, TEXT, TEXT, TEXT, JSONB, UUID, UUID, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_social_post_content(UUID, TEXT, TEXT, TEXT, JSONB, UUID, UUID, JSONB) TO service_role;

-- submit_social_post_for_review
CREATE OR REPLACE FUNCTION public.submit_social_post_for_review(p_post_id UUID) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_post RECORD;
BEGIN
  SELECT * INTO v_post FROM public.social_posts WHERE id = p_post_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Post not found'; END IF;

  IF NOT (v_post.created_by = (SELECT auth.uid()) OR public.has_permission((SELECT auth.uid()), 'social.post.edit')) THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  IF v_post.status NOT IN ('DRAFT', 'REJECTED') THEN
    RAISE EXCEPTION 'Invalid status';
  END IF;

  UPDATE public.social_posts SET status = 'READY_FOR_REVIEW', rejection_reason = NULL, updated_at = now() WHERE id = p_post_id;
END;
$$;
REVOKE ALL ON FUNCTION public.submit_social_post_for_review(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.submit_social_post_for_review(UUID) FROM anon;
REVOKE ALL ON FUNCTION public.submit_social_post_for_review(UUID) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.submit_social_post_for_review(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_social_post_for_review(UUID) TO service_role;

-- approve_social_post
CREATE OR REPLACE FUNCTION public.approve_social_post(p_post_id UUID) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_post RECORD;
BEGIN
  IF NOT public.has_permission((SELECT auth.uid()), 'social.post.approve') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  SELECT * INTO v_post FROM public.social_posts WHERE id = p_post_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Post not found'; END IF;
  IF v_post.status != 'READY_FOR_REVIEW' THEN RAISE EXCEPTION 'Invalid status'; END IF;

  UPDATE public.social_posts SET status = 'APPROVED', approved_by = (SELECT auth.uid()), approved_at = now(), updated_at = now() WHERE id = p_post_id;
END;
$$;
REVOKE ALL ON FUNCTION public.approve_social_post(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.approve_social_post(UUID) FROM anon;
REVOKE ALL ON FUNCTION public.approve_social_post(UUID) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.approve_social_post(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.approve_social_post(UUID) TO service_role;

-- reject_social_post
CREATE OR REPLACE FUNCTION public.reject_social_post(p_post_id UUID, p_reason TEXT) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_post RECORD;
BEGIN
  IF NOT public.has_permission((SELECT auth.uid()), 'social.post.approve') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;
  IF p_reason IS NULL OR p_reason = '' THEN RAISE EXCEPTION 'Reason required'; END IF;

  SELECT * INTO v_post FROM public.social_posts WHERE id = p_post_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Post not found'; END IF;
  IF v_post.status != 'READY_FOR_REVIEW' THEN RAISE EXCEPTION 'Invalid status'; END IF;

  UPDATE public.social_posts SET status = 'REJECTED', rejection_reason = p_reason, updated_at = now() WHERE id = p_post_id;
END;
$$;
REVOKE ALL ON FUNCTION public.reject_social_post(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.reject_social_post(UUID, TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.reject_social_post(UUID, TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.reject_social_post(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reject_social_post(UUID, TEXT) TO service_role;

-- schedule_social_post
CREATE OR REPLACE FUNCTION public.schedule_social_post(p_post_id UUID, p_scheduled_at TIMESTAMPTZ) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_post RECORD;
BEGIN
  IF NOT public.has_permission((SELECT auth.uid()), 'social.post.schedule') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  SELECT * INTO v_post FROM public.social_posts WHERE id = p_post_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Post not found'; END IF;
  IF v_post.status != 'APPROVED' THEN RAISE EXCEPTION 'Invalid status'; END IF;
  IF p_scheduled_at <= now() THEN RAISE EXCEPTION 'Scheduled time must be in future'; END IF;

  UPDATE public.social_posts SET status = 'SCHEDULED', scheduled_at = p_scheduled_at, updated_at = now() WHERE id = p_post_id;
END;
$$;
REVOKE ALL ON FUNCTION public.schedule_social_post(UUID, TIMESTAMPTZ) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.schedule_social_post(UUID, TIMESTAMPTZ) FROM anon;
REVOKE ALL ON FUNCTION public.schedule_social_post(UUID, TIMESTAMPTZ) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.schedule_social_post(UUID, TIMESTAMPTZ) TO authenticated;
GRANT EXECUTE ON FUNCTION public.schedule_social_post(UUID, TIMESTAMPTZ) TO service_role;

-- cancel_scheduled_social_post
CREATE OR REPLACE FUNCTION public.cancel_scheduled_social_post(p_post_id UUID) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_post RECORD;
BEGIN
  IF NOT public.has_permission((SELECT auth.uid()), 'social.post.schedule') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  SELECT * INTO v_post FROM public.social_posts WHERE id = p_post_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Post not found'; END IF;
  IF v_post.status != 'SCHEDULED' THEN RAISE EXCEPTION 'Invalid status'; END IF;

  UPDATE public.social_posts SET status = 'CANCELLED', updated_at = now() WHERE id = p_post_id;
END;
$$;
REVOKE ALL ON FUNCTION public.cancel_scheduled_social_post(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cancel_scheduled_social_post(UUID) FROM anon;
REVOKE ALL ON FUNCTION public.cancel_scheduled_social_post(UUID) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_scheduled_social_post(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_scheduled_social_post(UUID) TO service_role;

-- retry_social_post
CREATE OR REPLACE FUNCTION public.retry_social_post(p_post_id UUID) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_post RECORD;
BEGIN
  IF NOT public.has_permission((SELECT auth.uid()), 'social.post.retry') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  SELECT * INTO v_post FROM public.social_posts WHERE id = p_post_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Post not found'; END IF;
  IF v_post.status != 'FAILED' THEN RAISE EXCEPTION 'Invalid status'; END IF;
  IF v_post.attempt_count >= 3 THEN RAISE EXCEPTION 'Max attempts reached'; END IF;

  UPDATE public.social_posts SET status = 'APPROVED', worker_claim_id = NULL, claimed_at = NULL, updated_at = now() WHERE id = p_post_id;
END;
$$;
REVOKE ALL ON FUNCTION public.retry_social_post(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.retry_social_post(UUID) FROM anon;
REVOKE ALL ON FUNCTION public.retry_social_post(UUID) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.retry_social_post(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.retry_social_post(UUID) TO service_role;

-- 5. Server-Only Worker Functions

-- claim_due_scheduled_social_posts
CREATE OR REPLACE FUNCTION public.claim_due_scheduled_social_posts(p_batch_size INT) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rec RECORD;
  v_results JSONB := '[]'::jsonb;
  v_claim_id UUID;
BEGIN
  FOR v_rec IN 
    SELECT * FROM public.social_posts 
    WHERE status = 'SCHEDULED' AND scheduled_at <= now() 
    ORDER BY scheduled_at ASC 
    LIMIT p_batch_size 
    FOR UPDATE SKIP LOCKED 
  LOOP
    v_claim_id := gen_random_uuid();
    UPDATE public.social_posts SET 
      status = 'PUBLISHING', 
      worker_claim_id = v_claim_id, 
      claimed_at = now(), 
      attempt_count = attempt_count + 1,
      updated_at = now()
    WHERE id = v_rec.id;
    
    v_results := v_results || jsonb_build_object(
      'post_id', v_rec.id,
      'claim_id', v_claim_id,
      'social_account_id', v_rec.social_account_id,
      'caption', v_rec.caption,
      'title', v_rec.title,
      'description', v_rec.description,
      'hashtags', v_rec.hashtags,
      'metadata', v_rec.metadata,
      'creative_id', v_rec.creative_id,
      'media_id', v_rec.media_id,
      'idempotency_key', v_rec.idempotency_key
    );
  END LOOP;
  RETURN v_results;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_due_scheduled_social_posts(INT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.claim_due_scheduled_social_posts(INT) FROM anon;
REVOKE ALL ON FUNCTION public.claim_due_scheduled_social_posts(INT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.claim_due_scheduled_social_posts(INT) TO service_role;

-- claim_social_post_for_immediate_publish
CREATE OR REPLACE FUNCTION public.claim_social_post_for_immediate_publish(p_post_id UUID) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rec RECORD;
  v_claim_id UUID;
BEGIN
  SELECT * INTO v_rec FROM public.social_posts WHERE id = p_post_id FOR UPDATE;
  IF NOT FOUND THEN RAISE SQLSTATE 'P0001' USING MESSAGE = 'Post not found'; END IF;
  IF v_rec.status != 'APPROVED' THEN RAISE SQLSTATE 'P0001' USING MESSAGE = 'Invalid status'; END IF;
  
  v_claim_id := gen_random_uuid();
  UPDATE public.social_posts SET 
    status = 'PUBLISHING', 
    worker_claim_id = v_claim_id, 
    claimed_at = now(), 
    attempt_count = attempt_count + 1,
    updated_at = now()
  WHERE id = p_post_id;
  
  RETURN jsonb_build_object(
    'post_id', v_rec.id,
    'claim_id', v_claim_id,
    'social_account_id', v_rec.social_account_id,
    'caption', v_rec.caption,
    'title', v_rec.title,
    'description', v_rec.description,
    'hashtags', v_rec.hashtags,
    'metadata', v_rec.metadata,
    'creative_id', v_rec.creative_id,
    'media_id', v_rec.media_id,
    'idempotency_key', v_rec.idempotency_key
  );
END;
$$;
REVOKE ALL ON FUNCTION public.claim_social_post_for_immediate_publish(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.claim_social_post_for_immediate_publish(UUID) FROM anon;
REVOKE ALL ON FUNCTION public.claim_social_post_for_immediate_publish(UUID) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.claim_social_post_for_immediate_publish(UUID) TO service_role;

-- mark_social_post_publishing
CREATE OR REPLACE FUNCTION public.mark_social_post_publishing(p_post_id UUID, p_claim_id UUID) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_post RECORD;
BEGIN
  SELECT * INTO v_post FROM public.social_posts WHERE id = p_post_id;
  IF NOT FOUND THEN RAISE SQLSTATE 'P0001' USING MESSAGE = 'Post not found'; END IF;
  IF v_post.status != 'PUBLISHING' OR v_post.worker_claim_id != p_claim_id THEN RAISE SQLSTATE 'P0001' USING MESSAGE = 'Claim mismatch'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.mark_social_post_publishing(UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.mark_social_post_publishing(UUID, UUID) FROM anon;
REVOKE ALL ON FUNCTION public.mark_social_post_publishing(UUID, UUID) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.mark_social_post_publishing(UUID, UUID) TO service_role;

-- mark_social_post_published
CREATE OR REPLACE FUNCTION public.mark_social_post_published(p_post_id UUID, p_claim_id UUID, p_external_post_id TEXT, p_external_url TEXT) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_post RECORD;
BEGIN
  SELECT * INTO v_post FROM public.social_posts WHERE id = p_post_id;
  IF NOT FOUND THEN RAISE SQLSTATE 'P0001' USING MESSAGE = 'Post not found'; END IF;
  IF v_post.status != 'PUBLISHING' OR v_post.worker_claim_id != p_claim_id THEN RAISE SQLSTATE 'P0001' USING MESSAGE = 'Claim mismatch'; END IF;

  UPDATE public.social_posts SET 
    status = 'PUBLISHED', 
    external_post_id = p_external_post_id, 
    external_url = p_external_url, 
    published_at = now(),
    updated_at = now()
  WHERE id = p_post_id;
END;
$$;
REVOKE ALL ON FUNCTION public.mark_social_post_published(UUID, UUID, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.mark_social_post_published(UUID, UUID, TEXT, TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.mark_social_post_published(UUID, UUID, TEXT, TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.mark_social_post_published(UUID, UUID, TEXT, TEXT) TO service_role;

-- mark_social_post_failed
CREATE OR REPLACE FUNCTION public.mark_social_post_failed(p_post_id UUID, p_claim_id UUID, p_failure_code TEXT, p_failure_message_safe TEXT) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_post RECORD;
BEGIN
  SELECT * INTO v_post FROM public.social_posts WHERE id = p_post_id;
  IF NOT FOUND THEN RAISE SQLSTATE 'P0001' USING MESSAGE = 'Post not found'; END IF;
  IF v_post.status != 'PUBLISHING' OR v_post.worker_claim_id != p_claim_id THEN RAISE SQLSTATE 'P0001' USING MESSAGE = 'Claim mismatch'; END IF;

  UPDATE public.social_posts SET 
    status = 'FAILED', 
    failure_code = p_failure_code, 
    failure_message_safe = p_failure_message_safe, 
    failed_at = now(),
    updated_at = now()
  WHERE id = p_post_id;
END;
$$;
REVOKE ALL ON FUNCTION public.mark_social_post_failed(UUID, UUID, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.mark_social_post_failed(UUID, UUID, TEXT, TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.mark_social_post_failed(UUID, UUID, TEXT, TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.mark_social_post_failed(UUID, UUID, TEXT, TEXT) TO service_role;

-- recover_stale_social_post_claims
CREATE OR REPLACE FUNCTION public.recover_stale_social_post_claims(p_lease_seconds INT) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rec RECORD;
  v_results JSONB := '[]'::jsonb;
  v_new_claim_id UUID;
BEGIN
  FOR v_rec IN 
    SELECT * FROM public.social_posts 
    WHERE status = 'PUBLISHING' AND claimed_at < now() - (p_lease_seconds * interval '1 second') 
    FOR UPDATE SKIP LOCKED 
  LOOP
    v_new_claim_id := gen_random_uuid();
    UPDATE public.social_posts SET worker_claim_id = v_new_claim_id, claimed_at = now(), updated_at = now() WHERE id = v_rec.id;
    
    v_results := v_results || jsonb_build_object(
      'post_id', v_rec.id,
      'claim_id', v_new_claim_id,
      'social_account_id', v_rec.social_account_id,
      'caption', v_rec.caption,
      'title', v_rec.title,
      'description', v_rec.description,
      'hashtags', v_rec.hashtags,
      'metadata', v_rec.metadata,
      'creative_id', v_rec.creative_id,
      'media_id', v_rec.media_id,
      'idempotency_key', v_rec.idempotency_key,
      'attempt_count', v_rec.attempt_count
    );
  END LOOP;
  RETURN v_results;
END;
$$;
REVOKE ALL ON FUNCTION public.recover_stale_social_post_claims(INT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.recover_stale_social_post_claims(INT) FROM anon;
REVOKE ALL ON FUNCTION public.recover_stale_social_post_claims(INT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.recover_stale_social_post_claims(INT) TO service_role;

-- invalidate_social_account_credentials
CREATE OR REPLACE FUNCTION public.invalidate_social_account_credentials(p_social_account_id UUID) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.social_accounts SET status = 'REAUTH_REQUIRED', updated_at = now() WHERE id = p_social_account_id;
END;
$$;
REVOKE ALL ON FUNCTION public.invalidate_social_account_credentials(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.invalidate_social_account_credentials(UUID) FROM anon;
REVOKE ALL ON FUNCTION public.invalidate_social_account_credentials(UUID) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.invalidate_social_account_credentials(UUID) TO service_role;

-- 6. Permissions seeding
INSERT INTO public.permissions (code, category, description) VALUES
  ('social.post.create', 'social', 'Create social media post drafts'),
  ('social.post.edit', 'social', 'Edit social media post content'),
  ('social.post.review', 'social', 'Review social posts awaiting approval'),
  ('social.post.approve', 'social', 'Approve or reject social posts for publishing'),
  ('social.post.schedule', 'social', 'Schedule and cancel scheduled social posts'),
  ('social.post.publish', 'social', 'Immediately publish approved social posts'),
  ('social.post.retry', 'social', 'Retry failed social posts'),
  ('social.account.read', 'social', 'View connected social account metadata'),
  ('social.account.connect', 'social', 'Connect new social media accounts'),
  ('social.account.disconnect', 'social', 'Disconnect social media accounts')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.role_permissions (role, permission_code) VALUES
  ('reporter', 'social.post.create'),
  ('editor', 'social.post.create'),
  ('editor', 'social.post.edit'),
  ('editor', 'social.post.review'),
  ('editor', 'social.account.read'),
  ('chief_editor', 'social.post.create'),
  ('chief_editor', 'social.post.edit'),
  ('chief_editor', 'social.post.review'),
  ('chief_editor', 'social.post.approve'),
  ('chief_editor', 'social.post.schedule'),
  ('chief_editor', 'social.post.publish'),
  ('chief_editor', 'social.post.retry'),
  ('chief_editor', 'social.account.read'),
  ('chief_editor', 'social.account.connect'),
  ('chief_editor', 'social.account.disconnect')
ON CONFLICT (role, permission_code) DO NOTHING;
