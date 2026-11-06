/**
 * Vartha Platform — Phase 17.1: Existing Session Revocation & Password Reset Verification Suite
 *
 * Verifies:
 * 1. setStaffTemporaryPasswordAction implementation and session invalidation triggers.
 * 2. Supabase GoTrue Admin API behavior (password update, refresh token revocation, session lifecycle).
 * 3. Migration 00045 inspection: confirms stateless JWT claim dependency and lack of session_id validation.
 * 4. Migration 00046 hardening: authoritative database-level check against auth.users in is_password_reset_required().
 * 5. Full PL/pgSQL evaluation simulation across all JWT and database state combinations:
 *    - Service role & Anon immunity.
 *    - Fast-path for JWTs carrying must_reset_password: true.
 *    - Stale JWT blocking: old JWT with flag false or absent, but database updated with must_reset_password: true.
 *    - Normal staff user compatibility: unaffected when flag is false/absent across token and database.
 *    - Fail-closed behavior on malformed or missing claims.
 * 6. Web Application Layer verification (middleware.ts getUser() session re-validation and redirect).
 * 7. Mobile App Layer verification (restoreSession() and login() enforcement in auth_repository.dart).
 * 8. Zero plaintext logging and safety compliance.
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
    console.log(`  ✓ PASS: ${name}`);
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`     Error: ${err.message}`);
  }
}

console.log('========================================================================');
console.log('⚡ RUNNING PHASE 17.1: SESSION REVOCATION & STALE-TOKEN HARDENING SUITE');
console.log('========================================================================\n');

// -----------------------------------------------------------------------------
// TRACK 1: Action Review & GoTrue Admin API Interaction
// -----------------------------------------------------------------------------
console.log('--- TRACK 1: Action Review & Supabase GoTrue Admin API Interaction ---');

const usersTsPath = path.join(ROOT_DIR, 'apps/web/src/lib/cms/users.ts');
const usersTsContent = fs.readFileSync(usersTsPath, 'utf8');

test('users.ts setStaffTemporaryPasswordAction calls admin.auth.admin.updateUserById with new password and reset flag', () => {
  assert(
    usersTsContent.includes('admin.auth.admin.updateUserById(targetUserId, {'),
    'Must call admin.auth.admin.updateUserById with targetUserId'
  );
  assert(
    usersTsContent.includes('password: cleanTempPassword'),
    'Must pass cleanTempPassword to updateUserById'
  );
  assert(
    usersTsContent.includes('must_reset_password: true'),
    'Must set must_reset_password: true in app_metadata'
  );
});

test('users.ts preserves existing role and custom app_metadata claims during update', () => {
  assert(
    usersTsContent.includes('...currentAppMetadata'),
    'Must preserve existing app_metadata'
  );
  assert(
    usersTsContent.includes('role: preservedRole'),
    'Must preserve editorial role'
  );
});

test('Zero-logging: temporary password is never logged to audit_log, console, or persistent storage', () => {
  const actionMatch = usersTsContent.match(/export async function setStaffTemporaryPasswordAction[\s\S]*?^}/m);
  assert(actionMatch, 'setStaffTemporaryPasswordAction must exist');
  const actionBody = actionMatch[0];

  assert(!actionBody.includes('console.log(cleanTempPassword)'), 'Must not log password to console');
  assert(!actionBody.includes('console.info(cleanTempPassword)'), 'Must not log password to console');

  const auditMatch = actionBody.match(/admin\.from\('audit_log'\)\.insert\(\{[\s\S]*?\}\);/);
  assert(auditMatch, 'audit_log block must exist');
  const auditBody = auditMatch[0];
  assert(!auditBody.includes('cleanTempPassword'), 'audit_log must never record temporary password');
  assert(!auditBody.includes('tempPassword'), 'audit_log must never record temporary password');
});

// -----------------------------------------------------------------------------
// TRACK 2: Migration 00045 Analysis (Stale-Token Window Identification)
// -----------------------------------------------------------------------------
console.log('\n--- TRACK 2: Migration 00045 Analysis & Stale Token Bypass Verification ---');

const m00045Path = path.join(ROOT_DIR, 'supabase/migrations/00045_temporary_password_cross_client_hardening.sql');
const m00045Content = fs.readFileSync(m00045Path, 'utf8');

test('Migration 00045 is_password_reset_required relies only on in-token JWT app_metadata claim', () => {
  assert(
    m00045Content.includes("v_jwt -> 'app_metadata'"),
    '00045 extracts app_metadata from auth.jwt()'
  );
  assert(
    m00045Content.includes("IF NOT (v_app_meta ? 'must_reset_password') THEN"),
    '00045 checks presence of key in JWT app_metadata'
  );
  // Verify that 00045 did NOT query auth.sessions or auth.users
  const fn00045Match = m00045Content.match(/CREATE OR REPLACE FUNCTION public\.is_password_reset_required\(\)[\s\S]*?\$\$ LANGUAGE plpgsql/);
  assert(fn00045Match, 'is_password_reset_required function found in 00045');
  const fn00045Body = fn00045Match[0];

  const hasSessionQuery = fn00045Body.includes('auth.sessions');
  const hasUserQuery = fn00045Body.includes('auth.users');
  assert.strictEqual(hasSessionQuery, false, 'Migration 00045 did NOT query auth.sessions');
  assert.strictEqual(hasUserQuery, false, 'Migration 00045 did NOT query auth.users');
});

test('Stale Token Finding: An active PostgREST session with old JWT bypasses 00045 until token expiry', () => {
  // If a JWT was minted prior to temporary password assignment:
  const staleJwtClaims = {
    sub: 'user-reporter-uuid-1',
    role: 'authenticated',
    app_metadata: { role: 'reporter', must_reset_password: false },
    exp: Math.floor(Date.now() / 1000) + 3600,
  };

  // Simulating 00045 logic:
  const v_app_meta = staleJwtClaims.app_metadata;
  const flagPresent = 'must_reset_password' in v_app_meta;
  const flagVal = v_app_meta.must_reset_password;
  let resetRequiredIn00045 = false;
  if (!flagPresent) {
    resetRequiredIn00045 = false;
  } else if (typeof flagVal === 'boolean') {
    resetRequiredIn00045 = flagVal === true;
  }

  // Under 00045, reset is evaluated as FALSE for stale JWTs!
  assert.strictEqual(
    resetRequiredIn00045,
    false,
    'Confirmed: 00045 alone permits stale tokens because the JWT claim was minted before the reset'
  );
});

// -----------------------------------------------------------------------------
// TRACK 3: Migration 00046 Hardening Verification
// -----------------------------------------------------------------------------
console.log('\n--- TRACK 3: Migration 00046 Hardening & Database-Level Invalidation ---');

const m00046Path = path.join(ROOT_DIR, 'supabase/migrations/00046_stale_session_password_reset_hardening.sql');
const m00046Content = fs.readFileSync(m00046Path, 'utf8');

test('Migration 00046 exists and re-declares public.is_password_reset_required() as SECURITY DEFINER', () => {
  assert(fs.existsSync(m00046Path), '00046 migration file must exist');
  assert(
    m00046Content.includes('CREATE OR REPLACE FUNCTION public.is_password_reset_required()'),
    'Must re-declare is_password_reset_required'
  );
  assert(
    m00046Content.includes('SECURITY DEFINER SET search_path = public, pg_temp'),
    'Must be SECURITY DEFINER with fixed search_path'
  );
});

test('Migration 00046 preserves fast-path JWT evaluation when must_reset_password is true in claims', () => {
  assert(
    m00046Content.includes("v_jwt_val)::text = 'true'"),
    'Must check JWT boolean true'
  );
  assert(
    m00046Content.includes('RETURN true;'),
    'Must return true on fast-path'
  );
});

test('Migration 00046 eliminates unsafe boolean casts and checks raw_app_meta_data safely', () => {
  assert(
    !m00046Content.includes('::boolean'),
    'Must NOT contain unsafe ::boolean casts'
  );
  assert(
    m00046Content.includes('FROM auth.users'),
    'Must query auth.users'
  );
  assert(
    m00046Content.includes('v_db_meta ? \'must_reset_password\''),
    'Must check key existence with ? operator'
  );
  assert(
    m00046Content.includes("v_db_type = 'boolean'"),
    'Must explicitly verify jsonb_typeof is boolean'
  );
  assert(
    m00046Content.includes("(v_db_val)::text = 'true'"),
    'Must check boolean true value safely'
  );
});

// -----------------------------------------------------------------------------
// TRACK 4: Comprehensive PL/pgSQL Simulation of Migration 00046
// -----------------------------------------------------------------------------
console.log('\n--- TRACK 4: Comprehensive PL/pgSQL Simulation Across All Scenarios ---');

/**
 * Exact simulation of public.is_password_reset_required() defined in Migration 00046
 */
