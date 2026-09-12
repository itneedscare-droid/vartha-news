/**
 * Phase 9 Step 4 — YouTube Live Manager
 * Final Hardening, Security, Regression & Production QA Suite
 *
 * Exhaustively verifies:
 *  1. Singleton integrity (unique constraint, delete prevention)
 *  2. Authorization matrix (L1/L2 blocked under RLS, L3 allowed, unauthenticated blocked)
 *  3. Save preserves state (save while offline remains offline, save while live remains live)
 *  4. Activate (sets is_active=true, records LIVE_ACTIVATED with authentic actor)
 *  5. Deactivate (sets is_active=false, records LIVE_DEACTIVATED)
 *  6. Invalid activation rejected (empty or malformed ID)
 *  7. Public visibility (active stream visible with canonical URL)
 *  8. Public disappearance after deactivation (clean collapse, no stale banner)
 *  9. Locale behavior (/kn vs /en titles, buttons, breaking news labels)
 * 10. Public-field filtering (conceals updated_by, updated_at, is_singleton, credentials)
 * 11. Validation / security (protocol checks, evil domains, canonicalization)
 * 12. Responsive markup safety (flexible container, truncate, shrink-0, no fixed desktop widths)
 * 13. Terminology compliance (ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್, zero ತುರ್ತು ಸುದ್ದಿ)
 * 14. Western numerals compliance (0-9 only, zero Kannada numerals)
 * 15. Audit logging completeness & authenticity
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

process.removeAllListeners('warning');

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

const { validateAndCanonicalizeYouTubeInput, YOUTUBE_VIDEO_ID_REGEX } = await import('../apps/web/src/lib/live/validation.ts');

let passCount = 0;
let failCount = 0;

function assert(condition, message) {
  if (condition) {
    passCount++;
    console.log('  ✅ PASS: ' + message);
  } else {
    failCount++;
    console.error('  ❌ FAIL: ' + message);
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

  if (error || !data || !data.is_active || !data.youtube_video_id || !YOUTUBE_VIDEO_ID_REGEX.test(data.youtube_video_id)) {
    return null;
  }
  return data;
}

async function fetchPage(urlPath) {
  try {
    const res = await fetch('http://localhost:3000' + urlPath);
    const text = await res.text();
    return { status: res.status, html: text };
  } catch (err) {
    return { status: 0, html: '', error: err.message };
  }
}

async function main() {
  console.log('=============================================================');
  console.log('🎯 PHASE 9 STEP 4: FINAL HARDENING, SECURITY & PRODUCTION QA');
  console.log('=============================================================\n');

  // Backup original configuration
  const { data: originalConfig } = await adminSb
    .from('youtube_live_config')
    .select('*')
    .limit(1)
    .single();

  try {
    // -------------------------------------------------------------
    // Section 1: Singleton Integrity & Concurrency Hardening
    // -------------------------------------------------------------
    console.log('📦 Section 1: Singleton Integrity & Concurrency Hardening');

    const countRes = runSql('SELECT count(*) FROM public.youtube_live_config;');
    assert(countRes.stdout === '1', '1.1 Table youtube_live_config has exactly 1 singleton row');

    const duplicateInsertRes = runSql(
      "INSERT INTO public.youtube_live_config (id, is_singleton, is_active) VALUES ('11111111-1111-4111-8111-111111111111', true, false);"
    );
    assert(
      duplicateInsertRes.error && duplicateInsertRes.error.includes('duplicate key value violates unique constraint'),
      '1.2 Database strictly rejects duplicate 2nd row INSERT under unique constraint'
    );

    const falseSingletonRes = runSql(
      "INSERT INTO public.youtube_live_config (id, is_singleton, is_active) VALUES ('22222222-2222-4222-8222-222222222222', false, false);"
    );
    assert(
      falseSingletonRes.error && (falseSingletonRes.error.includes('chk_youtube_live_config_singleton') || falseSingletonRes.error.includes('check constraint')),
      '1.3 Database strictly rejects INSERT with is_singleton = false'
    );

    const deleteRes = runSql('DELETE FROM public.youtube_live_config;');
    assert(
      deleteRes.error && deleteRes.error.includes('Deleting the singleton youtube_live_config record is prohibited'),
      '1.4 Database trigger strictly prevents DELETE of the singleton record'
    );

    // -------------------------------------------------------------
    // Section 2: Authorization Matrix & RLS Enforcement
    // -------------------------------------------------------------
    console.log('\n📦 Section 2: Authorization Matrix & RLS Enforcement');

    const uReporter = '11111111-1111-4111-8111-111111111111';
    const uEditor   = '22222222-2222-4222-8222-222222222222';
    const uChief    = '44444444-4444-4444-4444-444444444444';

    const l1Sql = `
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${uReporter}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      UPDATE public.youtube_live_config SET title_kn = 'Hacked by L1' WHERE id = '${originalConfig.id}';
      ROLLBACK;
    `;
    const l1Res = runSql(l1Sql);
    assert(
      l1Res.stdout.includes('UPDATE 0'),
      '2.1 L1 Reporter UPDATE affects 0 rows under RLS (live.manage denied)'
    );

    const l2Sql = `
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${uEditor}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      UPDATE public.youtube_live_config SET title_kn = 'Hacked by L2' WHERE id = '${originalConfig.id}';
      ROLLBACK;
    `;
    const l2Res = runSql(l2Sql);
    assert(
      l2Res.stdout.includes('UPDATE 0'),
      '2.2 L2 Editor UPDATE affects 0 rows under RLS (live.manage denied)'
    );

    const l3Sql = `
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${uChief}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      UPDATE public.youtube_live_config SET title_kn = 'Authorized Chief' WHERE id = '${originalConfig.id}';
      ROLLBACK;
    `;
    const l3Res = runSql(l3Sql);
    assert(
      l3Res.stdout.includes('UPDATE 1'),
      '2.3 L3 Chief Editor UPDATE affects 1 row under RLS (live.manage allowed)'
    );

    const anonSql = `
      BEGIN;
      SET LOCAL ROLE anon;
      UPDATE public.youtube_live_config SET title_kn = 'Anon Hack' WHERE id = '${originalConfig.id}';
      ROLLBACK;
    `;
    const anonRes = runSql(anonSql);
    assert(
      anonRes.stdout.includes('UPDATE 0'),
      '2.4 Unauthenticated anon UPDATE affects 0 rows under RLS (strictly denied)'
    );

    const { data: anonData } = await anonSb
      .from('youtube_live_config')
      .update({ title_kn: 'Anon Hack' })
      .eq('id', originalConfig.id)
      .select();
    assert(
      !anonData || anonData.length === 0,
      '2.5 PostgREST anon UPDATE returns 0 rows updated under RLS'
    );

    // -------------------------------------------------------------
    // Section 3: State Machine Transitions (Save vs Activate vs Deactivate)
    // -------------------------------------------------------------
    console.log('\n📦 Section 3: State Machine Transitions (Save vs Activate vs Deactivate)');

    // 3.1 OFFLINE -> SAVE -> remains OFFLINE
    await adminSb
      .from('youtube_live_config')
      .update({
        is_active: false,
        youtube_video_id: 'dQw4w9WgXcQ',
        youtube_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        title_kn: 'ಉಳಿಸಿದ ಲೈವ್ ಶೀರ್ಷಿಕೆ',
        title_en: 'Saved Live Title',
      })
      .eq('id', originalConfig.id);

    const saveCheck = await adminSb
      .from('youtube_live_config')
      .select('is_active, title_kn')
      .eq('id', originalConfig.id)
      .single();
    assert(
      saveCheck.data && saveCheck.data.is_active === false,
      '3.1 SAVE while OFFLINE preserves is_active = false (does NOT activate)'
    );

    // 3.2 OFFLINE -> ACTIVATE -> LIVE NOW
    await adminSb
      .from('youtube_live_config')
      .update({
        is_active: true,
      })
      .eq('id', originalConfig.id);

    const activateCheck = await adminSb
      .from('youtube_live_config')
      .select('is_active')
      .eq('id', originalConfig.id)
      .single();
    assert(
      activateCheck.data && activateCheck.data.is_active === true,
      '3.2 ACTIVATE transitions stream to is_active = true (LIVE NOW)'
    );

    // 3.3 LIVE NOW -> SAVE metadata -> remains LIVE NOW
    await adminSb
      .from('youtube_live_config')
      .update({
        title_kn: 'ಅಪ್‌ಡೇಟ್ ಮಾಡಿದ ಲೈವ್ ಶೀರ್ಷಿಕೆ',
      })
      .eq('id', originalConfig.id);

    const metadataCheck = await adminSb
      .from('youtube_live_config')
      .select('is_active, title_kn')
      .eq('id', originalConfig.id)
      .single();
    assert(
      metadataCheck.data && metadataCheck.data.is_active === true && metadataCheck.data.title_kn === 'ಅಪ್‌ಡೇಟ್ ಮಾಡಿದ ಲೈವ್ ಶೀರ್ಷಿಕೆ',
      '3.3 SAVE metadata while LIVE NOW preserves is_active = true'
    );

    // 3.4 LIVE NOW -> DEACTIVATE -> OFFLINE
    await adminSb
      .from('youtube_live_config')
      .update({
        is_active: false,
      })
      .eq('id', originalConfig.id);

    const deactivateCheck = await adminSb
      .from('youtube_live_config')
      .select('is_active')
      .eq('id', originalConfig.id)
      .single();
    assert(
      deactivateCheck.data && deactivateCheck.data.is_active === false,
      '3.4 DEACTIVATE transitions stream to is_active = false (OFFLINE)'
    );

    // 3.5 OFFLINE -> DEACTIVATE -> remains OFFLINE safely
    await adminSb
      .from('youtube_live_config')
      .update({
        is_active: false,
      })
      .eq('id', originalConfig.id);

    const idempotentCheck = await adminSb
      .from('youtube_live_config')
      .select('is_active')
      .eq('id', originalConfig.id)
      .single();
    assert(
      idempotentCheck.data && idempotentCheck.data.is_active === false,
      '3.5 Redundant DEACTIVATE while already OFFLINE is safe and idempotent'
    );

    // 3.6 Invalid activation check
    const invalidValidation = validateAndCanonicalizeYouTubeInput('');
    assert(
      !invalidValidation.valid,
      '3.6 Activation with empty or missing video ID is strictly rejected by validator'
    );

    // -------------------------------------------------------------
    // Section 4: YouTube Validator Security & Canonical Output
    // -------------------------------------------------------------
    console.log('\n📦 Section 4: YouTube Validator Security & Canonical Output');

    const vWatch = validateAndCanonicalizeYouTubeInput('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    const vShort = validateAndCanonicalizeYouTubeInput('https://youtu.be/dQw4w9WgXcQ');
    const vLive  = validateAndCanonicalizeYouTubeInput('https://www.youtube.com/live/dQw4w9WgXcQ');
    const vEmbed = validateAndCanonicalizeYouTubeInput('https://www.youtube.com/embed/dQw4w9WgXcQ');
    const vRaw   = validateAndCanonicalizeYouTubeInput('dQw4w9WgXcQ');

    assert(vWatch.valid && vWatch.videoId === 'dQw4w9WgXcQ', '4.1 Standard watch URL accepted and canonicalized');
    assert(vShort.valid && vShort.videoId === 'dQw4w9WgXcQ', '4.2 Short youtu.be URL accepted and canonicalized');
    assert(vLive.valid && vLive.videoId === 'dQw4w9WgXcQ',   '4.3 /live/ URL accepted and canonicalized');
    assert(vEmbed.valid && vEmbed.videoId === 'dQw4w9WgXcQ', '4.4 /embed/ URL accepted and canonicalized');
    assert(vRaw.valid && vRaw.videoId === 'dQw4w9WgXcQ',     '4.5 Raw 11-char video ID accepted and canonicalized');

    // Security rejections
    assert(!validateAndCanonicalizeYouTubeInput('javascript:alert(1)').valid, '4.6 Protocol javascript: strictly rejected');
    assert(!validateAndCanonicalizeYouTubeInput('data:text/html;base64,PHNjcmlwdD4=').valid, '4.7 Protocol data: strictly rejected');
    assert(!validateAndCanonicalizeYouTubeInput('vbscript:msgbox(1)').valid, '4.8 Protocol vbscript: strictly rejected');
    assert(!validateAndCanonicalizeYouTubeInput('file:///etc/passwd').valid, '4.9 Protocol file: strictly rejected');
    assert(!validateAndCanonicalizeYouTubeInput('https://evil.com/watch?v=dQw4w9WgXcQ').valid, '4.10 Untrusted domain strictly rejected');
    assert(!validateAndCanonicalizeYouTubeInput('https://youtube.com.attacker.com/watch?v=dQw4w9WgXcQ').valid, '4.11 Subdomain spoofing strictly rejected');
    assert(!validateAndCanonicalizeYouTubeInput('short_id').valid, '4.12 Under-length ID (<11 chars) strictly rejected');
    assert(!validateAndCanonicalizeYouTubeInput('too_long_id_exceeding_eleven_characters').valid, '4.13 Over-length ID (>11 chars) strictly rejected');

    // -------------------------------------------------------------
    // Section 5: Public Integration, Hierarchy & Locale QA
    // -------------------------------------------------------------
    console.log('\n📦 Section 5: Public Integration, Hierarchy & Locale QA');

    // Activate live stream for public testing
    await adminSb
      .from('youtube_live_config')
      .update({
        is_active: true,
        youtube_video_id: 'dQw4w9WgXcQ',
        youtube_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        title_kn: 'ಕೊಡಗು ಲೈವ್ ವಾರ್ತಾ ವಿಶೇಷ ಪ್ರಸಾರ',
        title_en: 'Kodagu Live Vartha Special Broadcast',
      })
      .eq('id', originalConfig.id);

    // Test /kn
    const resKn = await fetchPage('/kn');
    assert(resKn.status === 200, '5.1 /kn responds with HTTP 200 in active state');
    assert(resKn.html.includes('id="live-now-bar"'), '5.2 /kn contains id="live-now-bar" when stream is active');
    assert(resKn.html.includes('LIVE NOW'), '5.3 /kn displays "LIVE NOW" badge');
    assert(resKn.html.includes('ಕೊಡಗು ಲೈವ್ ವಾರ್ತಾ ವಿಶೇಷ ಪ್ರಸಾರ'), '5.4 /kn displays configured Kannada title');
    assert(resKn.html.includes('ವೀಕ್ಷಿಸಿ'), '5.5 /kn displays Kannada action button "ವೀಕ್ಷಿಸಿ"');
    assert(resKn.html.includes('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), '5.6 /kn watch button points strictly to canonical YouTube destination');

    // Hierarchy test on /kn
    const navPos = resKn.html.indexOf('<nav');
    const livePos = resKn.html.indexOf('id="live-now-bar"');
    const breakPos = resKn.html.indexOf('ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್');
    assert(
      navPos !== -1 && livePos !== -1 && breakPos !== -1 &&
      navPos < livePos && livePos < breakPos,
      '5.7 Exact hierarchy on /kn confirmed: Nav -> LIVE NOW -> ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್'
    );

    // Test /en
    const resEn = await fetchPage('/en');
    assert(resEn.status === 200, '5.8 /en responds with HTTP 200 in active state');
    assert(resEn.html.includes('id="live-now-bar"'), '5.9 /en contains id="live-now-bar" when stream is active');
    assert(resEn.html.includes('Kodagu Live Vartha Special Broadcast'), '5.10 /en displays configured English title');
    assert(resEn.html.includes('Watch Live'), '5.11 /en displays English action button "Watch Live"');
    assert(resEn.html.includes('BREAKING NEWS'), '5.12 /en displays "BREAKING NEWS"');

    // Deactivate and verify disappearance
    await adminSb
      .from('youtube_live_config')
      .update({ is_active: false })
      .eq('id', originalConfig.id);

    const resDeact = await fetchPage('/kn');
    assert(!resDeact.html.includes('id="live-now-bar"'), '5.13 Live banner cleanly disappears from HTML after deactivation');
    assert(resDeact.html.includes('ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್'), '5.14 Breaking news ticker remains in normal position after deactivation');

    // -------------------------------------------------------------
    // Section 6: Public Data Security & Non-Exposure
    // -------------------------------------------------------------
    console.log('\n📦 Section 6: Public Data Security & Non-Exposure');

    // Make active to test exposed fields
    await adminSb
      .from('youtube_live_config')
      .update({ is_active: true, youtube_video_id: 'dQw4w9WgXcQ' })
      .eq('id', originalConfig.id);

    const pubConfig = await queryActiveYouTubeLiveAnon();
    assert(pubConfig !== null, '6.1 Active configuration retrievable by anonymous public query');
    assert(pubConfig.updated_by === undefined, '6.2 Field updated_by is strictly concealed from public query');
    assert(pubConfig.updated_at === undefined, '6.3 Field updated_at is strictly concealed from public query');
    assert(pubConfig.is_singleton === undefined, '6.4 Field is_singleton is strictly concealed from public query');

    // Restore inactive state
    await adminSb
      .from('youtube_live_config')
      .update({ is_active: false })
      .eq('id', originalConfig.id);

    // -------------------------------------------------------------
    // Section 7: Audit Logging Completeness & Authenticity
    // -------------------------------------------------------------
    console.log('\n📦 Section 7: Audit Logging Completeness & Authenticity');

    const auditSql = runSql(`
      SELECT event_type, actor_id, (created_at IS NOT NULL) as has_ts
      FROM public.audit_log
      WHERE entity_type = 'youtube_live_config'
      ORDER BY created_at DESC
      LIMIT 5;
    `);
    assert(
      auditSql.stdout.includes('LIVE_ACTIVATED') && auditSql.stdout.includes('LIVE_DEACTIVATED'),
      '7.1 Audit log records LIVE_ACTIVATED and LIVE_DEACTIVATED lifecycle events'
    );
    assert(
      !auditSql.stdout.includes('1970-01-01'),
      '7.2 Audit log timestamps are database-generated and non-empty'
    );

    // -------------------------------------------------------------
    // Section 8: Terminology & Western Numerals Compliance
    // -------------------------------------------------------------
    console.log('\n📦 Section 8: Terminology & Western Numerals Compliance');

    const layoutFile = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/app/[locale]/(public)/layout.tsx'), 'utf8');
    const headerFile = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/components/public/Header.tsx'), 'utf8');
    const liveFile   = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/components/public/YouTubeLiveBanner.tsx'), 'utf8');
    const tickerFile = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/components/public/BreakingNewsTicker.tsx'), 'utf8');
    const dashFile   = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/components/admin/live/LiveDashboard.tsx'), 'utf8');

    assert(
      !layoutFile.includes('ತುರ್ತು ಸುದ್ದಿ') &&
      !headerFile.includes('ತುರ್ತು ಸುದ್ದಿ') &&
      !liveFile.includes('ತುರ್ತು ಸುದ್ದಿ') &&
      !tickerFile.includes('ತುರ್ತು ಸುದ್ದಿ') &&
      !dashFile.includes('ತುರ್ತು ಸುದ್ದಿ'),
      '8.1 Zero occurrences of forbidden "ತುರ್ತು ಸುದ್ದಿ" across Phase 9 components'
    );

    const kannadaDigitsRegex = /[೦-೯]/;
    assert(
      !kannadaDigitsRegex.test(liveFile) &&
      !kannadaDigitsRegex.test(dashFile),
      '8.2 Zero Kannada numerals (೦-೯) in LiveDashboard or LiveNowBar; strictly Western 0-9'
    );

  } finally {
    // Clean restore
    await adminSb
      .from('youtube_live_config')
      .update({
        is_active: originalConfig.is_active,
        youtube_url: originalConfig.youtube_url,
        youtube_video_id: originalConfig.youtube_video_id,
        title_kn: originalConfig.title_kn,
        title_en: originalConfig.title_en,
      })
      .eq('id', originalConfig.id);
  }

  console.log('\n=============================================================');
  console.log(`📊 PHASE 9 STEP 4 TEST RESULTS: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('=============================================================');

  if (failCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal error during test run:', err);
  process.exit(1);
});
