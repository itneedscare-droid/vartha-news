'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireStaffUser, getCurrentStaffUser } from './auth';
import { ROLES, type Role, type Profile, type ProfileUpdate } from '@vartha/shared';

export interface InviteStaffInput {
  email: string;
  fullName: string;
  role: Role;
  username?: string;
  displayNameKn?: string;
  displayNameEn?: string;
  phone?: string;
}

export interface CreateStaffDirectInput {
  email: string;
  fullName: string;
  role: Role;
  tempPassword: string;
  username?: string;
  displayNameKn?: string;
  displayNameEn?: string;
  phone?: string;
}

export interface UpdateStaffProfileInput {
  fullName?: string;
  username?: string;
  displayNameKn?: string;
  displayNameEn?: string;
  phone?: string;
  bioKn?: string;
  bioEn?: string;
  preferredLocale?: 'kn' | 'en';
}

function validateUsername(username?: string): string | null {
  if (!username || !username.trim()) return null;
  const clean = username.trim().toLowerCase();
  const validRegex = /^[a-z0-9_.-]{3,30}$/;
  if (!validRegex.test(clean)) {
    throw new Error(
      'Username must be between 3 and 30 characters and contain only letters, numbers, underscores, hyphens, and periods.'
    );
  }
  return clean;
}

/**
 * Lists all staff members in the newsroom (Level 3 Chief Editor only).
 */
export async function listStaffUsersAction(): Promise<Profile[]> {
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
 * Invites a new staff member via email or generates an invite link (Level 3 Chief Editor only).
 */
export async function inviteStaffUserAction(input: InviteStaffInput) {
  const staff = await requireStaffUser();
  if (staff.role !== ROLES.CHIEF_EDITOR) {
    throw new Error('Unauthorized: Only the Chief Editor can invite new staff accounts');
  }

  const email = input.email?.trim().toLowerCase();
  if (!email || !email.includes('@')) {
    throw new Error('Valid staff email address is required');
  }

  const fullName = input.fullName?.trim();
  if (!fullName) {
    throw new Error('Full name is required');
  }

  if (!Object.values(ROLES).includes(input.role)) {
    throw new Error('Invalid editorial role specified');
  }

  const cleanUsername = validateUsername(input.username);

  const admin = createAdminClient();

  // Check username uniqueness if provided
  if (cleanUsername) {
    const { data: existingUser } = await admin
      .from('profiles')
      .select('id')
      .ilike('username', cleanUsername)
      .limit(1);

    if (existingUser && existingUser.length > 0) {
      throw new Error(`Username "${cleanUsername}" is already taken.`);
    }
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const redirectTo = `${siteUrl}/auth/callback?next=/admin/dashboard`;

  let createdUserId: string | null = null;
  let inviteLink: string | null = null;

  // 1. Generate invitation link via Supabase Auth Admin
  try {
    const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
      type: 'invite',
      email,
      options: {
        redirectTo,
        data: {
          full_name: fullName,
          role: input.role,
          username: cleanUsername,
          display_name_kn: input.displayNameKn?.trim() || fullName,
          display_name_en: input.displayNameEn?.trim() || fullName,
        },
      },
    });

    if (!linkError && linkData?.user) {
      createdUserId = linkData.user.id;
      inviteLink = linkData.properties?.action_link || null;
    }
  } catch {
    // Fall back to inviteUserByEmail below
  }

  // 2. If generateLink didn't return user, use inviteUserByEmail
  if (!createdUserId) {
    const { data: inviteData, error: inviteError } = await admin.auth.admin.inviteUserByEmail(
      email,
      {
        data: {
          full_name: fullName,
          role: input.role,
          username: cleanUsername,
          display_name_kn: input.displayNameKn?.trim() || fullName,
          display_name_en: input.displayNameEn?.trim() || fullName,
        },
        redirectTo,
      }
    );

    if (inviteError || !inviteData.user) {
      throw new Error(`Failed to invite staff user: ${inviteError?.message || 'Unknown error'}`);
    }

    createdUserId = inviteData.user.id;
  }

  // 3. Ensure profile and metadata reflect the chosen role & username
  await admin
    .from('profiles')
    .update({
      role: input.role,
      username: cleanUsername,
      display_name_kn: input.displayNameKn?.trim() || fullName,
      display_name_en: input.displayNameEn?.trim() || fullName,
      phone: input.phone?.trim() || null,
    })
    .eq('id', createdUserId);

  await admin.auth.admin.updateUserById(createdUserId, {
    app_metadata: { role: input.role },
  });

  // 4. Audit event
  await admin.from('audit_log').insert({
    event_type: 'USER_CREATED',
    entity_type: 'profile',
    entity_id: createdUserId,
    actor_id: staff.user.id,
    new_data: {
      email,
      role: input.role,
      full_name: fullName,
      username: cleanUsername,
      invitation_type: 'email_invite',
    },
  });

  return {
    success: true,
    userId: createdUserId,
    inviteLink,
  };
}

