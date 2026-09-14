-- ==============================================================================
-- Migration: 00036_phase12_tip_rate_limiting.sql
-- Description: Phase 12.2 Step 1 - Durable citizen tip rate limiting & abuse prevention
-- ==============================================================================

-- 1. Durable Rate Limits Table
-- Bounded, privacy-preserving rate limit tracking.
-- Never stores raw IP addresses (only cryptographic SHA-256 hashes).
CREATE TABLE IF NOT EXISTS public.citizen_tip_rate_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for efficient sliding-window rate checks
CREATE INDEX IF NOT EXISTS idx_citizen_tip_rate_limits_ip_created 
  ON public.citizen_tip_rate_limits (ip_hash, created_at DESC);

-- Enable & Force RLS: strictly deny any direct client access (anon + authenticated)
ALTER TABLE public.citizen_tip_rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.citizen_tip_rate_limits FORCE ROW LEVEL SECURITY;

-- Explicitly ensure no public/anon access to rate limit records
DROP POLICY IF EXISTS "citizen_tip_rate_limits_deny_all" ON public.citizen_tip_rate_limits;
-- No permissive policies exist, so all direct SELECT/INSERT/UPDATE/DELETE are blocked by default.

-- 2. Durable Sliding-Window Rate Limit Check Function
-- Evaluates submission count within a sliding window (default: max 5 requests per 10 minutes)
-- Purges expired records older than 24 hours (bounded retention).
CREATE OR REPLACE FUNCTION public.check_citizen_tip_rate_limit(
  p_ip_hash TEXT,
  p_max_submissions INT DEFAULT 5,
  p_window_seconds INT DEFAULT 600
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INT;
  v_window_start TIMESTAMPTZ;
BEGIN
  IF p_ip_hash IS NULL OR length(trim(p_ip_hash)) = 0 THEN
    RETURN true;
  END IF;

  v_window_start := now() - (p_window_seconds || ' seconds')::interval;

  -- Opportunistic retention cleanup: purge entries older than 24 hours
  DELETE FROM public.citizen_tip_rate_limits
  WHERE created_at < now() - interval '24 hours';

  -- Count recent submissions in the active sliding window
  SELECT COUNT(*) INTO v_count
  FROM public.citizen_tip_rate_limits
  WHERE ip_hash = p_ip_hash
    AND created_at >= v_window_start;

  IF v_count >= p_max_submissions THEN
    RETURN false;
  END IF;

  -- Record this submission event atomically
  INSERT INTO public.citizen_tip_rate_limits (ip_hash, created_at)
  VALUES (p_ip_hash, now());

  RETURN true;
END;
$$;

-- 3. Hardened Public Tip Submission RPC with IP Hashing & Rate Limiting
-- Drop legacy 13-parameter overload to ensure clean signature resolution
DROP FUNCTION IF EXISTS public.submit_citizen_tip(
  TEXT, TEXT, TEXT, TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, TEXT, TEXT, TEXT, BOOLEAN, BOOLEAN, TEXT
);

CREATE OR REPLACE FUNCTION public.submit_citizen_tip(
  p_headline_kn TEXT DEFAULT NULL,
  p_headline_en TEXT DEFAULT NULL,
  p_description_kn TEXT DEFAULT NULL,
  p_description_en TEXT DEFAULT NULL,
  p_location_text TEXT DEFAULT NULL,
  p_location_lat DOUBLE PRECISION DEFAULT NULL,
  p_location_lng DOUBLE PRECISION DEFAULT NULL,
  p_submitter_name TEXT DEFAULT NULL,
  p_submitter_phone TEXT DEFAULT NULL,
  p_submitter_email TEXT DEFAULT NULL,
  p_is_anonymous BOOLEAN DEFAULT false,
  p_consent_given BOOLEAN DEFAULT false,
  p_source TEXT DEFAULT 'web',
  p_ip_hash TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID := gen_random_uuid();
  v_ref TEXT;
  v_desc TEXT;
  v_title TEXT;
  v_effective_ip_hash TEXT;
  v_allowed BOOLEAN;
  v_headers JSON;
  v_client_ip TEXT;
BEGIN
  -- 1. Mandatory consent check
  IF p_consent_given IS NOT TRUE THEN
    RAISE EXCEPTION 'Consent to submission terms is required';
  END IF;

  -- 2. Validate minimum description content
  v_desc := COALESCE(p_description_kn, p_description_en);
  IF v_desc IS NULL OR length(trim(v_desc)) < 5 THEN
    RAISE EXCEPTION 'A description of at least 5 characters is required';
  END IF;

  -- 3. Determine effective IP hash (from parameter or PostgREST request headers)
  v_effective_ip_hash := p_ip_hash;
  IF v_effective_ip_hash IS NULL THEN
    BEGIN
      v_headers := current_setting('request.headers', true)::json;
      v_client_ip := v_headers->>'x-forwarded-for';
      IF v_client_ip IS NOT NULL AND length(trim(v_client_ip)) > 0 THEN
        v_client_ip := trim(split_part(v_client_ip, ',', 1));
        v_effective_ip_hash := encode(digest(v_client_ip || 'vartha_tip_salt', 'sha256'), 'hex');
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_effective_ip_hash := NULL;
    END;
  END IF;

  -- 4. Enforce durable rate limit if an IP hash is present
  IF v_effective_ip_hash IS NOT NULL THEN
    v_allowed := public.check_citizen_tip_rate_limit(v_effective_ip_hash, 5, 600);
    IF NOT v_allowed THEN
      RETURN jsonb_build_object(
        'success', false,
        'error', 'RATE_LIMITED',
        'message', 'Rate limit exceeded. Please wait before submitting another tip.'
      );
    END IF;
  END IF;

  v_title := COALESCE(p_headline_kn, p_headline_en, 'Citizen Tip');
  v_ref := public.generate_tip_reference_code();

  -- 5. Insert with strictly server-controlled defaults:
  -- Staff moderation fields are strictly forced to NULL.
  -- Status is strictly initialized to 'submitted'.
  INSERT INTO public.tips (
    id,
    reference_code,
    status,
    title,
    headline_kn,
    headline_en,
    description,
    description_kn,
    description_en,
    location_name,
    location_text,
    location_lat,
    location_lng,
    submitter_name,
    submitter_phone,
    submitter_email,
    is_anonymous,
    consent_given,
    consent_at,
    source,
    submitted_at,
    assigned_to,
    converted_article_id,
    reviewed_at,
    reviewed_by,
    created_at,
    updated_at,
    deleted_at,
    ip_hash
  )
  VALUES (
    v_id,
    v_ref,
    'submitted',
    v_title,
    p_headline_kn,
    p_headline_en,
    v_desc,
    p_description_kn,
    p_description_en,
    p_location_text,
    p_location_text,
    p_location_lat,
    p_location_lng,
    CASE WHEN p_is_anonymous IS TRUE THEN NULL ELSE p_submitter_name END,
    CASE WHEN p_is_anonymous IS TRUE THEN NULL ELSE p_submitter_phone END,
    CASE WHEN p_is_anonymous IS TRUE THEN NULL ELSE p_submitter_email END,
    COALESCE(p_is_anonymous, false),
    true,
    now(),
    COALESCE(p_source, 'web'),
    now(),
    NULL,
    NULL,
    NULL,
    NULL,
    now(),
    now(),
    NULL,
    v_effective_ip_hash
  );

  RETURN jsonb_build_object(
    'success', true,
    'id', v_id,
    'reference_code', v_ref
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_citizen_tip(
  TEXT, TEXT, TEXT, TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, TEXT, TEXT, TEXT, BOOLEAN, BOOLEAN, TEXT, TEXT
) TO anon, authenticated;

-- 4. Storage Attachment Abuse Guard
-- Strengthen can_upload_tip_attachment to restrict attachments per tip to a maximum of 5.
CREATE OR REPLACE FUNCTION public.can_upload_tip_attachment(p_object_name TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
  v_tip_id_str TEXT;
  v_current_count INT;
BEGIN
  IF p_object_name IS NULL THEN
    RETURN false;
  END IF;

  v_tip_id_str := (storage.foldername(p_object_name))[1];
  IF v_tip_id_str IS NULL OR length(v_tip_id_str) < 32 THEN
    RETURN false;
  END IF;

  -- Ensure target tip exists, is in valid status, and submitted within 2 hours
  IF NOT EXISTS (
    SELECT 1 FROM public.tips
    WHERE tips.id::text = v_tip_id_str
      AND tips.status IN ('received', 'submitted')
      AND tips.submitted_at >= now() - interval '2 hours'
      AND tips.deleted_at IS NULL
  ) THEN
    RETURN false;
  END IF;

  -- Cap at 5 attachments per citizen tip
  SELECT count(*) INTO v_current_count
  FROM storage.objects
  WHERE bucket_id = 'tip-attachments'
    AND (storage.foldername(name))[1] = v_tip_id_str;

  IF v_current_count >= 5 THEN
    RETURN false;
  END IF;

  RETURN true;
END;
$$;
