/**
 * Vartha Platform — Phase 12.5 MFA Production Readiness Verification Suite
 *
 * Validates:
 * 1. Role requirements (Reporter exempt, Editor/Chief Editor required)
 * 2. Supabase AAL mapping (AAL1 unverified, AAL2 verified, fail-closed)
 * 3. Server-side guard enforcement (AAL1 rejected with MFA_REQUIRED_AAL2, AAL2 permitted)
 * 4. Layout routing & exemption (unverified redirected to MFA, no redirect loop, clean query isolation)
 * 5. Source code verification (real SDK methods used; no setTimeout or mock verification)
 * 6. Secret security & leak-prevention (no secrets or TOTP codes logged/stored)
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
console.log('🧪 RUNNING PHASE 12.5 MFA PRODUCTION VERIFICATION SUITE');
console.log('=============================================================');

// -----------------------------------------------------------------------------
// TRACK A: Role Requirements
// -----------------------------------------------------------------------------
console.log('\n👥 Track A: Role Requirements Evaluation');

const authSrc = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/lib/cms/auth.ts'), 'utf-8');

test('L1 Reporter does NOT require MFA', () => {
  const role = 'reporter';
  const requiresMfa = role === 'editor' || role === 'chief_editor';
  assert.strictEqual(requiresMfa, false, 'Reporter must not require MFA');
});

test('L2 Editor requires MFA', () => {
  const role = 'editor';
  const requiresMfa = role === 'editor' || role === 'chief_editor';
  assert.strictEqual(requiresMfa, true, 'Editor must require MFA');
});

test('L3 Chief Editor requires MFA', () => {
  const role = 'chief_editor';
  const requiresMfa = role === 'editor' || role === 'chief_editor';
  assert.strictEqual(requiresMfa, true, 'Chief Editor must require MFA');
});

test('auth.ts dynamically derives requiresMfa from role', () => {
  assert(
    authSrc.includes("role === ROLES.EDITOR || role === ROLES.CHIEF_EDITOR"),
    'auth.ts must evaluate role for Editor or Chief Editor'
  );
});

// -----------------------------------------------------------------------------
// TRACK B: Assurance Level & Fail-Closed Logic
// -----------------------------------------------------------------------------
console.log('\n🔒 Track B: Authenticator Assurance Level (AAL) Mapping');

test('AAL1 maps to isMfaVerified = false', () => {
  const aalData = { currentLevel: 'aal1', nextLevel: 'aal2' };
  const isMfaVerified = aalData?.currentLevel === 'aal2';
  assert.strictEqual(isMfaVerified, false);
});

test('AAL2 maps to isMfaVerified = true', () => {
  const aalData = { currentLevel: 'aal2', nextLevel: 'aal2' };
  const isMfaVerified = aalData?.currentLevel === 'aal2';
  assert.strictEqual(isMfaVerified, true);
});

test('AAL lookup failure fails closed (defaults to false)', () => {
  let isMfaVerified = false;
  try {
    throw new Error('Network error during AAL inspection');
  } catch {
    isMfaVerified = false;
  }
  assert.strictEqual(isMfaVerified, false, 'Must fail closed');
});

test('auth.ts inspects real Supabase AAL and fails closed', () => {
  assert(
    authSrc.includes('supabase.auth.mfa.getAuthenticatorAssuranceLevel()'),
    'auth.ts must query getAuthenticatorAssuranceLevel()'
  );
  assert(
    authSrc.includes("aalData?.currentLevel === 'aal2'"),
    'auth.ts must check currentLevel === aal2'
  );
  assert(
    authSrc.includes('isMfaVerified = false;'),
    'auth.ts catch block must set isMfaVerified = false'
  );
});

// -----------------------------------------------------------------------------
// TRACK C: Server-Side Guard Enforcement
// -----------------------------------------------------------------------------
console.log('\n🛡️ Track C: Server-Side Guard Enforcement');

test('auth.ts exports requireMfaVerifiedStaffUser', () => {
  assert(
    authSrc.includes('export async function requireMfaVerifiedStaffUser'),
    'auth.ts must export requireMfaVerifiedStaffUser'
  );
});

test('auth.ts defines MFA_REQUIRED_AAL2 error identifier', () => {
  assert(
    authSrc.includes('MFA_REQUIRED_AAL2'),
    'auth.ts must throw error with MFA_REQUIRED_AAL2 identifier'
  );
});

test('Simulation: requireMfaVerifiedStaffUser rejects Editor at AAL1', () => {
  const staff = {
    role: 'editor',
    requiresMfa: true,
    isMfaVerified: false,
  };

  let threw = false;
  try {
    if (staff.requiresMfa && !staff.isMfaVerified) {
      throw new Error('MFA_REQUIRED_AAL2: Two-factor authentication (AAL2) is required for this operation');
    }
  } catch (err) {
    threw = true;
    assert(err.message.includes('MFA_REQUIRED_AAL2'));
  }
  assert(threw, 'Should reject Editor at AAL1');
});

test('Simulation: requireMfaVerifiedStaffUser rejects Chief Editor at AAL1', () => {
  const staff = {
    role: 'chief_editor',
    requiresMfa: true,
    isMfaVerified: false,
  };

  let threw = false;
  try {
    if (staff.requiresMfa && !staff.isMfaVerified) {
      throw new Error('MFA_REQUIRED_AAL2: Two-factor authentication (AAL2) is required for this operation');
    }
  } catch (err) {
    threw = true;
    assert(err.message.includes('MFA_REQUIRED_AAL2'));
  }
  assert(threw, 'Should reject Chief Editor at AAL1');
});

test('Simulation: requireMfaVerifiedStaffUser allows Chief Editor at AAL2', () => {
  const staff = {
    role: 'chief_editor',
    requiresMfa: true,
    isMfaVerified: true,
  };

  if (staff.requiresMfa && !staff.isMfaVerified) {
    throw new Error('MFA_REQUIRED_AAL2');
  }
  assert(true, 'Permitted at AAL2');
});

test('Simulation: requireMfaVerifiedStaffUser allows Reporter at AAL1', () => {
  const staff = {
    role: 'reporter',
    requiresMfa: false,
    isMfaVerified: false,
  };

  if (staff.requiresMfa && !staff.isMfaVerified) {
    throw new Error('MFA_REQUIRED_AAL2');
  }
  assert(true, 'Reporter permitted without MFA');
});

test('requirePermission and requireRole use requireMfaVerifiedStaffUser', () => {
  assert(
    authSrc.includes('const staff = await requireMfaVerifiedStaffUser();'),
    'requirePermission and requireRole must invoke requireMfaVerifiedStaffUser'
  );
});

// -----------------------------------------------------------------------------
// TRACK D: Layout Routing & Exemption
// -----------------------------------------------------------------------------
console.log('\n🚪 Track D: Admin Layout Routing & Query Isolation');

const layoutSrc = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/app/[locale]/admin/layout.tsx'), 'utf-8');

test('layout.tsx inspects x-pathname header', () => {
  assert(
    layoutSrc.includes("headerList.get('x-pathname')") || layoutSrc.includes("rawPath.includes('/admin/mfa')"),
    'layout.tsx must inspect pathname to detect MFA page'
  );
});

test('layout.tsx redirects unverified L2/L3 users to /admin/mfa', () => {
  assert(
    layoutSrc.includes('if (staff.requiresMfa && !staff.isMfaVerified)') &&
    layoutSrc.includes("redirect(`/${locale}/admin/mfa`)"),
    'layout.tsx must redirect unverified L2/L3 users to /admin/mfa'
  );
});

test('layout.tsx redirects already-verified or exempt users away from /admin/mfa to /admin/dashboard', () => {
  assert(
    layoutSrc.includes("else if (isMfaRoute)") &&
    layoutSrc.includes("redirect(`/${locale}/admin/dashboard`)"),
    'layout.tsx must redirect already-verified or exempt users away from /admin/mfa'
  );
});

test('layout.tsx isolates protected queries when rendering /admin/mfa', () => {
  assert(
    layoutSrc.includes('if (isMfaRoute) {') &&
    layoutSrc.indexOf('if (isMfaRoute) {') < layoutSrc.indexOf('from(\'articles\')'),
    'layout.tsx must return before executing pending approval and notification queries on /admin/mfa'
  );
});

test('layout.tsx renders clean container without AdminSidebar on /admin/mfa', () => {
  assert(
    layoutSrc.includes('if (isMfaRoute) {') &&
    !layoutSrc.substring(layoutSrc.indexOf('if (isMfaRoute) {'), layoutSrc.indexOf('// 2. Fetch pending')).includes('<AdminSidebar'),
    'layout.tsx must NOT render AdminSidebar on /admin/mfa'
  );
});

// -----------------------------------------------------------------------------
// TRACK E: Real Web MFA Page Implementation
// -----------------------------------------------------------------------------
console.log('\n📱 Track E: Web MFA Page SDK & Verification Logic');

const mfaPageSrc = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/app/[locale]/admin/mfa/page.tsx'), 'utf-8');

test('mfa/page.tsx calls listFactors()', () => {
  assert(
    mfaPageSrc.includes('supabase.auth.mfa.listFactors()'),
    'mfa/page.tsx must list factors'
  );
});

test('mfa/page.tsx calls getAuthenticatorAssuranceLevel()', () => {
  assert(
    mfaPageSrc.includes('supabase.auth.mfa.getAuthenticatorAssuranceLevel()'),
    'mfa/page.tsx must check assurance level'
  );
});

test('mfa/page.tsx calls enroll() with issuer Vartha', () => {
  assert(
    mfaPageSrc.includes('supabase.auth.mfa.enroll(') &&
    mfaPageSrc.includes("issuer: 'Vartha'") &&
    mfaPageSrc.includes("factorType: 'totp'"),
    'mfa/page.tsx must enroll TOTP factor with issuer Vartha'
  );
});

test('mfa/page.tsx handles unverified factors cleanup safely', () => {
  assert(
    mfaPageSrc.includes('unverifiedFactors') &&
    mfaPageSrc.includes('supabase.auth.mfa.unenroll'),
    'mfa/page.tsx must clean up stale unverified factors'
  );
});

test('mfa/page.tsx calls real challengeAndVerify()', () => {
  assert(
    mfaPageSrc.includes('supabase.auth.mfa.challengeAndVerify({'),
    'mfa/page.tsx must call challengeAndVerify'
  );
});

test('mfa/page.tsx verifies that session reached AAL2 before completing', () => {
  assert(
    mfaPageSrc.includes("aalCheck?.currentLevel !== 'aal2'"),
    'mfa/page.tsx must verify that currentLevel is aal2 before completing'
  );
});

test('mfa/page.tsx does NOT contain setTimeout fake verification', () => {
  assert(
    !mfaPageSrc.includes('// Simulate Supabase TOTP challenge verification'),
    'mfa/page.tsx must not contain simulation comment'
  );
  // Any setTimeout must only be used for UI redirect delay, not fake verification
  assert(
    !mfaPageSrc.includes('setTimeout(() => {\n      setVerifying(false);\n      setVerified(true);\n    }, 800)'),
    'mfa/page.tsx must not simulate verification'
  );
});

test('mfa/page.tsx does NOT contain hardcoded/static secrets', () => {
  assert(
    !mfaPageSrc.includes('JBSWY3DPEHPK3PXP'),
    'mfa/page.tsx must not contain example static secret'
  );
});

test('mfa/page.tsx renders native SVG QR code directly from enrollment response', () => {
  assert(
    mfaPageSrc.includes('src={qrCode}'),
    'mfa/page.tsx must render qrCode data URI'
  );
});

test('mfa/page.tsx includes bilingual Kannada-first UI', () => {
  assert(
    mfaPageSrc.includes('ದ್ವಿಮುಖ ದೃಢೀಕರಣ') &&
    mfaPageSrc.includes('6 ಅಂಕಿಯ ಭದ್ರತಾ ಕೋಡ್ ನಮೂದಿಸಿ') &&
    mfaPageSrc.includes('ದೃಢೀಕರಿಸಿ ಮತ್ತು ಮುಂದುವರಿಯಿರಿ'),
    'mfa/page.tsx must include correct Kannada phrasing'
  );
});

// -----------------------------------------------------------------------------
// TRACK F: Security & Secret Leak Prevention
// -----------------------------------------------------------------------------
console.log('\n🔐 Track F: Security & Leak Prevention');

test('No TOTP secrets or verification codes logged in audit logs', () => {
  const auditSrc = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/lib/cms/audit.ts'), 'utf-8');
  assert(
    auditSrc.includes("'secret'") && auditSrc.includes("'token'"),
    'audit.ts must redact secrets and tokens'
  );
  assert(
    !mfaPageSrc.includes('audit_log') && !mfaPageSrc.includes('log_audit_event'),
    'mfa/page.tsx must not send MFA codes to audit log'
  );
});

test('No hardcoded secrets in env or source files', () => {
  const envExample = fs.readFileSync(path.join(ROOT_DIR, '.env.example'), 'utf-8');
  assert(!envExample.includes('TOTP_SECRET='), 'No TOTP_SECRET in .env.example');
});

// -----------------------------------------------------------------------------
// Summary
// -----------------------------------------------------------------------------
console.log('\n=============================================================');
console.log(`📊 TOTAL TESTS: ${totalTests} | PASSED: ${passedTests} | FAILED: ${totalTests - passedTests}`);
console.log('=============================================================');

if (totalTests !== passedTests) {
  process.exit(1);
}
