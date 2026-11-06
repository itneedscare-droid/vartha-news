'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireStaffUser, getCurrentStaffUser, requirePermission } from './auth';
import { getAuthSiteUrl } from './auth-url';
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

export interface StaffUserActionResult {
  success: boolean;
  error?: string;
  code?: string;
  userId?: string;
  inviteLink?: string | null;
}

export interface SetStaffTemporaryPasswordResult {
  success: boolean;
  error?: string;
  code?: string;
  tempPassword?: string;
  email?: string;
  fullName?: string;
}

const EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

function validateEmail(email?: string): string {
  if (!email || !email.trim()) {
    throw new Error('Valid staff email address is required');
  }
  const clean = email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(clean) || clean.includes(' ') || clean.length > 254) {
    throw new Error('Invalid email address format');
  }
  return clean;
}

function validateUsername(username?: string): string | null {
  if (!username || !username.trim()) return null;
  const clean = username.trim().toLowerCase();
  const validRegex = /^[a-z0-9_.-]{3,30}$/;
  if (!validRegex.test(clean) || clean.includes(' ')) {
    throw new Error(
      'Username must be between 3 and 30 characters and contain only letters, numbers, underscores, hyphens, and periods (no spaces allowed).'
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
export async function inviteStaffUserAction(input: InviteStaffInput): Promise<StaffUserActionResult> {
  try {
    const staff = await requireStaffUser();
    if (staff.role !== ROLES.CHIEF_EDITOR) {
      return { success: false, error: 'Unauthorized: Only the Chief Editor can invite new staff accounts' };
    }

    let email: string;
    try {
      email = validateEmail(input.email);
    } catch (err: any) {
      return { success: false, error: err.message };
    }

    const fullName = input.fullName?.trim();
    if (!fullName) {
      return { success: false, error: 'Full name is required' };
    }

    if (!Object.values(ROLES).includes(input.role)) {
      return { success: false, error: 'Invalid editorial role specified' };
    }

    let cleanUsername: string | null = null;
    try {
      cleanUsername = validateUsername(input.username);
    } catch (err: any) {
      return { success: false, error: err.message };
    }

    const admin = createAdminClient();

    // Check username uniqueness if provided
    if (cleanUsername) {
      const { data: existingUser, error: checkErr } = await admin
        .from('profiles')
        .select('id')
        .ilike('username', cleanUsername)
        .limit(1);

      if (checkErr) {
        return { success: false, error: `Failed to check username: ${checkErr.message}` };
      }
      if (existingUser && existingUser.length > 0) {
        return { success: false, error: `Username "${cleanUsername}" is already taken.` };
      }
    }

    // Check if email already exists in profiles
    const { data: existingEmail } = await admin
      .from('profiles')
      .select('id')
      .eq('email', email)
      .limit(1);

    if (existingEmail && existingEmail.length > 0) {
      return { success: false, error: `A staff member with email "${email}" is already registered.` };
    }

    const siteUrl = getAuthSiteUrl();
    const redirectTo = `${siteUrl}/auth/callback?next=/admin/update-password`;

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
        return {
          success: false,
          error: `Failed to invite staff user: ${inviteError?.message || 'Unknown error'}`,
        };
      }

      createdUserId = inviteData.user.id;
    }

    // 3. Ensure profile and metadata reflect the chosen role & username
    const { error: profileUpdateErr } = await admin
      .from('profiles')
      .update({
        role: input.role,
        username: cleanUsername,
        display_name_kn: input.displayNameKn?.trim() || fullName,
        display_name_en: input.displayNameEn?.trim() || fullName,
        phone: input.phone?.trim() || null,
      })
      .eq('id', createdUserId);

    if (profileUpdateErr) {
      // Safe compensation: Roll back the newly created auth user so no orphaned auth account is left
      try {
        await admin.auth.admin.deleteUser(createdUserId);
      } catch (cleanupErr) {
        console.error('Failed to compensate newly created auth user after profile failure:', cleanupErr);
      }
      return {
        success: false,
        error: `Failed to initialize staff profile (${profileUpdateErr.message}). Account creation was rolled back. Please try again.`,
      };
    }

    await admin.auth.admin.updateUserById(createdUserId, {
      app_metadata: { role: input.role },
    });

    // 4. Audit event (non-blocking for creation completion)
    try {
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
    } catch (auditErr) {
      console.error('Non-blocking: Failed to record staff invitation audit event:', auditErr);
    }

    return {
      success: true,
      userId: createdUserId,
      inviteLink,
    };
  } catch (err: any) {
    if (err?.message?.includes('MFA_REQUIRED_AAL2')) {
      return {
        success: false,
        code: 'MFA_REQUIRED',
        error: 'MFA_REQUIRED_AAL2: Two-factor authentication (AAL2) is required for this operation.',
      };
    }
    return {
      success: false,
      error: err?.message || 'An unexpected error occurred while inviting staff member.',
    };
  }
}

/**
 * Direct provisioning of a staff user with a temporary password (Level 3 Chief Editor only).
 * Used when direct credential hand-off is preferred.
 */
export async function createStaffUserDirectAction(
  input: CreateStaffDirectInput
): Promise<StaffUserActionResult> {
  try {
    const staff = await requireStaffUser();
    if (staff.role !== ROLES.CHIEF_EDITOR) {
      return { success: false, error: 'Unauthorized: Only the Chief Editor can provision staff accounts' };
    }

    let email: string;
    try {
      email = validateEmail(input.email);
    } catch (err: any) {
      return { success: false, error: err.message };
    }

    const fullName = input.fullName?.trim();
    if (!fullName) {
      return { success: false, error: 'Full name is required' };
    }

    if (!input.tempPassword || input.tempPassword.length < 8) {
      return { success: false, error: 'Temporary password must be at least 8 characters long' };
    }

    if (!Object.values(ROLES).includes(input.role)) {
      return { success: false, error: 'Invalid editorial role specified' };
    }

    let cleanUsername: string | null = null;
    try {
      cleanUsername = validateUsername(input.username);
    } catch (err: any) {
      return { success: false, error: err.message };
    }

    const admin = createAdminClient();

    // Check username uniqueness if provided
    if (cleanUsername) {
      const { data: existingUser } = await admin
        .from('profiles')
        .select('id')
        .ilike('username', cleanUsername)
        .limit(1);

      if (existingUser && existingUser.length > 0) {
        return { success: false, error: `Username "${cleanUsername}" is already taken.` };
      }
    }

    // Check if email already exists in profiles
    const { data: existingEmail } = await admin
      .from('profiles')
      .select('id')
      .eq('email', email)
      .limit(1);

    if (existingEmail && existingEmail.length > 0) {
      return { success: false, error: `A staff member with email "${email}" is already registered.` };
    }

    // Provision user directly in Supabase Auth
    // Security: Place must_reset_password in server-managed app_metadata (never trust client user_metadata)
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
      },
      app_metadata: {
        role: input.role,
        must_reset_password: true,
      },
    });

    if (authError || !userData.user) {
      return {
        success: false,
        error: `Failed to create staff user: ${authError?.message || 'Unknown error'}`,
      };
    }

    const userId = userData.user.id;

    // Update profile
    const { error: profileUpdateErr } = await admin
      .from('profiles')
      .update({
        role: input.role,
        username: cleanUsername,
        display_name_kn: input.displayNameKn?.trim() || fullName,
        display_name_en: input.displayNameEn?.trim() || fullName,
        phone: input.phone?.trim() || null,
      })
      .eq('id', userId);

    if (profileUpdateErr) {
      // Safe compensation: Roll back newly created auth user so no orphaned auth account is left
      try {
        await admin.auth.admin.deleteUser(userId);
      } catch (cleanupErr) {
        console.error('Failed to compensate newly created auth user after profile failure:', cleanupErr);
      }
      return {
        success: false,
        error: `Failed to initialize staff profile (${profileUpdateErr.message}). Account creation was rolled back. Please try again.`,
      };
    }

    // Audit event (NEVER include password, non-blocking for creation completion)
    try {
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
    } catch (auditErr) {
      console.error('Non-blocking: Failed to record staff creation audit event:', auditErr);
    }

    return { success: true, userId };
  } catch (err: any) {
    if (err?.message?.includes('MFA_REQUIRED_AAL2')) {
      return {
        success: false,
        code: 'MFA_REQUIRED',
        error: 'MFA_REQUIRED_AAL2: Two-factor authentication (AAL2) is required for this operation.',
      };
    }
    return {
      success: false,
      error: err?.message || 'An unexpected error occurred while provisioning staff user.',
    };
  }
}