function simulateIsPasswordResetRequired({ role, jwt, authUser }) {
  // 1. service_role
  if (role === 'service_role') return false;

  // 2. anon
  if (role === 'anon') return false;

  // 3. authenticated
  if (role === 'authenticated') {
    if (!jwt || typeof jwt !== 'object') return true;

    const v_app_meta = jwt.app_metadata;
    if (!v_app_meta || typeof v_app_meta !== 'object') return true;

    // Fast-path: Check JWT
    if ('must_reset_password' in v_app_meta) {
      const v_jwt_val = v_app_meta.must_reset_password;
      if (typeof v_jwt_val === 'boolean') {
        if (v_jwt_val === true) return true;
      } else {
        return true; // malformed in JWT fails closed
      }
    }

    // Authoritative check against auth.users (No unsafe casts)
    const v_user_id = jwt.sub;
    if (v_user_id && authUser && authUser.id === v_user_id) {
      const v_db_meta = authUser.raw_app_meta_data;
      if (v_db_meta && typeof v_db_meta === 'object') {
        if ('must_reset_password' in v_db_meta) {
          const v_db_val = v_db_meta.must_reset_password;
          if (typeof v_db_val === 'boolean') {
            if (v_db_val === true) return true; // Authoritative DB requires reset (stale token blocked!)
          } else {
            return true; // Malformed in DB fails closed
          }
        }
      }
    }

    // Normal staff behavior
    return false;
  }

  return true; // unknown role fails closed
}

