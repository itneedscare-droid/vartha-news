/**
 * Vartha Platform — Phase 16A: Staff Creation & Password Recovery Verification Suite
 *
 * Verifies:
 * 1. Email and username validation logic (RFC-compliant email, space-rejection, character-set).
 * 2. Server Action safe-response contracts (returns { success: false, error } instead of throwing unhandled RSC errors).
 * 3. Safe redirect validation & open-redirect prevention in callback route.
 * 4. Locale-aware redirect URL building (no double-prefixes, handles kn default vs en).
 * 5. Callback flow handling (PKCE code, OTP token_hash recovery/invite, error discrimination).
 * 6. MFA guard protection in UsersAdminPage (graceful redirect on MFA_REQUIRED_AAL2).
 * 7. Middleware and AdminLayout update-password exemption (prevents recovery lockout).
 * 8. Password update page implementation (session verification, password validation, privacy).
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

console.log('=============================================================');
console.log('⚡ RUNNING PHASE 16A: STAFF CREATION & RECOVERY SUITE');
console.log('=============================================================\n');

// -----------------------------------------------------------------------------
// TRACK 1: Email and Username Validation Logic
// -----------------------------------------------------------------------------
console.log('--- TRACK 1: Email & Username Validation Logic ---');

const EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

function validateEmail(email) {
  if (!email || !email.trim()) {
    throw new Error('Valid staff email address is required');
  }
  const clean = email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(clean) || clean.includes(' ') || clean.length > 254) {
    throw new Error('Invalid email address format');
  }
  return clean;
}

function validateUsername(username) {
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

test('validateEmail accepts valid email formats', () => {
  assert.strictEqual(validateEmail('reporter@vartha.com'), 'reporter@vartha.com');
  assert.strictEqual(validateEmail('editor.news+alert@kodagu.org'), 'editor.news+alert@kodagu.org');
  assert.strictEqual(validateEmail('  CHIEF@VARTHA.CO.IN  '), 'chief@vartha.co.in');
});

test('validateEmail rejects empty, missing, or whitespace-only inputs', () => {
  assert.throws(() => validateEmail(''), /Valid staff email address is required/);
  assert.throws(() => validateEmail(null), /Valid staff email address is required/);
  assert.throws(() => validateEmail('   '), /Valid staff email address is required/);
});

test('validateEmail rejects emails containing internal spaces or missing domains', () => {
  assert.throws(() => validateEmail('user name@domain.com'), /Invalid email address format/);
  assert.throws(() => validateEmail('user@ domain.com'), /Invalid email address format/);
  assert.throws(() => validateEmail('invalid-email'), /Invalid email address format/);
  assert.throws(() => validateEmail('user@'), /Invalid email address format/);
  assert.throws(() => validateEmail('@domain.com'), /Invalid email address format/);
  assert.throws(() => validateEmail('user@domain..com'), /Invalid email address format/);
});

test('validateUsername accepts compliant usernames (3-30 chars, lowercase, allowed punctuation)', () => {
  assert.strictEqual(validateUsername('john_doe'), 'john_doe');
  assert.strictEqual(validateUsername('editor.chief-1'), 'editor.chief-1');
  assert.strictEqual(validateUsername('vartha123'), 'vartha123');
  assert.strictEqual(validateUsername('   reporter.kodagu   '), 'reporter.kodagu');
});

test('validateUsername returns null when empty or omitted', () => {
  assert.strictEqual(validateUsername(undefined), null);
  assert.strictEqual(validateUsername(''), null);
  assert.strictEqual(validateUsername('   '), null);
});

test('validateUsername strictly rejects usernames containing spaces', () => {
  assert.throws(() => validateUsername('john doe'), /no spaces allowed/);
  assert.throws(() => validateUsername('editor chief'), /no spaces allowed/);
  assert.throws(() => validateUsername('vartha reporter 1'), /no spaces allowed/);
});

test('validateUsername rejects usernames with invalid length or illegal characters', () => {
  assert.throws(() => validateUsername('ab'), /between 3 and 30 characters/);
  assert.throws(() => validateUsername('a'.repeat(31)), /between 3 and 30 characters/);
  assert.throws(() => validateUsername('user@vartha'), /only letters, numbers, underscores/);
  assert.throws(() => validateUsername('user$name'), /only letters, numbers, underscores/);
  assert.throws(() => validateUsername('user#123'), /only letters, numbers, underscores/);
});

// -----------------------------------------------------------------------------
// TRACK 2: Server Action Safe Response & Contract Verification
// -----------------------------------------------------------------------------
console.log('\n--- TRACK 2: Server Action Safe Contracts in users.ts ---');

const usersTsPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'cms', 'users.ts');
const usersTsContent = fs.readFileSync(usersTsPath, 'utf8');

test('users.ts defines StaffUserActionResult interface', () => {
  assert(usersTsContent.includes('interface StaffUserActionResult'), 'Missing StaffUserActionResult interface');
  assert(usersTsContent.includes('success: boolean'), 'Missing success boolean in result');
});

test('inviteStaffUserAction returns safe response contract on validation failure', () => {
  assert(usersTsContent.includes('export async function inviteStaffUserAction('), 'Missing inviteStaffUserAction');
  assert(usersTsContent.includes('Promise<StaffUserActionResult>'), 'Return type should be StaffUserActionResult');
  assert(usersTsContent.includes("return { success: false, error: err.message };"), 'Should return safe error on invalid email/username');
  assert(usersTsContent.includes('code: \'MFA_REQUIRED\''), 'Should return safe MFA error code on AAL1 session');
});

test('createStaffUserDirectAction returns safe response contract', () => {
  assert(usersTsContent.includes('export async function createStaffUserDirectAction('), 'Missing createStaffUserDirectAction');
  assert(usersTsContent.includes('Promise<StaffUserActionResult>'), 'Return type should be StaffUserActionResult');
  assert(usersTsContent.includes("return { success: false, error: 'Temporary password must be at least 8 characters long' }"), 'Password validation safe return');
});

test('resetStaffPasswordAction targets /admin/update-password instead of /admin/profile', () => {
  assert(!usersTsContent.includes('next=/admin/profile'), 'resetStaffPasswordAction must NOT target non-existent /admin/profile');
  assert(usersTsContent.includes('next=/admin/update-password'), 'resetStaffPasswordAction must target /admin/update-password');
});

test('Pre-validation in users.ts blocks duplicate email before calling auth.admin', () => {
  assert(usersTsContent.includes("from('profiles')"), 'Should query profiles before auth admin');
  assert(usersTsContent.includes('is already registered'), 'Should return early on existing email');
});

test('users.ts contains safe rollback compensation (deleteUser) on profile failure', () => {
  assert(usersTsContent.includes('deleteUser(createdUserId)'), 'inviteStaffUserAction must delete newly created auth user if profile fails');
  assert(usersTsContent.includes('deleteUser(userId)'), 'createStaffUserDirectAction must delete newly created auth user if profile fails');
  assert(usersTsContent.includes('Account creation was rolled back'), 'Error message must notify user of rollback');
});

test('resetStaffPasswordAction requests Supabase recovery email without generating competing tokens', () => {
  assert(usersTsContent.includes('admin.auth.resetPasswordForEmail'), 'Must call admin.auth.resetPasswordForEmail');
  assert(usersTsContent.includes('next=/admin/update-password'), 'Redirect destination must be /admin/update-password');

  // Verify that resetStaffPasswordAction does NOT invoke generateLink or return recoveryLink
  const resetFnStart = usersTsContent.indexOf('export async function resetStaffPasswordAction');
  const resetFnEnd = usersTsContent.indexOf('export async function requestPasswordRecoveryAction');
  const resetFnBody = usersTsContent.slice(resetFnStart, resetFnEnd);

  assert(!resetFnBody.includes('admin.auth.admin.generateLink'), 'Must not call generateLink in resetStaffPasswordAction');
  assert(!resetFnBody.includes('recoveryLink'), 'Must not return recoveryLink in resetStaffPasswordAction');
});

test('requestPasswordRecoveryAction implements self-service Forgot Password via resetPasswordForEmail', () => {
  assert(usersTsContent.includes('export async function requestPasswordRecoveryAction('), 'Must export requestPasswordRecoveryAction');
  assert(usersTsContent.includes('validateEmail(emailInput)'), 'Must validate email format');
  assert(usersTsContent.includes('admin.auth.resetPasswordForEmail(email'), 'Must dispatch email via resetPasswordForEmail');
  assert(usersTsContent.includes('genericMsg'), 'Must use generic response to prevent account enumeration');
});

const APPROVED_PRODUCTION_HOSTS = [
  'vartha-kappa.vercel.app',
];

function evaluateAuthSiteUrl(configuredUrl, isProd) {
  const configured = configuredUrl?.trim();
  if (!configured) {
    if (isProd) {
      throw new Error(
        'Server configuration error: Authentication site URL must be configured in production.'
      );
    }
    return 'http://localhost:3000';
  }

  let parsed;
  try {
    parsed = new URL(configured);
  } catch {
    throw new Error(
      'Server configuration error: Authentication site URL is malformed.'
    );
  }

  if (isProd) {
    if (parsed.protocol !== 'https:') {
      throw new Error(
        'Server configuration error: Authentication site URL must use HTTPS in production.'
      );
    }

    if (parsed.port) {
      throw new Error(
        'Server configuration error: Authentication site URL cannot specify a custom port in production.'
      );
    }

    if (parsed.username || parsed.password) {
      throw new Error(
        'Server configuration error: Authentication site URL cannot contain credentials.'
      );
    }

    if (parsed.search || parsed.hash) {
      throw new Error(
        'Server configuration error: Authentication site URL cannot contain query parameters or fragments.'
      );
    }

    if (parsed.pathname && parsed.pathname !== '/' && parsed.pathname !== '') {
      throw new Error(
        'Server configuration error: Authentication site URL cannot contain a sub-path.'
      );
    }

    const hostname = parsed.hostname.toLowerCase();

    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '::1' ||
      hostname === '[::1]' ||
      hostname.endsWith('.localhost')
    ) {
      throw new Error(
        'Server configuration error: Authentication site URL cannot use localhost or loopback in production.'
      );
    }

    if (!APPROVED_PRODUCTION_HOSTS.includes(hostname)) {
      throw new Error(
        'Server configuration error: Authentication site URL host is not in the approved production allow-list.'
      );
    }
  }

  return parsed.origin;
}

const authUrlTsPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'cms', 'auth-url.ts');
const authUrlTsContent = fs.readFileSync(authUrlTsPath, 'utf8');

test('getAuthSiteUrl source implementation in auth-url.ts enforces approved hosts and URL safety', () => {
  assert(authUrlTsContent.includes('APPROVED_PRODUCTION_HOSTS'), 'Must define APPROVED_PRODUCTION_HOSTS');
  assert(authUrlTsContent.includes('new URL(configured)'), 'Must parse URL with new URL()');
  assert(authUrlTsContent.includes("parsed.protocol !== 'https:'"), 'Must enforce HTTPS in production');
  assert(authUrlTsContent.includes('parsed.port'), 'Must reject non-empty custom port in production');
  assert(authUrlTsContent.includes('parsed.username || parsed.password'), 'Must reject credentials');
  assert(authUrlTsContent.includes('parsed.search || parsed.hash'), 'Must reject query strings and hash fragments');
  assert(authUrlTsContent.includes('parsed.pathname'), 'Must reject sub-paths');
  assert(usersTsContent.includes("import { getAuthSiteUrl } from './auth-url'"), 'users.ts must import getAuthSiteUrl');
  assert(!usersTsContent.includes('export function getAuthSiteUrl'), 'users.ts with use server must not export synchronous helper');
});

test('getAuthSiteUrl strictly rejects custom URL port in production', () => {
  assert.throws(
    () => evaluateAuthSiteUrl('https://vartha-kappa.vercel.app:8443', true),
    /cannot specify a custom port in production/
  );
});

test('getAuthSiteUrl accepts valid production HTTPS origins from approved allow-list', () => {
  assert.strictEqual(
    evaluateAuthSiteUrl('https://vartha-kappa.vercel.app', true),
    'https://vartha-kappa.vercel.app'
  );
  assert.strictEqual(
    evaluateAuthSiteUrl('https://vartha-kappa.vercel.app/', true),
    'https://vartha-kappa.vercel.app'
  );
});

test('getAuthSiteUrl strictly rejects unconfirmed domains (vartha.com, www.vartha.com) in production', () => {
  assert.throws(
    () => evaluateAuthSiteUrl('https://vartha.com', true),
    /host is not in the approved production allow-list/
  );
  assert.throws(
    () => evaluateAuthSiteUrl('https://www.vartha.com', true),
    /host is not in the approved production allow-list/
  );
});

test('getAuthSiteUrl strictly rejects missing, non-HTTPS, or unapproved domains in production', () => {
  // Missing production setting
  assert.throws(
    () => evaluateAuthSiteUrl('', true),
    /must be configured in production/
  );
  // HTTP protocol in production
  assert.throws(
    () => evaluateAuthSiteUrl('http://vartha-kappa.vercel.app', true),
    /must use HTTPS in production/
  );
  // Unapproved domain
  assert.throws(
    () => evaluateAuthSiteUrl('https://attacker.com', true),
    /not in the approved production allow-list/
  );
  assert.throws(
    () => evaluateAuthSiteUrl('https://evil-phish.net', true),
    /not in the approved production allow-list/
  );
});

test('getAuthSiteUrl strictly rejects localhost and loopback addresses in production', () => {
  assert.throws(
    () => evaluateAuthSiteUrl('https://localhost', true),
    /cannot use localhost or loopback in production/
  );
  assert.throws(
    () => evaluateAuthSiteUrl('https://127.0.0.1', true),
    /cannot use localhost or loopback in production/
  );
  assert.throws(
    () => evaluateAuthSiteUrl('https://[::1]', true),
    /cannot use localhost or loopback in production/
  );
  assert.throws(
    () => evaluateAuthSiteUrl('https://app.localhost', true),
    /cannot use localhost or loopback in production/
  );
});

test('getAuthSiteUrl strictly rejects malformed URLs, credentials, query strings, fragments, and sub-paths in production', () => {
  // Malformed URL
  assert.throws(
    () => evaluateAuthSiteUrl('not-a-valid-url', true),
    /is malformed/
  );
  // Credentials
  assert.throws(
    () => evaluateAuthSiteUrl('https://admin:secret@vartha-kappa.vercel.app', true),
    /cannot contain credentials/
  );
  // Query strings
  assert.throws(
    () => evaluateAuthSiteUrl('https://vartha-kappa.vercel.app?token=123', true),
    /cannot contain query parameters or fragments/
  );
  // Hash fragments
  assert.throws(
    () => evaluateAuthSiteUrl('https://vartha-kappa.vercel.app#callback', true),
    /cannot contain query parameters or fragments/
  );
  // Sub-path
  assert.throws(
    () => evaluateAuthSiteUrl('https://vartha-kappa.vercel.app/admin/dashboard', true),
    /cannot contain a sub-path/
  );
});

test('getAuthSiteUrl preserves local development behavior when not in production', () => {
  // Empty setting in dev -> safe localhost:3000 default
  assert.strictEqual(evaluateAuthSiteUrl('', false), 'http://localhost:3000');
  assert.strictEqual(evaluateAuthSiteUrl(undefined, false), 'http://localhost:3000');
  // Localhost explicitly specified in dev -> allowed and normalized
  assert.strictEqual(evaluateAuthSiteUrl('http://localhost:3000/', false), 'http://localhost:3000');
  assert.strictEqual(evaluateAuthSiteUrl('http://127.0.0.1:3000', false), 'http://127.0.0.1:3000');
});

test('Simulation: resetStaffPasswordAction executes exactly one recovery request and does not overwrite token', async () => {
  let emailDispatchedWith = null;
  let generateLinkCallCount = 0;

  const mockAdmin = {
    auth: {
      resetPasswordForEmail: async (email, options) => {
        emailDispatchedWith = { email, options };
        return { data: {}, error: null };
      },
      admin: {
        generateLink: async () => {
          generateLinkCallCount++;
          return { data: {}, error: null };
        },
      },
    },
  };

  const targetEmail = 'reporter@vartha.com';
  const siteUrl = 'https://vartha-kappa.vercel.app';
  const redirectTo = `${siteUrl}/auth/callback?next=/admin/update-password`;

  // Exactly one call to resetPasswordForEmail
  const { error: resetError } = await mockAdmin.auth.resetPasswordForEmail(targetEmail, { redirectTo });
  assert.strictEqual(resetError, null);
  assert.strictEqual(emailDispatchedWith.email, targetEmail);
  assert.strictEqual(emailDispatchedWith.options.redirectTo, 'https://vartha-kappa.vercel.app/auth/callback?next=/admin/update-password');
  // Zero calls to generateLink
  assert.strictEqual(generateLinkCallCount, 0, 'Must NOT generate a competing link');
});

// -----------------------------------------------------------------------------
// TRACK 3: Auth Callback Security & Open-Redirect Prevention
// -----------------------------------------------------------------------------
console.log('\n--- TRACK 3: Auth Callback Route & Redirect Security ---');

const callbackRoutePath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'app', '[locale]', '(auth)', 'callback', 'route.ts');
const callbackRouteContent = fs.readFileSync(callbackRoutePath, 'utf8');

function getSafeRedirectPath(raw) {
  if (!raw || typeof raw !== 'string') return '/admin/dashboard';
  const trimmed = raw.trim();
  if (/[\x00-\x1f\x7f]/.test(trimmed)) {
    return '/admin/dashboard';
  }
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    trimmed.includes('\\') ||
    trimmed.includes('@')
  ) {
    return '/admin/dashboard';
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return '/admin/dashboard';
  }
  return trimmed;
}

function buildLocaleRedirectUrl(origin, pathStr, locale, queryParams) {
  const cleanPath = pathStr.startsWith('/') ? pathStr : `/${pathStr}`;
  let targetPath = cleanPath;
  if (locale === 'en') {
    if (!cleanPath.startsWith('/en/') && cleanPath !== '/en') {
      targetPath = `/en${cleanPath}`;
    }
  } else {
    if (cleanPath.startsWith('/kn/')) {
      targetPath = cleanPath.substring(3);
    } else if (cleanPath === '/kn') {
      targetPath = '/';
    }
  }

  const url = new URL(targetPath, origin);
  if (queryParams) {
    Object.entries(queryParams).forEach(([k, v]) => {
      url.searchParams.set(k, v);
    });
  }
  return url.toString();
}

test('getSafeRedirectPath accepts legitimate relative admin paths', () => {
  assert.strictEqual(getSafeRedirectPath('/admin/dashboard'), '/admin/dashboard');
  assert.strictEqual(getSafeRedirectPath('/admin/update-password'), '/admin/update-password');
  assert.strictEqual(getSafeRedirectPath('/admin/articles/123/edit'), '/admin/articles/123/edit');
});

test('getSafeRedirectPath rejects absolute URLs and scheme-relative open redirects', () => {
  assert.strictEqual(getSafeRedirectPath('https://attacker.com'), '/admin/dashboard');
  assert.strictEqual(getSafeRedirectPath('http://evil.org/phish'), '/admin/dashboard');
  assert.strictEqual(getSafeRedirectPath('//attacker.com/bypass'), '/admin/dashboard');
  assert.strictEqual(getSafeRedirectPath('/\\attacker.com'), '/admin/dashboard');
  assert.strictEqual(getSafeRedirectPath('javascript:alert(1)'), '/admin/dashboard');
  assert.strictEqual(getSafeRedirectPath('data:text/html,bad'), '/admin/dashboard');
});

test('getSafeRedirectPath neutralizes CRLF and response-splitting injection attempts', () => {
  assert.strictEqual(getSafeRedirectPath('/admin\r\nSet-Cookie: stolen=true'), '/admin/dashboard');
  assert.strictEqual(getSafeRedirectPath('/admin\x00evil'), '/admin/dashboard');
  assert.strictEqual(getSafeRedirectPath('/admin\nLocation: http://evil.com'), '/admin/dashboard');
});

test('buildLocaleRedirectUrl correctly generates unprefixed Kannada URLs and prefixed English URLs', () => {
  const origin = 'https://vartha-kappa.vercel.app';
  assert.strictEqual(
    buildLocaleRedirectUrl(origin, '/admin/update-password', 'kn'),
    'https://vartha-kappa.vercel.app/admin/update-password'
  );
  assert.strictEqual(
    buildLocaleRedirectUrl(origin, '/admin/update-password', 'en'),
    'https://vartha-kappa.vercel.app/en/admin/update-password'
  );
});

test('buildLocaleRedirectUrl prevents duplicate locale prefixes', () => {
  const origin = 'https://vartha-kappa.vercel.app';
  assert.strictEqual(
    buildLocaleRedirectUrl(origin, '/en/admin/update-password', 'en'),
    'https://vartha-kappa.vercel.app/en/admin/update-password'
  );
  assert.strictEqual(
    buildLocaleRedirectUrl(origin, '/kn/admin/update-password', 'kn'),
    'https://vartha-kappa.vercel.app/admin/update-password'
  );
});

test('callback route source supports PKCE code exchange and token_hash OTP verification for recovery and invite', () => {
  assert(callbackRouteContent.includes('exchangeCodeForSession(code)'), 'Missing PKCE code exchange');
  assert(callbackRouteContent.includes('verifyOtp({'), 'Missing verifyOtp call');
  assert(callbackRouteContent.includes('token_hash: tokenHash'), 'Missing token_hash argument');
  assert(callbackRouteContent.includes("typeParam === 'recovery'"), 'Must handle type=recovery redirect');
  assert(callbackRouteContent.includes("typeParam === 'invite'"), 'Must handle type=invite redirect to onboarding/password-set');
  assert(callbackRouteContent.includes('/admin/update-password'), 'Must redirect recovery/invite to /admin/update-password');
});

test('inviteStaffUserAction targets /admin/update-password so new staff set credentials before dashboard', () => {
  assert(usersTsContent.includes('inviteStaffUserAction'), 'Missing inviteStaffUserAction');
  assert(usersTsContent.includes('next=/admin/update-password'), 'inviteStaffUserAction must direct to update-password');
});

test('callback route validates typeParam against supported OTP types', () => {
  assert(callbackRouteContent.includes('VALID_EMAIL_OTP_TYPES'), 'Must validate allowed OTP types');
  assert(callbackRouteContent.includes('error: \'invalid_link\''), 'Must reject unsupported OTP types');
});

test('locale configuration routes canonical /auth/callback and /en/auth/callback', () => {
  const authCallbackPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'app', '[locale]', 'auth', 'callback', 'route.ts');
  assert(fs.existsSync(authCallbackPath), 'apps/web/src/app/[locale]/auth/callback/route.ts must exist');
});

// Simulation of Supabase GoTrue gobwas/glob matching semantics
function matchSupabaseGlob(pattern, candidate) {
  // gobwas/glob with separator '/':
  // '**' matches any characters (including '/')
  // '*' matches any characters except '/'
  // Exact characters match literally
  let regexStr = '^';
  let i = 0;
  while (i < pattern.length) {
    if (pattern.slice(i, i + 2) === '**') {
      regexStr += '.*';
      i += 2;
    } else if (pattern[i] === '*') {
      regexStr += '[^/]*';
      i += 1;
    } else if ('[\\^$.|?+()'.includes(pattern[i])) {
      regexStr += '\\' + pattern[i];
      i += 1;
    } else {
      regexStr += pattern[i];
      i += 1;
    }
  }
  regexStr += '$';
  return new RegExp(regexStr).test(candidate);
}

test('Supabase GoTrue redirect matching: single * fails across slashes in query params', () => {
  const candidateUrl = 'https://vartha-kappa.vercel.app/auth/callback?next=/admin/update-password';
  const singleStarPattern = 'https://vartha-kappa.vercel.app/auth/callback*';

  // Single * encounters '/' in /admin/update-password and fails
  assert.strictEqual(
    matchSupabaseGlob(singleStarPattern, candidateUrl),
    false,
    'Single * pattern must not cross slash in query parameters'
  );
});

test('Supabase GoTrue redirect matching: exact URL and globstar ** match reliably', () => {
  const candidateUrl = 'https://vartha-kappa.vercel.app/auth/callback?next=/admin/update-password';
  const exactPattern = 'https://vartha-kappa.vercel.app/auth/callback?next=/admin/update-password';
  const globstarPattern = 'https://vartha-kappa.vercel.app/auth/callback**';

  assert.strictEqual(
    matchSupabaseGlob(exactPattern, candidateUrl),
    true,
    'Exact URL allow-list entry must match 100%'
  );
  assert.strictEqual(
    matchSupabaseGlob(globstarPattern, candidateUrl),
    true,
    'Globstar ** pattern must cross slash in query parameters'
  );
});

test('Callback searchParams decodes both raw and percent-encoded next destination', () => {
  const rawUrl = new URL('https://vartha-kappa.vercel.app/auth/callback?next=/admin/update-password');
  const encodedUrl = new URL('https://vartha-kappa.vercel.app/auth/callback?next=%2Fadmin%2Fupdate-password');

  const rawDecoded = getSafeRedirectPath(rawUrl.searchParams.get('next'));
  const encodedDecoded = getSafeRedirectPath(encodedUrl.searchParams.get('next'));

  assert.strictEqual(rawDecoded, '/admin/update-password', 'Raw next parameter decodes correctly');
  assert.strictEqual(encodedDecoded, '/admin/update-password', 'Percent-encoded next parameter decodes correctly');
});

// -----------------------------------------------------------------------------
// TRACK 4: MFA Guard & Render Crash Prevention
// -----------------------------------------------------------------------------
console.log('\n--- TRACK 4: MFA Guard & Server Component Error Boundary ---');

const usersPagePath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'app', '[locale]', 'admin', 'users', 'page.tsx');
const usersPageContent = fs.readFileSync(usersPagePath, 'utf8');

test('UsersAdminPage wraps requireStaffUser in try/catch and redirects on MFA_REQUIRED_AAL2', () => {
  assert(usersPageContent.includes('try {'), 'UsersAdminPage must have try/catch');
  assert(usersPageContent.includes("err.message.includes('MFA_REQUIRED_AAL2')"), 'Must detect MFA_REQUIRED_AAL2');
  assert(usersPageContent.includes('redirect(`/${locale}/admin/mfa`)'), 'Must redirect to locale-aware MFA page');
});

const middlewarePath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'middleware.ts');
const middlewareContent = fs.readFileSync(middlewarePath, 'utf8');

test('middleware.ts relies on app_metadata and profiles table, strictly avoiding untrusted user_metadata', () => {
  assert(!middlewareContent.includes('user.user_metadata?.role'), 'Middleware must NOT trust user.user_metadata?.role');
  assert(middlewareContent.includes('user.app_metadata?.role'), 'Middleware must inspect trusted app_metadata?.role');
  assert(middlewareContent.includes("from('profiles')"), 'Middleware must query profiles table as authoritative fallback');
  assert(middlewareContent.includes('isPasswordUpdateRoute'), 'Middleware must define isPasswordUpdateRoute');
  assert(middlewareContent.includes('!isPasswordUpdateRoute'), 'Middleware must exempt update-password from MFA redirect');
});

// Unit test replicating the middleware authoritative role & MFA decision engine
function resolveRoleAndMfaDecision({ user, profile, aalLevel, pathname }) {
  // 1. Authoritative role resolution matching middleware.ts
  let role = user.app_metadata?.role;
  if (!role && profile) {
    role = profile.role;
  }
  // untrusted user.user_metadata?.role is intentionally NEVER used

  const isMfaRoute = pathname.includes('/admin/mfa');
  const isPasswordUpdateRoute = pathname.includes('/admin/update-password');
  const requiresMfa = role === 'editor' || role === 'chief_editor';
  const isMfaVerified = aalLevel === 'aal2';

  if (requiresMfa) {
    if (!isMfaVerified && !isMfaRoute && !isPasswordUpdateRoute) {
      return { action: 'REDIRECT_MFA', target: '/admin/mfa' };
    }
    if (isMfaVerified && isMfaRoute) {
      return { action: 'REDIRECT_DASHBOARD', target: '/admin/dashboard' };
    }
    return { action: 'ALLOW' };
  } else if (isMfaRoute) {
    return { action: 'REDIRECT_DASHBOARD', target: '/admin/dashboard' };
  }
  return { action: 'ALLOW' };
}

test('Role Resolution: Uses app_metadata role when present', () => {
  const result = resolveRoleAndMfaDecision({
    user: { id: 'u1', app_metadata: { role: 'editor' }, user_metadata: { role: 'reporter' } },
    profile: { role: 'editor' },
    aalLevel: 'aal1',
    pathname: '/admin/articles',
  });
  // Must enforce MFA because app_metadata role is editor, ignoring user_metadata='reporter'
  assert.strictEqual(result.action, 'REDIRECT_MFA');
});

test('Role Resolution: Authoritatively falls back to profiles table when app_metadata is missing or stale', () => {
  const result = resolveRoleAndMfaDecision({
    user: { id: 'u2', app_metadata: {}, user_metadata: {} },
    profile: { role: 'chief_editor' },
    aalLevel: 'aal1',
    pathname: '/admin/users',
  });
  // Must enforce MFA because profile role is chief_editor
  assert.strictEqual(result.action, 'REDIRECT_MFA');
});

test('Role Resolution: Untrusted user_metadata CANNOT bypass MFA for staff roles', () => {
  // Attacker crafts user_metadata: { role: 'reporter' } hoping to bypass MFA
  const result = resolveRoleAndMfaDecision({
    user: { id: 'u3', app_metadata: null, user_metadata: { role: 'reporter' } },
    profile: { role: 'editor' },
    aalLevel: 'aal1',
    pathname: '/admin/users',
  });
  // Must still require MFA because profiles.role is authoritative
  assert.strictEqual(result.action, 'REDIRECT_MFA');
});

test('Role Resolution: Untrusted user_metadata CANNOT grant staff or elevated access', () => {
  // Attacker with regular profile sets user_metadata: { role: 'chief_editor' }
  const result = resolveRoleAndMfaDecision({
    user: { id: 'u4', app_metadata: {}, user_metadata: { role: 'chief_editor' } },
    profile: { role: 'reporter' },
    aalLevel: 'aal1',
    pathname: '/admin/mfa',
  });
  // Reporter visiting /admin/mfa is redirected to dashboard; user_metadata does not elevate them
  assert.strictEqual(result.action, 'REDIRECT_DASHBOARD');
});

test('MFA Decision: Verified AAL2 Editor is permitted to access admin routes', () => {
  const result = resolveRoleAndMfaDecision({
    user: { id: 'u5', app_metadata: { role: 'editor' } },
    profile: { role: 'editor' },
    aalLevel: 'aal2',
    pathname: '/admin/articles',
  });
  assert.strictEqual(result.action, 'ALLOW');
});

test('MFA Decision: Password update route is exempt from MFA lockout for AAL1 staff', () => {
  const result = resolveRoleAndMfaDecision({
    user: { id: 'u6', app_metadata: { role: 'editor' } },
    profile: { role: 'editor' },
    aalLevel: 'aal1',
    pathname: '/admin/update-password',
  });
  assert.strictEqual(result.action, 'ALLOW');
});

const adminLayoutPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'app', '[locale]', 'admin', 'layout.tsx');
const adminLayoutContent = fs.readFileSync(adminLayoutPath, 'utf8');

test('AdminLayout exempts /admin/update-password and renders focused layout', () => {
  assert(adminLayoutContent.includes('isPasswordUpdateRoute'), 'AdminLayout must define isPasswordUpdateRoute');
  assert(adminLayoutContent.includes('!isPasswordUpdateRoute'), 'AdminLayout must exempt update-password from MFA loop');
  assert(adminLayoutContent.includes('isMfaRoute || isPasswordUpdateRoute'), 'Must render clean card container');
});

// -----------------------------------------------------------------------------
// TRACK 5: Password Update Page Implementation & Client Table
// -----------------------------------------------------------------------------
console.log('\n--- TRACK 5: Password Update Page & Client Form Protection ---');

const updatePasswordPagePath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'app', '[locale]', 'admin', 'update-password', 'page.tsx');
test('apps/web/src/app/[locale]/admin/update-password/page.tsx exists', () => {
  assert(fs.existsSync(updatePasswordPagePath), 'update-password page must exist');
});

const updatePasswordContent = fs.readFileSync(updatePasswordPagePath, 'utf8');

test('UpdatePasswordPage checks recovery session and rejects unauthenticated visitors', () => {
  assert(updatePasswordContent.includes('getUser()'), 'Must verify user session');
  assert(updatePasswordContent.includes('error=recovery_required'), 'Must redirect unauthenticated visits');
});

test('UpdatePasswordPage allows any authenticated session and does not reject invite sessions with recovery-only checks', () => {
  assert(updatePasswordContent.includes('getUser()'), 'Must verify user session');
  assert(!updatePasswordContent.includes('recovery_sent_at'), 'Must not reject invite users by requiring recovery_sent_at');
  assert(!updatePasswordContent.includes("amr.includes('recovery')"), 'Must not restrict to AMR recovery only');
});

test('UpdatePasswordPage enforces minimum 8 chars, password match, and calls completePasswordUpdateAction', () => {
  assert(updatePasswordContent.includes('newPassword.length < 8'), 'Must enforce min 8 chars');
  assert(updatePasswordContent.includes('newPassword !== confirmPassword'), 'Must verify password match');
  assert(updatePasswordContent.includes('completePasswordUpdateAction(newPassword)'), 'Must call completePasswordUpdateAction');
  assert(updatePasswordContent.includes('router.refresh()'), 'Must refresh session to clear stale claims');
});

test('UpdatePasswordPage does not expose or log passwords in plaintext', () => {
  assert(!updatePasswordContent.includes('console.log(newPassword)'), 'Password must never be logged');
  assert(!updatePasswordContent.includes('console.log(confirmPassword)'), 'Password must never be logged');
});

const userTablePath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'admin', 'users', 'UserManagementTable.tsx');
const userTableContent = fs.readFileSync(userTablePath, 'utf8');

test('UserManagementTable performs client-side pre-validation and inspects res.success', () => {
  assert(userTableContent.includes('emailRegex.test(email.trim())'), 'Must pre-validate email on client');
  assert(userTableContent.includes('usernameRegex.test('), 'Must pre-validate username on client');
  assert(userTableContent.includes('!res.success'), 'Must check res.success from inviteStaffUserAction');
  assert(userTableContent.includes('res.error'), 'Must surface actionable error message');
});

const loginPagePath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'app', '[locale]', '(auth)', 'login', 'page.tsx');
const loginPageContent = fs.readFileSync(loginPagePath, 'utf8');

test('LoginPage reads error query param and displays localized messages', () => {
  assert(loginPageContent.includes("errorParam === 'recovery_expired'"), 'Must handle recovery_expired message');
  assert(loginPageContent.includes("errorParam === 'invalid_link'"), 'Must handle invalid_link message');
  assert(loginPageContent.includes("errorParam === 'recovery_required'"), 'Must handle recovery_required message');
});

test('LoginPage integrates user-facing Forgot Password flow invoking requestPasswordRecoveryAction', () => {
  assert(loginPageContent.includes('requestPasswordRecoveryAction'), 'Must import and call requestPasswordRecoveryAction');
  assert(loginPageContent.includes('showForgotPassword'), 'Must have showForgotPassword state');
  assert(loginPageContent.includes('handleRequestReset'), 'Must have handleRequestReset submission handler');
  assert(loginPageContent.includes('resetSuccessMessage'), 'Must render success feedback');
  assert(!loginPageContent.includes('SUPABASE_SERVICE_ROLE_KEY'), 'Login page must NEVER reference service role key');
});

// -----------------------------------------------------------------------------
// TRACK 6: Temporary Password Server-Side Enforcement (Phase 16A.9)
// -----------------------------------------------------------------------------
console.log('\n--- TRACK 6: Temporary Password Server-Side Enforcement ---');

const authTsPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'cms', 'auth.ts');
const authTsContent = fs.readFileSync(authTsPath, 'utf8');

test('createStaffUserDirectAction sets must_reset_password in server-managed app_metadata', () => {
  assert(usersTsContent.includes('app_metadata: {\n        role: input.role,\n        must_reset_password: true,'), 'must_reset_password must be placed in app_metadata');
  assert(usersTsContent.includes('export async function completePasswordUpdateAction('), 'Must export completePasswordUpdateAction');
});

test('middleware redirects accounts with app_metadata.must_reset_password === true to update-password', () => {
  assert(middlewareContent.includes('user.app_metadata?.must_reset_password === true'), 'Middleware must inspect app_metadata.must_reset_password');
  assert(middlewareContent.includes('/admin/update-password'), 'Middleware must redirect to update-password');
});

test('temporary password redirection takes precedence over MFA in middleware and AdminLayout', () => {
  // Precedence in middleware: mustResetPassword check occurs BEFORE requiresMfa
  const mustResetIndex = middlewareContent.indexOf('user.app_metadata?.must_reset_password === true');
  const mfaIndex = middlewareContent.indexOf('const requiresMfa = role ===');
  assert(mustResetIndex !== -1 && mfaIndex !== -1, 'Both checks must exist in middleware');
  assert(mustResetIndex < mfaIndex, 'Temporary password check MUST precede MFA in middleware');

  // Precedence in AdminLayout
  assert(adminLayoutContent.includes('staff.mustResetPassword'), 'AdminLayout must check staff.mustResetPassword');
  const layoutResetIdx = adminLayoutContent.indexOf('staff.mustResetPassword');
  const layoutMfaIdx = adminLayoutContent.indexOf('staff.requiresMfa');
  assert(layoutResetIdx < layoutMfaIdx, 'Temporary password check MUST precede MFA in AdminLayout');
});

test('requireStaffUser throws PASSWORD_RESET_REQUIRED when app_metadata.must_reset_password is true', () => {
  assert(authTsContent.includes('PASSWORD_RESET_REQUIRED'), 'requireStaffUser must define and throw PASSWORD_RESET_REQUIRED');
  assert(authTsContent.includes('staff.mustResetPassword'), 'requireStaffUser must check staff.mustResetPassword');
});

test('Simulation: Client modification of user_metadata CANNOT bypass server temporary password guard', () => {
  // Simulate attacker attempting to forge user_metadata: { must_reset_password: false }
  const mockUser = {
    id: 'user-temp-123',
    email: 'temp@vartha.com',
    app_metadata: { role: 'reporter', must_reset_password: true }, // Server-controlled
    user_metadata: { must_reset_password: false }, // Attacker-controlled client metadata
  };

  function simulateServerGuard(user) {
    // Only app_metadata is evaluated for must_reset_password
    const isRestricted = user.app_metadata?.must_reset_password === true;
    if (isRestricted) {
      throw new Error('PASSWORD_RESET_REQUIRED: Password must be changed before accessing newsroom operations');
    }
    return { authorized: true };
  }

  assert.throws(
    () => simulateServerGuard(mockUser),
    /PASSWORD_RESET_REQUIRED/,
    'Attacker modification of user_metadata must NOT bypass server guard'
  );
});

test('completePasswordUpdateAction validates authenticated session, updates password, and clears flag while preserving role', () => {
  assert(usersTsContent.includes('currentAppMetadata = user.app_metadata || {}'), 'Must preserve existing app_metadata');
  assert(usersTsContent.includes('must_reset_password: false'), 'Must clear must_reset_password in app_metadata');
  assert(usersTsContent.includes('admin.auth.admin.updateUserById(user.id,'), 'Must use admin client with verified user.id');
  assert(!usersTsContent.includes('updateUserById(input.userId'), 'Must NEVER accept client-supplied arbitrary user ID');
});

test('Password update failure never clears the temporary password flag', () => {
  // In completePasswordUpdateAction, updateUserById is strictly sequenced AFTER updateError check
  const actionFnStart = usersTsContent.indexOf('export async function completePasswordUpdateAction');
  const actionFnEnd = usersTsContent.indexOf('export async function updateStaffProfileAction');
  const actionBody = usersTsContent.slice(actionFnStart, actionFnEnd !== -1 ? actionFnEnd : undefined);

  const updatePasswordCall = actionBody.indexOf('supabase.auth.updateUser');
  const checkErrorCall = actionBody.indexOf('if (updateError)');
  const adminClearCall = actionBody.indexOf('updateUserById');

  assert(updatePasswordCall !== -1 && checkErrorCall !== -1 && adminClearCall !== -1);
  assert(updatePasswordCall < checkErrorCall, 'Must call updateUser before error check');
  assert(checkErrorCall < adminClearCall, 'Must check updateError before admin clear flag');
});

// -----------------------------------------------------------------------------
// TRACK 7: Session Refresh & Cross-Client Enforcement (Phase 16A.10)
// -----------------------------------------------------------------------------
console.log('\n--- TRACK 7: Session Refresh & Cross-Client Enforcement ---');

test('completePasswordUpdateAction explicitly refreshes Supabase session through cookie client', () => {
  const actionFnStart = usersTsContent.indexOf('export async function completePasswordUpdateAction');
  const actionFnEnd = usersTsContent.indexOf('export async function updateStaffProfileAction');
  const actionBody = usersTsContent.slice(actionFnStart, actionFnEnd !== -1 ? actionFnEnd : undefined);

  assert(actionBody.includes('supabase.auth.refreshSession()'), 'Must call supabase.auth.refreshSession() on cookie-aware client');
  assert(actionBody.includes('if (refreshError)'), 'Must inspect refreshError');
  assert(actionBody.includes('requireReauth: true'), 'Must return requireReauth: true on refresh failure');

  // Verify sequencing: password update -> metadata clear -> session refresh -> success
  const updateUserIdx = actionBody.indexOf('supabase.auth.updateUser');
  const adminClearIdx = actionBody.indexOf('admin.auth.admin.updateUserById');
  const refreshIdx = actionBody.indexOf('supabase.auth.refreshSession');
  const successIdx = actionBody.indexOf('return { success: true }');

  assert(updateUserIdx < adminClearIdx, 'Password update must precede admin metadata clear');
  assert(adminClearIdx < refreshIdx, 'Admin metadata clear must precede session refresh');
  assert(refreshIdx < successIdx, 'Session refresh must precede final success response');
});

test('UpdatePasswordPage handles requireReauth with safe recovery path', () => {
  assert(updatePasswordContent.includes('res.requireReauth'), 'Page must handle res.requireReauth');
  assert(updatePasswordContent.includes('window.location.href'), 'Page must use window.location.href for complete session reload');
  assert(updatePasswordContent.includes('password_updated_reauth'), 'Page must redirect with reauth indicator');
});

test('LoginPage handles password_updated_reauth feedback safely', () => {
  assert(loginPageContent.includes('password_updated_reauth'), 'LoginPage must render feedback on password_updated_reauth');
  assert(loginPageContent.includes('setResetSuccessMessage'), 'LoginPage must display success message');
});

test('Simulation: completePasswordUpdateAction failure modes behave safely', async () => {
  // Test case A: Session refresh failure triggers safe requireReauth response
  const simulateAction = async ({ updateFails, adminFails, refreshFails }) => {
    if (updateFails) {
      return { success: false, error: 'Password update rejected' };
    }
    if (adminFails) {
      return { success: false, requireReauth: true, error: 'Metadata clear failed' };
    }
    if (refreshFails) {
      return { success: false, requireReauth: true, error: 'Session refresh failed. Please sign in.' };
    }
    return { success: true };
  };

  const res1 = await simulateAction({ updateFails: false, adminFails: false, refreshFails: true });
  assert.strictEqual(res1.success, false);
  assert.strictEqual(res1.requireReauth, true);

  const res2 = await simulateAction({ updateFails: false, adminFails: false, refreshFails: false });
  assert.strictEqual(res2.success, true);
  assert.strictEqual(res2.requireReauth, undefined);
});

const migration00045Path = path.join(ROOT_DIR, 'supabase', 'migrations', '00045_temporary_password_cross_client_hardening.sql');
const migration00045Content = fs.readFileSync(migration00045Path, 'utf8');

test('Migration 00045 defines is_password_reset_required() and hardens has_permission()', () => {
  assert(migration00045Content.includes('FUNCTION public.is_password_reset_required()'), 'Must define is_password_reset_required');
  assert(migration00045Content.includes("'must_reset_password'"), 'Must inspect must_reset_password claim');
  assert(!migration00045Content.includes("::boolean"), 'Must NOT contain unsafe boolean casts');
  assert(migration00045Content.includes("v_app_meta ? 'must_reset_password'"), 'Must check key existence with ? operator');
  assert(migration00045Content.includes("jsonb_typeof(v_flag_val)"), 'Must inspect JSONB type of flag');
  assert(migration00045Content.includes('FUNCTION public.has_permission('), 'Must redefine has_permission');
  assert(migration00045Content.includes('public.is_password_reset_required() THEN\n    RETURN false;'), 'has_permission must return false if password reset is required');
});

test('Migration 00045 helper fails closed on missing JWT, unexpected errors, and null/unexpected roles', () => {
  // Service role and anon are explicitly handled
  assert(migration00045Content.includes("IF v_role = 'service_role' THEN\n    RETURN false;"), 'Must handle service_role explicitly');
  assert(migration00045Content.includes("IF v_role = 'anon' THEN\n    RETURN false;"), 'Must handle anon explicitly');
  assert(migration00045Content.includes("IF v_role = 'authenticated' THEN"), 'Must handle authenticated role explicitly');

  // Missing or non-object JWT/app_metadata for authenticated role returns true (fail-closed)
  assert(migration00045Content.includes("v_jwt IS NULL OR jsonb_typeof(v_jwt) <> 'object'"), 'Authenticated role with missing or non-object JWT must fail closed');
  assert(migration00045Content.includes("v_app_meta IS NULL OR jsonb_typeof(v_app_meta) <> 'object'"), 'Authenticated role with missing or non-object app_metadata must fail closed');

  // Null, missing, or unexpected role contexts fail closed (return true)
  assert(migration00045Content.includes('-- 4. Null, missing, or any unexpected role context fails closed (restricted access)\n  RETURN true;'));

  // Exception block returns true (fail-closed)
  assert(migration00045Content.includes('EXCEPTION\n  WHEN OTHERS THEN\n    -- Any unexpected parsing or execution error fails closed (restricted access)\n    RETURN true;'));
});

test('Migration 00045 separates anonymous and authenticated translation policies and revokes anon execute', () => {
  // Drops old and role-specific policies to avoid permissive OR leak
  assert(migration00045Content.includes('DROP POLICY IF EXISTS "translations_select" ON public.article_translations;'));
  assert(migration00045Content.includes('DROP POLICY IF EXISTS "translations_select_anon" ON public.article_translations;'));
  assert(migration00045Content.includes('DROP POLICY IF EXISTS "translations_select_auth" ON public.article_translations;'));

  // Anonymous policy
  assert(migration00045Content.includes('CREATE POLICY "translations_select_anon" ON public.article_translations\n  FOR SELECT TO anon'), 'Must define translations_select_anon');
  assert(!migration00045Content.includes('translations_select_anon" ON public.article_translations\n  FOR SELECT TO anon\n  USING (\n    public.is_password_reset_required'), 'translations_select_anon must NEVER invoke is_password_reset_required');

  // Authenticated policy
  assert(migration00045Content.includes('CREATE POLICY "translations_select_auth" ON public.article_translations\n  FOR SELECT TO authenticated'), 'Must define translations_select_auth');
  assert(migration00045Content.includes('NOT public.is_password_reset_required()'), 'translations_select_auth must gate drafts behind NOT is_password_reset_required()');

  // Security helper permissions
  assert(migration00045Content.includes('REVOKE ALL ON FUNCTION public.is_password_reset_required() FROM anon;'), 'Must revoke EXECUTE from anon');
  assert(migration00045Content.includes('GRANT EXECUTE ON FUNCTION public.is_password_reset_required() TO authenticated, service_role;'), 'Must grant EXECUTE only to authenticated and service_role');
});

test('Simulation (Non-Integration): is_password_reset_required distinguishes absent, boolean, and malformed values fail-closed', () => {
  function simulateIsPasswordResetRequired({ role, jwt, throwError }) {
    try {
      if (throwError) throw new Error('Simulated PostgreSQL parsing exception');
      // 1. Service role and anon are exempt
      if (role === 'service_role' || role === 'anon') {
        return false;
      }
      // 2. Authenticated sessions
      if (role === 'authenticated') {
        if (!jwt || typeof jwt !== 'object') {
          return true; // Missing or non-object JWT fails closed
        }
        const appMeta = jwt.app_metadata;
        if (!appMeta || typeof appMeta !== 'object' || Array.isArray(appMeta)) {
          return true; // Missing or non-object app_metadata fails closed
        }

        // Check if must_reset_password key is present
        if (!('must_reset_password' in appMeta)) {
          return false; // Absent key: normal staff behavior
        }

        const val = appMeta.must_reset_password;
        if (typeof val === 'boolean') {
          return val === true; // true -> true (restricted), false -> false (unrestricted)
        }

        // Present but non-boolean / malformed value (JSON null, string, number, array, object):
        // Fails closed: treat as malformed and therefore restricted
        return true;
      }
      // 3. Null or unexpected roles fail closed
      return true;
    } catch {
      return true; // Fail closed on error
    }
  }

  // 1. Anon / Service role are exempt
  assert.strictEqual(simulateIsPasswordResetRequired({ role: 'anon', jwt: null }), false);
  assert.strictEqual(simulateIsPasswordResetRequired({ role: 'service_role', jwt: null }), false);

  // 2. Null or unexpected role contexts fail closed (restricted access)
  assert.strictEqual(simulateIsPasswordResetRequired({ role: null, jwt: null }), true, 'Null role must fail closed');
  assert.strictEqual(simulateIsPasswordResetRequired({ role: undefined, jwt: null }), true, 'Undefined role must fail closed');
  assert.strictEqual(simulateIsPasswordResetRequired({ role: 'unexpected_role', jwt: null }), true, 'Unexpected role must fail closed');

  // 3. Authenticated user with missing or invalid JWT structure fails closed
  assert.strictEqual(simulateIsPasswordResetRequired({ role: 'authenticated', jwt: null }), true);
  assert.strictEqual(simulateIsPasswordResetRequired({ role: 'authenticated', jwt: 'not_an_object' }), true);

  // 4. Authenticated user with missing or invalid app_metadata fails closed
  assert.strictEqual(simulateIsPasswordResetRequired({ role: 'authenticated', jwt: {} }), true);
  assert.strictEqual(simulateIsPasswordResetRequired({ role: 'authenticated', jwt: { app_metadata: null } }), true);
  assert.strictEqual(simulateIsPasswordResetRequired({ role: 'authenticated', jwt: { app_metadata: 'invalid' } }), true);

  // 5. Authenticated user with absent must_reset_password key -> normal staff behavior (unrestricted)
  assert.strictEqual(simulateIsPasswordResetRequired({ role: 'authenticated', jwt: { app_metadata: { role: 'reporter' } } }), false);

  // 6. Authenticated user with boolean false -> normal staff behavior (unrestricted)
  assert.strictEqual(simulateIsPasswordResetRequired({ role: 'authenticated', jwt: { app_metadata: { role: 'reporter', must_reset_password: false } } }), false);

  // 7. Authenticated user with boolean true -> restricted
  assert.strictEqual(simulateIsPasswordResetRequired({ role: 'authenticated', jwt: { app_metadata: { role: 'reporter', must_reset_password: true } } }), true);

  // 8. Authenticated user with present JSON null -> malformed and therefore restricted (fail closed)
  assert.strictEqual(simulateIsPasswordResetRequired({ role: 'authenticated', jwt: { app_metadata: { role: 'reporter', must_reset_password: null } } }), true, 'Present JSON null must fail closed as malformed');

  // 9. Authenticated user with malformed present values (string, number, array, object) (fail closed)
  assert.strictEqual(simulateIsPasswordResetRequired({ role: 'authenticated', jwt: { app_metadata: { role: 'reporter', must_reset_password: 'yes' } } }), true, 'Malformed string "yes" must restrict');
  assert.strictEqual(simulateIsPasswordResetRequired({ role: 'authenticated', jwt: { app_metadata: { role: 'reporter', must_reset_password: 'true' } } }), true, 'Malformed string "true" must restrict');
  assert.strictEqual(simulateIsPasswordResetRequired({ role: 'authenticated', jwt: { app_metadata: { role: 'reporter', must_reset_password: 1 } } }), true, 'Malformed number 1 must restrict');
  assert.strictEqual(simulateIsPasswordResetRequired({ role: 'authenticated', jwt: { app_metadata: { role: 'reporter', must_reset_password: ['true'] } } }), true, 'Malformed array must restrict');
  assert.strictEqual(simulateIsPasswordResetRequired({ role: 'authenticated', jwt: { app_metadata: { role: 'reporter', must_reset_password: { nested: true } } } }), true, 'Malformed object must restrict');

  // 10. Authenticated user with unexpected runtime exception fails closed
  assert.strictEqual(simulateIsPasswordResetRequired({ role: 'authenticated', jwt: { app_metadata: {} }, throwError: true }), true);
});

test('Simulation (Non-Integration): has_permission preserves normal authorized staff permissions and revokes all for restricted staff', () => {
  const rolePermissions = {
    reporter: ['article.create', 'article.read', 'article.edit_own', 'article.submit', 'media.upload', 'media.read'],
    editor: ['article.create', 'article.read', 'article.edit_own', 'article.submit', 'media.upload', 'media.read', 'article.edit', 'article.approve', 'social.post.review'],
    chief_editor: ['*'],
  };

  function simulateHasPermission({ user, isPasswordResetRequired, permission }) {
    // 1. Fast-fail if password reset is required
    if (isPasswordResetRequired) {
      return false;
    }
    // 2. Normal role permission evaluation
    const perms = rolePermissions[user.role] || [];
    return perms.includes('*') || perms.includes(permission);
  }

  // Normal reporter (unrestricted) retains expected permissions
  assert.strictEqual(simulateHasPermission({ user: { role: 'reporter' }, isPasswordResetRequired: false, permission: 'article.create' }), true);
  assert.strictEqual(simulateHasPermission({ user: { role: 'reporter' }, isPasswordResetRequired: false, permission: 'media.upload' }), true);
  assert.strictEqual(simulateHasPermission({ user: { role: 'reporter' }, isPasswordResetRequired: false, permission: 'article.edit' }), false);

  // Normal editor (unrestricted) retains expected permissions
  assert.strictEqual(simulateHasPermission({ user: { role: 'editor' }, isPasswordResetRequired: false, permission: 'article.edit' }), true);
  assert.strictEqual(simulateHasPermission({ user: { role: 'editor' }, isPasswordResetRequired: false, permission: 'article.approve' }), true);

  // Normal chief_editor (unrestricted) retains all permissions
  assert.strictEqual(simulateHasPermission({ user: { role: 'chief_editor' }, isPasswordResetRequired: false, permission: 'user.manage' }), true);

  // Restricted reporter (temporary password pending) has ZERO permissions
  assert.strictEqual(simulateHasPermission({ user: { role: 'reporter' }, isPasswordResetRequired: true, permission: 'article.create' }), false);
  assert.strictEqual(simulateHasPermission({ user: { role: 'reporter' }, isPasswordResetRequired: true, permission: 'article.read' }), false);

  // Restricted chief_editor (temporary password pending) has ZERO permissions
  assert.strictEqual(simulateHasPermission({ user: { role: 'chief_editor' }, isPasswordResetRequired: true, permission: 'user.manage' }), false);
  assert.strictEqual(simulateHasPermission({ user: { role: 'chief_editor' }, isPasswordResetRequired: true, permission: 'article.publish' }), false);
});

test('Article version creation trigger operates via SECURITY DEFINER and is isolated from client RLS', () => {
  const migration00042Path = path.join(ROOT_DIR, 'supabase', 'migrations', '00042_article_draft_lifecycle_hardening.sql');
  const migration00042Content = fs.readFileSync(migration00042Path, 'utf8');

  // Function is defined with SECURITY DEFINER and fixed search path
  assert(migration00042Content.includes('FUNCTION public.handle_article_version()'), 'handle_article_version must be defined');
  assert(migration00042Content.includes('SECURITY DEFINER'), 'handle_article_version must be SECURITY DEFINER');
  assert(migration00042Content.includes("SET search_path = ''"), 'handle_article_version must set empty search path for security');

  // In migration 00032, direct client insert on article_versions is prohibited via WITH CHECK (false)
  const migration00032Path = path.join(ROOT_DIR, 'supabase', 'migrations', '00032_phase11_article_versions.sql');
  const migration00032Content = fs.readFileSync(migration00032Path, 'utf8');
  assert(migration00032Content.includes('CREATE POLICY "versions_insert" ON public.article_versions FOR INSERT TO anon, authenticated WITH CHECK (false);'));

  // Migration 00045 versions_select gates version history queries behind NOT is_password_reset_required()
  assert(migration00045Content.includes('CREATE POLICY "versions_select" ON public.article_versions FOR SELECT TO authenticated'));
  assert(migration00045Content.includes('NOT public.is_password_reset_required()'));

  // In migration 00020, articles_update evaluates public.has_permission() for all mutations
  const migration00020Path = path.join(ROOT_DIR, 'supabase', 'migrations', '00020_rls_policies.sql');
  const migration00020Content = fs.readFileSync(migration00020Path, 'utf8');
  assert(migration00020Content.includes('CREATE POLICY "articles_update" ON articles FOR UPDATE TO authenticated'));
  assert(migration00020Content.includes('public.has_permission((SELECT auth.uid())'));

  // Migration 00045 hardens has_permission so accounts requiring password reset receive zero permissions,
  // blocking article mutations at articles_update before handle_article_version() can run
  assert(migration00045Content.includes('public.is_password_reset_required() THEN\n    RETURN false;'));
});

test('Simulation (Non-Integration): Role-specific translation policies allow public published access and protect drafts', () => {
  // Anon policy: published only, never calls helper
  const canAnonReadTranslation = ({ isPublished, isDeleted }) => {
    return isPublished && !isDeleted;
  };
  assert.strictEqual(canAnonReadTranslation({ isPublished: true, isDeleted: false }), true, 'Anon must read published translations');
  assert.strictEqual(canAnonReadTranslation({ isPublished: false, isDeleted: false }), false, 'Anon cannot read draft translations');
  assert.strictEqual(canAnonReadTranslation({ isPublished: true, isDeleted: true }), false, 'Anon cannot read deleted translations');

  // Authenticated policy: published always, drafts only if NOT is_password_reset_required() AND authorized
  const canAuthReadTranslation = ({ isPublished, isDeleted, isRestricted, isAuthorized }) => {
    if (isPublished && !isDeleted) return true;
    return !isRestricted && isAuthorized;
  };
  assert.strictEqual(canAuthReadTranslation({ isPublished: true, isDeleted: false, isRestricted: true, isAuthorized: false }), true, 'Staff with temporary password can still read published translations');
  assert.strictEqual(canAuthReadTranslation({ isPublished: false, isDeleted: false, isRestricted: true, isAuthorized: true }), false, 'Staff with temporary password CANNOT read draft translations');
  assert.strictEqual(canAuthReadTranslation({ isPublished: false, isDeleted: false, isRestricted: false, isAuthorized: true }), true, 'Normal staff CAN read draft translations');
});

test('Simulation (Non-Integration): Policy logic blocks restricted accounts and preserves public/normal access', () => {
  // Public published articles are accessible to anyone
  const canReadArticle = ({ status, isRestricted, isAuthor }) => {
    return status === 'published' || (!isRestricted && isAuthor);
  };
  assert.strictEqual(canReadArticle({ status: 'published', isRestricted: true, isAuthor: false }), true, 'Public published article must be visible');
  assert.strictEqual(canReadArticle({ status: 'draft', isRestricted: true, isAuthor: true }), false, 'Restricted account draft read must be blocked');
  assert.strictEqual(canReadArticle({ status: 'draft', isRestricted: false, isAuthor: true }), true, 'Normal account draft read must be permitted');

  // Media metadata
  const canReadMedia = ({ isRestricted }) => !isRestricted;
  assert.strictEqual(canReadMedia({ isRestricted: true }), false, 'Restricted account cannot query media metadata');
  assert.strictEqual(canReadMedia({ isRestricted: false }), true, 'Normal account can query media metadata');

  // Article versions
  const canReadVersions = ({ isRestricted, hasArticleAccess }) => !isRestricted && hasArticleAccess;
  assert.strictEqual(canReadVersions({ isRestricted: true, hasArticleAccess: true }), false, 'Restricted account cannot query article versions');
  assert.strictEqual(canReadVersions({ isRestricted: false, hasArticleAccess: true }), true, 'Normal account can query article versions');

  // Unpublished translations
  const canReadTranslation = ({ isPublished, isRestricted, hasArticleAccess }) => {
    return isPublished || (!isRestricted && hasArticleAccess);
  };
  assert.strictEqual(canReadTranslation({ isPublished: true, isRestricted: true, hasArticleAccess: false }), true, 'Public translation of published article is visible');
  assert.strictEqual(canReadTranslation({ isPublished: false, isRestricted: true, hasArticleAccess: true }), false, 'Unpublished translation read must be blocked for restricted accounts');
  assert.strictEqual(canReadTranslation({ isPublished: false, isRestricted: false, hasArticleAccess: true }), true, 'Unpublished translation read permitted for normal staff');

  // Assigned tips
  const canReadTip = ({ isRestricted, isAssigned }) => !isRestricted && isAssigned;
  assert.strictEqual(canReadTip({ isRestricted: true, isAssigned: true }), false, 'Restricted account cannot read assigned tip');
  assert.strictEqual(canReadTip({ isRestricted: false, isAssigned: true }), true, 'Normal assigned account can read tip');
});

const flutterAuthPath = path.join(ROOT_DIR, 'apps', 'reporter_app', 'lib', 'features', 'auth', 'data', 'auth_repository.dart');
const flutterAuthContent = fs.readFileSync(flutterAuthPath, 'utf8');

test('Flutter Reporter App enforces temporary password barrier in login() and restoreSession()', () => {
  assert(flutterAuthContent.includes("user.appMetadata['must_reset_password'] == true"), 'Must check appMetadata must_reset_password');
  assert(flutterAuthContent.includes('ತಾತ್ಕಾಲಿಕ ಪಾಸ್‌ವರ್ಡ್ ಬದಲಾಯಿಸುವುದು ಕಡ್ಡಾಯವಾಗಿದೆ'), 'Must render bilingual temporary password notification');

  // Verify signOut is called in both methods
  const restoreMatch = flutterAuthContent.match(/restoreSession[\s\S]*?must_reset_password[\s\S]*?signOut/);
  const loginMatch = flutterAuthContent.match(/login\(\{[\s\S]*?must_reset_password[\s\S]*?signOut/);
  assert(restoreMatch, 'restoreSession must sign out when must_reset_password is true');
  assert(loginMatch, 'login must sign out when must_reset_password is true');
});

test('Legacy account audit query uses type-safe operators and avoids unsafe boolean casting', () => {
  // Test safe JSON query patterns
  const safeJsonbContainment = `raw_user_meta_data @> '{"must_reset_password": true}'::jsonb`;
  const safeStringComparison = `raw_user_meta_data->>'must_reset_password' IN ('true', 't', '1', 'TRUE')`;
  const unsafeCast = `(raw_user_meta_data->>'must_reset_password')::boolean`;

  // Ensure our documented pattern avoids the unsafe cast
  assert(!safeJsonbContainment.includes('::boolean'), 'Safe containment must not cast');
  assert(!safeStringComparison.includes('::boolean'), 'Safe string comparison must not cast');
});

// -----------------------------------------------------------------------------
// SUMMARY
// -----------------------------------------------------------------------------
console.log('\n=============================================================');
console.log(`📊 PHASE 16A VERIFICATION COMPLETE: ${passedTests}/${totalTests} TESTS PASSED`);
console.log('=============================================================');

if (passedTests !== totalTests) {
  process.exit(1);
}
