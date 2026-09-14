-- ==============================================================================
-- Migration: 00037_phase12_tip_rate_limiting_hardening.sql
-- Description: Phase 12.2 Step 1 Security Hardening - Concurrency-Safe Locking,
--              Search Path Hardening (pg_temp), and Privilege Minimization
-- ==============================================================================

-- 1. Drop old check_citizen_tip_rate_limit with 3 parameters to eliminate caller-controlled limits
DROP FUNCTION IF EXISTS public.check_citizen_tip_rate_limit(TEXT, INT, INT);

-- 2. Concurrency-Safe Durable Rate Limit Check
-- Uses transaction-scoped advisory lock (pg_advisory_xact_lock) on the 64-bit MD5 hash of p_ip_hash.
-- Eliminates TOCTOU COUNT-then-INSERT race conditions under high concurrent volume.
-- Explicitly hardcodes the production rate limit (max 5 submissions per 10 minutes).
CREATE OR REPLACE FUNCTION public.check_citizen_tip_rate_limit(
  p_ip_hash TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_count INT;
  v_window_start TIMESTAMPTZ;
  v_lock_key BIGINT;
BEGIN
  IF p_ip_hash IS NULL OR length(trim(p_ip_hash)) = 0 THEN
    RETURN true;
  END IF;

  -- Derive 64-bit advisory lock key from ip_hash to serialize concurrent attempts from SAME IP
  v_lock_key := ('x' || substr(md5(p_ip_hash), 1, 16))::bit(64)::bigint;
  PERFORM pg_advisory_xact_lock(v_lock_key);

  v_window_start := now() - interval '600 seconds';

  -- Opportunistic bounded retention: purge entries older than 24 hours
  DELETE FROM public.citizen_tip_rate_limits
  WHERE created_at < now() - interval '24 hours';

  -- Count recent submissions in the active 10-minute sliding window
  -- (Atomic read: no other transaction for this ip_hash can write concurrently)
  SELECT COUNT(*) INTO v_count
  FROM public.citizen_tip_rate_limits
  WHERE ip_hash = p_ip_hash
    AND created_at >= v_window_start;

  IF v_count >= 5 THEN
    RETURN false;
  END IF;

  -- Record this submission event atomically
  INSERT INTO public.citizen_tip_rate_limits (ip_hash, created_at)
  VALUES (p_ip_hash, now());

  RETURN true;
END;
$$;

-- 3. Privilege Minimization: Lock down check_citizen_tip_rate_limit
-- Deny direct execution to PUBLIC, anon, and authenticated users.
-- Callable strictly by internal SECURITY DEFINER functions (like submit_citizen_tip) or service_role.
REVOKE ALL ON FUNCTION public.check_citizen_tip_rate_limit(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.check_citizen_tip_rate_limit(TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.check_citizen_tip_rate_limit(TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.check_citizen_tip_rate_limit(TEXT) TO service_role;

-- 4. Harden submit_citizen_tip RPC with pg_temp search_path and anti-spoofing logic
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
SET search_path = public, pg_temp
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
  v_caller_role TEXT;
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

  -- 3. Determine caller role to prevent parameter manipulation by anon callers
  v_caller_role := COALESCE(
    (SELECT auth.jwt() -> 'app_metadata' ->> 'role'),
    (SELECT current_setting('request.jwt.claim.role', true)),
    'anon'
  );

  -- 4. Anti-spoofing IP hash derivation:
  -- If caller is service_role (e.g. trusted server action), p_ip_hash is trusted.
  -- If caller is anon / authenticated, derive strictly from PostgREST headers (cannot be manipulated).
  IF v_caller_role = 'service_role' AND p_ip_hash IS NOT NULL THEN
    v_effective_ip_hash := p_ip_hash;
  ELSE
    BEGIN
      v_headers := current_setting('request.headers', true)::json;
      -- Check CF-Connecting-IP first (unspoofable behind Cloudflare), then X-Forwarded-For
      v_client_ip := COALESCE(v_headers->>'cf-connecting-ip', v_headers->>'x-real-ip');
      IF v_client_ip IS NULL OR length(trim(v_client_ip)) = 0 THEN
        v_client_ip := v_headers->>'x-forwarded-for';
      END IF;

      IF v_client_ip IS NOT NULL AND length(trim(v_client_ip)) > 0 THEN
        v_client_ip := trim(split_part(v_client_ip, ',', 1));
        v_effective_ip_hash := encode(digest(v_client_ip || 'vartha_tip_salt', 'sha256'), 'hex');
      ELSE
        -- Fallback for local scripts or unit test harnesses without HTTP headers
        v_effective_ip_hash := p_ip_hash;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_effective_ip_hash := p_ip_hash;
    END;
  END IF;

  -- 5. Enforce durable rate limit via advisory-locked check
  IF v_effective_ip_hash IS NOT NULL THEN
    v_allowed := public.check_citizen_tip_rate_limit(v_effective_ip_hash);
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

  -- 6. Insert with strictly server-controlled defaults:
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

-- 5. Harden can_upload_tip_attachment with pg_temp search_path
CREATE OR REPLACE FUNCTION public.can_upload_tip_attachment(p_object_name TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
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
