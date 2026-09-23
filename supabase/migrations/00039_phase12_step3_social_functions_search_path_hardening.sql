-- ====================================================================
-- PHASE 12.6 STEP 3B: SOCIAL SECURITY DEFINER SEARCH_PATH HARDENING
-- Migration: 00039_phase12_step3_social_functions_search_path_hardening.sql
--
-- PURPOSE:
-- Enforces explicit, hardened search_path ('public, pg_temp') across the
-- 15 legacy social SECURITY DEFINER functions from 00027_social_integrations.sql
-- to eliminate potential search-path hijacking risks and complete database
-- hardening across all active SECURITY DEFINER routines.
--
-- STANDARDS:
-- - PostgreSQL Security Guidance & CIS Benchmark 4.3 (Secure search_path)
-- - Strictly idempotent (ALTER FUNCTION ... SET search_path = public, pg_temp)
-- - Zero modification to function logic, arguments, or return types
-- - Zero modification to grants, revokes, ownership, RLS, or table schemas
-- - Preserves historical migrations unmodified
-- ====================================================================

-- 1. create_social_post_draft
ALTER FUNCTION public.create_social_post_draft(
  UUID, TEXT, TEXT, TEXT, JSONB, UUID, UUID, UUID, JSONB, TEXT
)
SET search_path = public, pg_temp;

-- 2. update_social_post_content
ALTER FUNCTION public.update_social_post_content(
  UUID, TEXT, TEXT, TEXT, JSONB, UUID, UUID, JSONB
)
SET search_path = public, pg_temp;

-- 3. submit_social_post_for_review
ALTER FUNCTION public.submit_social_post_for_review(UUID)
SET search_path = public, pg_temp;

-- 4. approve_social_post
ALTER FUNCTION public.approve_social_post(UUID)
SET search_path = public, pg_temp;

-- 5. reject_social_post
ALTER FUNCTION public.reject_social_post(UUID, TEXT)
SET search_path = public, pg_temp;

-- 6. schedule_social_post
ALTER FUNCTION public.schedule_social_post(UUID, TIMESTAMPTZ)
SET search_path = public, pg_temp;

-- 7. cancel_scheduled_social_post
ALTER FUNCTION public.cancel_scheduled_social_post(UUID)
SET search_path = public, pg_temp;

-- 8. retry_social_post
ALTER FUNCTION public.retry_social_post(UUID)
SET search_path = public, pg_temp;

-- 9. claim_due_scheduled_social_posts
ALTER FUNCTION public.claim_due_scheduled_social_posts(INT)
SET search_path = public, pg_temp;

-- 10. claim_social_post_for_immediate_publish
ALTER FUNCTION public.claim_social_post_for_immediate_publish(UUID)
SET search_path = public, pg_temp;

-- 11. mark_social_post_publishing
ALTER FUNCTION public.mark_social_post_publishing(UUID, UUID)
SET search_path = public, pg_temp;

-- 12. mark_social_post_published
ALTER FUNCTION public.mark_social_post_published(
  UUID, UUID, TEXT, TEXT
)
SET search_path = public, pg_temp;

-- 13. mark_social_post_failed
ALTER FUNCTION public.mark_social_post_failed(
  UUID, UUID, TEXT, TEXT
)
SET search_path = public, pg_temp;

-- 14. recover_stale_social_post_claims
ALTER FUNCTION public.recover_stale_social_post_claims(INT)
SET search_path = public, pg_temp;

-- 15. invalidate_social_account_credentials
ALTER FUNCTION public.invalidate_social_account_credentials(UUID)
SET search_path = public, pg_temp;