/**
 * Direct provisioning of a staff user with a temporary password (Level 3 Chief Editor only).
 * Used when direct credential hand-off is preferred.
 */
export async function createStaffUserDirectAction(input: CreateStaffDirectInput) {
  const staff = await requireStaffUser();
  if (staff.role !== ROLES.CHIEF_EDITOR) {
    throw new Error('Unauthorized: Only the Chief Editor can provision staff accounts');
  }

  const email = input.email?.trim().toLowerCase();
  if (!email || !email.includes('@')) {
    throw new Error('Valid staff email address is required');
  }

  const fullName = input.fullName?.trim();
  if (!fullName) {
    throw new Error('Full name is required');
  }

  if (!input.tempPassword || input.tempPassword.length < 8) {
    throw new Error('Temporary password must be at least 8 characters long');
  }

  if (!Object.values(ROLES).includes(input.role)) {
    throw new Error('Invalid editorial role specified');
  }

  const cleanUsername = validateUsername(input.username);

  const admin = createAdminClient();

  // Check username uniqueness if provided
  if (cleanUsername) {
    const { data: existingUser } = await admin
      .from('profiles')
      .select('id')
      .ilike('username', cleanUsername)
      .limit(1);

    if (existingUser && existingUser.length > 0) {
      throw new Error(`Username "${cleanUsername}" is already taken.`);
    }
  }

  // Provision user directly in Supabase Auth
  const { data: userData, error: authError } = await admin.auth.admin.createUser({
    email,
    password: input.tempPassword,
    email_confirm: true,
    user_metadata: {
      full_name: fullName,
      role: input.role,
      username: cleanUsername,
      display_name_kn: input.displayNameKn?.trim() || fullName,
      display_name_en: input.displayNameEn?.trim() || fullName,
      must_reset_password: true,
    },
    app_metadata: {
      role: input.role,
    },
  });

  if (authError || !userData.user) {
    throw new Error(`Failed to create staff user: ${authError?.message || 'Unknown error'}`);
  }

  const userId = userData.user.id;

  // Update profile
  await admin
    .from('profiles')
    .update({
      role: input.role,
      username: cleanUsername,
      display_name_kn: input.displayNameKn?.trim() || fullName,
      display_name_en: input.displayNameEn?.trim() || fullName,
      phone: input.phone?.trim() || null,
    })
    .eq('id', userId);

  // Audit event (NEVER include password)
  await admin.from('audit_log').insert({
    event_type: 'USER_CREATED',
    entity_type: 'profile',
    entity_id: userId,
    actor_id: staff.user.id,
    new_data: {
      email,
      role: input.role,
      full_name: fullName,
      username: cleanUsername,
      provisioning_type: 'direct_temporary_password',
    },
  });

  return { success: true, userId };
}

/**
 * Resets a staff member's password by generating a secure Supabase recovery link (Level 3 Chief Editor only).
 */
export async function resetStaffPasswordAction(targetUserId: string) {
  const staff = await requireStaffUser();
  if (staff.role !== ROLES.CHIEF_EDITOR) {
    throw new Error('Unauthorized: Only the Chief Editor can trigger password resets');
  }

  const admin = createAdminClient();

  // Fetch target user email
  const { data: targetProfile, error: profileError } = await admin
    .from('profiles')
    .select('email, full_name')
    .eq('id', targetUserId)
    .single();

  if (profileError || !targetProfile?.email) {
    throw new Error('Staff member not found');
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const redirectTo = `${siteUrl}/auth/callback?next=/admin/profile`;

  const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
    type: 'recovery',
    email: targetProfile.email,
    options: {
      redirectTo,
    },
  });

  if (linkError) {
    throw new Error(`Failed to generate recovery link: ${linkError.message}`);
  }

  // Audit event
  await admin.from('audit_log').insert({
    event_type: 'PASSWORD_RESET_REQUESTED',
    entity_type: 'profile',
    entity_id: targetUserId,
    actor_id: staff.user.id,
    metadata: { email: targetProfile.email },
  });

  return {
    success: true,
    recoveryLink: linkData?.properties?.action_link || null,
  };
}