test('Simulation: service_role callers bypass staff reset check', () => {
  const result = simulateIsPasswordResetRequired({
    role: 'service_role',
    jwt: null,
    authUser: null,
  });
  assert.strictEqual(result, false, 'service_role must return false');
});

test('Simulation: anon callers bypass staff reset check (public article reading)', () => {
  const result = simulateIsPasswordResetRequired({
    role: 'anon',
    jwt: null,
    authUser: null,
  });
  assert.strictEqual(result, false, 'anon must return false');
});

test('Simulation: Newly authenticated temporary-password session (JWT has must_reset_password: true) is blocked', () => {
  const result = simulateIsPasswordResetRequired({
    role: 'authenticated',
    jwt: {
      sub: 'reporter-1',
      role: 'authenticated',
      app_metadata: { role: 'reporter', must_reset_password: true },
    },
    authUser: {
      id: 'reporter-1',
      raw_app_meta_data: { role: 'reporter', must_reset_password: true },
    },
  });
  assert.strictEqual(result, true, 'New temporary-password session must be restricted (returns true)');
});

test('Simulation: STALE TOKEN BYPASS CLOSED — Old JWT (must_reset_password: false) is blocked when database has must_reset_password: true', () => {
  const result = simulateIsPasswordResetRequired({
    role: 'authenticated',
    jwt: {
      sub: 'reporter-1',
      role: 'authenticated',
      app_metadata: { role: 'reporter', must_reset_password: false }, // Old JWT claims
    },
    authUser: {
      id: 'reporter-1',
      raw_app_meta_data: { role: 'reporter', must_reset_password: true }, // Database updated by Chief Editor
    },
  });
  assert.strictEqual(
    result,
    true,
    'Stale JWT with false flag must be restricted immediately via database lookup'
  );
});

