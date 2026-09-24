-- ==============================================================================
-- Migration: 00040_phase12_step5_oauth_states_rls_hardening.sql
-- Phase 12.6 Step 5B: OAuth States RLS + Cleanup Hardening
--
-- 1. Enable and Force Row Level Security on public.oauth_states
-- 2. Add explicit default-deny policy for PUBLIC (matching companion social tables)
-- 3. Add SECURITY DEFINER cleanup function for expired states (> 24 hours)
-- 4. Restrict cleanup function execution strictly to service_role
-- ==============================================================================

-- 1. Enable and Force Row Level Security
ALTER TABLE public.oauth_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oauth_states FORCE ROW LEVEL SECURITY;

-- 2. Explicit Default-Deny Policy for PUBLIC (anon + authenticated)
CREATE POLICY "oauth_states_deny"
ON public.oauth_states
FOR ALL
TO PUBLIC
USING (false)
WITH CHECK (false);

-- 3. Cleanup Function for Expired OAuth States
-- Prunes consumed or abandoned states older than 24 hours to prevent table bloat.
-- Fully schema-qualified, hardened search_path, no dynamic SQL.
CREATE OR REPLACE FUNCTION public.cleanup_expired_oauth_states()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  deleted_count integer;
BEGIN
  DELETE FROM public.oauth_states
  WHERE expires_at < (now() - interval '24 hours');

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

-- 4. Restrict Execution Privileges
REVOKE ALL ON FUNCTION public.cleanup_expired_oauth_states() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_oauth_states() TO service_role;
