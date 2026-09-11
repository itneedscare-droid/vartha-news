CREATE OR REPLACE FUNCTION audit_profile_changes() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.log_audit_event('USER_CREATED', 'profiles', NEW.id, COALESCE((SELECT auth.uid()), NEW.id), NULL, row_to_json(NEW)::jsonb);
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.role IS DISTINCT FROM NEW.role THEN
      PERFORM public.log_audit_event('ROLE_CHANGED', 'profiles', NEW.id, COALESCE((SELECT auth.uid()), NEW.id), jsonb_build_object('role', OLD.role), jsonb_build_object('role', NEW.role));
    END IF;
    IF OLD.is_active = true AND NEW.is_active = false THEN
      PERFORM public.log_audit_event('USER_DISABLED', 'profiles', NEW.id, COALESCE((SELECT auth.uid()), NEW.id));
    ELSIF OLD.is_active = false AND NEW.is_active = true THEN
      PERFORM public.log_audit_event('USER_ENABLED', 'profiles', NEW.id, COALESCE((SELECT auth.uid()), NEW.id));
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM public.log_audit_event('USER_DELETED', 'profiles', OLD.id, COALESCE((SELECT auth.uid()), OLD.id), row_to_json(OLD)::jsonb, NULL);
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trigger_audit_profile_changes AFTER INSERT OR UPDATE OR DELETE ON profiles FOR EACH ROW EXECUTE FUNCTION audit_profile_changes();

CREATE OR REPLACE FUNCTION audit_article_changes() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.log_audit_event('ARTICLE_CREATED', 'articles', NEW.id, (SELECT auth.uid()), NULL, row_to_json(NEW)::jsonb);
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.status IS DISTINCT FROM NEW.status THEN
      PERFORM public.log_audit_event(
        CASE NEW.status
          WHEN 'submitted' THEN 'ARTICLE_SUBMITTED'
          WHEN 'approved' THEN 'ARTICLE_APPROVED'
          WHEN 'changes_requested' THEN 'ARTICLE_CHANGES_REQUESTED'
          WHEN 'published' THEN 'ARTICLE_PUBLISHED'
          WHEN 'unpublished' THEN 'ARTICLE_UNPUBLISHED'
          WHEN 'deleted' THEN 'ARTICLE_DELETED'
          WHEN 'retracted' THEN 'ARTICLE_RETRACTED'
          ELSE 'ARTICLE_STATUS_CHANGED'
        END,
        'articles', NEW.id, (SELECT auth.uid()), jsonb_build_object('status', OLD.status), jsonb_build_object('status', NEW.status)
      );
    ELSIF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
      PERFORM public.log_audit_event('ARTICLE_DELETED', 'articles', NEW.id, (SELECT auth.uid()));
    ELSIF OLD.title IS DISTINCT FROM NEW.title OR OLD.content IS DISTINCT FROM NEW.content THEN
      PERFORM public.log_audit_event('ARTICLE_EDITED', 'articles', NEW.id, (SELECT auth.uid()));
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM public.log_audit_event('ARTICLE_PERMANENTLY_DELETED', 'articles', OLD.id, (SELECT auth.uid()));
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trigger_audit_article_changes AFTER INSERT OR UPDATE OR DELETE ON articles FOR EACH ROW EXECUTE FUNCTION audit_article_changes();

CREATE OR REPLACE FUNCTION audit_settings_changes() RETURNS TRIGGER AS $$
BEGIN
  PERFORM public.log_audit_event('SETTINGS_CHANGED', 'site_settings', NULL, (SELECT auth.uid()), row_to_json(OLD)::jsonb, row_to_json(NEW)::jsonb);
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trigger_audit_settings_changes AFTER INSERT OR UPDATE ON site_settings FOR EACH ROW EXECUTE FUNCTION audit_settings_changes();

CREATE OR REPLACE FUNCTION audit_permission_changes() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.log_audit_event('PERMISSION_GRANTED', 'user_permissions', NEW.id, (SELECT auth.uid()), NULL, row_to_json(NEW)::jsonb);
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM public.log_audit_event('PERMISSION_REVOKED', 'user_permissions', OLD.id, (SELECT auth.uid()), row_to_json(OLD)::jsonb, NULL);
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trigger_audit_permission_changes AFTER INSERT OR DELETE ON user_permissions FOR EACH ROW EXECUTE FUNCTION audit_permission_changes();