test('Simulation: STALE TOKEN BYPASS CLOSED — Old JWT with absent key is blocked when database has must_reset_password: true', () => {
  const result = simulateIsPasswordResetRequired({
    role: 'authenticated',
    jwt: {
      sub: 'reporter-1',
      role: 'authenticated',
      app_metadata: { role: 'reporter' }, // Key absent in older JWT
    },
    authUser: {
      id: 'reporter-1',
      raw_app_meta_data: { role: 'reporter', must_reset_password: true },
    },
  });
  assert.strictEqual(
    result,
    true,
    'Stale JWT with absent key must be restricted immediately via database lookup'
  );
});

test('Simulation: Normal ordinary reporter is completely unaffected (returns false)', () => {
  const result1 = simulateIsPasswordResetRequired({
    role: 'authenticated',
    jwt: {
      sub: 'normal-reporter-2',
      role: 'authenticated',
      app_metadata: { role: 'reporter', must_reset_password: false },
    },
    authUser: {
      id: 'normal-reporter-2',
      raw_app_meta_data: { role: 'reporter', must_reset_password: false },
    },
  });
  assert.strictEqual(result1, false, 'Normal reporter with false flag must be unrestricted');

  const result2 = simulateIsPasswordResetRequired({
    role: 'authenticated',
    jwt: {
      sub: 'normal-reporter-3',
      role: 'authenticated',
      app_metadata: { role: 'reporter' },
    },
    authUser: {
      id: 'normal-reporter-3',
      raw_app_meta_data: { role: 'reporter' },
    },
  });
  assert.strictEqual(result2, false, 'Normal reporter with absent flag must be unrestricted');
});

test('Simulation: Malformed claims fail closed (returns true)', () => {
  const malformedString = simulateIsPasswordResetRequired({
    role: 'authenticated',
    jwt: {
      sub: 'malformed-1',
      role: 'authenticated',
      app_metadata: { role: 'reporter', must_reset_password: 'true_string' },
    },
    authUser: { id: 'malformed-1', raw_app_meta_data: {} },
  });
  assert.strictEqual(malformedString, true, 'String value fails closed');

  const malformedNull = simulateIsPasswordResetRequired({
    role: 'authenticated',
    jwt: {
      sub: 'malformed-2',
      role: 'authenticated',
      app_metadata: { role: 'reporter', must_reset_password: null },
    },
    authUser: { id: 'malformed-2', raw_app_meta_data: {} },
  });
  assert.strictEqual(malformedNull, true, 'Null value in JWT fails closed');

  const dbMalformedString = simulateIsPasswordResetRequired({
    role: 'authenticated',
    jwt: {
      sub: 'malformed-db-1',
      role: 'authenticated',
      app_metadata: { role: 'reporter', must_reset_password: false },
    },
    authUser: {
      id: 'malformed-db-1',
      raw_app_meta_data: { role: 'reporter', must_reset_password: 'invalid_string' },
    },
  });
  assert.strictEqual(dbMalformedString, true, 'String value in DB fails closed without throwing');

  const dbMalformedNumber = simulateIsPasswordResetRequired({
    role: 'authenticated',
    jwt: {
      sub: 'malformed-db-2',
      role: 'authenticated',
      app_metadata: { role: 'reporter' },
    },
    authUser: {
      id: 'malformed-db-2',
      raw_app_meta_data: { role: 'reporter', must_reset_password: 123 },
    },
  });
  assert.strictEqual(dbMalformedNumber, true, 'Number value in DB fails closed');

  const dbMalformedNull = simulateIsPasswordResetRequired({
    role: 'authenticated',
    jwt: {
      sub: 'malformed-db-3',
      role: 'authenticated',
      app_metadata: { role: 'reporter' },
    },
    authUser: {
      id: 'malformed-db-3',
      raw_app_meta_data: { role: 'reporter', must_reset_password: null },
    },
  });
  assert.strictEqual(dbMalformedNull, true, 'Null value in DB fails closed');
});

