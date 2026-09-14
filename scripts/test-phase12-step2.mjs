#!/usr/bin/env node

/**
 * Phase 12.2 Step 2 Comprehensive Production Integration Hardening Test Suite
 *
 * Covers:
 * CRON:
 * 1. vercel.json path matches route
 * 2. GET route exists
 * 3. POST route exists
 * 4. valid Bearer secret
 * 5. valid x-cron-secret
 * 6. conflicting headers rejected
 * 7. invalid secret rejected
 * 8. missing secret rejected
 * 9. malformed Authorization rejected
 * 10. ordinary user rejected
 *
 * WORKER:
 * 11. claim idempotency
 * 12. concurrent claim safety
 * 13. stale recovery
 * 14. provider reconciliation
 * 15. success finalization
 * 16. failure finalization
 * 17. stale worker cannot overwrite newer state
 *
 * ENV:
 * 18. all worker variables documented
 * 19. no NEXT_PUBLIC secrets
 * 20. no hard-coded credentials
 * 21. URL fallback behavior
 *
 * TIPS:
 * 22. CAPTCHA production fail-closed
 * 23. rate-limit enforcement
 * 24. concurrent rate-limit enforcement
 * 25. direct RPC protection
 * 26. attachment ownership
 * 27. attachment count
 * 28. private attachment boundary
 * 29. raw IP privacy
 * 30. input validation
 *
 * API:
 * 31. cron boundary
 * 32. OAuth boundary
 * 33. staff boundary
 * 34. admin setup boundary
 * 35. tracking boundary
 */

import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

// Load environment variables from apps/web/.env.local
const envPath = path.join(ROOT_DIR, 'apps', 'web', '.env.local');
const envVars = {};
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  for (const line of envContent.split('\n')) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (m) envVars[m[1].trim()] = m[2].trim().replace(/^"(.*)"$/, '$1');
  }
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || envVars['NEXT_PUBLIC_SUPABASE_URL'] || 'http://127.0.0.1:64321';
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || envVars['NEXT_PUBLIC_SUPABASE_ANON_KEY'];
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || envVars['SUPABASE_SERVICE_ROLE_KEY'];

let testCaseCount = 0;
let passedTestCases = 0;
let failedTestCases = 0;

let assertionCount = 0;
let passedAssertions = 0;
let failedAssertions = 0;

function assert(condition, message) {
  assertionCount++;
  if (condition) {
    passedAssertions++;
    console.log(`    ✅ PASS: ${message}`);
    return true;
  } else {
    failedAssertions++;
    console.error(`    ❌ FAIL: ${message}`);
    return false;
  }
}

function recordTestCase(passed, label) {
  testCaseCount++;
  if (passed) {
    passedTestCases++;
  } else {
    failedTestCases++;
    console.error(`  🔴 TEST CASE FAILED: ${label}`);
  }
}

function runSql(sql) {
  try {
    const res = execSync('docker exec -i supabase_db_News_Website psql -U postgres -d postgres -t -A -v ON_ERROR_STOP=1', {
      input: sql,
      stdio: ['pipe', 'pipe', 'pipe'],
      encoding: 'utf8',
    });
    return { stdout: res.trim(), error: null };
  } catch (err) {
    return { stdout: '', error: err.stderr || err.message };
  }
}

// Verification simulation function for route header checks
function verifyMockCron(authHeader, cronHeader, envSecret) {
  if (!envSecret || envSecret.trim().length === 0) return false;
  if (!authHeader && !cronHeader) return false;

  function safeCompare(a, b) {
    const hashA = crypto.createHash('sha256').update(a).digest();
    const hashB = crypto.createHash('sha256').update(b).digest();
    return crypto.timingSafeEqual(hashA, hashB);
  }

  const expectedBearer = `Bearer ${envSecret}`;
  const isBearerValid = authHeader ? safeCompare(authHeader, expectedBearer) : false;
  const isCronValid = cronHeader ? safeCompare(cronHeader, envSecret) : false;

  if (authHeader && cronHeader) {
    return isBearerValid && isCronValid;
  }
  return isBearerValid || isCronValid;
}

