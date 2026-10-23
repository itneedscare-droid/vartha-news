/**
 * Vartha Platform — Batch 1 Staff Management & Auth Verification Suite
 *
 * Verifies:
 * 1. Migration 00041 schema integrity (username, index, format check, trigger)
 * 2. Shared type definitions for profiles.username
 * 3. MFA transition resolution (clean document remount via window.location.replace)
 * 4. Staff Management Server Actions security & business logic:
 *    - Role gating (Chief Editor only for provisioning, role changes, deactivation, deletion)
 *    - Self-protection guards (cannot demote, deactivate, or delete self)
 *    - Password safety (no plaintext passwords stored or logged)
 *    - Direct provisioning with must_reset_password flag
 *    - Password recovery link generation
 *    - Self-service password change with current-password verification
 *    - Referential integrity checks before deletion
 *    - Username validation and uniqueness checks
 * 5. UI components (UserManagementTable and AdminHeader)
 */

import fs from 'fs';
import path from 'path';
import assert from 'assert';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

let totalTests = 0;
let passedTests = 0;

function test(name, fn) {
  totalTests++;
  try {
    fn();
    passedTests++;
    console.log(`  ✅ PASS: ${name}`);
  } catch (err) {
    console.error(`  ❌ FAIL: ${name}`);
    console.error(`     Error: ${err.message}`);
  }
}

console.log('=============================================================');
console.log('🧪 RUNNING BATCH 1: AUTH & STAFF MANAGEMENT VERIFICATION');
console.log('=============================================================\n');

// -----------------------------------------------------------------------------
// TRACK 1: Database Migration 00041 & Schema Hardening
// -----------------------------------------------------------------------------
console.log('📦 Track 1: Database Migration 00041 & Schema Hardening');

const migrationPath = path.join(ROOT_DIR, 'supabase/migrations/00041_staff_management_hardening.sql');
test('Migration 00041 file exists', () => {
  assert(fs.existsSync(migrationPath), '00041 migration file must exist');
});

const migrationSql = fs.readFileSync(migrationPath, 'utf-8');

test('Migration 00041 adds username column to profiles', () => {
  assert(migrationSql.includes('ADD COLUMN IF NOT EXISTS username TEXT'), 'Must add username column');
});

test('Migration 00041 creates case-insensitive unique index on username', () => {
  assert(migrationSql.includes('CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_username_lower'), 'Must have lower index');
  assert(migrationSql.includes('LOWER(username)'), 'Must index LOWER(username)');
});

test('Migration 00041 adds format constraint on username', () => {
  assert(migrationSql.includes('chk_profiles_username_format'), 'Must add username format constraint');
  assert(migrationSql.includes('^[a-z0-9_.-]{3,30}$'), 'Must enforce 3-30 char regex');
});

test('Migration 00041 updates handle_new_user() with search_path hardening', () => {
  assert(migrationSql.includes('CREATE OR REPLACE FUNCTION public.handle_new_user()'), 'Must update handle_new_user()');
  assert(migrationSql.includes("SET search_path = ''"), 'Must harden search_path to empty string');
  assert(migrationSql.includes('v_username'), 'Must capture username from raw_user_meta_data');
  assert(migrationSql.includes('v_display_name_kn'), 'Must capture display_name_kn from raw_user_meta_data');
});

// -----------------------------------------------------------------------------
// TRACK 2: Shared Types Integration
// -----------------------------------------------------------------------------
console.log('\n📐 Track 2: Shared Types Integration');

const dbTypesPath = path.join(ROOT_DIR, 'packages/shared/src/types/database.ts');
const dbTypes = fs.readFileSync(dbTypesPath, 'utf-8');

test('packages/shared database.ts profiles Row includes username', () => {
  assert(dbTypes.includes('username: string | null;'), 'Row must include username');
});

test('packages/shared database.ts profiles Insert includes username?', () => {
  assert(dbTypes.includes('username?: string | null;'), 'Insert must include optional username');
});

// -----------------------------------------------------------------------------
// TRACK 3: MFA Soft-Navigation Resolution
// -----------------------------------------------------------------------------
console.log('\n🚪 Track 3: MFA Soft-Navigation Resolution');