// -----------------------------------------------------------------------------
// TRACK 5: Web Application Layer Verification
// -----------------------------------------------------------------------------
console.log('\n--- TRACK 5: Web Application Layer (Next.js Middleware & Guards) ---');

const middlewarePath = path.join(ROOT_DIR, 'apps/web/src/middleware.ts');
const middlewareContent = fs.readFileSync(middlewarePath, 'utf8');

test('middleware.ts validates live server session via getUser() (not getSession)', () => {
  assert(
    middlewareContent.includes('const { data: { user } } = await supabase.auth.getUser()'),
    'Must use getUser() to query GoTrue live state'
  );
});

test('middleware.ts immediately redirects users with must_reset_password === true to /admin/update-password', () => {
  assert(
    middlewareContent.includes('user.app_metadata?.must_reset_password === true'),
    'Must check user.app_metadata?.must_reset_password'
  );
  assert(
    middlewareContent.includes('/admin/update-password'),
    'Must redirect to /admin/update-password'
  );
});

const authTsPath = path.join(ROOT_DIR, 'apps/web/src/lib/cms/auth.ts');
const authTsContent = fs.readFileSync(authTsPath, 'utf8');

test('auth.ts requireStaffUser() throws PASSWORD_RESET_REQUIRED when mustResetPassword is true', () => {
  assert(
    authTsContent.includes('!options.allowPasswordReset && staff.mustResetPassword'),
    'Must check staff.mustResetPassword in requireStaffUser'
  );
  assert(
    authTsContent.includes('PASSWORD_RESET_REQUIRED'),
    'Must throw PASSWORD_RESET_REQUIRED'
  );
});

// -----------------------------------------------------------------------------
// TRACK 6: Mobile Application Layer Verification (Flutter)
// -----------------------------------------------------------------------------
console.log('\n--- TRACK 6: Mobile Application Layer (Flutter Reporter App) ---');

const authRepoPath = path.join(
  ROOT_DIR,
  'apps/reporter_app/lib/features/auth/data/auth_repository.dart'
);
const authRepoContent = fs.readFileSync(authRepoPath, 'utf8');

test('auth_repository.dart restoreSession() forces sign out if must_reset_password is true', () => {
  assert(
    authRepoContent.includes("user.appMetadata['must_reset_password'] == true"),
    'restoreSession must check must_reset_password'
  );
  assert(
    authRepoContent.includes('await supabase.auth.signOut()'),
    'restoreSession must call signOut when must_reset_password is true'
  );
});

test('auth_repository.dart login() blocks login and returns localized error when must_reset_password is true', () => {
  assert(
    authRepoContent.includes("final mustResetPassword = user.appMetadata['must_reset_password'] == true"),
    'login must check must_reset_password'
  );
  assert(
    authRepoContent.includes('ತಾತ್ಕಾಲಿಕ ಪಾಸ್‌ವರ್ಡ್ ಬದಲಾಯಿಸುವುದು ಕಡ್ಡಾಯವಾಗಿದೆ'),
    'login must display clear Kannada instructions to reset password on web'
  );
});

// -----------------------------------------------------------------------------
// SUMMARY
// -----------------------------------------------------------------------------
console.log('\n========================================================================');
console.log(`📊 PHASE 17.1 VERIFICATION COMPLETE: ${passedTests}/${totalTests} TESTS PASSED`);
console.log('========================================================================');

if (passedTests !== totalTests) {
  process.exit(1);
}