-- ====================================================================
-- SECURITY HARDENING: Profile Field Protection Trigger
-- Prevents users from elevating their own role or altering is_active
-- ====================================================================
CREATE OR REPLACE FUNCTION public.protect_profile_system_fields()
RETURNS TRIGGER AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_caller_role TEXT := (SELECT auth.role());
BEGIN
  -- Allow service_role or automated server jobs
  IF v_caller_role = 'service_role' OR v_caller_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Prevent altering user role unless caller has user.change_role or user.manage
  IF OLD.role IS DISTINCT FROM NEW.role THEN
    IF NOT public.has_permission(v_caller_id, 'user.change_role') AND
       NOT public.has_permission(v_caller_id, 'user.manage') THEN
      RAISE EXCEPTION 'Privilege escalation rejected: Only Chief Editors can change user roles.';
    END IF;
  END IF;

  -- Prevent altering is_active unless caller has user.disable or user.manage
  IF OLD.is_active IS DISTINCT FROM NEW.is_active THEN
    IF NOT public.has_permission(v_caller_id, 'user.disable') AND
       NOT public.has_permission(v_caller_id, 'user.manage') THEN
      RAISE EXCEPTION 'Unauthorized: Only Chief Editors can activate or disable accounts.';
    END IF;
  END IF;

  -- Disallow modifying id
  IF OLD.id IS DISTINCT FROM NEW.id THEN
    RAISE EXCEPTION 'Cannot modify user ID.';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trigger_protect_profile_fields
  BEFORE UPDATE ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_system_fields();

-- ====================================================================
-- SECURITY HARDENING: Article Workflow Transition Enforcement Trigger
-- Enforces permissions on status changes, preventing L1/L2 publication bypass
-- ====================================================================
CREATE OR REPLACE FUNCTION public.enforce_article_workflow()
RETURNS TRIGGER AS $$
DECLARE
  v_caller_id UUID := (SELECT auth.uid());
  v_caller_role TEXT := (SELECT auth.role());
BEGIN
  -- Allow service_role or server jobs without user context
  IF v_caller_role = 'service_role' OR v_caller_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- 1. Prevent altering author_id unless caller has user.manage
  IF OLD.author_id IS DISTINCT FROM NEW.author_id THEN
    IF NOT public.has_permission(v_caller_id, 'user.manage') THEN
      RAISE EXCEPTION 'Unauthorized: Article author cannot be modified.';
    END IF;
  END IF;

  -- 2. Status Transitions
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    -- Approving requires article.approve (Chief Editor)
    IF NEW.status = 'approved' THEN
      IF NOT public.has_permission(v_caller_id, 'article.approve') THEN
        RAISE EXCEPTION 'Privilege escalation rejected: Only Chief Editors can approve articles (article.approve required).';
      END IF;
      NEW.editor_id = v_caller_id;
    END IF;

    -- Publishing or Scheduling requires article.publish (Chief Editor)
    IF NEW.status IN ('published', 'scheduled') THEN
      IF NOT public.has_permission(v_caller_id, 'article.publish') THEN
        RAISE EXCEPTION 'Privilege escalation rejected: Only authorized editors can publish or schedule articles (article.publish required).';
      END IF;
      IF NEW.status = 'published' AND NEW.published_at IS NULL THEN
        NEW.published_at = now();
      END IF;
    END IF;

    -- Unpublishing or Retracting requires article.unpublish
    IF NEW.status IN ('unpublished', 'retracted') THEN
      IF NOT public.has_permission(v_caller_id, 'article.unpublish') THEN
        RAISE EXCEPTION 'Privilege escalation rejected: article.unpublish required.';
      END IF;
    END IF;

    -- Requesting Changes requires article.request_changes (Editor/Chief Editor)
    IF NEW.status = 'changes_requested' THEN
      IF NOT public.has_permission(v_caller_id, 'article.request_changes') THEN
        RAISE EXCEPTION 'Unauthorized: article.request_changes required.';
      END IF;
      NEW.editor_id = v_caller_id;
    END IF;

    -- Submitting requires article.submit
    IF NEW.status = 'submitted' THEN
      IF NOT public.has_permission(v_caller_id, 'article.submit') THEN
        RAISE EXCEPTION 'Unauthorized: article.submit required.';
      END IF;
    END IF;

    -- Deleting requires article.delete (Chief Editor)
    IF NEW.status = 'deleted' THEN
      IF NOT public.has_permission(v_caller_id, 'article.delete') THEN
        RAISE EXCEPTION 'Privilege escalation rejected: Only Chief Editors can delete articles (article.delete required).';
      END IF;
      IF NEW.deleted_at IS NULL THEN
        NEW.deleted_at = now();
      END IF;
    END IF;

    -- Restoring from deleted or archived requires article.restore
    IF OLD.status IN ('deleted', 'archived') AND NEW.status = 'draft' THEN
      IF NOT public.has_permission(v_caller_id, 'article.restore') THEN
        RAISE EXCEPTION 'Privilege escalation rejected: article.restore required.';
      END IF;
      NEW.deleted_at = NULL;
    END IF;
  END IF;

  -- 3. Soft-delete check (if deleted_at changed without status change)
  IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
    IF NOT public.has_permission(v_caller_id, 'article.delete') THEN
      RAISE EXCEPTION 'Privilege escalation rejected: article.delete required to soft-delete.';
    END IF;
    NEW.status = 'deleted';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trigger_enforce_article_workflow
  BEFORE UPDATE ON articles
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_article_workflow();

-- ====================================================================
-- AUDITING: Media Deletion Trigger
-- ====================================================================
CREATE OR REPLACE FUNCTION public.audit_media_changes() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.log_audit_event('MEDIA_DELETED', 'media', OLD.id, (SELECT auth.uid()), row_to_json(OLD)::jsonb, NULL);
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trigger_audit_media_changes
  AFTER DELETE ON media
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_media_changes();