const mfaPagePath = path.join(ROOT_DIR, 'apps/web/src/app/[locale]/admin/mfa/page.tsx');
const mfaPageSrc = fs.readFileSync(mfaPagePath, 'utf-8');

test('mfa/page.tsx transitions via window.location.replace to cleanly remount CMS layout', () => {
  assert(
    mfaPageSrc.includes('window.location.replace(`/${locale}/admin/dashboard`)'),
    'Must use window.location.replace to cleanly mount AdminSidebar and AdminHeader'
  );
  assert(
    !mfaPageSrc.includes('router.push(`/${locale}/admin/dashboard`)'),
    'Must not use soft router.push which preserves the narrow MFA layout'
  );
});

// -----------------------------------------------------------------------------
// TRACK 4: Staff Management Actions Security & Architecture
// -----------------------------------------------------------------------------
console.log('\n🛡️ Track 4: Staff Management Actions Security & Architecture');

const usersActionPath = path.join(ROOT_DIR, 'apps/web/src/lib/cms/users.ts');
const usersActionSrc = fs.readFileSync(usersActionPath, 'utf-8');

test('listStaffUsersAction requires Chief Editor role', () => {
  assert(usersActionSrc.includes('export async function listStaffUsersAction'), 'Must export listStaffUsersAction');
  assert(usersActionSrc.includes('staff.role !== ROLES.CHIEF_EDITOR'), 'Must check chief_editor role');
});

test('inviteStaffUserAction supports email invitation and link generation', () => {
  assert(usersActionSrc.includes('export async function inviteStaffUserAction'), 'Must export inviteStaffUserAction');
  assert(usersActionSrc.includes('admin.auth.admin.generateLink'), 'Must support generateLink');
  assert(usersActionSrc.includes('admin.auth.admin.inviteUserByEmail'), 'Must support inviteUserByEmail');
  assert(usersActionSrc.includes('validateUsername'), 'Must validate username');
  assert(usersActionSrc.includes("event_type: 'USER_CREATED'"), 'Must log audit event');
});

test('createStaffUserDirectAction provisions user with temporary password and reset flag', () => {
  assert(usersActionSrc.includes('export async function createStaffUserDirectAction'), 'Must export createStaffUserDirectAction');
  assert(usersActionSrc.includes('must_reset_password: true'), 'Must set must_reset_password flag');
  assert(usersActionSrc.includes('input.tempPassword.length < 8'), 'Must enforce min password length');
  assert(!usersActionSrc.includes('password: input.tempPassword,\n    }'), 'Must not store password in audit log');
});

test('resetStaffPasswordAction requests Supabase recovery email', () => {
  assert(usersActionSrc.includes('export async function resetStaffPasswordAction'), 'Must export resetStaffPasswordAction');
  assert(usersActionSrc.includes('resetPasswordForEmail'), 'Must call resetPasswordForEmail');
  assert(usersActionSrc.includes("event_type: 'PASSWORD_RESET_REQUESTED'"), 'Must audit password reset request');
});

test('changeSelfPasswordAction verifies current password before updating', () => {
  assert(usersActionSrc.includes('export async function changeSelfPasswordAction'), 'Must export changeSelfPasswordAction');
  assert(usersActionSrc.includes('supabase.auth.signInWithPassword'), 'Must verify current password first');
  assert(usersActionSrc.includes('supabase.auth.updateUser'), 'Must update password via Supabase Auth');
  assert(usersActionSrc.includes('must_reset_password: false'), 'Must clear must_reset_password flag');
  assert(usersActionSrc.includes("event_type: 'PASSWORD_CHANGED'"), 'Must log PASSWORD_CHANGED audit event');
});

test('updateStaffProfileAction updates profile and syncs auth metadata', () => {
  assert(usersActionSrc.includes('export async function updateStaffProfileAction'), 'Must export updateStaffProfileAction');
  assert(usersActionSrc.includes('admin.auth.admin.updateUserById'), 'Must sync user_metadata');
  assert(usersActionSrc.includes("event_type: 'USER_EDITED'"), 'Must log audit event');
});

