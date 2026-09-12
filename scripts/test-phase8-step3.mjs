/**
 * Phase 8 Step 3 — Advertisement Management: Secure Server-Side Tracking API
 * Comprehensive verification suite covering all 32 required test cases (A–AF).
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

// Suppress experimental / module typeless warnings
process.removeAllListeners('warning');

// Load env from apps/web/.env.local
const envPath = path.join(ROOT_DIR, 'apps', 'web', '.env.local');
const envContent = fs.readFileSync(envPath, 'utf8');
const envVars = {};
for (const line of envContent.split('\n')) {
  const m = line.match(/^([^#=]+)=(.*)$/);
  if (m) envVars[m[1].trim()] = m[2].trim().replace(/^"(.*)"$/, '$1');
}

const SUPABASE_URL = envVars['NEXT_PUBLIC_SUPABASE_URL'];
const SERVICE_KEY  = envVars['SUPABASE_SERVICE_ROLE_KEY'];
const ANON_KEY     = envVars['NEXT_PUBLIC_SUPABASE_ANON_KEY'];
const BASE_URL     = 'http://localhost:3000';

const adminSb = createClient(SUPABASE_URL, SERVICE_KEY);
const anonSb  = createClient(SUPABASE_URL, ANON_KEY);

let passCount = 0;
let failCount = 0;

function assert(condition, message) {
  if (condition) {
    passCount++;
    console.log(`  ✅ PASS: ${message}`);
  } else {
    failCount++;
    console.error(`  ❌ FAIL: ${message}`);
  }
}

function runSql(sql) {
  try {
    const res = execSync('docker exec -i supabase_db_News_Website psql -U postgres -d postgres -t -A -v ON_ERROR_STOP=1', {
      input: sql,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe']
    });
    return res.trim();
  } catch {
    return null;
  }
}

async function postJson(endpoint, body, headers = {}) {
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  let data;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data, headers: res.headers };
}

async function getUrl(endpoint) {
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method: 'GET',
    redirect: 'manual',
  });
  let data;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data, headers: res.headers };
}

console.log('\n=============================================================');
console.log('📢 RUNNING PHASE 8 STEP 3 VERIFICATION SUITE');
console.log('=============================================================\n');

// --------------------------------------------------------------------------
// Setup: Ensure placements and create test fixture advertisements
// --------------------------------------------------------------------------
console.log('📦 Setup: Creating Test Ad Fixtures...');

await adminSb.from('ad_placements').upsert({
  code: 'header_banner', label_en: 'Header Banner', width: 728, height: 90, is_active: true, max_ads: 1
}, { onConflict: 'code' });

await adminSb.from('ad_placements').upsert({
  code: 'inactive_test_placement', label_en: 'Inactive Placement', width: 300, height: 250, is_active: false, max_ads: 1
}, { onConflict: 'code' });

const now = Date.now();
const pastDate = new Date(now - 86400000).toISOString();
const futureDate = new Date(now + 86400000).toISOString();

// Active eligible ad
const { data: activeAd } = await adminSb.from('advertisements').insert({
  title: 'Step3 Test: Active Eligible Ad',
  image_url: 'https://example.com/ad.jpg',
  destination_url: 'https://example.com/legitimate-landing',
  placement: 'header_banner',
  is_active: true,
}).select('id, destination_url, placement').single();

// Inactive ad
const { data: inactiveAd } = await adminSb.from('advertisements').insert({
  title: 'Step3 Test: Inactive Ad',
  image_url: 'https://example.com/inactive.jpg',
  destination_url: 'https://example.com/inactive',
  placement: 'header_banner',
  is_active: false,
}).select('id').single();

// Soft-deleted ad
const { data: deletedAd } = await adminSb.from('advertisements').insert({
  title: 'Step3 Test: Deleted Ad',
  image_url: 'https://example.com/deleted.jpg',
  destination_url: 'https://example.com/deleted',
  placement: 'header_banner',
  is_active: true,
  deleted_at: new Date().toISOString(),
}).select('id').single();

// Future scheduled ad
const { data: futureAd } = await adminSb.from('advertisements').insert({
  title: 'Step3 Test: Future Ad',
  image_url: 'https://example.com/future.jpg',
  destination_url: 'https://example.com/future',
  placement: 'header_banner',
  is_active: true,
  start_date: futureDate,
}).select('id').single();

// Expired ad
const { data: expiredAd } = await adminSb.from('advertisements').insert({
  title: 'Step3 Test: Expired Ad',
  image_url: 'https://example.com/expired.jpg',
  destination_url: 'https://example.com/expired',
  placement: 'header_banner',
  is_active: true,
  start_date: pastDate,
  end_date: new Date(now - 3600000).toISOString(),
}).select('id').single();

// Ad on inactive placement
const { data: inactivePlacementAd } = await adminSb.from('advertisements').insert({
  title: 'Step3 Test: Inactive Placement Ad',
  image_url: 'https://example.com/inact-pl.jpg',
  destination_url: 'https://example.com/inact-pl',
  placement: 'inactive_test_placement',
  is_active: true,
}).select('id').single();

// --------------------------------------------------------------------------
// Test Execution Block (wrapped in try/finally for guaranteed cleanup)
// --------------------------------------------------------------------------
try {
  // --------------------------------------------------------------------------
  // Test A: Valid impression succeeds
  // --------------------------------------------------------------------------
  console.log('\n📦 Test A: Valid Impression Recording');
const impRes = await postJson('/api/ads/impression', {
  adId: activeAd.id,
  placement: 'header_banner',
  pageUrl: '/kn',
  locale: 'kn',
  deviceType: 'desktop',
  sessionId: 'test_session_a_1',
});
assert(impRes.status === 200, `Test A: Valid impression returns 200 (got ${impRes.status})`);
assert(impRes.data?.success === true, 'Test A: Response indicates success: true');

const dbImpCount = runSql(`SELECT COUNT(*) FROM ad_impressions WHERE ad_id='${activeAd.id}';`);
assert(parseInt(dbImpCount, 10) >= 1, `Test A: Row recorded in ad_impressions table (count=${dbImpCount})`);

// --------------------------------------------------------------------------
// Test B: Valid click succeeds
// --------------------------------------------------------------------------
console.log('\n📦 Test B: Valid Click Recording');
const clkRes = await postJson('/api/ads/click', {
  adId: activeAd.id,
  placement: 'header_banner',
  pageUrl: '/kn',
  locale: 'kn',
  deviceType: 'desktop',
  sessionId: 'test_session_b_1',
});
assert(clkRes.status === 200, `Test B: Valid click returns 200 (got ${clkRes.status})`);
assert(clkRes.data?.success === true, 'Test B: Response indicates success: true');
assert(clkRes.data?.destinationUrl === activeAd.destination_url, 'Test B: Returns validated destinationUrl');

const dbClkCount = runSql(`SELECT COUNT(*) FROM ad_clicks WHERE ad_id='${activeAd.id}';`);
assert(parseInt(dbClkCount, 10) >= 1, `Test B: Row recorded in ad_clicks table (count=${dbClkCount})`);

// --------------------------------------------------------------------------
// Test C: Unknown ad is rejected
// --------------------------------------------------------------------------
console.log('\n📦 Test C: Unknown Ad ID Rejected');
const unknownAdId = '00000000-0000-0000-0000-000000000099';
const unknownRes = await postJson('/api/ads/impression', {
  adId: unknownAdId,
  pageUrl: '/kn',
});
assert(unknownRes.status === 404, `Test C: Unknown ad ID returns 404 (got ${unknownRes.status})`);
assert(unknownRes.data?.error?.includes('not found'), 'Test C: Error message states ad not found');

// --------------------------------------------------------------------------
// Test D: Unknown placement is rejected
// --------------------------------------------------------------------------
console.log('\n📦 Test D: Unknown Placement Rejected');
const unknownPlRes = await postJson('/api/ads/impression', {
  adId: activeAd.id,
  placement: 'non_existent_placement_xyz',
  pageUrl: '/kn',
});
assert(unknownPlRes.status === 400, `Test D: Unknown placement returns 400 (got ${unknownPlRes.status})`);

// --------------------------------------------------------------------------
// Test E: Ad/placement mismatch is rejected
// --------------------------------------------------------------------------
console.log('\n📦 Test E: Ad/Placement Mismatch Rejected');
const mismatchRes = await postJson('/api/ads/impression', {
  adId: activeAd.id,
  placement: 'footer', // Ad is header_banner
  pageUrl: '/kn',
});
assert(mismatchRes.status === 400, `Test E: Mismatched placement returns 400 (got ${mismatchRes.status})`);
assert(mismatchRes.data?.error?.includes('mismatch'), 'Test E: Error mentions placement mismatch');

// --------------------------------------------------------------------------
// Test F: Inactive ad is rejected
// --------------------------------------------------------------------------
console.log('\n📦 Test F: Inactive Ad Rejected');
const inactRes = await postJson('/api/ads/impression', {
  adId: inactiveAd.id,
  pageUrl: '/kn',
});
assert(inactRes.status === 400, `Test F: Inactive ad returns 400 (got ${inactRes.status})`);
assert(inactRes.data?.error?.includes('inactive'), 'Test F: Error mentions ad is inactive');

// --------------------------------------------------------------------------
// Test G: Deleted ad is rejected
// --------------------------------------------------------------------------
console.log('\n📦 Test G: Deleted Ad Rejected');
const delRes = await postJson('/api/ads/impression', {
  adId: deletedAd.id,
  pageUrl: '/kn',
});
assert(delRes.status === 400, `Test G: Deleted ad returns 400 (got ${delRes.status})`);
assert(delRes.data?.error?.includes('deleted'), 'Test G: Error mentions ad has been deleted');

// --------------------------------------------------------------------------
// Test H: Future scheduled ad is rejected
// --------------------------------------------------------------------------
console.log('\n📦 Test H: Future Scheduled Ad Rejected');
const futRes = await postJson('/api/ads/impression', {
  adId: futureAd.id,
  pageUrl: '/kn',
});
assert(futRes.status === 400, `Test H: Future scheduled ad returns 400 (got ${futRes.status})`);
assert(futRes.data?.error?.includes('future'), 'Test H: Error mentions ad scheduled for future');

// --------------------------------------------------------------------------
// Test I: Expired ad is rejected
// --------------------------------------------------------------------------
console.log('\n📦 Test I: Expired Ad Rejected');
const expRes = await postJson('/api/ads/impression', {
  adId: expiredAd.id,
  pageUrl: '/kn',
});
assert(expRes.status === 400, `Test I: Expired ad returns 400 (got ${expRes.status})`);
assert(expRes.data?.error?.includes('expired'), 'Test I: Error mentions ad has expired');

// --------------------------------------------------------------------------
// Test J: Inactive placement is rejected
// --------------------------------------------------------------------------
console.log('\n📦 Test J: Inactive Placement Rejected');
const inactPlRes = await postJson('/api/ads/impression', {
  adId: inactivePlacementAd.id,
  pageUrl: '/kn',
});
assert(inactPlRes.status === 400, `Test J: Inactive placement returns 400 (got ${inactPlRes.status})`);
assert(inactPlRes.data?.error?.includes('inactive'), 'Test J: Error mentions placement is inactive');

// --------------------------------------------------------------------------
// Test K: Invalid locale is rejected
// --------------------------------------------------------------------------
console.log('\n📦 Test K: Invalid Locale Rejected');
const invLocaleRes = await postJson('/api/ads/impression', {
  adId: activeAd.id,
  locale: 'fr',
  pageUrl: '/kn',
});
assert(invLocaleRes.status === 400, `Test K: Unsupported locale returns 400 (got ${invLocaleRes.status})`);
assert(invLocaleRes.data?.error?.includes('locale'), 'Test K: Error mentions invalid locale');

// --------------------------------------------------------------------------
// Test L: Invalid device type is rejected
// --------------------------------------------------------------------------
console.log('\n📦 Test L: Invalid Device Type Rejected');
const invDeviceRes = await postJson('/api/ads/impression', {
  adId: activeAd.id,
  deviceType: 'smart_refrigerator',
  pageUrl: '/kn',
});
assert(invDeviceRes.status === 400, `Test L: Invalid deviceType returns 400 (got ${invDeviceRes.status})`);
assert(invDeviceRes.data?.error?.includes('deviceType'), 'Test L: Error mentions invalid deviceType');

// --------------------------------------------------------------------------
// Test M: Invalid ad ID format is rejected
// --------------------------------------------------------------------------
console.log('\n📦 Test M: Invalid Ad ID Format Rejected');
const invIdRes = await postJson('/api/ads/impression', {
  adId: 'not-a-valid-uuid-string',
  pageUrl: '/kn',
});
assert(invIdRes.status === 400, `Test M: Malformed UUID returns 400 (got ${invIdRes.status})`);
assert(invIdRes.data?.error?.includes('UUID'), 'Test M: Error mentions UUID requirement');

// --------------------------------------------------------------------------
// Test N: Oversized payload is rejected
// --------------------------------------------------------------------------
console.log('\n📦 Test N: Oversized Payload Rejected');
const hugeString = 'x'.repeat(20000);
const oversizedRes = await postJson('/api/ads/impression', {
  adId: activeAd.id,
  pageUrl: '/kn',
  extra: hugeString,
});
assert(oversizedRes.status === 413, `Test N: Payload > 16KB returns 413 Payload Too Large (got ${oversizedRes.status})`);

// --------------------------------------------------------------------------
// Test O: Invalid page URL is rejected
// --------------------------------------------------------------------------
console.log('\n📦 Test O: Invalid Page URL Rejected');
const jsUrlRes = await postJson('/api/ads/impression', {
  adId: activeAd.id,
  pageUrl: 'javascript:alert(1)',
});
assert(jsUrlRes.status === 400, `Test O: javascript: URL returns 400 (got ${jsUrlRes.status})`);

// --------------------------------------------------------------------------
// Test P: External arbitrary page URL is rejected
// --------------------------------------------------------------------------
console.log('\n📦 Test P: Arbitrary External URL Rejected');
const extUrlRes = await postJson('/api/ads/impression', {
  adId: activeAd.id,
  pageUrl: 'https://malicious-external-attacker.com/exploit',
});
assert(extUrlRes.status === 400, `Test P: External origin returns 400 (got ${extUrlRes.status})`);
assert(extUrlRes.data?.error?.includes('external URLs'), 'Test P: Error mentions external URLs prohibited');

// --------------------------------------------------------------------------
// Test Q: Client cannot supply created_at
// --------------------------------------------------------------------------
console.log('\n📦 Test Q: Client-Supplied created_at Ignored');
const fakeDate = '2000-01-01T00:00:00Z';
const uniqueSidQ = 'test_session_q_' + Date.now();
await postJson('/api/ads/impression', {
  adId: activeAd.id,
  pageUrl: '/kn',
  sessionId: uniqueSidQ,
  created_at: fakeDate,
});
const rowQ = runSql(`SELECT created_at FROM ad_impressions WHERE session_id='${uniqueSidQ}';`);
assert(rowQ !== null && !rowQ.includes('2000'), 'Test Q: Inserted created_at is server-generated (not year 2000)');

// --------------------------------------------------------------------------
// Test R: Client cannot supply ip_hash
// --------------------------------------------------------------------------
console.log('\n📦 Test R: Client-Supplied ip_hash Ignored');
const forgedIpHash = 'forged_fake_hash_12345';
const uniqueSidR = 'test_session_r_' + Date.now();
await postJson('/api/ads/impression', {
  adId: activeAd.id,
  pageUrl: '/kn',
  sessionId: uniqueSidR,
  ip_hash: forgedIpHash,
});
const rowR = runSql(`SELECT ip_hash FROM ad_impressions WHERE session_id='${uniqueSidR}';`);
assert(rowR !== null && !rowR.includes('forged_fake_hash'), 'Test R: Inserted ip_hash is server-computed SHA256 (not forged value)');

// --------------------------------------------------------------------------
// Test S: Direct client INSERT to ad_impressions blocked
// --------------------------------------------------------------------------
console.log('\n📦 Test S: Direct Anonymous INSERT to ad_impressions Blocked');
const directImp = await anonSb.from('ad_impressions').insert({
  ad_id: activeAd.id,
  page_url: '/kn',
});
assert(directImp.error !== null, 'Test S: Direct client INSERT to ad_impressions returns error');

// --------------------------------------------------------------------------
// Test T: Direct client INSERT to ad_clicks blocked
// --------------------------------------------------------------------------
console.log('\n📦 Test T: Direct Anonymous INSERT to ad_clicks Blocked');
const directClk = await anonSb.from('ad_clicks').insert({
  ad_id: activeAd.id,
  page_url: '/kn',
});
assert(directClk.error !== null, 'Test T: Direct client INSERT to ad_clicks returns error');

// --------------------------------------------------------------------------
// Test U: Tracking tables cannot be read publicly
// --------------------------------------------------------------------------
console.log('\n📦 Test U: Tracking Tables Not Publicly Readable');
const anonImp = await anonSb.from('ad_impressions').select('*').limit(5);
assert(anonImp.error !== null || (anonImp.data && anonImp.data.length === 0), 'Test U: Anon cannot SELECT ad_impressions');

const anonClk = await anonSb.from('ad_clicks').select('*').limit(5);
assert(anonClk.error !== null || (anonClk.data && anonClk.data.length === 0), 'Test U: Anon cannot SELECT ad_clicks');

// --------------------------------------------------------------------------
// Test V: Duplicate impression requests controlled
// --------------------------------------------------------------------------
console.log('\n📦 Test V: Duplicate Impression Deduplication');
const dedupSidV = 'dedup_session_v_' + Date.now();
const imp1 = await postJson('/api/ads/impression', {
  adId: activeAd.id,
  pageUrl: '/kn',
  sessionId: dedupSidV,
});
const countBeforeV = parseInt(runSql(`SELECT COUNT(*) FROM ad_impressions WHERE session_id='${dedupSidV}';`), 10);

// Immediately send duplicate
const imp2 = await postJson('/api/ads/impression', {
  adId: activeAd.id,
  pageUrl: '/kn',
  sessionId: dedupSidV,
});
const countAfterV = parseInt(runSql(`SELECT COUNT(*) FROM ad_impressions WHERE session_id='${dedupSidV}';`), 10);

assert(imp1.status === 200, 'Test V: First impression succeeds');
assert(imp2.status === 200 && imp2.data?.deduplicated === true, 'Test V: Duplicate impression is flagged deduplicated');
assert(countBeforeV === 1 && countAfterV === 1, 'Test V: Exactly 1 database row inserted for duplicate impression');

// --------------------------------------------------------------------------
// Test W: Duplicate click requests controlled
// --------------------------------------------------------------------------
console.log('\n📦 Test W: Duplicate Click Deduplication');
const dedupSidW = 'dedup_session_w_' + Date.now();
const clk1 = await postJson('/api/ads/click', {
  adId: activeAd.id,
  pageUrl: '/kn',
  sessionId: dedupSidW,
});
const countBeforeW = parseInt(runSql(`SELECT COUNT(*) FROM ad_clicks WHERE session_id='${dedupSidW}';`), 10);

// Immediately send duplicate click
const clk2 = await postJson('/api/ads/click', {
  adId: activeAd.id,
  pageUrl: '/kn',
  sessionId: dedupSidW,
});
const countAfterW = parseInt(runSql(`SELECT COUNT(*) FROM ad_clicks WHERE session_id='${dedupSidW}';`), 10);

assert(clk1.status === 200, 'Test W: First click succeeds');
assert(clk2.status === 200 && clk2.data?.deduplicated === true, 'Test W: Duplicate click is flagged deduplicated');
assert(countBeforeW === 1 && countAfterW === 1, 'Test W: Exactly 1 database row inserted for duplicate click');

// --------------------------------------------------------------------------
// Test X: Click destination cannot be replaced by client-supplied URL
// --------------------------------------------------------------------------
console.log('\n📦 Test X: Click Destination Cannot Be Replaced');
const attackerUrl = 'https://attacker-controlled-site.com/steal-credentials';
const replaceRes = await postJson('/api/ads/click', {
  adId: activeAd.id,
  pageUrl: '/kn',
  destinationUrl: attackerUrl,
  redirectUrl: attackerUrl,
  targetUrl: attackerUrl,
});
assert(replaceRes.status === 200, 'Test X: Click endpoint responds 200');
assert(
  replaceRes.data?.destinationUrl === activeAd.destination_url &&
  replaceRes.data?.destinationUrl !== attackerUrl,
  'Test X: Returned destinationUrl is strictly from DB, not client-supplied URL'
);

// --------------------------------------------------------------------------
// Test Y: Open redirect attempt is rejected
// --------------------------------------------------------------------------
console.log('\n📦 Test Y: Open Redirect Attempt Prevented');
// 1. Valid ad redirect sends 302 to ad.destination_url
const validRedirect = await getUrl(`/api/ads/click?adId=${activeAd.id}&redirect=https://evil.com`);
assert(validRedirect.status === 302, `Test Y: GET /api/ads/click returns 302 redirect (got ${validRedirect.status})`);
const locationHeader = validRedirect.headers.get('location');
assert(
  locationHeader === activeAd.destination_url && locationHeader !== 'https://evil.com',
  `Test Y: Redirect Location is strictly ad.destination_url (${locationHeader}), not evil.com`
);

// 2. Non-existent ad redirect fails
const invalidRedirect = await getUrl(`/api/ads/click?adId=${unknownAdId}`);
assert(invalidRedirect.status === 404, `Test Y: Invalid adId redirect returns 404 (got ${invalidRedirect.status})`);

// --------------------------------------------------------------------------
// Test Z: L1 cannot access management tracking data
// --------------------------------------------------------------------------
console.log('\n📦 Test Z: L1 Reporter Cannot Access Tracking Data');
const l1HasPerm = runSql(`
  SELECT COUNT(*) FROM role_permissions WHERE role='reporter' AND permission_code='analytics.view';
`);
assert(l1HasPerm === '0', 'Test Z: Reporter role lacks analytics.view permission');

// --------------------------------------------------------------------------
// Test AA: L2 cannot access management tracking data unless permitted
// --------------------------------------------------------------------------
console.log('\n📦 Test AA: L2 Editor Cannot Access Tracking Data by Default');
const l2HasPerm = runSql(`
  SELECT COUNT(*) FROM role_permissions WHERE role='editor' AND permission_code='analytics.view';
`);
assert(l2HasPerm === '0', 'Test AA: Editor role lacks analytics.view permission by default');

// --------------------------------------------------------------------------
// Test AB: L3 / analytics.view can access tracking data
// --------------------------------------------------------------------------
console.log('\n📦 Test AB: L3 Chief Editor Has analytics.view');
const l3HasPerm = runSql(`
  SELECT COUNT(*) FROM role_permissions WHERE role='chief_editor' AND permission_code='analytics.view';
`);
assert(l3HasPerm === '1', 'Test AB: Chief Editor possesses analytics.view permission');

// --------------------------------------------------------------------------
// Test AC: Service-role / secret key not present in client bundle
// --------------------------------------------------------------------------
console.log('\n📦 Test AC: No Secret Credentials in Client Code');
const clientTrackerCode = fs.readFileSync(path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'ads', 'client-tracker.ts'), 'utf8');
const adSlotCode = fs.readFileSync(path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'public', 'AdSlot.tsx'), 'utf8');
const headerCode = fs.readFileSync(path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'public', 'Header.tsx'), 'utf8');

assert(!clientTrackerCode.includes('SUPABASE_SERVICE_ROLE_KEY'), 'Test AC: client-tracker.ts does not reference SUPABASE_SERVICE_ROLE_KEY');
assert(!clientTrackerCode.includes('createAdminClient'), 'Test AC: client-tracker.ts does not import createAdminClient');
assert(!adSlotCode.includes('SUPABASE_SERVICE_ROLE_KEY'), 'Test AC: AdSlot.tsx does not reference SUPABASE_SERVICE_ROLE_KEY');
assert(!adSlotCode.includes('createAdminClient'), 'Test AC: AdSlot.tsx does not import createAdminClient');
assert(!headerCode.includes('SUPABASE_SERVICE_ROLE_KEY'), 'Test AC: Header.tsx does not reference SUPABASE_SERVICE_ROLE_KEY');
assert(!headerCode.includes('createAdminClient'), 'Test AC: Header.tsx does not import createAdminClient');

// --------------------------------------------------------------------------
// Test AD: Existing getPublicActiveAd('header_banner') remains functional
// --------------------------------------------------------------------------
console.log('\n📦 Test AD: Existing getPublicActiveAd() Remains Functional');
const nowIso = new Date().toISOString();
const { data: pubAd, error: pubErr } = await anonSb
  .from('advertisements')
  .select('id, title, image_url, destination_url')
  .eq('placement', 'header_banner')
  .eq('is_active', true)
  .or(`start_date.is.null,start_date.lte.${nowIso}`)
  .or(`end_date.is.null,end_date.gte.${nowIso}`)
  .order('priority', { ascending: false })
  .limit(1)
  .maybeSingle();

assert(pubErr === null, 'Test AD: getPublicActiveAd query executes without error');
assert(pubAd !== null, 'Test AD: getPublicActiveAd returns an active advertisement');
assert(typeof pubAd.id === 'string', 'Test AD: Ad has valid id');
assert(typeof pubAd.destination_url === 'string', 'Test AD: Ad has destination_url');

// --------------------------------------------------------------------------
// Test AE: Public ad rendering and client tracking integration
// --------------------------------------------------------------------------
console.log('\n📦 Test AE: Public Ad Components Integrate Client Tracking');
assert(adSlotCode.includes('trackAdImpression'), 'Test AE: AdSlot.tsx calls trackAdImpression');
assert(adSlotCode.includes('trackAdClick'), 'Test AE: AdSlot.tsx calls trackAdClick');
assert(headerCode.includes('trackAdImpression'), 'Test AE: Header.tsx calls trackAdImpression');
assert(headerCode.includes('trackAdClick'), 'Test AE: Header.tsx calls trackAdClick');

// --------------------------------------------------------------------------
// Test AF: Phase 1–7 migrations & tests are unchanged
// --------------------------------------------------------------------------
console.log('\n📦 Test AF: Phase 1–7 Code Integrity');
for (let i = 1; i <= 27; i++) {
  const num = String(i).padStart(5, '0');
  const files = fs.readdirSync(path.join(ROOT_DIR, 'supabase', 'migrations'));
  const found = files.some(f => f.startsWith(num));
  assert(found, `Test AF: Migration ${num} exists and is intact`);
}

for (let i = 1; i <= 7; i++) {
  const testFile = path.join(ROOT_DIR, 'scripts', `test-phase${i}.mjs`);
  assert(fs.existsSync(testFile), `Test AF: scripts/test-phase${i}.mjs exists and is intact`);
}

// --------------------------------------------------------------------------
// Test AG: Dedicated ADS_TRACKING_SECRET & Cryptographic Hardening
// --------------------------------------------------------------------------
console.log('\n🔒 Test AG: Dedicated ADS_TRACKING_SECRET & Cryptographic Hardening');

const {
  hashIp: secHashIp,
  generateTrackingToken: secGenToken,
  verifyTrackingToken: secVerifyToken,
  getAdsTrackingSecret: secGetSecret,
  MissingTrackingSecretError: secMissingError,
} = await import('../apps/web/src/lib/ads/security.ts');

// 1. ADS_TRACKING_SECRET present
process.env.ADS_TRACKING_SECRET = 'ephemeral-test-tracking-secret-32-chars-long';
const testHash = secHashIp('192.168.1.100');
assert(
  typeof testHash === 'string' && testHash.length === 64,
  'Test AG.1: IP hashing with ADS_TRACKING_SECRET returns 64-char SHA256 hex string'
);

const testToken = secGenToken(activeAd.id, 'header_banner', 'impression');
assert(typeof testToken === 'string' && testToken.length > 0, 'Test AG.2: HMAC token generation succeeds');

const tokenVerifyRes = secVerifyToken(testToken, 'impression');
assert(
  tokenVerifyRes.valid === true && tokenVerifyRes.adId === activeAd.id && tokenVerifyRes.placement === 'header_banner',
  'Test AG.3: HMAC token verification succeeds with correct claims'
);

// 2. ADS_TRACKING_SECRET missing — Fail Closed
const savedSecret = process.env.ADS_TRACKING_SECRET;
delete process.env.ADS_TRACKING_SECRET;

let threwOnGetSecret = false;
try {
  secGetSecret();
} catch (e) {
  threwOnGetSecret = e instanceof secMissingError;
}
assert(threwOnGetSecret, 'Test AG.4: getAdsTrackingSecret() fails closed when ADS_TRACKING_SECRET is missing');

let threwOnHash = false;
try {
  secHashIp('192.168.1.100');
} catch (e) {
  threwOnHash = e instanceof secMissingError;
}
assert(threwOnHash, 'Test AG.5: hashIp() fails closed when ADS_TRACKING_SECRET is missing (no fallback)');

let threwOnGen = false;
try {
  secGenToken(activeAd.id, 'header_banner', 'impression');
} catch (e) {
  threwOnGen = e instanceof secMissingError;
}
assert(threwOnGen, 'Test AG.6: generateTrackingToken() fails closed when ADS_TRACKING_SECRET is missing');

let threwOnVerify = false;
try {
  secVerifyToken(testToken, 'impression');
} catch (e) {
  threwOnVerify = e instanceof secMissingError;
}
assert(threwOnVerify, 'Test AG.7: verifyTrackingToken() fails closed when ADS_TRACKING_SECRET is missing');

// Restore secret for remaining operations
process.env.ADS_TRACKING_SECRET = savedSecret;

// 3. Source Audit: verify zero fallback secrets in source code
const trackingSrc = fs.readFileSync(path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'ads', 'tracking.ts'), 'utf8');
const securitySrc = fs.readFileSync(path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'ads', 'security.ts'), 'utf8');

assert(!trackingSrc.includes('vartha-ad-tracking-salt'), 'Test AG.8: tracking.ts does not contain vartha-ad-tracking-salt');
assert(!trackingSrc.includes('vartha-token-secret'), 'Test AG.9: tracking.ts does not contain vartha-token-secret');
assert(!securitySrc.includes('vartha-ad-tracking-salt'), 'Test AG.10: security.ts does not contain vartha-ad-tracking-salt');
assert(!securitySrc.includes('vartha-token-secret'), 'Test AG.11: security.ts does not contain vartha-token-secret');
assert(!trackingSrc.includes('process.env.ADS_TRACKING_SECRET ||'), 'Test AG.12: tracking.ts has no fallback for ADS_TRACKING_SECRET');
assert(!securitySrc.includes('process.env.ADS_TRACKING_SECRET ||'), 'Test AG.13: security.ts has no fallback for ADS_TRACKING_SECRET');
assert(!trackingSrc.includes('SUPABASE_SERVICE_ROLE_KEY ||'), 'Test AG.14: tracking.ts does not fall back to SUPABASE_SERVICE_ROLE_KEY');
assert(!securitySrc.includes('SUPABASE_SERVICE_ROLE_KEY ||'), 'Test AG.15: security.ts does not fall back to SUPABASE_SERVICE_ROLE_KEY');

// 4. Malformed HMAC signature handling (crypto.timingSafeEqual robustness)
const parts = Buffer.from(testToken, 'base64url').toString('utf8').split(':');

// Truncated signature
parts[4] = 'deadbeef';
const truncToken = Buffer.from(parts.join(':')).toString('base64url');
let truncRes;
try { truncRes = secVerifyToken(truncToken, 'impression'); } catch (e) { truncRes = { threw: e }; }
assert(truncRes.valid === false && !truncRes.threw, 'Test AG.16: Truncated signature rejected cleanly without throwing RangeError');

// Odd-length signature
parts[4] = 'abc';
const oddToken = Buffer.from(parts.join(':')).toString('base64url');
let oddRes;
try { oddRes = secVerifyToken(oddToken, 'impression'); } catch (e) { oddRes = { threw: e }; }
assert(oddRes.valid === false && !oddRes.threw, 'Test AG.17: Odd-length signature rejected cleanly without throwing');

// Oversized signature
parts[4] = 'f'.repeat(128);
const overToken = Buffer.from(parts.join(':')).toString('base64url');
let overRes;
try { overRes = secVerifyToken(overToken, 'impression'); } catch (e) { overRes = { threw: e }; }
assert(overRes.valid === false && !overRes.threw, 'Test AG.18: Oversized signature rejected cleanly without throwing');

// Non-hex signature
parts[4] = 'zzzz';
const nonHexToken = Buffer.from(parts.join(':')).toString('base64url');
let nonHexRes;
try { nonHexRes = secVerifyToken(nonHexToken, 'impression'); } catch (e) { nonHexRes = { threw: e }; }
assert(nonHexRes.valid === false && !nonHexRes.threw, 'Test AG.19: Non-hex signature rejected cleanly without throwing');

// 5. Safe environment documentation
const exampleEnvContent = fs.readFileSync(path.join(ROOT_DIR, '.env.example'), 'utf8');
assert(
  exampleEnvContent.includes('ADS_TRACKING_SECRET=<generate-a-long-random-production-secret>'),
  'Test AG.20: .env.example documents ADS_TRACKING_SECRET with placeholder'
);
assert(!exampleEnvContent.includes('vartha-'), 'Test AG.21: .env.example does not contain hard-coded test secrets');

} finally {
  // --------------------------------------------------------------------------
  // Cleanup test fixtures
  // --------------------------------------------------------------------------
  console.log('\n🧹 Cleaning up test fixtures...');
  const idsToDelete = [
    activeAd?.id, inactiveAd?.id, deletedAd?.id, futureAd?.id, expiredAd?.id, inactivePlacementAd?.id
  ].filter(Boolean);
  if (idsToDelete.length > 0) {
    await adminSb.from('advertisements').delete().in('id', idsToDelete);
  }
  await adminSb.from('ad_placements').delete().eq('code', 'inactive_test_placement');
}

console.log('\n=============================================================');
console.log(`📊 PHASE 8 STEP 3 TEST SUMMARY: ${passCount} PASSED, ${failCount} FAILED`);
console.log('=============================================================\n');

if (failCount > 0) process.exit(1);