/**
 * Sets a temporary password for an existing staff member (Chief Editor only).
 * Requires Level 3 Chief Editor role with active AAL2 MFA and user.manage permission.
 * Sets app_metadata.must_reset_password = true so the staff member must reset it on login.
 * Strictly preserves existing roles and app_metadata.
 * Never sends an email or logs the temporary password.
 * Revokes existing sessions via GoTrue credential update.
 */
export async function setStaffTemporaryPasswordAction(
  targetUserId: string,
  tempPassword: string
): Promise<SetStaffTemporaryPasswordResult> {
  try {
    // 1. Authorization: Only Chief Editor with AAL2 MFA and 'user.manage' permission
    const staff = await requirePermission('user.manage');
    if (staff.role !== ROLES.CHIEF_EDITOR) {
      return {
        success: false,
        error: 'Unauthorized: Only the Chief Editor can set temporary passwords for staff members.',
      };
    }

    // 2. Self-protection guard: Cannot set temporary password on self
    if (targetUserId === staff.user.id) {
      return {
        success: false,
        error: 'Security protection: You cannot set a temporary password on your own Chief Editor account.',
      };
    }

    // 3. Validate temporary password format (minimum 8 characters)
    if (!tempPassword || typeof tempPassword !== 'string' || tempPassword.trim().length < 8) {
      return {
        success: false,
        error: 'Temporary password must be at least 8 characters long.',
      };
    }

    const cleanTempPassword = tempPassword.trim();

    const admin = createAdminClient();

    // 4. Fetch target profile from database
    const { data: targetProfile, error: profileError } = await admin
      .from('profiles')
      .select('id, email, full_name, role')
      .eq('id', targetUserId)
      .single();

    if (profileError || !targetProfile) {
      return { success: false, error: 'Staff member not found in newsroom directory.' };
    }

    // 5. Chief Editor account protection: Cannot set temporary password on any Chief Editor account
    if (targetProfile.role === ROLES.CHIEF_EDITOR) {
      return {
        success: false,
        error: 'Security protection: Cannot set temporary passwords on Chief Editor accounts.',
      };
    }

    // 6. Fetch auth user to preserve existing app_metadata
    const { data: authUserData, error: getUserError } = await admin.auth.admin.getUserById(targetUserId);
    if (getUserError || !authUserData?.user) {
      return {
        success: false,
        error: `Staff user not found in authentication system: ${getUserError?.message || 'Unknown error'}`,
      };
    }

    const currentAppMetadata = authUserData.user.app_metadata || {};
    const preservedRole = targetProfile.role || currentAppMetadata.role || ROLES.REPORTER;

    // 7. Update password and enforce must_reset_password in server app_metadata
    // Note: Updating password via admin.auth.admin.updateUserById automatically revokes
    // all existing refresh tokens and terminates active sessions in Supabase GoTrue.
    const { error: updateAuthError } = await admin.auth.admin.updateUserById(targetUserId, {
      password: cleanTempPassword,
      app_metadata: {
        ...currentAppMetadata,
        role: preservedRole,
        must_reset_password: true,
      },
    });

    if (updateAuthError) {
      return {
        success: false,
        error: `Failed to set temporary password: ${updateAuthError.message}`,
      };
    }

    // 8. Audit event (Strict Security: NEVER log or persist the temporary password)
    try {
      await admin.from('audit_log').insert({
        event_type: 'TEMPORARY_PASSWORD_SET',
        entity_type: 'profile',
        entity_id: targetUserId,
        actor_id: staff.user.id,
        metadata: {
          email: targetProfile.email,
          role: targetProfile.role,
        },
      });
    } catch (auditErr) {
      console.warn('Non-blocking: Failed to log temporary password audit event:', auditErr);
    }

    return {
      success: true,
      tempPassword: cleanTempPassword,
      email: targetProfile.email,
      fullName: targetProfile.full_name,
    };
  } catch (err: any) {
    if (err?.message?.includes('MFA_REQUIRED_AAL2')) {
      return {
        success: false,
        code: 'MFA_REQUIRED',
        error: 'MFA_REQUIRED_AAL2: Two-factor authentication (AAL2) is required for this operation.',
      };
    }
    return {
      success: false,
      error: err?.message || 'An unexpected error occurred while setting temporary password.',
    };
  }
}