test('updateUserRoleAction strictly forbids role self-elevation or self-demotion', () => {
  assert(usersActionSrc.includes('export async function updateUserRoleAction'), 'Must export updateUserRoleAction');
  assert(usersActionSrc.includes('targetUserId === staff.user.id'), 'Must block self role change');
  assert(usersActionSrc.includes("event_type: 'ROLE_CHANGED'"), 'Must log ROLE_CHANGED audit event');
});

test('toggleUserActiveAction prevents self-deactivation', () => {
  assert(usersActionSrc.includes('export async function toggleUserActiveAction'), 'Must export toggleUserActiveAction');
  assert(usersActionSrc.includes('targetUserId === staff.user.id && !isActive'), 'Must block self deactivation');
});

test('deleteStaffUserAction protects referential integrity against newsroom archives', () => {
  assert(usersActionSrc.includes('export async function deleteStaffUserAction'), 'Must export deleteStaffUserAction');
  assert(usersActionSrc.includes('targetUserId === staff.user.id'), 'Must block self deletion');
  assert(usersActionSrc.includes(".from('articles')"), 'Must check authored or edited articles');
  assert(usersActionSrc.includes(".from('media')"), 'Must check uploaded media assets');
  assert(usersActionSrc.includes(".from('tips')"), 'Must check assigned tips');
  assert(usersActionSrc.includes(".from('advertisements')"), 'Must check advertisements');
  assert(usersActionSrc.includes("Deactivate the account instead"), 'Must suggest deactivation when records exist');
  assert(usersActionSrc.includes("event_type: 'USER_DELETED'"), 'Must log USER_DELETED audit event');
});

// -----------------------------------------------------------------------------
// TRACK 5: UI & UX Capabilities
// -----------------------------------------------------------------------------
console.log('\n🖥️ Track 5: UI & UX Capabilities');

const userTablePath = path.join(ROOT_DIR, 'apps/web/src/components/admin/users/UserManagementTable.tsx');
const userTableSrc = fs.readFileSync(userTablePath, 'utf-8');

test('UserManagementTable has Add User modal with invite and direct provision tabs', () => {
  assert(userTableSrc.includes("addMode === 'invite'"), 'Must have invite mode');
  assert(userTableSrc.includes("addMode === 'direct'"), 'Must have direct mode');
  assert(userTableSrc.includes('tempPassword'), 'Must support temporary password');
});

test('UserManagementTable displays username handles and Kannada display names', () => {
  assert(userTableSrc.includes('@{u.username}'), 'Must display username handle');
  assert(userTableSrc.includes('u.display_name_kn'), 'Must display Kannada name');
});

test('UserManagementTable provides full staff action menu', () => {
  assert(userTableSrc.includes('handleResetPassword'), 'Must provide Reset Password action');
  assert(userTableSrc.includes('handleOpenEdit'), 'Must provide Edit Profile action');
  assert(userTableSrc.includes('handleDeleteUser'), 'Must provide Delete User action');
  assert(userTableSrc.includes('setViewingUser'), 'Must provide View Details action');
  assert(userTableSrc.includes('handleToggleActive'), 'Must provide Activate/Deactivate action');
});

test('UserManagementTable includes copyable link modal for invitations and resets', () => {
  assert(userTableSrc.includes('resultModal'), 'Must support result modal');
  assert(userTableSrc.includes('navigator.clipboard.writeText'), 'Must support copy to clipboard');
});

const headerPath = path.join(ROOT_DIR, 'apps/web/src/components/admin/AdminHeader.tsx');
const headerSrc = fs.readFileSync(headerPath, 'utf-8');

test('AdminHeader contains Change Password modal calling changeSelfPasswordAction', () => {
  assert(headerSrc.includes('changeSelfPasswordAction'), 'Must call changeSelfPasswordAction');
  assert(headerSrc.includes('currentPassword'), 'Must prompt for current password');
  assert(headerSrc.includes('confirmPassword'), 'Must prompt for password confirmation');
  assert(headerSrc.includes('handleChangePassword'), 'Must handle password submission');
});

console.log('\n=============================================================');
console.log(`📊 TOTAL TESTS: ${totalTests} | PASSED: ${passedTests} | FAILED: ${totalTests - passedTests}`);
console.log('=============================================================');

if (totalTests !== passedTests) {
  process.exit(1);
}
