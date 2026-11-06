-- ====================================================================
-- PHASE 17.2: STALE SESSION REVOCATION & PASSWORD RESET HARDENING
-- Migration: 00046_stale_session_password_reset_hardening.sql
--
-- PURPOSE:
-- 1. Evaluates fast-path JWT app_metadata.must_reset_password boolean flag.
-- 2. Eliminates unsafe boolean casts on auth.users.raw_app_meta_data by
--    using explicit JSONB key existence and type checking.
-- 3. If JWT claims lack must_reset_password: true (minted before temporary
--    password assignment), queries authoritative auth.users table for auth.uid().
--    - Boolean true restricts access (stale JWT blocked).
--    - Malformed values (JSON null, string, number, array, object) fail closed (true).
--    - Genuinely absent flag or valid boolean false preserves normal access (false).
-- 4. Preserves service_role and anon exemptions, and fails closed for unknown roles.
-- ====================================================================

CREATE OR REPLACE FUNCTION public.is_password_reset_required()
RETURNS BOOLEAN AS $$
DECLARE
  v_role TEXT := (SELECT auth.role());
  v_jwt JSONB;
  v_app_meta JSONB;
  v_jwt_val JSONB;
  v_jwt_type TEXT;
  v_user_id UUID;
  v_db_meta JSONB;
  v_db_val JSONB;
  v_db_type TEXT;
BEGIN
  -- 1. Known service_role (background workers, cron jobs, database migrations) bypasses staff reset check
  IF v_role = 'service_role' THEN
    RETURN false;
  END IF;

  -- 2. Known anonymous callers are not staff accounts and do not hold staff credentials
  IF v_role = 'anon' THEN
    RETURN false;
  END IF;

  -- 3. Authenticated sessions: evaluate verified JWT claims and authoritative user state
  IF v_role = 'authenticated' THEN
    v_jwt := auth.jwt();
    IF v_jwt IS NULL OR jsonb_typeof(v_jwt) <> 'object' THEN
      -- Authenticated role with missing or invalid JWT structure fails closed (restricted access)
      RETURN true;
    END IF;

    -- Extract app_metadata from JWT
    v_app_meta := v_jwt -> 'app_metadata';
    IF v_app_meta IS NULL OR jsonb_typeof(v_app_meta) <> 'object' THEN
      -- Authenticated role with missing or invalid app_metadata fails closed (restricted access)
      RETURN true;
    END IF;

    -- Fast-path: Check if must_reset_password is present in the JWT claims
    IF (v_app_meta ? 'must_reset_password') THEN
      v_jwt_val := v_app_meta -> 'must_reset_password';
      v_jwt_type := jsonb_typeof(v_jwt_val);

      IF v_jwt_type = 'boolean' THEN
        IF (v_jwt_val)::text = 'true' THEN
          RETURN true; -- Valid boolean true in JWT: fast-path restricted
        END IF;
        -- Valid boolean false in JWT: proceed to authoritative DB check to detect stale tokens
      ELSE
        -- Present in JWT but malformed (JSON null, string, number, array, object): fail closed
        RETURN true;
      END IF;
    END IF;

    -- Authoritative Stale-Session Invalidation Check:
    -- If the JWT claims did not already flag must_reset_password = true (e.g., token was
    -- issued prior to temporary password assignment), check the authoritative auth.users record.
    v_user_id := (SELECT auth.uid());
    IF v_user_id IS NOT NULL THEN
      SELECT raw_app_meta_data INTO v_db_meta
      FROM auth.users
      WHERE id = v_user_id;

      IF FOUND AND v_db_meta IS NOT NULL AND jsonb_typeof(v_db_meta) = 'object' THEN
        IF (v_db_meta ? 'must_reset_password') THEN
          v_db_val := v_db_meta -> 'must_reset_password';
          v_db_type := jsonb_typeof(v_db_val);

          IF v_db_type = 'boolean' THEN
            IF (v_db_val)::text = 'true' THEN
              RETURN true; -- Authoritative database requires temporary password reset (stale token blocked!)
            END IF;
            -- Valid boolean false in DB: normal staff access
          ELSE
            -- Present in database raw_app_meta_data but malformed (JSON null, string, number, etc.): fail closed
            RETURN true;
          END IF;
        END IF;
      END IF;
    END IF;

    -- Normal staff behavior: flag absent or valid boolean false across both JWT and authoritative DB
    RETURN false;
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
