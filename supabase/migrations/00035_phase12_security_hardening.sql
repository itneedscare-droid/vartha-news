-- ====================================================================
-- PHASE 12.1: PRODUCTION SECURITY HARDENING MIGRATION
-- Migration: 00035_phase12_security_hardening.sql
--
-- PURPOSE:
-- Enforces explicit, hardened search_path ('public, pg_temp') across all
-- SECURITY DEFINER functions in the database to prevent schema search-path
-- hijacking / privilege escalation vulnerabilities.
--
-- STANDARDS:
-- - PostgreSQL Security Guidance & CIS Benchmark 4.3 (Secure search_path)
-- - Strictly idempotent (ALTER FUNCTION ... SET search_path = public, pg_temp)
-- - Zero modification to function logic, arguments, or return types
-- - Preserves historical migrations unmodified
-- ====================================================================

-- --------------------------------------------------------------------
-- SECTION 1: Early Migration Functions (00002_profiles.sql)
-- --------------------------------------------------------------------

ALTER FUNCTION public.handle_new_user()
  SET search_path = public, pg_temp;

ALTER FUNCTION public.handle_profile_role_change()
  SET search_path = public, pg_temp;

-- --------------------------------------------------------------------
-- SECTION 2: RBAC & Permission Functions (00018_functions.sql)
-- --------------------------------------------------------------------

ALTER FUNCTION public.has_permission(UUID, TEXT)
  SET search_path = public, pg_temp;

ALTER FUNCTION public.has_permission(TEXT)
  SET search_path = public, pg_temp;

ALTER FUNCTION public.get_my_role()
  SET search_path = public, pg_temp;

-- --------------------------------------------------------------------
-- SECTION 3: System Protection & Audit Triggers (00019_audit_triggers.sql)
-- --------------------------------------------------------------------

ALTER FUNCTION public.audit_profile_changes()
  SET search_path = public, pg_temp;

ALTER FUNCTION public.audit_settings_changes()
  SET search_path = public, pg_temp;

ALTER FUNCTION public.audit_permission_changes()
  SET search_path = public, pg_temp;

ALTER FUNCTION public.protect_profile_system_fields()
  SET search_path = public, pg_temp;

ALTER FUNCTION public.enforce_article_workflow()
  SET search_path = public, pg_temp;

-- --------------------------------------------------------------------
-- SECTION 4: Editorial Workflow & Notifications (00024_editorial_functions.sql)
-- --------------------------------------------------------------------

ALTER FUNCTION public.create_internal_notification(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB)
  SET search_path = public, pg_temp;

ALTER FUNCTION public.handle_article_status_notification()
  SET search_path = public, pg_temp;

ALTER FUNCTION public.handle_assignment_notification()
  SET search_path = public, pg_temp;

-- --------------------------------------------------------------------
-- SECTION 5: AI Editorial & Creative Studio (00025 & 00026)
-- --------------------------------------------------------------------

ALTER FUNCTION public.apply_ai_output_to_article(UUID, UUID, JSONB)
  SET search_path = public, pg_temp;

ALTER FUNCTION public.apply_ai_creative_to_article(UUID, UUID, UUID, UUID)
  SET search_path = public, pg_temp;

ALTER FUNCTION public.audit_ai_creative_changes()
  SET search_path = public, pg_temp;

-- --------------------------------------------------------------------
-- SECTION 6: Defense-in-Depth & Upgrade to 'public, pg_temp' (00027 - 00034)
-- Upgrades existing 'SET search_path = public' functions to also include pg_temp
-- --------------------------------------------------------------------

-- Audit & Analytics (00031)
ALTER FUNCTION IF EXISTS public.log_audit_event(TEXT, TEXT, UUID, UUID, JSONB, JSONB, JSONB, TEXT, TEXT, TEXT)
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.audit_article_changes()
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.audit_media_changes()
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.audit_social_post_changes()
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.record_analytics_event(TEXT, TEXT, UUID, TEXT, TEXT, JSONB, TEXT)
  SET search_path = public, pg_temp;

-- YouTube Live (00029)
ALTER FUNCTION IF EXISTS public.audit_youtube_live_changes()
  SET search_path = public, pg_temp;

-- Polls & Citizen Tips (00030)
ALTER FUNCTION IF EXISTS public.validate_poll_vote_integrity()
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.submit_poll_vote(UUID, UUID, TEXT)
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.get_poll_results(UUID, TEXT)
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.submit_citizen_tip(TEXT, TEXT, TEXT, TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, TEXT, TEXT, TEXT, BOOLEAN, BOOLEAN, TEXT)
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.can_upload_tip_attachment(TEXT)
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.can_read_tip_attachment(TEXT)
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.audit_poll_changes()
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.audit_tip_changes()
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.convert_tip_to_draft_article(UUID, UUID)
  SET search_path = public, pg_temp;

-- Article Versions & Corrections (00032)
ALTER FUNCTION IF EXISTS public.handle_article_initial_version()
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.handle_article_version_before()
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.handle_article_version_after()
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.restore_article_version(UUID, INTEGER, TEXT)
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.create_article_correction(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER)
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.update_article_correction(UUID, TEXT, TEXT, TEXT, TEXT, TEXT)
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.publish_article_correction(UUID)
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.retract_article_correction(UUID, TEXT)
  SET search_path = public, pg_temp;

-- Live Stories (00033)
ALTER FUNCTION IF EXISTS public.create_live_story(TEXT, TEXT, TEXT, TEXT, TEXT, UUID, UUID, TEXT, BOOLEAN)
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.update_live_story(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, UUID, UUID, TEXT, BOOLEAN)
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.transition_live_story_status(UUID, TEXT)
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.create_live_story_update(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, BOOLEAN, BOOLEAN, UUID, TEXT)
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.update_live_story_update(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, BOOLEAN, UUID, TEXT)
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.publish_live_story_update(UUID)
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.retract_live_story_update(UUID, TEXT)
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.delete_live_story(UUID)
  SET search_path = public, pg_temp;

-- Duplicate Detection (00034)
ALTER FUNCTION IF EXISTS public.get_duplicate_candidates(UUID, INTEGER)
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.save_duplicate_detection_results(UUID, JSONB, TEXT)
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.review_duplicate_detection_result(UUID, TEXT, TEXT)
  SET search_path = public, pg_temp;

-- Legacy Overloads (in case active in legacy environments)
ALTER FUNCTION IF EXISTS public.handle_article_version()
  SET search_path = public, pg_temp;

ALTER FUNCTION IF EXISTS public.log_audit_event(TEXT, TEXT, UUID, UUID, JSONB, JSONB, JSONB)
  SET search_path = public, pg_temp;

-- ====================================================================
-- END OF MIGRATION 00035_phase12_security_hardening.sql
-- ====================================================================
