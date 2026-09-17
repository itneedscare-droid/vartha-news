/**
 * Vartha Platform — Phase 12.6 Step 1B: Cloudflare Turnstile Verification Suite
 *
 * Deterministic test suite verifying:
 * 1. Secret security & zero leak guarantees (Track A)
 * 2. Cloudflare Siteverify unit behavior with mocked API responses (Track B)
 * 3. Citizen Tip Server Action integration & anti-abuse layers (Track C)
 * 4. Frontend Component UI & state contract verification (Track D)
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
let failedTests = 0;

async function test(name, fn) {
  totalTests++;
  try {
    await fn();
    passedTests++;
    console.log(`  ✅ PASS: ${name}`);
  } catch (err) {
    failedTests++;
    console.error(`  ❌ FAIL: ${name}`);
    console.error(`     Error: ${err.message}`);
  }
}

console.log('=============================================================');
console.log('🛡️ RUNNING PHASE 12.6 STEP 1B TURNSTILE VERIFICATION SUITE');
console.log('=============================================================');

// -----------------------------------------------------------------------------
// TRACK A: Secret & Token Security Guarantees
// -----------------------------------------------------------------------------
console.log('\n🔒 Track A: Secret & Token Security Guarantees');

const turnstileSrc = fs.readFileSync(
  path.join(ROOT_DIR, 'apps/web/src/lib/public/turnstile.ts'),
  'utf-8'
);
const tipsSrc = fs.readFileSync(
  path.join(ROOT_DIR, 'apps/web/src/lib/public/tips.ts'),
  'utf-8'
);
const formSrc = fs.readFileSync(
  path.join(ROOT_DIR, 'apps/web/src/components/public/tips/SendNewsForm.tsx'),
  'utf-8'
);

await test('TURNSTILE_SECRET_KEY is never imported or referenced in frontend SendNewsForm.tsx', () => {
  assert(!formSrc.includes('TURNSTILE_SECRET_KEY'), 'Client form must not reference TURNSTILE_SECRET_KEY');
  assert(!formSrc.includes('CAPTCHA_SECRET_KEY'), 'Client form must not reference CAPTCHA_SECRET_KEY');
});

await test('NEXT_PUBLIC_TURNSTILE_SITE_KEY is read strictly via process.env', () => {
  assert(
    formSrc.includes('process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY'),
    'SendNewsForm must read NEXT_PUBLIC_TURNSTILE_SITE_KEY from process.env'
  );
  // Ensure no literal 0x4AAAAAA... site key is hardcoded
  assert(!formSrc.includes('0x4AAAAAA'), 'SendNewsForm must not hardcode site keys');
});

await test('TURNSTILE_SECRET_KEY is read strictly via process.env server-side', () => {
  assert(
    turnstileSrc.includes('process.env.TURNSTILE_SECRET_KEY'),
    'turnstile.ts must read TURNSTILE_SECRET_KEY from process.env'
  );
  assert(!turnstileSrc.includes('0x4AAAAAA'), 'turnstile.ts must not hardcode secret keys');
  assert(!tipsSrc.includes('0x4AAAAAA'), 'tips.ts must not hardcode secret keys');
});

await test('Zero token or secret values are formatted into server log calls', () => {
  // Verify console.error/log does not log secretKey or token
  assert(!turnstileSrc.includes('console.error(secretKey'), 'Never log secretKey');
  assert(!turnstileSrc.includes('console.log(secretKey'), 'Never log secretKey');
  assert(!turnstileSrc.includes('console.error(token'), 'Never log raw token');
  assert(!turnstileSrc.includes('console.log(token'), 'Never log raw token');
});

// -----------------------------------------------------------------------------
// TRACK B: Turnstile Siteverify Unit Verification
// -----------------------------------------------------------------------------
console.log('\n☁️ Track B: Cloudflare Turnstile Siteverify Unit Verification');

// Dynamically import verifyTurnstileToken
const { verifyTurnstileToken } = await import(
  '../apps/web/src/lib/public/turnstile.ts'
);

const originalFetch = globalThis.fetch;

function mockFetch(handler) {
  globalThis.fetch = async (url, options) => {
    return handler(url, options);
  };
}

function restoreFetch() {
  globalThis.fetch = originalFetch;
}

await test('verifyTurnstileToken rejects missing / empty token', async () => {
  const resNull = await verifyTurnstileToken(null, { secretKey: 'test-secret' });
  assert.strictEqual(resNull.success, false);
  assert.strictEqual(resNull.errorCode, 'TOKEN_MISSING');

  const resEmpty = await verifyTurnstileToken('   ', { secretKey: 'test-secret' });
  assert.strictEqual(resEmpty.success, false);
  assert.strictEqual(resEmpty.errorCode, 'TOKEN_MISSING');
});

await test('verifyTurnstileToken rejects explicit invalid-token immediately', async () => {
  let fetchCalled = false;
  mockFetch(async () => {
    fetchCalled = true;
    return new Response(JSON.stringify({ success: false }), { status: 200 });
  });

  const res = await verifyTurnstileToken('invalid-token', { secretKey: 'test-secret' });
  restoreFetch();

  assert.strictEqual(res.success, false);
  assert.strictEqual(res.errorCode, 'INVALID_TOKEN');
  assert.strictEqual(fetchCalled, false, 'Should not make network call for invalid-token');
});

await test('verifyTurnstileToken fails closed when secretKey is missing in production', async () => {
  const origEnv = process.env.NODE_ENV;
  const origSecret = process.env.TURNSTILE_SECRET_KEY;
  const origCaptchaSecret = process.env.CAPTCHA_SECRET_KEY;

  delete process.env.TURNSTILE_SECRET_KEY;
  delete process.env.CAPTCHA_SECRET_KEY;

  const res = await verifyTurnstileToken('any-token', {
    secretKey: undefined,
    isProduction: true,
  });

  if (origSecret) process.env.TURNSTILE_SECRET_KEY = origSecret;
  if (origCaptchaSecret) process.env.CAPTCHA_SECRET_KEY = origCaptchaSecret;
  if (origEnv) process.env.NODE_ENV = origEnv;

  assert.strictEqual(res.success, false);
  assert.strictEqual(res.errorCode, 'CONFIG_MISSING');
});

await test('verifyTurnstileToken fails closed when secretKey is missing in development', async () => {
  const origSecret = process.env.TURNSTILE_SECRET_KEY;
  const origCaptchaSecret = process.env.CAPTCHA_SECRET_KEY;

  delete process.env.TURNSTILE_SECRET_KEY;
  delete process.env.CAPTCHA_SECRET_KEY;

  const res = await verifyTurnstileToken('any-token', {
    secretKey: undefined,
    isProduction: false,
  });

  if (origSecret) process.env.TURNSTILE_SECRET_KEY = origSecret;
  if (origCaptchaSecret) process.env.CAPTCHA_SECRET_KEY = origCaptchaSecret;

  assert.strictEqual(res.success, false);
  assert.strictEqual(res.errorCode, 'CONFIG_MISSING');
});

await test('verifyTurnstileToken handles Siteverify HTTP non-200 error safely', async () => {
  mockFetch(async () => {
    return new Response('Internal Gateway Error', { status: 502 });
  });

  const res = await verifyTurnstileToken('valid-looking-token', { secretKey: 'mock-secret' });
  restoreFetch();

  assert.strictEqual(res.success, false);
  assert.strictEqual(res.errorCode, 'SITEVERIFY_HTTP_ERROR');
});

await test('verifyTurnstileToken rejects failed challenge (invalid token)', async () => {
  mockFetch(async () => {
    return new Response(
      JSON.stringify({
        success: false,
        'error-codes': ['invalid-input-response'],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  });

  const res = await verifyTurnstileToken('bad-token', { secretKey: 'mock-secret' });
  restoreFetch();

  assert.strictEqual(res.success, false);
  assert.strictEqual(res.errorCode, 'INVALID_TOKEN');
});

await test('verifyTurnstileToken rejects expired or replayed token (timeout-or-duplicate)', async () => {
  mockFetch(async () => {
    return new Response(
      JSON.stringify({
        success: false,
        'error-codes': ['timeout-or-duplicate'],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  });

  const res = await verifyTurnstileToken('expired-replayed-token', { secretKey: 'mock-secret' });
  restoreFetch();

  assert.strictEqual(res.success, false);
  assert.strictEqual(res.errorCode, 'TOKEN_EXPIRED_OR_DUPLICATE');
});

await test('verifyTurnstileToken rejects hostname mismatch in production', async () => {
  mockFetch(async () => {
    return new Response(
      JSON.stringify({
        success: true,
        hostname: 'malicious-phishing-domain.com',
        action: 'citizen_tip',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  });

  const res = await verifyTurnstileToken('token-from-foreign-site', {
    secretKey: 'mock-secret',
    isProduction: true,
    expectedHostname: 'vartha-kappa.vercel.app',
  });
  restoreFetch();

  assert.strictEqual(res.success, false);
  assert.strictEqual(res.errorCode, 'HOSTNAME_MISMATCH');
});

await test('verifyTurnstileToken rejects action mismatch', async () => {
  mockFetch(async () => {
    return new Response(
      JSON.stringify({
        success: true,
        hostname: 'vartha-kappa.vercel.app',
        action: 'admin_login', // Mismatched action
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  });

  const res = await verifyTurnstileToken('token-with-wrong-action', {
    secretKey: 'mock-secret',
    isProduction: true,
    expectedAction: 'citizen_tip',
    expectedHostname: 'vartha-kappa.vercel.app',
  });
  restoreFetch();

  assert.strictEqual(res.success, false);
  assert.strictEqual(res.errorCode, 'ACTION_MISMATCH');
});

await test('verifyTurnstileToken succeeds for valid response with correct hostname & action', async () => {
  let capturedBody = null;
  mockFetch(async (url, options) => {
    capturedBody = options.body.toString();
    return new Response(
      JSON.stringify({
        success: true,
        hostname: 'vartha-kappa.vercel.app',
        action: 'citizen_tip',
        challenge_ts: new Date().toISOString(),
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  });

  const res = await verifyTurnstileToken('real-valid-token-12345', {
    secretKey: 'mock-secret-key',
    isProduction: true,
    expectedAction: 'citizen_tip',
    expectedHostname: 'vartha-kappa.vercel.app',
    clientIp: '203.0.113.195',
  });
  restoreFetch();

  assert.strictEqual(res.success, true);
  assert.strictEqual(res.errorCode, undefined);
  assert(capturedBody.includes('secret=mock-secret-key'), 'Should pass secret in form body');
  assert(capturedBody.includes('response=real-valid-token-12345'), 'Should pass response token in form body');
  assert(capturedBody.includes('remoteip=203.0.113.195'), 'Should forward client IP in remoteip parameter');
});

await test('verifyTurnstileToken handles network exception safely', async () => {
  mockFetch(async () => {
    throw new Error('Connection reset by peer');
  });

  const res = await verifyTurnstileToken('some-token', { secretKey: 'mock-secret' });
  restoreFetch();

  assert.strictEqual(res.success, false);
  assert.strictEqual(res.errorCode, 'SITEVERIFY_EXCEPTION');
});

// -----------------------------------------------------------------------------
// TRACK C: Citizen Tip Server Action Integration & Anti-Abuse
// -----------------------------------------------------------------------------
console.log('\n📝 Track C: Citizen Tip Server Action Integration & Anti-Abuse');

await test('tips.ts requires consent_given', () => {
  assert(tipsSrc.includes('!input.consent_given'), 'Must validate consent_given');
  assert(tipsSrc.includes('CONSENT_REQUIRED'), 'Must return CONSENT_REQUIRED on false consent');
});

await test('tips.ts requires description length >= 5 chars', () => {
  assert(tipsSrc.includes('effectiveDesc.length < 5'), 'Must enforce min 5 chars');
  assert(tipsSrc.includes('DESCRIPTION_TOO_SHORT'), 'Must return DESCRIPTION_TOO_SHORT');
});

await test('tips.ts rejects submissions when honeypot is populated', () => {
  assert(tipsSrc.includes('input.honeypot'), 'Must check input.honeypot');
  assert(tipsSrc.includes('SPAM_DETECTED'), 'Must return SPAM_DETECTED for honeypot triggers');
});

await test('tips.ts enforces captcha_token in production', () => {
  assert(
    tipsSrc.includes("isProduction && (!input.captcha_token || !input.captcha_token.trim())"),
    'Must fail if captcha_token is missing in production'
  );
  assert(tipsSrc.includes('CAPTCHA_REQUIRED'), 'Must return CAPTCHA_REQUIRED error code');
});

await test('tips.ts invokes verifyTurnstileToken with expected action and hostname', () => {
  assert(
    tipsSrc.includes("verifyTurnstileToken(input.captcha_token"),
    'Must invoke verifyTurnstileToken'
  );
  assert(
    tipsSrc.includes("expectedAction: 'citizen_tip'"),
    'Must specify expectedAction: citizen_tip'
  );
  assert(
    tipsSrc.includes("expectedHostname: 'vartha-kappa.vercel.app'"),
    'Must specify expectedHostname: vartha-kappa.vercel.app'
  );
});

await test('tips.ts preserves database rate limiting error propagation', () => {
  assert(tipsSrc.includes("data?.error === 'RATE_LIMITED'"), 'Must inspect RPC error for RATE_LIMITED');
  assert(tipsSrc.includes("error: 'RATE_LIMITED'"), 'Must return RATE_LIMITED error code');
});

await test('tips.ts preserves privacy-preserving client IP hashing', () => {
  assert(tipsSrc.includes('resolveClientIpHash()'), 'Must derive privacy IP hash');
  assert(tipsSrc.includes('p_ip_hash: ipHash'), 'Must pass ipHash to database RPC');
});

// -----------------------------------------------------------------------------
// TRACK D: Frontend Component UI & State Contract
// -----------------------------------------------------------------------------
console.log('\n🖥️ Track D: Frontend Component UI & State Contract');

await test('SendNewsForm renders Turnstile widget container', () => {
  assert(
    formSrc.includes('turnstileContainerRef'),
    'Must maintain ref for Turnstile widget container'
  );
  assert(
    formSrc.includes('ref={turnstileContainerRef}'),
    'Must attach ref to DOM element'
  );
});

await test('SendNewsForm loads Cloudflare Turnstile API script', () => {
  assert(
    formSrc.includes('https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onTurnstileLoaded&render=explicit'),
    'Must load official Turnstile explicit script'
  );
});

await test('SendNewsForm implements full callback lifecycle (callback, expired, error)', () => {
  assert(formSrc.includes('callback: (token: string) =>'), 'Must implement success callback');
  assert(formSrc.includes("'expired-callback': () =>"), 'Must implement expired callback');
  assert(formSrc.includes("'error-callback': () =>"), 'Must implement error callback');
});

await test('SendNewsForm disables submit button until Turnstile token is available', () => {
  assert(
    formSrc.includes('disabled={isSubmitting || !consentGiven || !turnstileToken}'),
    'Submit button must be disabled when turnstileToken is null'
  );
});

await test('SendNewsForm resets Turnstile widget on submission failure and form reset', () => {
  assert(formSrc.includes('resetTurnstile()'), 'Must have resetTurnstile helper');
  assert(
    formSrc.includes('window.turnstile.reset'),
    'Must call window.turnstile.reset on widget ID'
  );
});

await test('SendNewsForm renders hidden honeypot field', () => {
  assert(formSrc.includes('hp_website'), 'Must render hp_website honeypot input');
  assert(formSrc.includes('aria-hidden="true"'), 'Honeypot container must be aria-hidden');
  assert(formSrc.includes('honeypot: honeypot.trim() || null'), 'Must send honeypot to server action');
});

// -----------------------------------------------------------------------------
// SUMMARY
// -----------------------------------------------------------------------------
console.log('\n=============================================================');
console.log(`📊 TEST SUITE SUMMARY: ${passedTests}/${totalTests} PASSED (${failedTests} FAILED)`);
console.log('=============================================================');

if (failedTests > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
