-- ====================================================================
-- PHASE 12.4 STEP 3: SECURITY DEFINER SEARCH_PATH STANDARDIZATION
-- Migration: 00038_phase12_step3_security_search_path_hardening.sql
--
-- PURPOSE:
-- Enforces explicit, hardened search_path ('public, pg_temp') across the
-- remaining legacy SECURITY DEFINER functions from Phase 8 and Phase 10
-- to eliminate potential search-path hijacking risks.
--
-- TARGET FUNCTIONS:
-- 1. public.audit_advertisement_changes() (00028)
-- 2. public.generate_tip_reference_code() (00030)
-- 3. public.handle_tip_before_insert() (00030)
-- ====================================================================

ALTER FUNCTION public.audit_advertisement_changes()
  SET search_path = public, pg_temp;

ALTER FUNCTION public.generate_tip_reference_code()
  SET search_path = public, pg_temp;

ALTER FUNCTION public.handle_tip_before_insert()
  SET search_path = public, pg_temp;
