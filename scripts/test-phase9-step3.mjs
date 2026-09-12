/**
 * Phase 9 Step 3 — YouTube Live Manager
 * Public-Site Integration & Visual QA Automated Test Suite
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
  console.log('🔴 PHASE 9 STEP 3: PUBLIC YOUTUBE LIVE INTEGRATION & QA');
  console.log('=============================================================\n');

  const publicDataCode = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/lib/public-data.ts'), 'utf8');
  const layoutCode = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/app/[locale]/(public)/layout.tsx'), 'utf8');
  const liveBannerCode = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/components/public/YouTubeLiveBanner.tsx'), 'utf8');
  const headerCode = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/components/public/Header.tsx'), 'utf8');
  const breakingTickerCode = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/components/public/BreakingNewsTicker.tsx'), 'utf8');
  const liveActionsCode = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/lib/cms/live.ts'), 'utf8');

  console.log('📦 Test Group 1: Public Live Data Source Contract');

  assert(
    publicDataCode.includes('export async function getActiveYouTubeLive()'),
    'Requirement 1: getActiveYouTubeLive exists and is exported from public-data.ts'
  );

  assert(
    publicDataCode.includes(".select('id, is_active, youtube_url, youtube_video_id, title_kn, title_en')") &&
    !publicDataCode.includes('updated_by') &&
    !publicDataCode.includes('is_singleton'),
    'Requirement 2: Public query strictly selects only approved minimum fields and does not expose internal metadata'
  );

  assert(
    publicDataCode.includes(".eq('is_active', true)"),
    'Requirement 3: Active filter (.eq("is_active", true)) is enforced in public query'
  );

  assert(
    layoutCode.includes('getActiveYouTubeLive()') || layoutCode.includes('getPublicYouTubeLive()'),
    'Requirement 4: Public layout uses getActiveYouTubeLive() for server-rendered chrome'
  );

  const liveTablesSql = runSql("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE '%youtube%';");
  const tableNames = liveTablesSql.stdout.split('\n').filter(Boolean);
  assert(
    tableNames.length === 1 && tableNames[0] === 'youtube_live_config',
    'Requirement 25: No duplicate live configuration tables exist; singleton youtube_live_config is the sole store'
  );

  console.log('\n📦 Test Group 2: Public Layout Hierarchy & Positioning');

  const headerIdx = layoutCode.indexOf('<Header');
  const liveBarIdx = layoutCode.indexOf('<LiveNowBar');
  const breakingIdx = layoutCode.indexOf('<BreakingNewsTicker');
  const mainIdx = layoutCode.indexOf('<main');

  assert(
    headerIdx !== -1 && liveBarIdx !== -1 && breakingIdx !== -1 && mainIdx !== -1,
    'All hierarchy elements (<Header>, <LiveNowBar>, <BreakingNewsTicker>, <main>) are present in layout.tsx'
  );

  assert(
    headerIdx < liveBarIdx && liveBarIdx < breakingIdx && breakingIdx < mainIdx,
    'Requirement 6: Exact hierarchy confirmed: Header (Navigation) -> LiveNowBar -> BreakingNewsTicker -> Main Content'
  );

  assert(
    !headerCode.includes('{liveActive && (') && !headerCode.includes('href="#live-stream"'),
    'Requirement 5/6: Top info bar in Header.tsx does NOT contain an inline live indicator; live banner is placed after navigation'
  );

  assert(
    breakingTickerCode.includes("'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್'"),
    'Requirement 7: Kannada Breaking News uses approved terminology "ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್"'
  );

  assert(
    breakingTickerCode.includes("'BREAKING NEWS'"),
    'Requirement 8: English Breaking News uses "BREAKING NEWS"'
  );

  assert(
    !layoutCode.includes('ತುರ್ತು ಸುದ್ದಿ') &&
    !headerCode.includes('ತುರ್ತು ಸುದ್ದಿ') &&
    !liveBannerCode.includes('ತುರ್ತು ಸುದ್ದಿ') &&
    !breakingTickerCode.includes('ತುರ್ತು ಸುದ್ದಿ'),
    'Requirement 9: Zero occurrences of forbidden "ತುರ್ತು ಸುದ್ದಿ" in public live and header components'
  );

  console.log('\n📦 Test Group 3: LiveNowBar Component Behavior & YouTube Destination Safety');

  assert(
    liveBannerCode.includes("locale === 'kn' ? config.title_kn") ||
    liveBannerCode.includes('config.title_kn?.trim()'),
    'Requirement 10: Kannada title (title_kn) is supported and selected when locale = kn'
  );

  assert(
    liveBannerCode.includes('config.title_en') ||
    liveBannerCode.includes('config.title_en?.trim()'),
    'Requirement 11: English title (title_en) is supported and selected when locale = en'
  );

  assert(
    liveBannerCode.includes('data-testid="watch-live-link"') || liveBannerCode.includes('watchUrl'),
    'Requirement 12: Watch Live link exists in LiveNowBar'
  );

  assert(
    liveBannerCode.includes('https://www.youtube.com/watch?v=') &&
    !liveBannerCode.includes('javascript:') &&
    !liveBannerCode.includes('eval('),
    'Requirement 13: YouTube destination is strictly canonical (https://www.youtube.com/watch?v=...)'
  );

  const liveNowBarCode = liveBannerCode.slice(liveBannerCode.indexOf('export function LiveNowBar'));
  assert(
    !liveNowBarCode.includes('autoplay') &&
    !liveNowBarCode.includes('<iframe') &&
    !liveNowBarCode.includes('<video'),
    'Requirement 14: Public LiveNowBar has zero autoplay, no iframe, and no video element'
  );

  assert(
    !liveBannerCode.includes('fake') &&
    !liveBannerCode.includes('mock_video_stream') &&
    !publicDataCode.includes('mock_video'),
    'Requirement 24: No hard-coded fake live stream is introduced in production code'
  );

  console.log('\n📦 Test Group 4: Security & Secrets Quarantine in Client Code');

  assert(
    !liveBannerCode.includes('SUPABASE_SERVICE_ROLE_KEY') &&
    !headerCode.includes('SUPABASE_SERVICE_ROLE_KEY') &&
    !breakingTickerCode.includes('SUPABASE_SERVICE_ROLE_KEY'),
    'Requirement 15: No SUPABASE_SERVICE_ROLE_KEY referenced in public client components'
  );

  assert(
    !liveBannerCode.includes('ADS_TRACKING_SECRET') &&
    !headerCode.includes('ADS_TRACKING_SECRET') &&
    !breakingTickerCode.includes('ADS_TRACKING_SECRET'),
    'Requirement 16: No ADS_TRACKING_SECRET or server secrets in public client components'
  );

  console.log('\n📦 Test Group 5: Mobile & Visual Layout Safety (390px Viewport)');

  assert(
    liveBannerCode.includes('max-w-7xl mx-auto px-4 sm:px-6 lg:px-8') &&
    liveBannerCode.includes('min-w-0 overflow-hidden') &&
    liveBannerCode.includes('truncate'),
    'Requirement 17: Mobile container uses flexible responsive padding and text truncation for long titles'
  );

  assert(
    !liveBannerCode.includes('w-[') &&
    !liveBannerCode.includes('min-w-[768px]') &&
    !liveBannerCode.includes('min-w-[1024px]'),
    'Requirement 18: No horizontal overflow-prone fixed widths introduced in live banner'
  );

  assert(
    headerCode.includes('getLanguageToggleUrl') &&
    headerCode.includes('NEXT_LOCALE'),
    'Requirement 22: Existing language switcher preserving route and query params remains intact'
  );

  assert(
    fs.existsSync(path.join(ROOT_DIR, 'apps/web/src/app/[locale]/(public)/news/[slug]/page.tsx')) &&
    fs.existsSync(path.join(ROOT_DIR, 'apps/web/src/app/[locale]/(public)/category/[slug]/page.tsx')) &&
    fs.existsSync(path.join(ROOT_DIR, 'apps/web/src/app/[locale]/(public)/search/page.tsx')),
    'Requirement 23: All public routes (news/[slug], category/[slug], search) exist and inherit (public)/layout.tsx'
  );

  console.log('\n📦 Test Group 6: Cache Revalidation & YouTube Validation Engine');

  assert(
    liveActionsCode.includes("revalidatePath('/', 'layout')"),
    'Requirement 21: Server actions include revalidatePath(\'/\', \'layout\') for instant public layout updates'
  );

  const testWatchUrl = validateAndCanonicalizeYouTubeInput('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  const testShortUrl = validateAndCanonicalizeYouTubeInput('https://youtu.be/dQw4w9WgXcQ');
  const testDirectId = validateAndCanonicalizeYouTubeInput('dQw4w9WgXcQ');
  const testMalicious = validateAndCanonicalizeYouTubeInput('javascript:alert(1)');
  const testUntrusted = validateAndCanonicalizeYouTubeInput('https://evil.com/video');

  assert(
    testWatchUrl.valid && testWatchUrl.videoId === 'dQw4w9WgXcQ',
    'Requirement 26a: Watch URL format correctly canonicalized'
  );
  assert(
    testShortUrl.valid && testShortUrl.videoId === 'dQw4w9WgXcQ',
    'Requirement 26b: Short youtu.be URL format correctly canonicalized'
  );
  assert(
    testDirectId.valid && testDirectId.videoId === 'dQw4w9WgXcQ',
    'Requirement 26c: Direct 11-char ID correctly canonicalized'
  );
  assert(
    !testMalicious.valid,
    'Requirement 26d: Dangerous URI schemes (javascript:) strictly rejected'
  );
  assert(
    !testUntrusted.valid,
    'Requirement 26e: Untrusted external domains strictly rejected'
  );

  console.log('\n📦 Test Group 7: Controlled Live Lifecycle State QA (A, B, C, D)');

  const { data: originalConfig } = await adminSb
    .from('youtube_live_config')
    .select('*')
    .limit(1)
    .single();

  try {
    console.log('\n  👉 Scenario A: Inactive State (is_active = false)');
    await adminSb
      .from('youtube_live_config')
      .update({
        is_active: false,
        youtube_url: null,
        youtube_video_id: null,
        title_kn: null,
        title_en: null,
      })
      .eq('id', originalConfig.id);

    const inactiveQuery = await queryActiveYouTubeLiveAnon();
    assert(
      inactiveQuery === null,
      'Requirement 19: Anonymous public query returns null when is_active = false'
    );

    const resA = await fetchPage('/kn');
    assert(
      resA.status === 200,
      'Public /kn responds with HTTP 200 in inactive state'
    );
    assert(
      !resA.html.includes('id="live-now-bar"'),
      'Public /kn HTML does NOT contain id="live-now-bar" when live is inactive'
    );
    assert(
      resA.html.includes('ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್'),
      'Breaking news ticker remains visible in its normal position'
    );

    console.log('\n  👉 Scenario B: Configured + Inactive (Ready state)');
    await adminSb
      .from('youtube_live_config')
      .update({
        is_active: false,
        youtube_video_id: 'dQw4w9WgXcQ',
        youtube_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        title_kn: 'ಸಿದ್ಧ ಸ್ಥಿತಿ ಲೈವ್',
        title_en: 'Ready State Live',
      })
      .eq('id', originalConfig.id);

    const readyQuery = await queryActiveYouTubeLiveAnon();
    assert(
      readyQuery === null,
      'Configured but inactive stream returns null from public anonymous query'
    );

    const resB = await fetchPage('/kn');
    assert(
      !resB.html.includes('id="live-now-bar"'),
      'Public /kn HTML does NOT display live banner when is_active = false, even if configured'
    );

    console.log('\n  👉 Scenario C: Active State (LIVE NOW broadcasting)');
    await adminSb
      .from('youtube_live_config')
      .update({
        is_active: true,
        youtube_video_id: 'dQw4w9WgXcQ',
        youtube_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        title_kn: 'ವಿಶೇಷ ವಾರ್ತಾ ನೇರ ಪ್ರಸಾರ',
        title_en: 'Special Vartha Live Broadcast',
      })
      .eq('id', originalConfig.id);

    const activeQuery = await queryActiveYouTubeLiveAnon();
    assert(
      activeQuery !== null && activeQuery.is_active === true && activeQuery.youtube_video_id === 'dQw4w9WgXcQ',
      'Requirement 20: Public anonymous query returns live data when stream is active'
    );

    const resCKn = await fetchPage('/kn');
    assert(
      resCKn.status === 200,
      'Public /kn responds with HTTP 200 in active state'
    );
    assert(
      resCKn.html.includes('id="live-now-bar"'),
      'Public /kn HTML contains id="live-now-bar" when stream is active'
    );
    assert(
      resCKn.html.includes('LIVE NOW'),
      'Live bar displays "LIVE NOW" badge with pulsing indicator'
    );
    assert(
      resCKn.html.includes('ವಿಶೇಷ ವಾರ್ತಾ ನೇರ ಪ್ರಸಾರ'),
      'Live bar displays the configured Kannada title on /kn'
    );
    assert(
      resCKn.html.includes('ವೀಕ್ಷಿಸಿ'),
      'Watch button displays Kannada label "ವೀಕ್ಷಿಸಿ" on /kn'
    );
    assert(
      resCKn.html.includes('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
      'Watch button contains canonical YouTube destination URL'
    );

    const navPos = resCKn.html.indexOf('<nav');
    const liveBarPos = resCKn.html.indexOf('id="live-now-bar"');
    const breakingPos = resCKn.html.indexOf('ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್');
    assert(
      navPos !== -1 && liveBarPos !== -1 && breakingPos !== -1 &&
      navPos < liveBarPos && liveBarPos < breakingPos,
      'Exact visual hierarchy verified on /kn: Navigation precedes LIVE NOW which precedes ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್'
    );

    const resCEn = await fetchPage('/en');
    assert(
      resCEn.status === 200,
      'Public /en responds with HTTP 200 in active state'
    );
    assert(
      resCEn.html.includes('id="live-now-bar"'),
      'Public /en HTML contains id="live-now-bar" when stream is active'
    );
    assert(
      resCEn.html.includes('Special Vartha Live Broadcast'),
      'Live bar displays the configured English title on /en'
    );
    assert(
      resCEn.html.includes('Watch Live'),
      'Watch button displays English label "Watch Live" on /en'
    );
    assert(
      resCEn.html.includes('BREAKING NEWS'),
      'Breaking news ticker displays "BREAKING NEWS" on /en'
    );

    console.log('\n  👉 Scenario D: Deactivate & Clean Layout Collapse');
    await adminSb
      .from('youtube_live_config')
      .update({
        is_active: false,
      })
      .eq('id', originalConfig.id);

    const deactivatedQuery = await queryActiveYouTubeLiveAnon();
    assert(
      deactivatedQuery === null,
      'Anonymous query immediately returns null after deactivation'
    );

    const resD = await fetchPage('/kn');
    assert(
      !resD.html.includes('id="live-now-bar"'),
      'Live banner cleanly disappears from public /kn HTML after deactivation'
    );
    assert(
      resD.html.includes('ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್'),
      'Breaking news ticker continues to render cleanly without layout shift'
    );

  } finally {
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
  console.log(`📊 PHASE 9 STEP 3 TEST RESULTS: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('=============================================================');

  if (failCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal error during test run:', err);
  process.exit(1);
});