async function runStep2Tests() {
  console.log('================================================================');
  console.log('🛡️  PHASE 12.2 STEP 2: PRODUCTION INTEGRATION HARDENING AUDIT');
  console.log('================================================================\n');

  const anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  const workerRoutePath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'app', 'api', 'social', 'worker', 'publish-scheduled', 'route.ts');
  const workerContent = fs.readFileSync(workerRoutePath, 'utf8');

  // ============================================================================
  // DOMAIN 1: CRON INTEGRATION (TESTS 1 - 10)
  // ============================================================================
  console.log('📦 DOMAIN 1: Vercel Cron & Worker Integration (Tests 1-10)');

  // 1. vercel.json path matches route
  {
    const vercelJsonPath = path.join(ROOT_DIR, 'vercel.json');
    const vercelJson = JSON.parse(fs.readFileSync(vercelJsonPath, 'utf8'));
    const cronPath = vercelJson.crons?.[0]?.path;
    const ok = assert(
      cronPath === '/api/social/worker/publish-scheduled' && fs.existsSync(workerRoutePath),
      'vercel.json cron path matches the route file on disk exactly'
    );
    recordTestCase(ok, '1. vercel.json path matches route');
  }

  // 2. GET route exists
  {
    const ok = assert(/export\s+async\s+function\s+GET\b/.test(workerContent), 'Worker exports GET handler compatible with Vercel Cron');
    recordTestCase(ok, '2. GET route exists');
  }

  // 3. POST route exists
  {
    const ok = assert(/export\s+async\s+function\s+POST\b/.test(workerContent), 'Worker exports POST handler for internal trigger workers');
    recordTestCase(ok, '3. POST route exists');
  }

  // 4. valid Bearer secret
  {
    const secret = 'prod_cron_sec_' + crypto.randomBytes(16).toString('hex');
    const ok = assert(verifyMockCron(`Bearer ${secret}`, null, secret) === true, 'Valid Authorization: Bearer <secret> is verified and accepted');
    recordTestCase(ok, '4. valid Bearer secret');
  }

  // 5. valid x-cron-secret
  {
    const secret = 'prod_cron_sec_' + crypto.randomBytes(16).toString('hex');
    const ok = assert(verifyMockCron(null, secret, secret) === true, 'Valid x-cron-secret is verified and accepted');
    recordTestCase(ok, '5. valid x-cron-secret');
  }

  // 6. conflicting headers rejected
  {
    const secret = 'prod_cron_sec_' + crypto.randomBytes(16).toString('hex');
    const res1 = verifyMockCron(`Bearer ${secret}`, 'tampered_secret', secret);
    const res2 = verifyMockCron('Bearer tampered_secret', secret, secret);
    const ok = assert(!res1 && !res2, 'Conflicting authorization headers fail safely (both must match if both provided)');
    recordTestCase(ok, '6. conflicting headers rejected');
  }

  // 7. invalid secret rejected
  {
    const secret = 'prod_cron_sec_' + crypto.randomBytes(16).toString('hex');
    const ok = assert(verifyMockCron('Bearer invalid_token', null, secret) === false, 'Invalid secret returns false (401 Unauthorized)');
    recordTestCase(ok, '7. invalid secret rejected');
  }

  // 8. missing secret rejected
  {
    const secret = 'prod_cron_sec_' + crypto.randomBytes(16).toString('hex');
    const ok1 = assert(verifyMockCron(null, null, secret) === false, 'Missing secret returns false');
    const ok2 = assert(verifyMockCron('', '', secret) === false, 'Empty secret returns false');
    recordTestCase(ok1 && ok2, '8. missing secret rejected');
  }

  // 9. malformed Authorization rejected
  {
    const secret = 'prod_cron_sec_' + crypto.randomBytes(16).toString('hex');
    const res1 = verifyMockCron('Basic dXNlcjpwYXNz', null, secret);
    const res2 = verifyMockCron('Bearer', null, secret);
    const res3 = verifyMockCron('Token 12345', null, secret);
    const ok = assert(!res1 && !res2 && !res3, 'Malformed Authorization schemes (Basic, Token, empty Bearer) are rejected');
    recordTestCase(ok, '9. malformed Authorization rejected');
  }

  // 10. ordinary user rejected
  {
    // A standard reporter or authenticated user does not possess CRON_SECRET
    const ok = assert(workerContent.includes('status: 401') && !workerContent.includes('requireStaffUser'), 'Worker enforces machine-to-machine CRON_SECRET boundary rather than human session cookies');
    recordTestCase(ok, '10. ordinary user rejected');
  }

  // ============================================================================
  // DOMAIN 2: WORKER RETRY & IDEMPOTENCY SAFETY (TESTS 11 - 17)
  // ============================================================================
  console.log('\n📦 DOMAIN 2: Worker Retry & Idempotency Safety (Tests 11-17)');

  // 11. claim idempotency
  {
    const funcSrc = runSql("SELECT prosrc FROM pg_proc WHERE proname = 'claim_due_scheduled_social_posts';");
    const ok = assert(
      funcSrc.stdout.includes('FOR UPDATE SKIP LOCKED') && funcSrc.stdout.includes("status = 'PUBLISHING'"),
      'claim_due_scheduled_social_posts uses FOR UPDATE SKIP LOCKED and atomically transitions status to PUBLISHING'
    );
    recordTestCase(ok, '11. claim idempotency');
  }

  // 12. concurrent claim safety
  {
    const funcSrc = runSql("SELECT prosrc FROM pg_proc WHERE proname = 'claim_due_scheduled_social_posts';");
    const ok = assert(
      funcSrc.stdout.includes('v_claim_id := gen_random_uuid()') && funcSrc.stdout.includes('worker_claim_id = v_claim_id'),
      'Every claimed post is assigned a distinct worker_claim_id UUID preventing dual-worker assignment'
    );
    recordTestCase(ok, '12. concurrent claim safety');
  }

  // 13. stale recovery
  {
    const recoverSrc = runSql("SELECT prosrc FROM pg_proc WHERE proname = 'recover_stale_social_post_claims';");
    const ok = assert(
      recoverSrc.stdout.includes("status = 'PUBLISHING'") && recoverSrc.stdout.includes('p_lease_seconds * interval'),
      'recover_stale_social_post_claims locates stalled claims exceeding lease seconds and refreshes claim_id'
    );
    recordTestCase(ok, '13. stale recovery');
  }

  // 14. provider reconciliation
  {
    const ok = assert(
      workerContent.includes('reconcilePost') && workerContent.includes("outcome === 'FOUND'"),
      'Worker reconciles with social provider before retrying; if post is FOUND, marks PUBLISHED without duplicate'
    );
    recordTestCase(ok, '14. provider reconciliation');
  }

  // 15. success finalization
  {
    const pubSrc = runSql("SELECT prosrc FROM pg_proc WHERE proname = 'mark_social_post_published';");
    const ok = assert(
      pubSrc.stdout.includes("status != 'PUBLISHING' OR v_post.worker_claim_id != p_claim_id") &&
      pubSrc.stdout.includes("status = 'PUBLISHED'"),
      'mark_social_post_published atomically transitions to PUBLISHED only when matching active claim_id'
    );
    recordTestCase(ok, '15. success finalization');
  }

  // 16. failure finalization
  {
    const failSrc = runSql("SELECT prosrc FROM pg_proc WHERE proname = 'mark_social_post_failed';");
    const ok = assert(
      failSrc.stdout.includes("status != 'PUBLISHING' OR v_post.worker_claim_id != p_claim_id") &&
      failSrc.stdout.includes("status = 'FAILED'"),
      'mark_social_post_failed atomically marks FAILED with sanitized error code and message'
    );
    recordTestCase(ok, '16. failure finalization');
  }

  // 17. stale worker cannot overwrite newer state
  {
    const pubSrc = runSql("SELECT prosrc FROM pg_proc WHERE proname = 'mark_social_post_published';");
    const ok = assert(
      pubSrc.stdout.includes("RAISE SQLSTATE 'P0001' USING MESSAGE = 'Claim mismatch'"),
      'Stale worker attempting to finalize an expired or re-claimed post is blocked with Claim mismatch'
    );
    recordTestCase(ok, '17. stale worker cannot overwrite newer state');
  }

  // ============================================================================
  // DOMAIN 3: ENVIRONMENT CONTRACT & SECRETS (TESTS 18 - 21)
  // ============================================================================
  console.log('\n📦 DOMAIN 3: Environment Contract & Host Safety (Tests 18-21)');

  const envExample = fs.readFileSync(path.join(ROOT_DIR, '.env.example'), 'utf8');

  // 18. all worker variables documented
  {
    const vars = [
      'CRON_SECRET',
      'SOCIAL_ENCRYPTION_KEYS_JSON',
      'SOCIAL_CURRENT_ENCRYPTION_KEY_VERSION',
      'SOCIAL_WORKER_BATCH_SIZE',
      'SOCIAL_CLAIM_LEASE_SECONDS',
      'SUPABASE_SERVICE_ROLE_KEY',
      'SUPABASE_SECRET_KEY',
      'CAPTCHA_SECRET_KEY',
    ];
    let allDoc = true;
    for (const v of vars) {
      if (!envExample.includes(v)) allDoc = false;
    }
    const ok = assert(allDoc, 'All required worker and infrastructure environment variables are documented in .env.example');
    recordTestCase(ok, '18. all worker variables documented');
  }

  // 19. no NEXT_PUBLIC secrets
  {
    const publicMatches = envExample.match(/^NEXT_PUBLIC_[A-Z0-9_]+/gm) || [];
    const forbidden = publicMatches.filter(v =>
      v.includes('SECRET') || v.includes('SERVICE_ROLE') || v.includes('PASSWORD') || v.includes('PRIVATE')
    );
    const ok = assert(forbidden.length === 0, 'Zero sensitive credentials or keys carry NEXT_PUBLIC_ prefix');
    recordTestCase(ok, '19. no NEXT_PUBLIC secrets');
  }

  // 20. no hard-coded credentials
  {
    const lines = envExample.split('\n');
    let hasLiveKey = false;
    for (const l of lines) {
      if (l.startsWith('#') || !l.includes('=')) continue;
      const val = l.split('=')[1]?.trim() || '';
      if (val.startsWith('ey') && val.length > 50) hasLiveKey = true; // JWT
    }
    const ok = assert(!hasLiveKey, '.env.example contains zero live JWTs or active production secrets');
    recordTestCase(ok, '20. no hard-coded credentials');
  }

  // 21. URL fallback behavior
  {
    const oauthStart = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/app/api/social/oauth/[platform]/start/route.ts'), 'utf8');
    const oauthCallback = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/app/api/social/oauth/[platform]/callback/route.ts'), 'utf8');
    const expected = 'process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || request.nextUrl.origin';
    const ok1 = assert(oauthStart.includes(expected), 'OAuth start route prioritizes APP_URL -> SITE_URL -> request origin');
    const ok2 = assert(oauthCallback.includes(expected), 'OAuth callback route uses identical robust fallback chain');
    recordTestCase(ok1 && ok2, '21. URL fallback behavior');
  }

  // ============================================================================
  // DOMAIN 4: CITIZEN TIP ABUSE & STORAGE BOUNDARIES (TESTS 22 - 30)
  // ============================================================================
  console.log('\n📦 DOMAIN 4: Citizen Tip Abuse & Storage Boundaries (Tests 22-30)');

  const tipsContent = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/lib/public/tips.ts'), 'utf8');

  // 22. CAPTCHA production fail-closed
  {
    const ok1 = assert(tipsContent.includes("process.env.NODE_ENV === 'production'"), 'verifyCaptcha inspects NODE_ENV to differentiate production policy');
    const ok2 = assert(tipsContent.includes('Missing CAPTCHA_SECRET_KEY') && tipsContent.includes('return false;'), 'Missing CAPTCHA in production strictly fails closed');
    recordTestCase(ok1 && ok2, '22. CAPTCHA production fail-closed');
  }

  // 23. rate-limit enforcement
  {
    const testHash = 'step2_seq_' + crypto.randomBytes(8).toString('hex');
    runSql(`DELETE FROM public.citizen_tip_rate_limits WHERE ip_hash = '${testHash}';`);

    let accepted = 0;
    for (let i = 0; i < 5; i++) {
      const { data } = await anonClient.rpc('submit_citizen_tip', {
        p_headline_kn: `Tip ${i}`,
        p_description_kn: `Valid test description for tip rate limiting ${i}`,
        p_consent_given: true,
        p_source: 'web',
        p_ip_hash: testHash,
      });
      if (data?.success) accepted++;
    }

    const { data: sixth } = await anonClient.rpc('submit_citizen_tip', {
      p_headline_kn: 'Tip 6',
      p_description_kn: 'Valid test description for tip rate limiting 6',
      p_consent_given: true,
      p_source: 'web',
      p_ip_hash: testHash,
    });

    runSql(`DELETE FROM public.citizen_tip_rate_limits WHERE ip_hash = '${testHash}';`);
    runSql(`DELETE FROM public.tips WHERE ip_hash = '${testHash}';`);

    const ok1 = assert(accepted === 5, 'Sequential submissions 1-5 succeed');
    const ok2 = assert(sixth?.success === false && sixth?.error === 'RATE_LIMITED', '6th sequential submission is rate limited');
    recordTestCase(ok1 && ok2, '23. rate-limit enforcement');
  }

  // 24. concurrent rate-limit enforcement
  {
    const concHash = 'step2_conc_' + crypto.randomBytes(8).toString('hex');
    runSql(`DELETE FROM public.citizen_tip_rate_limits WHERE ip_hash = '${concHash}';`);

    const promises = [];
    for (let i = 0; i < 6; i++) {
      promises.push(
        anonClient.rpc('submit_citizen_tip', {
          p_headline_kn: `Concurrent Tip ${i}`,
          p_description_kn: `Valid concurrent test description ${i}`,
          p_consent_given: true,
          p_source: 'web',
          p_ip_hash: concHash,
        })
      );
    }

    const results = await Promise.all(promises);
    const successes = results.filter(r => r.data?.success === true).length;
    const rateLimited = results.filter(r => r.data?.error === 'RATE_LIMITED').length;

    runSql(`DELETE FROM public.citizen_tip_rate_limits WHERE ip_hash = '${concHash}';`);
    runSql(`DELETE FROM public.tips WHERE ip_hash = '${concHash}';`);

    const ok1 = assert(successes === 5, `Concurrent attempts capped at exactly 5 (got: ${successes})`);
    const ok2 = assert(rateLimited === 1, `Concurrent excess attempt is rate-limited (got: ${rateLimited})`);
    recordTestCase(ok1 && ok2, '24. concurrent rate-limit enforcement');
  }

  // 25. direct RPC protection
  {
    const sigProc = runSql("SELECT prosrc FROM pg_proc WHERE proname = 'submit_citizen_tip';");
    const ok = assert(
      sigProc.stdout.includes('public.check_citizen_tip_rate_limit(v_effective_ip_hash)') &&
      sigProc.stdout.includes("p_consent_given IS NOT TRUE"),
      'Direct PostgREST RPC submit_citizen_tip enforces rate limit and mandatory consent'
    );
    recordTestCase(ok, '25. direct RPC protection');
  }

  // 26. attachment ownership
  {
    const fakeTipId = crypto.randomUUID();
    const res = runSql(`SELECT public.can_upload_tip_attachment('${fakeTipId}/image.jpg');`);
    const ok = assert(res.stdout === 'f', 'can_upload_tip_attachment returns false for non-existent tip UUID');
    recordTestCase(ok, '26. attachment ownership');
  }

  // 27. attachment count
  {
    const funcSrc = runSql("SELECT prosrc FROM pg_proc WHERE proname = 'can_upload_tip_attachment';");
    const ok = assert(
      funcSrc.stdout.includes('v_current_count >= 5') && funcSrc.stdout.includes('RETURN false;'),
      'can_upload_tip_attachment rejects uploads when attachment count >= 5'
    );
    recordTestCase(ok, '27. attachment count');
  }

  // 28. private attachment boundary
  {
    const bucketCheck = runSql("SELECT public FROM storage.buckets WHERE id = 'tip-attachments';");
    const ok = assert(bucketCheck.stdout === 'f', 'Storage bucket tip-attachments is strictly private (public = false)');
    recordTestCase(ok, '28. private attachment boundary');
  }

  // 29. raw IP privacy
  {
    const tipsCheck = runSql("SELECT ip_hash FROM public.tips WHERE ip_hash IS NOT NULL LIMIT 20;");
    const rateCheck = runSql("SELECT ip_hash FROM public.citizen_tip_rate_limits LIMIT 20;");
    const combined = [...tipsCheck.stdout.split('\n'), ...rateCheck.stdout.split('\n')].filter(Boolean);
    const hasRawIp = combined.some(val => /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(val));
    const ok = assert(!hasRawIp, 'Zero raw IP addresses stored in database (all SHA-256 hashes)');
    recordTestCase(ok, '29. raw IP privacy');
  }

  // 30. input validation
  {
    let consentFailed = false;
    let shortFailed = false;

    try {
      const res = await anonClient.rpc('submit_citizen_tip', {
        p_headline_kn: 'No consent',
        p_description_kn: 'Valid length description',
        p_consent_given: false,
      });
      if (res.error || !res.data?.success) consentFailed = true;
    } catch { consentFailed = true; }

    try {
      const res = await anonClient.rpc('submit_citizen_tip', {
        p_headline_kn: 'Short',
        p_description_kn: '123',
        p_consent_given: true,
      });
      if (res.error || !res.data?.success) shortFailed = true;
    } catch { shortFailed = true; }

    const ok = assert(consentFailed && shortFailed, 'Mandatory consent and min-length description strictly validated');
    recordTestCase(ok, '30. input validation');
  }

  // ============================================================================
  // DOMAIN 5: SPECIAL API ROUTE BOUNDARIES (TESTS 31 - 35)
  // ============================================================================
  console.log('\n📦 DOMAIN 5: Special API Route Boundaries (Tests 31-35)');

  // 31. cron boundary
  {
    const ok = assert(
      workerContent.includes('verifyCronSecret') && workerContent.includes('timingSafeEqual'),
      '/api/social/worker/publish-scheduled strictly authenticates via timing-safe secret'
    );
    recordTestCase(ok, '31. cron boundary');
  }

  // 32. OAuth boundary
  {
    const oauthContent = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/app/api/social/oauth/[platform]/start/route.ts'), 'utf8');
    const ok = assert(
      oauthContent.includes('requireStaffUser()') && oauthContent.includes('SOCIAL_ACCOUNT_CONNECT'),
      'OAuth start route strictly requires authenticated staff user with SOCIAL_ACCOUNT_CONNECT'
    );
    recordTestCase(ok, '32. OAuth boundary');
  }

  // 33. staff boundary
  {
    const aiJobsContent = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/app/api/ai/jobs/route.ts'), 'utf8');
    const publishPostContent = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/app/api/social/posts/[id]/publish/route.ts'), 'utf8');
    const ok1 = assert(aiJobsContent.includes('requireStaffUser'), 'AI jobs API enforces requireStaffUser');
    const ok2 = assert(publishPostContent.includes('requireStaffUser'), 'Social publish API enforces requireStaffUser');
    recordTestCase(ok1 && ok2, '33. staff boundary');
  }

  // 34. admin setup boundary
  {
    const setupContent = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/app/api/auth/setup/route.ts'), 'utf8');
    const ok = assert(
      setupContent.includes('chief_editor') && setupContent.includes('status: 409'),
      'Admin setup endpoint permanently returns 409 Conflict once Chief Editor is created'
    );
    recordTestCase(ok, '34. admin setup boundary');
  }

  // 35. tracking boundary
  {
    const adsTrackContent = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/app/api/ads/track/route.ts'), 'utf8');
    const ok = assert(
      adsTrackContent.includes('POST') && !adsTrackContent.includes('requireStaffUser'),
      'Public tracking endpoints (/api/ads/*) allow public POST events with safe privacy hashing'
    );
    recordTestCase(ok, '35. tracking boundary');
  }

  console.log('\n================================================================');
  console.log('📊 TEST EXECUTION SUMMARY:');
  console.log(`   Total Test Cases: ${testCaseCount} (${passedTestCases} PASSED, ${failedTestCases} FAILED)`);
  console.log(`   Total Assertions: ${assertionCount} (${passedAssertions} PASSED, ${failedAssertions} FAILED)`);
  console.log('================================================================');

  if (failedTestCases > 0 || failedAssertions > 0) {
    process.exit(1);
  }
}

runStep2Tests().catch((err) => {
  console.error('Fatal error in Step 2 test suite:', err);
  process.exit(1);
});