/**
 * Authenticated self-service password change.
 * Requires verifying the user's current password for security before updating.
 */
export async function changeSelfPasswordAction(currentPassword: string, newPassword: string) {
  const staff = await getCurrentStaffUser();
  if (!staff) {
    throw new Error('Authentication required');
  }

  if (!currentPassword) {
    throw new Error('Current password is required');
  }

  if (!newPassword || newPassword.length < 8) {
    throw new Error('New password must be at least 8 characters long');
  }

  if (currentPassword === newPassword) {
    throw new Error('New password must be different from current password');
  }

  const supabase = await createClient();

  // 1. Verify current password
  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email: staff.user.email,
    password: currentPassword,
  });

  if (verifyError) {
    throw new Error('The current password entered is incorrect.');
  }

  // 2. Update to new password and clear must_reset_password flag
  const { error: updateError } = await supabase.auth.updateUser({
    password: newPassword,
    data: {
      must_reset_password: false,
    },
  });

  if (updateError) {
    throw new Error(`Failed to update password: ${updateError.message}`);
  }

  // 3. Log audit event
  const admin = createAdminClient();
  await admin.from('audit_log').insert({
    event_type: 'PASSWORD_CHANGED',
    entity_type: 'profile',
    entity_id: staff.user.id,
    actor_id: staff.user.id,
    metadata: { self_service: true },
  });

  return { success: true };
}

/**
 * Updates a staff member's profile details.
 * Allowed for Chief Editor on any profile, or users on their own profile.
 */
export async function updateStaffProfileAction(
  targetUserId: string,
  input: UpdateStaffProfileInput
) {
  const staff = await requireStaffUser();
  const isChiefEditor = staff.role === ROLES.CHIEF_EDITOR;
  const isSelf = staff.user.id === targetUserId;

  if (!isChiefEditor && !isSelf) {
    throw new Error('Unauthorized: You do not have permission to edit this profile');
  }

  const admin = createAdminClient();

  const updates: ProfileUpdate = {};

  if (input.fullName !== undefined) {
    const fn = input.fullName.trim();
    if (!fn) throw new Error('Full name cannot be empty');
    updates.full_name = fn;
  }

  if (input.displayNameKn !== undefined) {
    updates.display_name_kn = input.displayNameKn.trim() || null;
  }

  if (input.displayNameEn !== undefined) {
    updates.display_name_en = input.displayNameEn.trim() || null;
  }

  if (input.phone !== undefined) {
    updates.phone = input.phone.trim() || null;
  }

  if (input.bioKn !== undefined) {
    updates.bio_kn = input.bioKn.trim() || null;
  }

  if (input.bioEn !== undefined) {
    updates.bio_en = input.bioEn.trim() || null;
  }

  if (input.preferredLocale !== undefined) {
    updates.preferred_locale = input.preferredLocale;
  }

  if (input.username !== undefined) {
    const cleanUsername = validateUsername(input.username);
    if (cleanUsername) {
      // Check uniqueness if changed
      const { data: existing } = await admin
        .from('profiles')
        .select('id')
        .ilike('username', cleanUsername)
        .neq('id', targetUserId)
        .limit(1);

      if (existing && existing.length > 0) {
        throw new Error(`Username "${cleanUsername}" is already taken.`);
      }
    }
    updates.username = cleanUsername;
  }

  const { error } = await admin
    .from('profiles')
    .update(updates)
    .eq('id', targetUserId);

  if (error) {
    throw new Error(`Failed to update profile: ${error.message}`);
  }

  // Also sync user_metadata in auth.users
  const authMetadataUpdates: Record<string, unknown> = {};
  if (updates.full_name) authMetadataUpdates.full_name = updates.full_name;
  if (updates.username !== undefined) authMetadataUpdates.username = updates.username;
  if (updates.display_name_kn !== undefined) authMetadataUpdates.display_name_kn = updates.display_name_kn;
  if (updates.display_name_en !== undefined) authMetadataUpdates.display_name_en = updates.display_name_en;

  if (Object.keys(authMetadataUpdates).length > 0) {
    await admin.auth.admin.updateUserById(targetUserId, {
      user_metadata: authMetadataUpdates,
    });
  }

  // Audit event
  await admin.from('audit_log').insert({
    event_type: 'USER_EDITED',
    entity_type: 'profile',
    entity_id: targetUserId,
    actor_id: staff.user.id,
    new_data: JSON.parse(JSON.stringify(updates)),
  });

  return { success: true };
}

