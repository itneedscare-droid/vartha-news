import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import {
  ROLES,
  ROLE_DEFAULT_PERMISSIONS,
  type Role,
  type Permission,
  type Profile,
} from '@vartha/shared';

export interface AuthenticatedStaff {
  user: {
    id: string;
    email: string;
  };
  profile: Profile;
  role: Role;
  permissions: Set<string>;
  hasPermission: (permission: Permission) => boolean;
  requiresMfa: boolean;
  isMfaVerified: boolean;
  mustResetPassword: boolean;
}

/**
 * Resolves the currently authenticated staff user from the server session,
 * verifies active status in the database, and computes effective permissions.
 * Never trusts client headers or client-provided parameters.
 */
export async function getCurrentStaffUser(): Promise<AuthenticatedStaff | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user || !user.email) {
    return null;
  }

  // Query database profile to verify user is active and determine actual role
  const { data: profileData, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  if (error || !profileData) {
    return null;
  }

  const profile = profileData as unknown as Profile;

  // Inactive users are strictly prohibited from all CMS operations
  if (!profile.is_active) {
    return null;
  }

  const role = profile.role as Role;
  const permissions = new Set<string>();

  // 1. Role-level default permissions
  const defaults = ROLE_DEFAULT_PERMISSIONS[role] || [];
  for (const p of defaults) {
    permissions.add(p);
  }

  // 2. Fetch user-specific permission overrides from database
  const { data: overrides } = await supabase
    .from('user_permissions')
    .select('permission_code, granted')
    .eq('user_id', user.id);

  if (overrides) {
    for (const ov of overrides as Array<{ permission_code: string; granted: boolean }>) {
      if (ov.granted) {
        permissions.add(ov.permission_code);
      } else {
        permissions.delete(ov.permission_code);
      }
    }
  }

  // Check MFA status for Level 2 and Level 3
  const requiresMfa = role === ROLES.EDITOR || role === ROLES.CHIEF_EDITOR;
  
  // Check Supabase MFA Authenticator Assurance Level (AAL)
  let isMfaVerified = false;
  try {
    const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    isMfaVerified = aalData?.currentLevel === 'aal2';
  } catch {
    // If MFA check fails, assume false
    isMfaVerified = false;
  }

  // Security: Authoritative temporary password flag in server-managed app_metadata
  const mustResetPassword = user.app_metadata?.must_reset_password === true;

  return {
    user: {
      id: user.id,
      email: user.email,
    },
    profile,
    role,
    permissions,
    hasPermission: (permission: Permission) => {
      // Chief editor inherently holds all system permissions
      if (role === ROLES.CHIEF_EDITOR) return true;
      return permissions.has(permission);
    },
    requiresMfa,
    isMfaVerified,
    mustResetPassword,
  };
}

export interface RequireStaffUserOptions {
  allowUnverifiedMfa?: boolean;
  allowPasswordReset?: boolean;
}

/**
 * Requires an active staff user, redirecting to login if unauthenticated.
 * Enforces temporary password reset before any privileged actions.
 * By default, enforces MFA verification (AAL2) for roles requiring MFA (Editor, Chief Editor).
 * Set allowUnverifiedMfa: true ONLY for non-privileged paths such as the MFA setup/verification page.
 */
export async function requireStaffUser(options: RequireStaffUserOptions = {}): Promise<AuthenticatedStaff> {
  const staff = await getCurrentStaffUser();
  if (!staff) {
    redirect('/login');
  }

  // 1. Password reset enforcement takes precedence over all operations and MFA
  if (!options.allowPasswordReset && staff.mustResetPassword) {
    throw new Error('PASSWORD_RESET_REQUIRED: Password must be changed before accessing newsroom operations');
  }

  // 2. MFA enforcement
  if (!options.allowUnverifiedMfa && staff.requiresMfa && !staff.isMfaVerified) {
    throw new Error('MFA_REQUIRED_AAL2: Two-factor authentication (AAL2) is required for this operation');
  }

  return staff;
}

/**
 * Dedicated server guard strictly requiring AAL2 for MFA-mandated roles.
 * Preserves all role and permission boundaries.
 * Fails closed if AAL inspection fails.
 */
export async function requireMfaVerifiedStaffUser(): Promise<AuthenticatedStaff> {
  return requireStaffUser({ allowUnverifiedMfa: false });
}

/**
 * Enforces that the authenticated user possesses the specified permission and has satisfied MFA.
 * Throws an error if unauthorized or unverified.
 */
export async function requirePermission(permission: Permission): Promise<AuthenticatedStaff> {
  const staff = await requireMfaVerifiedStaffUser();
  if (!staff.hasPermission(permission)) {
    throw new Error(`Unauthorized: missing required permission '${permission}'`);
  }
  return staff;
}

/**
 * Enforces that the authenticated user has one of the allowed roles and has satisfied MFA.
 */
export async function requireRole(allowedRoles: Role[]): Promise<AuthenticatedStaff> {
  const staff = await requireMfaVerifiedStaffUser();
  if (!allowedRoles.includes(staff.role)) {
    throw new Error(`Unauthorized: role '${staff.role}' is not permitted for this action`);
  }
  return staff;
}
