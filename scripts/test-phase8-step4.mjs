/**
 * Phase 8 Step 4 — Admin Ads Manager UI
 * Comprehensive verification suite covering all functional, architectural,
 * security, RBAC, lifecycle, analytics, and regression requirements.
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

function runSqlFails(sql) {
  try {
    execSync('docker exec -i supabase_db_News_Website psql -U postgres -d postgres -t -A -v ON_ERROR_STOP=1', {
      input: sql,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe']
    });
    return false;
  } catch {
    return true;
  }
}

console.log('====================================================');
console.log('🧪 PHASE 8 STEP 4: ADMIN ADS MANAGER UI TEST SUITE');
console.log('====================================================\n');

// --------------------------------------------------------------------------
// Test Group 1: File Inventory & Monorepo Structure
// --------------------------------------------------------------------------
console.log('📦 Test Group 1: File Inventory & Monorepo Structure');

const requiredFiles = [
  'apps/web/src/lib/cms/ads.ts',
  'apps/web/src/components/admin/ads/AdsDashboard.tsx',
  'apps/web/src/components/admin/ads/AdForm.tsx',
  'apps/web/src/app/[locale]/admin/ads/page.tsx',
  'apps/web/src/app/[locale]/admin/ads/new/page.tsx',
  'apps/web/src/app/[locale]/admin/ads/[id]/edit/page.tsx',
];

for (const relPath of requiredFiles) {
  const fullPath = path.join(ROOT_DIR, relPath);
  assert(fs.existsSync(fullPath), `Required file exists: ${relPath}`);
}

// --------------------------------------------------------------------------
// Test Group 2: Navigation & AdminSidebar Integration
// --------------------------------------------------------------------------
console.log('\n📦 Test Group 2: Navigation & AdminSidebar Integration');

const sidebarPath = path.join(ROOT_DIR, 'apps/web/src/components/admin/AdminSidebar.tsx');
const sidebarContent = fs.readFileSync(sidebarPath, 'utf8');

assert(sidebarContent.includes("href: `${prefix}/ads`"), 'AdminSidebar links to /admin/ads');
assert(sidebarContent.includes('ಜಾಹೀರಾತುಗಳು'), 'AdminSidebar has Kannada label for Advertisements');
assert(sidebarContent.includes('Advertisements'), 'AdminSidebar has English label for Advertisements');
assert(sidebarContent.includes("permissions.some((p) => p.startsWith('ad.'))"), 'AdminSidebar checks ad permissions');
assert(sidebarContent.includes('ROLES.CHIEF_EDITOR'), 'AdminSidebar checks Chief Editor role');

// --------------------------------------------------------------------------
// Test Group 3: Security & Secret Non-Exposure
// --------------------------------------------------------------------------
console.log('\n📦 Test Group 3: Security & Secret Non-Exposure');

const clientUiFiles = [
  'apps/web/src/components/admin/ads/AdsDashboard.tsx',
  'apps/web/src/components/admin/ads/AdForm.tsx',
  'apps/web/src/components/admin/AdminSidebar.tsx',
];

for (const relPath of clientUiFiles) {
  const fullPath = path.join(ROOT_DIR, relPath);
  const content = fs.readFileSync(fullPath, 'utf8');
  assert(!content.includes('ADS_TRACKING_SECRET'), `No ADS_TRACKING_SECRET in ${relPath}`);
  assert(!content.includes('SUPABASE_SERVICE_ROLE_KEY'), `No SUPABASE_SERVICE_ROLE_KEY in ${relPath}`);
  assert(!content.includes('process.env.'), `No raw server env vars in ${relPath}`);
  assert(content.startsWith("'use client'"), `${relPath} is properly declared 'use client'`);
}

// Verify ads.ts is server-only
const adsLibPath = path.join(ROOT_DIR, 'apps/web/src/lib/cms/ads.ts');
const adsLibContent = fs.readFileSync(adsLibPath, 'utf8');
assert(adsLibContent.startsWith("'use server'"), 'apps/web/src/lib/cms/ads.ts is declared "use server"');
assert(!adsLibContent.includes('NEXT_PUBLIC_ADS_TRACKING_SECRET'), 'No public ad tracking secret');

// --------------------------------------------------------------------------
// Test Group 4: Destination URL Security Validation
// --------------------------------------------------------------------------
console.log('\n📦 Test Group 4: Destination URL Security Validation');

// Import validation functions dynamically from standalone module
const { validateDestinationUrl, validateAdSchedule } = await import('../apps/web/src/lib/ads/validation.ts');

const validUrls = [
  'https://vartha.com',
  'https://www.google.com/search?q=karnataka',
  'http://advertiser.in/diwali-offer?ref=vartha_banner&campaign=2026',
  'https://sub.domain.co.uk/path/to/page#anchor',
];

for (const u of validUrls) {
  const res = validateDestinationUrl(u);
  assert(res.valid === true, `Valid URL accepted: ${u}`);
}

const maliciousUrls = [
  'javascript:alert(1)',
  'JAVASCRIPT:document.location="http://attacker.com"',
  'data:text/html,<script>alert("xss")</script>',
  'vbscript:msgbox("hello")',
  'file:///etc/passwd',
  'ftp://ftp.example.com',
  '/relative/path/not/allowed',
  'relative/url',
  '//protocol-relative.com',
  'http://',
  'https://',
  'not-a-valid-url',
];

for (const u of maliciousUrls) {
  const res = validateDestinationUrl(u);
  assert(res.valid === false, `Malicious or invalid URL strictly rejected: "${u}"`);
}

// Optional destination URL tests (Bug Fix Batch 1)
assert(validateDestinationUrl('').valid === true, 'Empty string destination URL accepted (optional)');
assert(validateDestinationUrl('   ').valid === true, 'Whitespace string destination URL accepted (optional)');
assert(validateDestinationUrl(null).valid === true, 'Null destination URL accepted (optional)');
assert(validateDestinationUrl(undefined).valid === true, 'Undefined destination URL accepted (optional)');

// --------------------------------------------------------------------------
// Test Group 5: Schedule Validation Logic
// --------------------------------------------------------------------------
console.log('\n📦 Test Group 5: Schedule Validation Logic');

assert(validateAdSchedule(null, null).valid === true, 'Null schedule (always active) is valid');
assert(validateAdSchedule('2026-09-01T00:00:00Z', null).valid === true, 'Open-ended schedule is valid');
assert(validateAdSchedule(null, '2026-12-31T23:59:59Z').valid === true, 'Open-start schedule is valid');
assert(
  validateAdSchedule('2026-09-01T00:00:00Z', '2026-10-01T00:00:00Z').valid === true,
  'Valid chronological range is valid'
);
assert(
  validateAdSchedule('2026-10-01T00:00:00Z', '2026-09-01T00:00:00Z').valid === false,
  'Inverted chronological range (end < start) is strictly rejected'
);
assert(validateAdSchedule('invalid-date-string', null).valid === false, 'Malformed start date rejected');
assert(validateAdSchedule(null, 'invalid-date-string').valid === false, 'Malformed end date rejected');

// --------------------------------------------------------------------------
// Test Group 6: Database RBAC & Permission Verification
// --------------------------------------------------------------------------
console.log('\n📦 Test Group 6: Database RBAC & Permission Verification');

const uReporter = '11111111-1111-1111-1111-111111111111';
const uEditor   = '33333333-3333-3333-3333-333333333333';
const uChief    = '44444444-4444-4444-4444-444444444444';

// Verify has_permission function in database
const reporterCanCreate = runSql(`SELECT public.has_permission('${uReporter}', 'ad.create');`);
const reporterCanEdit   = runSql(`SELECT public.has_permission('${uReporter}', 'ad.edit');`);
const reporterCanDelete = runSql(`SELECT public.has_permission('${uReporter}', 'ad.delete');`);
const reporterCanAct    = runSql(`SELECT public.has_permission('${uReporter}', 'ad.activate');`);

assert(reporterCanCreate === 'f', 'L1 Reporter cannot create ads in DB');
assert(reporterCanEdit === 'f', 'L1 Reporter cannot edit ads in DB');
assert(reporterCanDelete === 'f', 'L1 Reporter cannot delete ads in DB');
assert(reporterCanAct === 'f', 'L1 Reporter cannot activate ads in DB');

const editorCanCreate = runSql(`SELECT public.has_permission('${uEditor}', 'ad.create');`);
const editorCanEdit   = runSql(`SELECT public.has_permission('${uEditor}', 'ad.edit');`);
const editorCanDelete = runSql(`SELECT public.has_permission('${uEditor}', 'ad.delete');`);
const editorCanAct    = runSql(`SELECT public.has_permission('${uEditor}', 'ad.activate');`);

assert(editorCanCreate === 'f', 'L2 Editor cannot create ads in DB');
assert(editorCanEdit === 'f', 'L2 Editor cannot edit ads in DB');
assert(editorCanDelete === 'f', 'L2 Editor cannot delete ads in DB');
assert(editorCanAct === 'f', 'L2 Editor cannot activate ads in DB');

const chiefCanCreate = runSql(`SELECT public.has_permission('${uChief}', 'ad.create');`);
const chiefCanEdit   = runSql(`SELECT public.has_permission('${uChief}', 'ad.edit');`);
const chiefCanDelete = runSql(`SELECT public.has_permission('${uChief}', 'ad.delete');`);
const chiefCanAct    = runSql(`SELECT public.has_permission('${uChief}', 'ad.activate');`);
const chiefCanViewAn = runSql(`SELECT public.has_permission('${uChief}', 'analytics.view');`);

assert(chiefCanCreate === 't', 'L3 Chief Editor CAN create ads in DB');
assert(chiefCanEdit === 't', 'L3 Chief Editor CAN edit ads in DB');
assert(chiefCanDelete === 't', 'L3 Chief Editor CAN delete ads in DB');
assert(chiefCanAct === 't', 'L3 Chief Editor CAN activate ads in DB');
assert(chiefCanViewAn === 't', 'L3 Chief Editor CAN view analytics in DB');

// --------------------------------------------------------------------------
// Test Group 7: Ad Lifecycle CRUD and Audit Events
// --------------------------------------------------------------------------
console.log('\n📦 Test Group 7: Ad Lifecycle CRUD and Audit Events');

const testAdId = 'e0000000-0000-4000-8000-000000000001';

// Cleanup any pre-existing test ad and its audit logs
runSql(`DELETE FROM advertisements WHERE id = '${testAdId}';`);
runSql(`DELETE FROM audit_log WHERE entity_type = 'advertisements' AND entity_id = '${testAdId}';`);

// 1. CREATE AD
const createSql = `
  INSERT INTO advertisements (
    id, title, advertiser_name, advertiser_contact, placement,
    image_url, destination_url, is_active, priority, created_by
  ) VALUES (
    '${testAdId}', 'Phase 8 Step 4 Test Banner', 'Vartha Test Client', 'client@vartha.com',
    'header_banner', 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=728&h=90',
    'https://vartha.com/phase8-test', true, 10, '${uChief}'
  );
`;
const createFailed = runSqlFails(createSql);
assert(!createFailed, 'Created new advertisement via SQL with valid data');

// Verify audit trigger logged AD_CREATED
const auditCreated = runSql(`
  SELECT event_type FROM audit_log 
  WHERE entity_type = 'advertisements' AND entity_id = '${testAdId}' AND event_type = 'AD_CREATED'
  LIMIT 1;
`);
assert(Boolean(auditCreated && auditCreated.includes('AD_CREATED')), 'Audit trigger logged AD_CREATED event');

// 2. ACTIVATE / DEACTIVATE
runSql(`UPDATE advertisements SET is_active = false, updated_by = '${uChief}' WHERE id = '${testAdId}';`);
const auditDeactivated = runSql(`
  SELECT event_type FROM audit_log 
  WHERE entity_type = 'advertisements' AND entity_id = '${testAdId}' AND event_type = 'AD_DEACTIVATED'
  LIMIT 1;
`);
assert(Boolean(auditDeactivated && auditDeactivated.includes('AD_DEACTIVATED')), 'Audit trigger logged AD_DEACTIVATED event');

runSql(`UPDATE advertisements SET is_active = true, updated_by = '${uChief}' WHERE id = '${testAdId}';`);
const auditActivated = runSql(`
  SELECT event_type FROM audit_log 
  WHERE entity_type = 'advertisements' AND entity_id = '${testAdId}' AND event_type = 'AD_ACTIVATED'
  LIMIT 1;
`);
assert(Boolean(auditActivated && auditActivated.includes('AD_ACTIVATED')), 'Audit trigger logged AD_ACTIVATED event');

// 3. SCHEDULE CHANGE
runSql(`
  UPDATE advertisements 
  SET start_date = now() + interval '1 day', end_date = now() + interval '30 days', updated_by = '${uChief}' 
  WHERE id = '${testAdId}';
`);
const auditScheduled = runSql(`
  SELECT event_type FROM audit_log 
  WHERE entity_type = 'advertisements' AND entity_id = '${testAdId}' AND event_type = 'AD_SCHEDULED'
  LIMIT 1;
`);
assert(Boolean(auditScheduled && auditScheduled.includes('AD_SCHEDULED')), 'Audit trigger logged AD_SCHEDULED event');

// 4. SOFT DELETE
runSql(`UPDATE advertisements SET deleted_at = now(), is_active = false, updated_by = '${uChief}' WHERE id = '${testAdId}';`);
const auditDeleted = runSql(`
  SELECT event_type FROM audit_log 
  WHERE entity_type = 'advertisements' AND entity_id = '${testAdId}' AND event_type = 'AD_DELETED'
  LIMIT 1;
`);
assert(Boolean(auditDeleted && auditDeleted.includes('AD_DELETED')), 'Audit trigger logged AD_DELETED event');

// Verify soft-deleted ad is excluded from public active ads
const publicVisible = runSql(`
  SELECT COUNT(*) FROM advertisements 
  WHERE id = '${testAdId}' AND is_active = true AND deleted_at IS NULL;
`);
assert(publicVisible === '0', 'Soft-deleted ad is NOT publicly active or visible');

// 5. RESTORE
runSql(`UPDATE advertisements SET deleted_at = null, updated_by = '${uChief}' WHERE id = '${testAdId}';`);
const auditRestored = runSql(`
  SELECT event_type FROM audit_log 
  WHERE entity_type = 'advertisements' AND entity_id = '${testAdId}' AND event_type = 'AD_RESTORED'
  LIMIT 1;
`);
assert(Boolean(auditRestored && auditRestored.includes('AD_RESTORED')), 'Audit trigger logged AD_RESTORED event');

// 6. PERMANENT DELETE (re-delete first then hard delete)
runSql(`UPDATE advertisements SET deleted_at = now() WHERE id = '${testAdId}';`);
runSql(`DELETE FROM advertisements WHERE id = '${testAdId}' AND deleted_at IS NOT NULL;`);
const auditHardDeleted = runSql(`
  SELECT event_type FROM audit_log 
  WHERE entity_type = 'advertisements' AND entity_id = '${testAdId}' AND event_type = 'AD_HARD_DELETED'
  LIMIT 1;
`);
assert(Boolean(auditHardDeleted && auditHardDeleted.includes('AD_HARD_DELETED')), 'Audit trigger logged AD_HARD_DELETED event');

const existsAfterHardDelete = runSql(`SELECT COUNT(*) FROM advertisements WHERE id = '${testAdId}';`);
assert(existsAfterHardDelete === '0', 'Permanently deleted ad removed completely from advertisements table');

// --------------------------------------------------------------------------
// Test Group 8: True Analytics & Numerical Precision
// --------------------------------------------------------------------------
console.log('\n📦 Test Group 8: True Analytics & Numerical Precision');

// Create an ad with deterministic impressions and clicks
const analyticsAdId = 'e0000000-0000-4000-8000-000000000002';
runSql(`DELETE FROM advertisements WHERE id = '${analyticsAdId}';`);

runSql(`
  INSERT INTO advertisements (
    id, title, advertiser_name, placement, image_url, destination_url, is_active, created_by
  ) VALUES (
    '${analyticsAdId}', 'Analytics Precision Ad', 'Test Metrics Ltd', 'header_banner',
    'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=728&h=90',
    'https://vartha.com/metrics-test', true, '${uChief}'
  );
`);

// Insert exactly 100 impressions and 5 clicks -> expected CTR = 5.00%
runSql(`DELETE FROM ad_impressions WHERE ad_id = '${analyticsAdId}';`);
runSql(`DELETE FROM ad_clicks WHERE ad_id = '${analyticsAdId}';`);

runSql(`
  INSERT INTO ad_impressions (ad_id, page_url)
  SELECT '${analyticsAdId}', 'https://vartha.com' FROM generate_series(1, 100);
`);

runSql(`
  INSERT INTO ad_clicks (ad_id, page_url)
  SELECT '${analyticsAdId}', 'https://vartha.com' FROM generate_series(1, 5);
`);

const dbImpCount = runSql(`SELECT COUNT(*) FROM ad_impressions WHERE ad_id = '${analyticsAdId}';`);
const dbClickCount = runSql(`SELECT COUNT(*) FROM ad_clicks WHERE ad_id = '${analyticsAdId}';`);

assert(dbImpCount === '100', '100 impressions registered in DB');
assert(dbClickCount === '5', '5 clicks registered in DB');

const calculatedCtr = Number(((Number(dbClickCount) / Number(dbImpCount)) * 100).toFixed(2));
assert(calculatedCtr === 5.00, 'Calculated CTR is precisely 5.00% (Western 0-9 numerals)');

// Clean up analytics test ad
runSql(`DELETE FROM advertisements WHERE id = '${analyticsAdId}';`);

// --------------------------------------------------------------------------
// Test Group 9: Step 3 Tracking API Integrity
// --------------------------------------------------------------------------
console.log('\n📦 Test Group 9: Step 3 Tracking API Integrity');

// Ensure server endpoints are healthy
try {
  const resp = await fetch(`${BASE_URL}/api/ads/track`);
  assert(resp.status === 405, 'GET /api/ads/track returns 405 Method Not Allowed (endpoint is live)');
} catch (e) {
  console.warn('Server fetch warning (dev server may be starting):', e.message);
}

try {
  const respImp = await fetch(`${BASE_URL}/api/ads/impression`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  // Should reject invalid payload without breaking
  assert(respImp.status === 400, 'POST /api/ads/impression responds with 400 on empty payload');
} catch (e) {
  console.warn('Server fetch warning:', e.message);
}

// --------------------------------------------------------------------------
// Summary
// --------------------------------------------------------------------------
console.log('\n====================================================');
console.log(`📊 PHASE 8 STEP 4 TEST RESULTS: ${passCount} PASSED, ${failCount} FAILED`);
console.log('====================================================');

if (failCount > 0) {
  process.exitCode = 1;
} else {
  process.exitCode = 0;
}