/**
 * Updates a staff member's role (Level 3 Chief Editor only).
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
 * Toggles a staff member's active status (Level 3 Chief Editor only).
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

/**
 * Deletes a staff user with referential integrity protection (Level 3 Chief Editor only).
 * Blocks hard deletion if the staff member has authored or edited articles, uploaded media, etc.
 * Recommends deactivation instead to preserve journalistic archive integrity.
 */
export async function deleteStaffUserAction(targetUserId: string) {
  const staff = await requireStaffUser();
  if (staff.role !== ROLES.CHIEF_EDITOR) {
    throw new Error('Unauthorized: Only the Chief Editor can delete staff accounts');
  }

  if (targetUserId === staff.user.id) {
    throw new Error('Security protection: You cannot delete your own account');
  }

  const admin = createAdminClient();

  // 1. Verify existence
  const { data: targetProfile, error: profileErr } = await admin
    .from('profiles')
    .select('id, email, full_name, role')
    .eq('id', targetUserId)
    .single();

  if (profileErr || !targetProfile) {
    throw new Error('Staff member not found');
  }

  // 2. Check referential integrity: authored or edited articles
  const { count: articleCount } = await admin
    .from('articles')
    .select('id', { count: 'exact', head: true })
    .or(`author_id.eq.${targetUserId},editor_id.eq.${targetUserId}`);

  if (articleCount && articleCount > 0) {
    throw new Error(
      `Cannot delete staff member: User is associated with ${articleCount} news article(s) in the archive. Deactivate the account instead to preserve journalistic integrity.`
    );
  }

  // 3. Check referential integrity: uploaded media
  const { count: mediaCount } = await admin
    .from('media')
    .select('id', { count: 'exact', head: true })
    .eq('uploaded_by', targetUserId);

  if (mediaCount && mediaCount > 0) {
    throw new Error(
      `Cannot delete staff member: User has uploaded ${mediaCount} media asset(s). Deactivate the account instead to preserve media attribution.`
    );
  }

  // 4. Check assigned tips
  const { count: tipCount } = await admin
    .from('tips')
    .select('id', { count: 'exact', head: true })
    .or(`assigned_to.eq.${targetUserId},reviewed_by.eq.${targetUserId}`);

  if (tipCount && tipCount > 0) {
    throw new Error(
      `Cannot delete staff member: User is assigned to or has reviewed ${tipCount} citizen news tip(s). Please reassign or deactivate the account.`
    );
  }

  // 5. Check advertisements
  const { count: adCount } = await admin
    .from('advertisements')
    .select('id', { count: 'exact', head: true })
    .eq('created_by', targetUserId);

  if (adCount && adCount > 0) {
    throw new Error(
      `Cannot delete staff member: User has created ${adCount} advertisement campaign(s). Deactivate the account instead.`
    );
  }

  // 6. If clean, proceed to delete via auth.admin (cascades to profiles)
  const { error: deleteError } = await admin.auth.admin.deleteUser(targetUserId);

  if (deleteError) {
    throw new Error(`Failed to delete user: ${deleteError.message}`);
  }

  // 7. Audit event
  await admin.from('audit_log').insert({
    event_type: 'USER_DELETED',
    entity_type: 'profile',
    entity_id: targetUserId,
    actor_id: staff.user.id,
    old_data: {
      email: targetProfile.email,
      full_name: targetProfile.full_name,
      role: targetProfile.role,
    },
  });

  return { success: true };
}
