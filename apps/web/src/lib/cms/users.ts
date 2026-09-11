'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireStaffUser } from './auth';
import { ROLES, type Role, type Profile } from '@vartha/shared';

export interface InviteStaffInput {
  email: string;
  fullName: string;
  role: Role;
  displayNameKn?: string;
  phone?: string;
}

/**
 * Lists all staff members in the newsroom (Level 3 only).
 */
export async function listStaffUsersAction() {
  const staff = await requireStaffUser();
  if (staff.role !== ROLES.CHIEF_EDITOR) {
    throw new Error('Unauthorized: Only the Chief Editor can view user management');
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Failed to list users: ${error.message}`);
  }

  return (data || []) as unknown as Profile[];
}

/**
 * Invites a new staff member into the newsroom (Level 3 only).
 * In accordance with Phase 1 invite-only policy, public self-registration is disabled.
 */
export async function inviteStaffUserAction(input: InviteStaffInput) {
  const staff = await requireStaffUser();
  if (staff.role !== ROLES.CHIEF_EDITOR) {
    throw new Error('Unauthorized: Only the Chief Editor can invite new staff accounts');
  }

  if (!input.email || !input.email.includes('@')) {
    throw new Error('Valid staff email address is required');
  }

  if (!input.fullName || !input.fullName.trim()) {
    throw new Error('Full name is required');
  }

  if (!Object.values(ROLES).includes(input.role)) {
    throw new Error('Invalid editorial role specified');
  }

  const admin = createAdminClient();

  // Provision user in Supabase Auth with editorial role in metadata
  const { data: userData, error: authError } = await admin.auth.admin.createUser({
    email: input.email.trim(),
    email_confirm: true,
    user_metadata: {
      full_name: input.fullName.trim(),
      role: input.role,
      display_name_kn: input.displayNameKn?.trim() || input.fullName.trim(),
    },
    app_metadata: {
      role: input.role,
    },
  });

  if (authError || !userData.user) {
    throw new Error(`Failed to create staff user: ${authError?.message || 'Unknown error'}`);
  }

  // Update profile with phone if provided
  if (input.phone) {
    await admin
      .from('profiles')
      .update({ phone: input.phone.trim() })
      .eq('id', userData.user.id);
  }

  // Audit event
  await admin.from('audit_log').insert({
    event_type: 'USER_CREATED',
    entity_type: 'profile',
    entity_id: userData.user.id,
    actor_id: staff.user.id,
    new_data: { email: input.email, role: input.role, full_name: input.fullName },
  });

  return { success: true, userId: userData.user.id };
}

/**
 * Updates a staff member's role (Level 3 only).
 * Strictly forbids role self-elevation or self-demotion.
 */
export async function updateUserRoleAction(targetUserId: string, newRole: Role) {
  const staff = await requireStaffUser();
  if (staff.role !== ROLES.CHIEF_EDITOR) {
    throw new Error('Unauthorized: Only the Chief Editor can change user roles');
  }

  if (targetUserId === staff.user.id) {
    throw new Error('Security protection: You cannot change your own editorial role');
  }

  if (!Object.values(ROLES).includes(newRole)) {
    throw new Error('Invalid editorial role');
  }

  const admin = createAdminClient();

  // Fetch current role for audit log
  const { data: currentProfile } = await admin
    .from('profiles')
    .select('role, email')
    .eq('id', targetUserId)
    .single();

  const oldRole = currentProfile?.role;

  // Update profile role
  const { error: profileError } = await admin
    .from('profiles')
    .update({ role: newRole })
    .eq('id', targetUserId);

  if (profileError) {
    throw new Error(`Failed to update role in profile: ${profileError.message}`);
  }

  // Update auth app_metadata
  await admin.auth.admin.updateUserById(targetUserId, {
    app_metadata: { role: newRole },
  });

  // Audit role change
  await admin.from('audit_log').insert({
    event_type: 'ROLE_CHANGED',
    entity_type: 'profile',
    entity_id: targetUserId,
    actor_id: staff.user.id,
    old_data: { role: oldRole },
    new_data: { role: newRole },
  });

  return { success: true };
}

/**
 * Toggles a staff member's active status (Level 3 only).
 * Strictly prevents self-deactivation.
 */
export async function toggleUserActiveAction(targetUserId: string, isActive: boolean) {
  const staff = await requireStaffUser();
  if (staff.role !== ROLES.CHIEF_EDITOR) {
    throw new Error('Unauthorized: Only the Chief Editor can activate or deactivate accounts');
  }

  if (targetUserId === staff.user.id && !isActive) {
    throw new Error('Security protection: You cannot deactivate your own account');
  }

  const admin = createAdminClient();

  const { error } = await admin
    .from('profiles')
    .update({ is_active: isActive })
    .eq('id', targetUserId);

  if (error) {
    throw new Error(`Failed to update user status: ${error.message}`);
  }

  // Audit event
  await admin.from('audit_log').insert({
    event_type: isActive ? 'USER_ENABLED' : 'USER_DISABLED',
    entity_type: 'profile',
    entity_id: targetUserId,
    actor_id: staff.user.id,
    new_data: { is_active: isActive },
  });

  return { success: true };
}