/**
 * Resets a staff member's password by generating a secure Supabase recovery link (Level 3 Chief Editor only).
 */
export async function resetStaffPasswordAction(
  targetUserId: string
): Promise<{ success: boolean; error?: string; message?: string }> {
  try {
    const staff = await requireStaffUser();
    if (staff.role !== ROLES.CHIEF_EDITOR) {
      return { success: false, error: 'Unauthorized: Only the Chief Editor can trigger password resets' };
    }

    const admin = createAdminClient();

    // Fetch target user email
    const { data: targetProfile, error: profileError } = await admin
      .from('profiles')
      .select('email, full_name')
      .eq('id', targetUserId)
      .single();

    if (profileError || !targetProfile?.email) {
      return { success: false, error: 'Staff member not found' };
    }

    const siteUrl = getAuthSiteUrl();
    const redirectTo = `${siteUrl}/auth/callback?next=/admin/update-password`;

    // Request password-reset email via Supabase Auth (single recovery token generation)
    // Do NOT generate a second recovery token via generateLink, which would invalidate the emailed token.
    const { error: resetError } = await admin.auth.resetPasswordForEmail(targetProfile.email, {
      redirectTo,
    });

    if (resetError) {
      return {
        success: false,
        error: `Failed to request password reset: ${resetError.message}`,
      };
    }

    // Audit event (NEVER include raw tokens or credentials)
    try {
      await admin.from('audit_log').insert({
        event_type: 'PASSWORD_RESET_REQUESTED',
        entity_type: 'profile',
        entity_id: targetUserId,
        actor_id: staff.user.id,
        metadata: { email: targetProfile.email },
      });
    } catch (auditErr) {
      console.warn('Non-blocking: Failed to log password reset audit:', auditErr);
    }

    return {
      success: true,
      message: `Password reset instructions have been requested from Supabase for ${targetProfile.email}.`,
    };
  } catch (err: any) {
    if (err?.message?.includes('MFA_REQUIRED_AAL2')) {
      return {
        success: false,
        error: 'MFA_REQUIRED_AAL2: Two-factor authentication (AAL2) is required for this operation.',
      };
    }
    return {
      success: false,
      error: err?.message || 'An unexpected error occurred while requesting password reset.',
    };
  }
}

