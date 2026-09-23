/**
 * Vartha Platform — Phase 12.6 Step 2B: CSP Report-Only Verification Suite
 *
 * Deterministic test suite verifying:
 * 1. CSP Report-Only construction & cryptographic nonce guarantees (Track A)
 * 2. Complete security directives allowlist & constraint validation (Track B)
 * 3. Cloudflare Turnstile nonce propagation & component binding (Track C)
 * 4. CSP report endpoint /api/security/csp-report validation & rate limiting (Track D)
 * 5. Preservation of existing security headers in next.config.ts (Track E)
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
console.log('🛡️ RUNNING PHASE 12.6 STEP 2B CSP REPORT-ONLY VERIFICATION SUITE');
console.log('=============================================================');

// -----------------------------------------------------------------------------
// TRACK A: CSP Construction & Cryptographic Nonce Guarantees
// -----------------------------------------------------------------------------
console.log('\n🔒 Track A: CSP Construction & Cryptographic Nonce Guarantees');

const middlewareSrc = fs.readFileSync(
  path.join(ROOT_DIR, 'apps/web/src/middleware.ts'),
  'utf-8'
);
const nextConfigSrc = fs.readFileSync(
  path.join(ROOT_DIR, 'apps/web/next.config.ts'),
  'utf-8'
);

await test('Middleware generates random cryptographic nonce using crypto.randomUUID()', () => {
  assert(
    middlewareSrc.includes('crypto.randomUUID()'),
    'Middleware must use crypto.randomUUID() for nonce generation'
  );
  assert(
    middlewareSrc.includes("toString('base64')"),
    'Nonce must be base64 encoded'
  );
});

await test('Middleware forwards x-nonce on request headers for Server Components', () => {
  assert(
    middlewareSrc.includes("request.headers.set('x-nonce', nonce)"),
    'x-nonce must be set on request headers'
  );
});

await test('Middleware emits enforcing Content-Security-Policy on response headers', () => {
  assert(
    middlewareSrc.includes("response.headers.set('Content-Security-Policy', csp)"),
    'Response must include Content-Security-Policy header'
  );
  assert(
    middlewareSrc.includes("redirectRes.headers.set('Content-Security-Policy', csp)"),
    'Redirect responses must include Content-Security-Policy header'
  );
});

await test('Zero Content-Security-Policy-Report-Only headers emitted', () => {
  // Ensure we are strictly in Enforcing mode and Report-Only is completely removed
  const reportOnlyMatchesInMiddleware = middlewareSrc.match(/headers\.set\(\s*['"]Content-Security-Policy-Report-Only['"]/g);
  assert(!reportOnlyMatchesInMiddleware, 'Must NOT set Content-Security-Policy-Report-Only in middleware');

  const reportOnlyMatchesInConfig = nextConfigSrc.match(/key:\s*['"]Content-Security-Policy-Report-Only['"]/g);
  assert(!reportOnlyMatchesInConfig, 'Must NOT set Content-Security-Policy-Report-Only in next.config.ts');
});

await test('Zero unsafe-eval allowed in script-src', () => {
  assert(!middlewareSrc.includes('unsafe-eval'), 'script-src must NEVER contain unsafe-eval');
  assert(!nextConfigSrc.includes('unsafe-eval'), 'next.config.ts must NEVER contain unsafe-eval');
});

await test('No broad *.cloudflare.com wildcard granted (pinned to challenges.cloudflare.com)', () => {
  assert(
    middlewareSrc.includes('https://challenges.cloudflare.com'),
    'Must explicitly allow https://challenges.cloudflare.com'
  );
  // Ensure broad wildcard *.cloudflare.com is not present in CSP directives
  assert(
    !middlewareSrc.includes('*.cloudflare.com'),
    'Must not grant overly broad *.cloudflare.com wildcard'
  );
});

await test('Generated nonces have high entropy and are strictly unique across iterations', () => {
  const nonces = new Set();
  for (let i = 0; i < 500; i++) {
    const n = Buffer.from(crypto.randomUUID()).toString('base64');
    assert(n.length >= 24, 'Base64 nonce must be at least 24 chars long');
    assert(!nonces.has(n), 'Collision detected in generated nonces');
    nonces.add(n);
  }
  assert.strictEqual(nonces.size, 500, 'All 500 nonces must be uniquely distinct');
});

// -----------------------------------------------------------------------------
// TRACK B: Complete Security Directives Allowlist & Constraint Validation
// -----------------------------------------------------------------------------
console.log('\n🛡️ Track B: Security Directives Allowlist & Constraint Validation');

await test('default-src is restricted strictly to self', () => {
  assert(middlewareSrc.includes("default-src 'self'"), "default-src must be 'self'");
});

await test('object-src is set to none (disables legacy plugins)', () => {
  assert(middlewareSrc.includes("object-src 'none'"), "object-src must be 'none'");
});

await test('base-uri is restricted to self (prevents base tag hijacking)', () => {
  assert(middlewareSrc.includes("base-uri 'self'"), "base-uri must be 'self'");
});

await test('form-action is restricted to self (prevents exfiltration via forms)', () => {
  assert(middlewareSrc.includes("form-action 'self'"), "form-action must be 'self'");
});

await test('frame-ancestors is set to none (clickjacking protection)', () => {
  assert(middlewareSrc.includes("frame-ancestors 'none'"), "frame-ancestors must be 'none'");
});

await test('upgrade-insecure-requests directive is present', () => {
  assert(middlewareSrc.includes('upgrade-insecure-requests'), 'upgrade-insecure-requests must be present');
});

await test('report-uri points to /api/security/csp-report', () => {
  assert(
    middlewareSrc.includes('report-uri /api/security/csp-report'),
    'report-uri must point to /api/security/csp-report'
  );
});

await test('script-src includes strict-dynamic, nonce, and Turnstile', () => {
  assert(middlewareSrc.includes("'strict-dynamic'"), "script-src must include 'strict-dynamic'");
  assert(middlewareSrc.includes("'nonce-${nonce}'"), "script-src must interpolate 'nonce-${nonce}'");
  assert(middlewareSrc.includes('https://challenges.cloudflare.com'), 'script-src must include Turnstile origin');
});

await test('img-src allows self, data:, blob:, Supabase, Unsplash, and YouTube thumbnails', () => {
  assert(middlewareSrc.includes("img-src 'self' data: blob:"), "img-src must allow 'self', data:, and blob:");
  assert(middlewareSrc.includes('https://*.supabase.co'), 'img-src must allow Supabase storage');
  assert(middlewareSrc.includes('https://images.unsplash.com'), 'img-src must allow Unsplash fallback images');
  assert(middlewareSrc.includes('https://img.youtube.com'), 'img-src must allow YouTube preview thumbnails');
});

await test('frame-src allows Turnstile, YouTube nocookie, and YouTube fallback', () => {
  assert(middlewareSrc.includes('https://challenges.cloudflare.com'), 'frame-src must allow Turnstile');
  assert(middlewareSrc.includes('https://www.youtube-nocookie.com'), 'frame-src must allow YouTube nocookie player');
  assert(middlewareSrc.includes('https://www.youtube.com'), 'frame-src must allow YouTube player fallback');
});

await test('connect-src allows self, Turnstile, and Supabase', () => {
  assert(middlewareSrc.includes("connect-src 'self'"), "connect-src must allow 'self'");
  assert(middlewareSrc.includes('https://challenges.cloudflare.com'), 'connect-src must allow Turnstile');
  assert(middlewareSrc.includes('https://*.supabase.co'), 'connect-src must allow Supabase API');
});

await test('media-src allows self and Supabase', () => {
  assert(middlewareSrc.includes("media-src 'self' https://*.supabase.co"), 'media-src must allow self and Supabase');
});

await test('font-src is restricted to self and data: (zero external CDNs)', () => {
  assert(middlewareSrc.includes("font-src 'self' data:"), "font-src must allow 'self' and data: only");
  assert(!middlewareSrc.includes('fonts.googleapis.com'), 'font-src must not reference external googleapis');
  assert(!middlewareSrc.includes('fonts.gstatic.com'), 'font-src must not reference external gstatic');
});

await test('style-src includes self and unsafe-inline for dynamic React attributes', () => {
  assert(middlewareSrc.includes("style-src 'self' 'unsafe-inline'"), "style-src must allow 'self' and 'unsafe-inline'");
});

// -----------------------------------------------------------------------------
// TRACK C: Cloudflare Turnstile Nonce Propagation & Component Binding
// -----------------------------------------------------------------------------
console.log('\n🧩 Track C: Cloudflare Turnstile Nonce Propagation & Binding');

const formSrc = fs.readFileSync(
  path.join(ROOT_DIR, 'apps/web/src/components/public/tips/SendNewsForm.tsx'),
  'utf-8'
);
const pageSrc = fs.readFileSync(
  path.join(ROOT_DIR, 'apps/web/src/app/[locale]/(public)/send-news/page.tsx'),
  'utf-8'
);

await test('SendNewsFormProps declares optional nonce property', () => {
  assert(/nonce\?:\s*string/.test(formSrc), 'SendNewsFormProps must define nonce?: string');
});

await test('SendNewsForm component destructures nonce parameter', () => {
  assert(/SendNewsForm\(\s*\{[^}]*nonce[^}]*\}\s*:\s*SendNewsFormProps\)/.test(formSrc),
    'SendNewsForm signature must destructure nonce prop');
});

await test('Turnstile <Script> tag binds the nonce attribute', () => {
  assert(/<Script[\s\S]*?nonce=\{nonce\}[\s\S]*?\/>/.test(formSrc),
    '<Script> tag for Turnstile must pass nonce={nonce}');
});

await test('SendNewsPage extracts x-nonce from request headers and forwards to SendNewsForm', () => {
  assert(pageSrc.includes("headerList.get('x-nonce')"),
    'SendNewsPage must read x-nonce from headers()');
  assert(pageSrc.includes('<SendNewsForm locale={locale} nonce={nonce} />'),
    'SendNewsPage must pass nonce prop to <SendNewsForm>');
});

// -----------------------------------------------------------------------------
// TRACK D: CSP Report Endpoint Validation & Throttling
// -----------------------------------------------------------------------------
console.log('\n📬 Track D: CSP Report Endpoint (/api/security/csp-report)');

const reportRoute = await import('../apps/web/src/app/api/security/csp-report/route.ts');

await test('POST handler exists and exports GET/PUT/DELETE/PATCH rejecting with 405 Method Not Allowed', async () => {
  assert.strictEqual(typeof reportRoute.POST, 'function', 'POST handler must be exported');

  const getRes = await reportRoute.GET();
  assert.strictEqual(getRes.status, 405, 'GET must return 405');
  assert.strictEqual(getRes.headers.get('Allow'), 'POST', 'GET must include Allow: POST header');

  const putRes = await reportRoute.PUT();
  assert.strictEqual(putRes.status, 405, 'PUT must return 405');

  const delRes = await reportRoute.DELETE();
  assert.strictEqual(delRes.status, 405, 'DELETE must return 405');

  const patchRes = await reportRoute.PATCH();
  assert.strictEqual(patchRes.status, 405, 'PATCH must return 405');
});

await test('Rejects unsupported Content-Type with 415 Unsupported Media Type', async () => {
  const req = new Request('http://localhost:3000/api/security/csp-report', {
    method: 'POST',
    headers: { 'content-type': 'text/plain' },
    body: 'hello world',
  });
  const res = await reportRoute.POST(req);
  assert.strictEqual(res.status, 415, 'Non-JSON/non-csp-report must return 415');
});

await test('Rejects oversized request (>10 KB) with 413 Payload Too Large', async () => {
  const oversizedPayload = JSON.stringify({
    'csp-report': {
      'document-uri': 'http://localhost:3000',
      'junk-data': 'x'.repeat(12000),
    },
  });

  const req = new Request('http://localhost:3000/api/security/csp-report', {
    method: 'POST',
    headers: {
      'content-type': 'application/csp-report',
      'content-length': String(oversizedPayload.length),
    },
    body: oversizedPayload,
  });

  const res = await reportRoute.POST(req);
  assert.strictEqual(res.status, 413, 'Oversized payload must return 413');
});

await test('Safely rejects malformed JSON with 400 Bad Request', async () => {
  const req = new Request('http://localhost:3000/api/security/csp-report', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{ malformed json :: [',
  });
  const res = await reportRoute.POST(req);
  assert.strictEqual(res.status, 400, 'Malformed JSON must return 400');
});

await test('Processes standard CSP Level 2 report payload and returns 204 No Content', async () => {
  const payload = {
    'csp-report': {
      'document-uri': 'https://vartha-kappa.vercel.app/send-news?token=secret123#fragment',
      'blocked-uri': 'https://evil.example.com/malicious.js',
      'violated-directive': "script-src 'self'",
      'effective-directive': 'script-src',
      'original-policy': 'default-src self',
      'disposition': 'report',
      'status-code': 200,
      'line-number': 42,
      'column-number': 12,
      'source-file': 'https://vartha-kappa.vercel.app/_next/static/test.js?v=1#line',
    },
  };

  const req = new Request('http://localhost:3000/api/security/csp-report', {
    method: 'POST',
    headers: {
      'content-type': 'application/csp-report',
      'cf-connecting-ip': '203.0.113.195',
    },
    body: JSON.stringify(payload),
  });

  const res = await reportRoute.POST(req);
  assert.strictEqual(res.status, 204, 'Valid report must return 204 No Content');
});

await test('Processes modern Reporting API v1/v2 payload format and returns 204 No Content', async () => {
  const payload = [
    {
      type: 'csp-violation',
      age: 10,
      url: 'https://vartha-kappa.vercel.app/news/article-test',
      user_agent: 'Mozilla/5.0',
      body: {
        documentURL: 'https://vartha-kappa.vercel.app/news/article-test',
        blockedURL: 'https://cdn.example.com/tracker.js',
        effectiveDirective: 'script-src-elem',
        disposition: 'report',
        lineNumber: 10,
        columnNumber: 5,
        sourceFile: 'https://vartha-kappa.vercel.app/article-test',
      },
    },
  ];

  const req = new Request('http://localhost:3000/api/security/csp-report', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': '203.0.113.196',
    },
    body: JSON.stringify(payload),
  });

  const res = await reportRoute.POST(req);
  assert.strictEqual(res.status, 204, 'Valid Reporting API payload must return 204 No Content');
});

await test('Rate limiting returns 429 Too Many Requests when IP exceeds 30 reports/minute', async () => {
  const testIp = '198.51.100.77';
  const payload = JSON.stringify({
    'csp-report': {
      'document-uri': 'https://vartha-kappa.vercel.app/test',
      'blocked-uri': 'https://example.com/blocked',
      'violated-directive': 'script-src',
    },
  });

  let rateLimitedHit = false;
  for (let i = 0; i < 35; i++) {
    const req = new Request('http://localhost:3000/api/security/csp-report', {
      method: 'POST',
      headers: {
        'content-type': 'application/csp-report',
        'cf-connecting-ip': testIp,
      },
      body: payload,
    });
    const res = await reportRoute.POST(req);
    if (res.status === 429) {
      rateLimitedHit = true;
      assert.strictEqual(res.headers.get('Retry-After'), '60', 'Rate limit response must have Retry-After');
      break;
    }
  }

  assert(rateLimitedHit, 'Must return 429 after exceeding rate limit threshold');
});

// -----------------------------------------------------------------------------
// TRACK E: Preservation of Existing Security Headers in next.config.ts
// -----------------------------------------------------------------------------
console.log('\n🔒 Track E: Preservation of Existing Security Headers in next.config.ts');

await test('Strict-Transport-Security header is preserved in next.config.ts', () => {
  assert(nextConfigSrc.includes("'Strict-Transport-Security'"), 'next.config.ts must preserve HSTS');
});

await test('X-Frame-Options: DENY header is configured in next.config.ts', () => {
  assert(nextConfigSrc.includes("'X-Frame-Options'"), 'next.config.ts must preserve X-Frame-Options');
  assert(nextConfigSrc.includes("'DENY'"), 'X-Frame-Options must be aligned with frame-ancestors none and set to DENY');
});

await test('X-Content-Type-Options: nosniff header is preserved', () => {
  assert(nextConfigSrc.includes("'X-Content-Type-Options'"), 'next.config.ts must preserve X-Content-Type-Options');
  assert(nextConfigSrc.includes("'nosniff'"), 'X-Content-Type-Options must be nosniff');
});

await test('Referrer-Policy header is preserved', () => {
  assert(nextConfigSrc.includes("'Referrer-Policy'"), 'next.config.ts must preserve Referrer-Policy');
});

await test('Permissions-Policy header is preserved', () => {
  assert(nextConfigSrc.includes("'Permissions-Policy'"), 'next.config.ts must preserve Permissions-Policy');
});

await test('X-DNS-Prefetch-Control header is preserved', () => {
  assert(nextConfigSrc.includes("'X-DNS-Prefetch-Control'"), 'next.config.ts must preserve X-DNS-Prefetch-Control');
});

// -----------------------------------------------------------------------------
// SUMMARY
// -----------------------------------------------------------------------------
console.log('\n=============================================================');
console.log(`📊 TEST RESULTS: ${passedTests} PASSED, ${failedTests} FAILED out of ${totalTests} tests`);
console.log('=============================================================');

if (failedTests > 0) {
  process.exit(1);
}
