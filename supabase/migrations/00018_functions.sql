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
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

-- Single-argument convenience overload evaluating current authenticated user
CREATE OR REPLACE FUNCTION public.has_permission(
  p_permission TEXT
) RETURNS BOOLEAN AS $$
BEGIN
  RETURN public.has_permission((SELECT auth.uid()), p_permission);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT AS $$
BEGIN
  RETURN COALESCE(
    (SELECT auth.jwt() -> 'app_metadata' ->> 'role'),
    'anon'
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.log_audit_event(
  p_event_type TEXT,
  p_entity_type TEXT,
  p_entity_id UUID,
  p_actor_id UUID,
  p_old_data JSONB DEFAULT NULL,
  p_new_data JSONB DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb
) RETURNS UUID AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO public.audit_log (event_type, entity_type, entity_id, actor_id, old_data, new_data, metadata)
  VALUES (p_event_type, p_entity_type, p_entity_id, p_actor_id, p_old_data, p_new_data, p_metadata)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Revoke direct RPC execution of log_audit_event from clients to prevent audit record forgery
REVOKE EXECUTE ON FUNCTION public.log_audit_event FROM PUBLIC, anon, authenticated;