/**
 * Public/Self-Service password recovery request (Forgot Password flow).
 * Calls Supabase GoTrue resetPasswordForEmail with server-side validation.
 * Protects against account enumeration by always returning a generic success message.
 */
export async function requestPasswordRecoveryAction(
  emailInput: string
): Promise<{ success: boolean; error?: string; message?: string }> {
  try {
    let email: string;
    try {
      email = validateEmail(emailInput);
    } catch (valErr: any) {
      return { success: false, error: valErr.message };
    }

    const admin = createAdminClient();

    // Check if email belongs to an active staff member
    const { data: profile } = await admin
      .from('profiles')
      .select('id, is_active')
      .eq('email', email)
      .single();

    const genericMsg = 'If an active staff account exists for this email address, password recovery instructions have been requested from Supabase.';

    if (profile && profile.is_active) {
      const siteUrl = getAuthSiteUrl();
      const redirectTo = `${siteUrl}/auth/callback?next=/admin/update-password`;

      const { error: resetError } = await admin.auth.resetPasswordForEmail(email, {
        redirectTo,
      });

      if (resetError) {
        return { success: false, error: resetError.message };
      }

      try {
        await admin.from('audit_log').insert({
          event_type: 'PASSWORD_RESET_REQUESTED',
          entity_type: 'profile',
          entity_id: profile.id,
          metadata: { email, self_service: true },
        });
      } catch (auditErr) {
        console.warn('Non-blocking: Failed to log self-service recovery audit:', auditErr);
      }
    }

    return {
      success: true,
      message: genericMsg,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Failed to process password recovery request.',
    };
  }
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

  // 3. Clear server-authoritative app_metadata.must_reset_password
  const admin = createAdminClient();
  const { data: authUserData } = await admin.auth.admin.getUserById(staff.user.id);
  const currentAppMeta = authUserData?.user?.app_metadata || {};
  await admin.auth.admin.updateUserById(staff.user.id, {
    app_metadata: {
      ...currentAppMeta,
      must_reset_password: false,
    },
  });

  // Explicitly refresh session to ensure updated app_metadata claims are set in cookies
  try {
    await supabase.auth.refreshSession();
  } catch (refreshErr) {
    console.warn('Non-blocking: Session refresh on self password change encountered an error:', refreshErr);
  }

  // 4. Log audit event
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
 * Completes a password update for an authenticated staff session (recovery, invite, or temporary password).
 * Performs the password update using the user's authenticated cookie session,
 * then securely clears app_metadata.must_reset_password using the server admin client,
 * and explicitly refreshes the session cookies.
 */
export async function completePasswordUpdateAction(
  newPassword: string
): Promise<{ success: boolean; error?: string; requireReauth?: boolean }> {
  try {
    if (!newPassword || newPassword.length < 8) {
      return {
        success: false,
        error: 'Password must be at least 8 characters long.',
      };
    }

    const supabase = await createClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        success: false,
        error: 'Authentication required. Please use a valid password recovery or invite link.',
      };
    }

    // 1. Update password using authenticated user session
    // Must succeed BEFORE clearing app_metadata.must_reset_password
    const { error: updateError } = await supabase.auth.updateUser({
      password: newPassword,
      data: {
        must_reset_password: false,
      },
    });

    if (updateError) {
      return {
        success: false,
        error: updateError.message,
      };
    }

    // 2. Clear server-authoritative app_metadata.must_reset_password while preserving role & all existing metadata
    const admin = createAdminClient();
    const currentAppMetadata = user.app_metadata || {};
    const { error: metaError } = await admin.auth.admin.updateUserById(user.id, {
      app_metadata: {
        ...currentAppMetadata,
        must_reset_password: false,
      },
    });

    if (metaError) {
      return {
        success: false,
        requireReauth: true,
        error: 'Password was updated, but failed to clear the temporary reset requirement. Please contact an administrator.',
      };
    }

    // 3. Explicitly refresh the Supabase session through the cookie-aware server client.
    // This updates the local JWT session cookies with the new app_metadata claims.
    const { error: refreshError } = await supabase.auth.refreshSession();
    if (refreshError) {
      // Safe recovery path: The password was updated and app_metadata was cleared,
      // but session cookies could not be refreshed in-place.
      return {
        success: false,
        requireReauth: true,
        error: 'Password updated successfully, but session refresh failed. Please sign in with your new password.',
      };
    }

    // 4. Audit event
    try {
      await admin.from('audit_log').insert({
        event_type: 'PASSWORD_CHANGED',
        entity_type: 'profile',
        entity_id: user.id,
        actor_id: user.id,
        metadata: { flow: 'complete_password_update' },
      });
    } catch (auditErr) {
      console.warn('Non-blocking: Failed to log password update audit:', auditErr);
    }

    return { success: true };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'An unexpected error occurred while updating password.',
    };
  }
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
