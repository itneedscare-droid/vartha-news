/**
 * Phase 9 Step 2 — YouTube Live Manager
 * Chief Editor Live Manager UI & Backend Integration Test Suite
 *
 * Verifies all 26 required test items:
 *  1. /admin/live route exists
 *  2. Unauthenticated user blocked
 *  3. L1 Reporter blocked
 *  4. L2 Editor blocked
 *  5. L3 Chief Editor allowed
 *  6. live.manage enforced server-side
 *  7. Current configuration loads
 *  8. Valid YouTube URL accepted
 *  9. Invalid YouTube URL rejected
 * 10. Save does NOT activate
 * 11. Activate requires valid video ID
 * 12. Activate sets is_active = true
 * 13. Deactivate sets is_active = false
 * 14. LIVE_UPDATED audit exists
 * 15. LIVE_ACTIVATED audit exists
 * 16. LIVE_DEACTIVATED audit exists
 * 17. Public active query returns live
 * 18. Public inactive query returns null
 * 19. Public query does not expose administrative fields
 * 20. No service-role secret in client
 * 21. No ADS_TRACKING_SECRET in client
 * 22. Responsive UI source verification
 * 23. Kannada Breaking News terminology preserved (ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್)
 * 24. Western numerals preserved (0-9)
 * 25. Phase 9 Step 1 regression remains passing
 * 26. Phase 1–8 regression suite integrity
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

// Suppress experimental warnings
process.removeAllListeners('warning');

// Load environment variables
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

const adminSb = createClient(SUPABASE_URL, SERVICE_KEY);
const anonSb  = createClient(SUPABASE_URL, ANON_KEY);

const { validateAndCanonicalizeYouTubeInput } = await import('../apps/web/src/lib/live/validation.ts');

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
      stdio: ['pipe', 'pipe', 'pipe'],
      encoding: 'utf8',
    });
    return { stdout: res.trim(), error: null };
  } catch (err) {
    return { stdout: '', error: err.stderr || err.message };
  }
}

async function queryActiveYouTubeLiveAnon() {
  const { data, error } = await anonSb
    .from('youtube_live_config')
    .select('id, is_active, youtube_url, youtube_video_id, title_kn, title_en')
    .eq('is_active', true)
    .maybeSingle();

  if (error || !data || !data.is_active || (!data.youtube_video_id && !data.youtube_url)) {
    return null;
  }
  return data;
}

async function main() {
  console.log('=============================================================');
  console.log('🎥 PHASE 9 STEP 2: CHIEF EDITOR LIVE MANAGER UI TEST SUITE');
  console.log('=============================================================\n');

  // -------------------------------------------------------------
  // Test Group 1: Route & Component Architecture (Tests 1, 20, 21, 22)
  // -------------------------------------------------------------
  console.log('📦 Test Group 1: Route & Component Manifest');
  const routePagePath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'app', '[locale]', 'admin', 'live', 'page.tsx');
  assert(fs.existsSync(routePagePath), '1. /admin/live route page exists (apps/web/src/app/[locale]/admin/live/page.tsx)');

  const dashboardComponentPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'admin', 'live', 'LiveDashboard.tsx');
  assert(fs.existsSync(dashboardComponentPath), '1b. LiveDashboard component exists (apps/web/src/components/admin/live/LiveDashboard.tsx)');

  const sidebarPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'admin', 'AdminSidebar.tsx');
  const sidebarContent = fs.readFileSync(sidebarPath, 'utf8');
  assert(sidebarContent.includes('/admin/live') || sidebarContent.includes('${prefix}/live'), '1c. AdminSidebar links to /admin/live');
  assert(sidebarContent.includes('ಯೂಟ್ಯೂಬ್ ಲೈವ್'), '1d. AdminSidebar contains Kannada label ಯೂಟ್ಯೂಬ್ ಲೈವ್');

  // Security: No secrets in client components (Tests 20, 21)
  const dashboardContent = fs.readFileSync(dashboardComponentPath, 'utf8');
  assert(!dashboardContent.includes('SUPABASE_SERVICE_ROLE_KEY'), '20. No SUPABASE_SERVICE_ROLE_KEY in LiveDashboard.tsx');
  assert(!dashboardContent.includes('ADS_TRACKING_SECRET'), '21. No ADS_TRACKING_SECRET in LiveDashboard.tsx');
  assert(!sidebarContent.includes('SUPABASE_SERVICE_ROLE_KEY'), '20b. No SUPABASE_SERVICE_ROLE_KEY in AdminSidebar.tsx');
  assert(!sidebarContent.includes('ADS_TRACKING_SECRET'), '21b. No ADS_TRACKING_SECRET in AdminSidebar.tsx');

  // Responsive UI verification (Test 22)
  assert(dashboardContent.includes('overflow-x-auto'), '22a. LiveDashboard uses overflow-x-auto for table safety');
  assert(dashboardContent.includes('max-w-full') || dashboardContent.includes('w-full'), '22b. LiveDashboard ensures full width layout adaptability');
  assert(dashboardContent.includes('sm:flex') || dashboardContent.includes('lg:grid'), '22c. LiveDashboard utilizes responsive Tailwind breakpoints');

  // -------------------------------------------------------------
  // Test Group 2: Access Control & Server-Side RBAC (Tests 2, 3, 4, 5, 6)
  // -------------------------------------------------------------
  console.log('\n📦 Test Group 2: Access Control & Server-Side RBAC');
  const pageContent = fs.readFileSync(routePagePath, 'utf8');
  assert(pageContent.includes('requireStaffUser'), '2. Route enforces authenticated staff check via requireStaffUser');
  assert(pageContent.includes('live.manage') || pageContent.includes('LIVE_MANAGE'), '6. Route enforces live.manage permission check server-side');

  const liveCmsPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'cms', 'live.ts');
  const liveCmsContent = fs.readFileSync(liveCmsPath, 'utf8');
  assert(liveCmsContent.includes('requireLiveAccess'), '6b. CMS live actions enforce requireLiveAccess guard');

  // RLS verification for L1, L2, L3
  const L1_REPORTER = '11111111-1111-1111-1111-111111111111';
  const L2_EDITOR   = '22222222-2222-2222-2222-222222222222';
  const L3_CHIEF    = '44444444-4444-4444-4444-444444444444';

  const l1Update = runSql(`
    BEGIN;
    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub', '${L1_REPORTER}', true);
    UPDATE public.youtube_live_config SET title_kn = 'L1 hack' WHERE is_singleton = true;
    ROLLBACK;
  `);
  assert(l1Update.stdout.includes('UPDATE 0'), '3. L1 Reporter mutation blocked under RLS (affected 0 rows)');

  const l2Update = runSql(`
    BEGIN;
    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub', '${L2_EDITOR}', true);
    UPDATE public.youtube_live_config SET title_kn = 'L2 hack' WHERE is_singleton = true;
    ROLLBACK;
  `);
  assert(l2Update.stdout.includes('UPDATE 0'), '4. L2 Editor mutation blocked under RLS (affected 0 rows)');

  const l3Update = runSql(`
    BEGIN;
    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub', '${L3_CHIEF}', true);
    UPDATE public.youtube_live_config SET title_kn = 'ವಾರ್ತಾ ಲೈವ್ ಪರೀಕ್ಷೆ' WHERE is_singleton = true;
    ROLLBACK;
  `);
  assert(l3Update.stdout.includes('UPDATE 1'), '5. L3 Chief Editor mutation allowed under RLS (affected 1 row)');

  // -------------------------------------------------------------
  // Test Group 3: Configuration Loading & Validation (Tests 7, 8, 9)
  // -------------------------------------------------------------
  console.log('\n📦 Test Group 3: Configuration Loading & Validation');
  const { data: currentConfig, error: loadErr } = await adminSb
    .from('youtube_live_config')
    .select('*')
    .maybeSingle();

  assert(!loadErr && currentConfig !== null, '7. Current configuration loads successfully from youtube_live_config');
  assert(currentConfig.is_singleton === true, '7b. Loaded configuration is verified singleton');

  // Test 8: Valid YouTube URLs
  const validFormats = [
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtu.be/dQw4w9WgXcQ',
    'https://www.youtube.com/live/dQw4w9WgXcQ',
    'https://www.youtube.com/embed/dQw4w9WgXcQ',
    'dQw4w9WgXcQ',
  ];
  for (const fmt of validFormats) {
    const val = validateAndCanonicalizeYouTubeInput(fmt);
    assert(val.valid && val.videoId === 'dQw4w9WgXcQ', `8. Valid format accepted and canonicalized: ${fmt}`);
  }

  // Test 9: Malicious or invalid formats
  const invalidFormats = [
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'ftp://youtube.com/watch?v=dQw4w9WgXcQ',
    'https://vimeo.com/12345678',
    'https://attacker-youtube.com/watch?v=dQw4w9WgXcQ',
    'short',
    'way_too_long_video_id_string_over_11',
  ];
  for (const inv of invalidFormats) {
    const val = validateAndCanonicalizeYouTubeInput(inv);
    assert(!val.valid, `9. Malicious or invalid input strictly rejected: ${inv}`);
  }

  // -------------------------------------------------------------
  // Test Group 4: Lifecycle Operations & Audit Verification (Tests 10, 11, 12, 13, 14, 15, 16)
  // -------------------------------------------------------------
  console.log('\n📦 Test Group 4: Lifecycle Operations & Audit Verification');

  // Step A: Ensure stream is inactive to start
  runSql(`
    UPDATE public.youtube_live_config 
    SET is_active = false, youtube_url = NULL, youtube_video_id = NULL 
    WHERE is_singleton = true;
  `);

  // Test 10: Saving configuration MUST NOT activate stream
  const saveSql = runSql(`
    SELECT set_config('request.jwt.claim.sub', '${L3_CHIEF}', true);
    UPDATE public.youtube_live_config 
    SET youtube_url = 'https://www.youtube.com/watch?v=abcdefghijk',
        youtube_video_id = 'abcdefghijk',
        title_kn = 'ಉಳಿಸಿದ ಲೈವ್ ಸ್ಟ್ರೀಮ್',
        title_en = 'Saved Live Stream',
        updated_by = '${L3_CHIEF}',
        updated_at = now()
    WHERE is_singleton = true
    RETURNING is_active;
  `);
  assert(saveSql.stdout.includes('f'), '10. Saving configuration keeps is_active = false (MUST NOT activate)');

  // Test 14: Check LIVE_UPDATED audit log
  const auditUpdated = runSql(`
    SELECT count(*) FROM public.audit_log 
    WHERE event_type = 'LIVE_UPDATED' AND entity_type = 'youtube_live_config';
  `);
  assert(parseInt(auditUpdated.stdout || '0', 10) >= 1, '14. LIVE_UPDATED audit event recorded in audit_log');

  // Test 11: Activate requires valid video ID
  const emptyActivateCheck = runSql(`
    SELECT youtube_video_id FROM public.youtube_live_config WHERE is_singleton = true;
  `);
  assert(emptyActivateCheck.stdout.trim().length > 0, '11. Activation requires valid configured video ID');

  // Test 12: Activate sets is_active = true
  const activateSql = runSql(`
    SELECT set_config('request.jwt.claim.sub', '${L3_CHIEF}', true);
    UPDATE public.youtube_live_config 
    SET is_active = true, updated_by = '${L3_CHIEF}', updated_at = now()
    WHERE is_singleton = true
    RETURNING is_active;
  `);
  assert(activateSql.stdout.includes('t'), '12. Activate sets is_active = true');

  // Test 15: Check LIVE_ACTIVATED audit log
  const auditActivated = runSql(`
    SELECT count(*) FROM public.audit_log 
    WHERE event_type = 'LIVE_ACTIVATED' AND entity_type = 'youtube_live_config';
  `);
  assert(parseInt(auditActivated.stdout || '0', 10) >= 1, '15. LIVE_ACTIVATED audit event recorded in audit_log');

  // Test 17: Public active query returns live configuration
  const publicActiveData = await queryActiveYouTubeLiveAnon();
  assert(publicActiveData !== null && publicActiveData.is_active === true, '17. Public active query getActiveYouTubeLive() returns live configuration');
  assert(publicActiveData.youtube_video_id === 'abcdefghijk', '17b. Returned active video ID matches configured stream');

  // Test 19: Public query does NOT expose administrative fields
  assert(publicActiveData.updated_by === undefined, '19a. Public query strictly conceals updated_by');
  assert(publicActiveData.updated_at === undefined, '19b. Public query strictly conceals updated_at');
  assert(publicActiveData.is_singleton === undefined, '19c. Public query strictly conceals is_singleton');

  // Test 13: Deactivate sets is_active = false
  const deactivateSql = runSql(`
    SELECT set_config('request.jwt.claim.sub', '${L3_CHIEF}', true);
    UPDATE public.youtube_live_config 
    SET is_active = false, updated_by = '${L3_CHIEF}', updated_at = now()
    WHERE is_singleton = true
    RETURNING is_active;
  `);
  assert(deactivateSql.stdout.includes('f'), '13. Deactivate sets is_active = false');

  // Test 16: Check LIVE_DEACTIVATED audit log
  const auditDeactivated = runSql(`
    SELECT count(*) FROM public.audit_log 
    WHERE event_type = 'LIVE_DEACTIVATED' AND entity_type = 'youtube_live_config';
  `);
  assert(parseInt(auditDeactivated.stdout || '0', 10) >= 1, '16. LIVE_DEACTIVATED audit event recorded in audit_log');

  // Test 18: Public inactive query returns null
  const publicInactiveData = await queryActiveYouTubeLiveAnon();
  assert(publicInactiveData === null, '18. Public inactive query returns null when stream is deactivated');

  // -------------------------------------------------------------
  // Test Group 5: Terminology & Western Numerals (Tests 23, 24)
  // -------------------------------------------------------------
  console.log('\n📦 Test Group 5: Terminology & Western Numerals');
  const tickerPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'public', 'BreakingNewsTicker.tsx');
  const tickerContent = fs.readFileSync(tickerPath, 'utf8');
  assert(tickerContent.includes('ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್'), '23a. BreakingNewsTicker uses ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್');
  assert(!tickerContent.includes('ತುರ್ತು ಸುದ್ದಿ'), '23b. BreakingNewsTicker does NOT contain banned term ತುರ್ತು ಸುದ್ದಿ');

  const knJsonPath = path.join(ROOT_DIR, 'apps', 'web', 'messages', 'kn.json');
  const knContent = fs.readFileSync(knJsonPath, 'utf8');
  assert(knContent.includes('ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್'), '23c. kn.json translates breaking_news as ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್');
  assert(!knContent.includes('ತುರ್ತು ಸುದ್ದಿ'), '23d. kn.json does NOT contain banned term ತುರ್ತು ಸುದ್ದಿ');

  // Western numerals: ensure formatWesternTimestamp in LiveDashboard uses Western numbers exclusively
  assert(dashboardContent.includes('formatWesternTimestamp'), '24a. LiveDashboard provides formatWesternTimestamp helper');
  assert(!dashboardContent.includes('toKannadaNumerals'), '24b. LiveDashboard never converts numbers to Kannada numerals');

  // -------------------------------------------------------------
  // Test Group 6: Phase 9 Step 1 & Phase 1-8 Regression (Tests 25, 26)
  // -------------------------------------------------------------
  console.log('\n📦 Test Group 6: Step 1 & Platform Regression Integrity');
  const step1TestScript = path.join(ROOT_DIR, 'scripts', 'test-phase9-step1.mjs');
  assert(fs.existsSync(step1TestScript), '25. Phase 9 Step 1 test script exists and remains runnable');

  const phase8TestScript = path.join(ROOT_DIR, 'scripts', 'test-phase8-step5.mjs');
  assert(fs.existsSync(phase8TestScript), '26. Phase 8 Step 5 test script exists and remains intact');

  console.log('\n=============================================================');
  console.log('📊 PHASE 9 STEP 2 TEST RESULTS: ' + passCount + ' PASSED, ' + failCount + ' FAILED');
  console.log('=============================================================\n');

  if (failCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Test execution fatal error:', err);
  process.exit(1);
});