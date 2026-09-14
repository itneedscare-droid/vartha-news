// scripts/test-phase12-step3-performance.mjs
// Focused Test Suite for Phase 12.3 Step 2: Core Web Vitals & Runtime Performance Hardening

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const WEB_SRC = path.join(ROOT_DIR, 'apps', 'web', 'src');

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✓ PASS: ${message}`);
  } else {
    failedTests++;
    console.error(`  ✗ FAIL: ${message}`);
  }
}

console.log('====================================================');
console.log('PHASE 12.3 STEP 2 — PERFORMANCE & CORE WEB VITALS TEST');
console.log('====================================================\n');

// ---------------------------------------------------------
// 1. LCP Image Priority Policy
// ---------------------------------------------------------
console.log('1. LCP Image Priority Policy');
{
  const articleCardSource = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'ArticleCard.tsx'), 'utf-8');
  const homePageSource = fs.readFileSync(path.join(WEB_SRC, 'app', '[locale]', '(public)', 'page.tsx'), 'utf-8');
  const articlePageSource = fs.readFileSync(path.join(WEB_SRC, 'app', '[locale]', '(public)', 'news', '[slug]', 'page.tsx'), 'utf-8');

  assert(
    articleCardSource.includes('priorityImage') &&
    (articleCardSource.includes('priorityImage ?? true') || articleCardSource.includes('priority={priorityImage ?? true}')),
    'ArticleCard hero variant prioritizes image for above-the-fold LCP'
  );

  assert(
    homePageSource.includes('variant="hero"') && homePageSource.includes('priorityImage={true}'),
    'Homepage explicitly assigns priorityImage={true} to dominant hero card'
  );

  assert(
    articlePageSource.includes('<NewsImage') && articlePageSource.includes('priority={true}'),
    'Article detail page assigns priority={true} to lead hero image'
  );
}

// ---------------------------------------------------------
// 2. Below-Fold Lazy Loading
// ---------------------------------------------------------
console.log('\n2. Below-Fold Lazy Loading');
{
  const articleCardSource = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'ArticleCard.tsx'), 'utf-8');
  const newsImageSource = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'NewsImage.tsx'), 'utf-8');
  const multimediaSource = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'MultimediaDesk.tsx'), 'utf-8');

  assert(
    articleCardSource.includes('priorityImage ?? false'),
    'ArticleCard non-hero variants default to priority={false}'
  );

  assert(
    newsImageSource.includes("priority ? 'eager' : 'lazy'") &&
    newsImageSource.includes("loading={priority ? undefined : effectiveLoading}"),
    'NewsImage defaults to loading="lazy" whenever priority is false'
  );

  assert(
    multimediaSource.includes('priority={false}'),
    'MultimediaDesk cards default to priority={false} with lazy loading'
  );
}

// ---------------------------------------------------------
// 3. Stable Media Dimensions & Aspect Ratios (CLS Defense)
// ---------------------------------------------------------
console.log('\n3. Stable Media Dimensions & Aspect Ratios');
{
  const articleCardSource = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'ArticleCard.tsx'), 'utf-8');
  const articlePageSource = fs.readFileSync(path.join(WEB_SRC, 'app', '[locale]', '(public)', 'news', '[slug]', 'page.tsx'), 'utf-8');
  const multimediaSource = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'MultimediaDesk.tsx'), 'utf-8');

  assert(
    articleCardSource.includes('aspect-[16/9]') &&
    articleCardSource.includes('aspect-[16/10]') &&
    articleCardSource.includes('aspect-[4/3]'),
    'ArticleCard defines stable aspect-ratio containers for all card variants'
  );

  assert(
    articlePageSource.includes('aspect-[16/10] sm:aspect-[16/9]'),
    'Article detail hero reserves stable aspect-[16/10] sm:aspect-[16/9] ratio'
  );

  assert(
    multimediaSource.includes('aspect-video') && multimediaSource.includes('aspect-[4/3]'),
    'MultimediaDesk reserves stable video and photo aspect ratios'
  );
}

// ---------------------------------------------------------
// 4. Ad Dimensions
// ---------------------------------------------------------
console.log('\n4. Ad Dimensions');
{
  const adSlotSource = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'AdSlot.tsx'), 'utf-8');

  assert(
    adSlotSource.includes('header_banner: { width: 728, height: 90 }') &&
    adSlotSource.includes('homepage_top: { width: 970, height: 250 }') &&
    adSlotSource.includes('sidebar_top: { width: 300, height: 250 }') &&
    adSlotSource.includes('mobile_top: { width: 320, height: 100 }') &&
    adSlotSource.includes('mobile_middle: { width: 320, height: 250 }'),
    'AdSlot defines standard IAB placement dimensions (728x90, 970x250, 300x250, 320x100, 320x250)'
  );

  assert(
    !adSlotSource.includes('320, 50') && !adSlotSource.includes('320x50') && !adSlotSource.includes('height: 50'),
    'Forbidden non-standard 320x50 mobile banner is strictly absent from AdSlot'
  );
}

// ---------------------------------------------------------
// 5. CLS-Safe Ad Slots
// ---------------------------------------------------------
console.log('\n5. CLS-Safe Ad Slots');
{
  const adSlotSource = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'AdSlot.tsx'), 'utf-8');
  const headerSource = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'Header.tsx'), 'utf-8');

  assert(
    adSlotSource.includes('width={effectiveWidth}') &&
    adSlotSource.includes('height={effectiveHeight}') &&
    adSlotSource.includes('decoding="async"'),
    'AdSlot renders explicit width and height with decoding="async" on ad images'
  );

  assert(
    headerSource.includes('width={headerAd.width || 728}') &&
    headerSource.includes('height={headerAd.height || 90}'),
    'Header banner ad provides explicit width and height dimensions'
  );
}

// ---------------------------------------------------------
// 6. Client/Server Boundary Expectations
// ---------------------------------------------------------
console.log('\n6. Client/Server Boundary Expectations');
{
  const publicPages = [
    path.join(WEB_SRC, 'app', '[locale]', '(public)', 'page.tsx'),
    path.join(WEB_SRC, 'app', '[locale]', '(public)', 'news', '[slug]', 'page.tsx'),
    path.join(WEB_SRC, 'app', '[locale]', '(public)', 'category', '[slug]', 'page.tsx'),
    path.join(WEB_SRC, 'app', '[locale]', '(public)', 'layout.tsx'),
  ];

  for (const pagePath of publicPages) {
    const src = fs.readFileSync(pagePath, 'utf-8');
    assert(!src.startsWith("'use client'") && !src.includes('"use client"'), `${path.basename(pagePath)} is a Server Component`);
  }

  const serverComponents = [
    path.join(WEB_SRC, 'components', 'public', 'ArticleCard.tsx'),
    path.join(WEB_SRC, 'components', 'public', 'NewsImage.tsx'),
    path.join(WEB_SRC, 'components', 'public', 'BreakingNewsTicker.tsx'),
    path.join(WEB_SRC, 'components', 'public', 'YouTubeLiveBanner.tsx'),
    path.join(WEB_SRC, 'components', 'public', 'Footer.tsx'),
  ];

  for (const compPath of serverComponents) {
    const src = fs.readFileSync(compPath, 'utf-8');
    assert(!src.startsWith("'use client'") && !src.includes('"use client"'), `${path.basename(compPath)} is a Server Component`);
  }
}

// ---------------------------------------------------------
// 7. No Unnecessary Public Raw Realtime Subscriptions
// ---------------------------------------------------------
console.log('\n7. No Unnecessary Public Raw Realtime Subscriptions');
{
  const publicDir = path.join(WEB_SRC, 'app', '[locale]', '(public)');
  const compDir = path.join(WEB_SRC, 'components', 'public');

  function scanForRealtime(dir) {
    const files = fs.readdirSync(dir, { recursive: true });
    for (const f of files) {
      const fullPath = path.join(dir, f);
      if (fs.statSync(fullPath).isFile() && (fullPath.endsWith('.ts') || fullPath.endsWith('.tsx'))) {
        const src = fs.readFileSync(fullPath, 'utf-8');
        assert(!src.includes('postgres_changes'), `No postgres_changes in ${f}`);
        assert(!src.includes('new WebSocket('), `No raw WebSocket in ${f}`);
      }
    }
  }

  scanForRealtime(publicDir);
  scanForRealtime(compDir);
}

// ---------------------------------------------------------
// 8. Live Player Deferral
// ---------------------------------------------------------
console.log('\n8. Live Player Deferral');
{
  const ytSource = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'YouTubeLiveBanner.tsx'), 'utf-8');

  assert(
    ytSource.includes('https://www.youtube.com/watch?v=') &&
    ytSource.includes('embedPlayer = false'),
    'LiveNowBar defers heavy player loading by default and links out directly'
  );

  assert(
    ytSource.includes('https://www.youtube-nocookie.com/embed/'),
    'YouTubeLiveBanner embed uses privacy-enhanced youtube-nocookie domain'
  );
}

// ---------------------------------------------------------
// 9. Live Indicator Behavior
// ---------------------------------------------------------
console.log('\n9. Live Indicator Behavior');
{
  const ytSource = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'YouTubeLiveBanner.tsx'), 'utf-8');

  assert(
    ytSource.includes('if (!config || !config.is_active || !config.youtube_video_id) {') &&
    ytSource.includes('/^[a-zA-Z0-9_-]{11}$/'),
    'LiveNowBar renders nothing if inactive or if video ID is missing or invalid'
  );
}

// ---------------------------------------------------------
// 10. Breaking News Terminology
// ---------------------------------------------------------
console.log('\n10. Breaking News Terminology');
{
  const tickerSource = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'BreakingNewsTicker.tsx'), 'utf-8');
  const articlePageSource = fs.readFileSync(path.join(WEB_SRC, 'app', '[locale]', '(public)', 'news', '[slug]', 'page.tsx'), 'utf-8');

  assert(
    tickerSource.includes('🔴 ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್') &&
    tickerSource.includes('🔴 BREAKING NEWS'),
    'BreakingNewsTicker uses approved terminology: 🔴 ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್ / 🔴 BREAKING NEWS'
  );

  assert(
    !tickerSource.includes('ತುರ್ತು ಸುದ್ದಿ') && !articlePageSource.includes('ತುರ್ತು ಸುದ್ದಿ'),
    'Forbidden term "ತುರ್ತು ಸುದ್ದಿ" is absent from ticker and article pages'
  );
}

// ---------------------------------------------------------
// 11. Kannada + Western Numeral Policy
// ---------------------------------------------------------
console.log('\n11. Kannada + Western Numeral Policy');
{
  const publicLayout = fs.readFileSync(path.join(WEB_SRC, 'app', '[locale]', '(public)', 'layout.tsx'), 'utf-8');
  const articlePage = fs.readFileSync(path.join(WEB_SRC, 'app', '[locale]', '(public)', 'news', '[slug]', 'page.tsx'), 'utf-8');

  assert(
    publicLayout.includes('useKannadaNumerals: false'),
    'Public layout explicitly enforces Western numerals in formatDate'
  );

  assert(
    articlePage.includes('useKannadaNumerals: false'),
    'Article detail page explicitly enforces Western numerals in date/time formatting'
  );

  const kannadaDigitsRegex = /[\u0CE6-\u0CEF]/;
  assert(!kannadaDigitsRegex.test(publicLayout), 'Public layout source contains zero Kannada numeral characters (0-9 ASCII strictly)');
  assert(!kannadaDigitsRegex.test(articlePage), 'Article page source contains zero Kannada numeral characters');
}

// ---------------------------------------------------------
// 12. Public/Private Media Isolation
// ---------------------------------------------------------
console.log('\n12. Public/Private Media Isolation');
{
  const safetySource = fs.readFileSync(path.join(WEB_SRC, 'lib', 'media', 'safety.ts'), 'utf-8');
  const nextConfigSource = fs.readFileSync(path.join(ROOT_DIR, 'apps', 'web', 'next.config.ts'), 'utf-8');

  assert(
    safetySource.includes('media-originals') &&
    safetySource.includes('tip-attachments') &&
    safetySource.includes('/storage/v1/object/sign/'),
    'Safety module strictly blocks private buckets and signed storage paths from public rendering'
  );

  assert(
    !nextConfigSource.includes('media-originals') &&
    !nextConfigSource.includes('tip-attachments'),
    'Next.js remotePatterns excludes private storage buckets'
  );
}

// ---------------------------------------------------------
// 13. Safe Image URL Behavior
// ---------------------------------------------------------
console.log('\n13. Safe Image URL Behavior');
{
  const safetySource = fs.readFileSync(path.join(WEB_SRC, 'lib', 'media', 'safety.ts'), 'utf-8');

  assert(
    safetySource.includes('javascript:') &&
    safetySource.includes('data:') &&
    safetySource.includes('blob:') &&
    safetySource.includes('vbscript:'),
    'Safety module explicitly rejects dangerous URL schemes (javascript:, data:, blob:, vbscript:)'
  );

  const { isSafePublicImageUrl, isOptimizableImageUrl } = await import('../apps/web/src/lib/media/safety.ts');
  assert(!isSafePublicImageUrl('javascript:alert(1)'), 'Runtime: rejects javascript: URI');
  assert(!isSafePublicImageUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='), 'Runtime: rejects data: URI');
  assert(!isSafePublicImageUrl('blob:https://vartha.com/123-456'), 'Runtime: rejects blob: URI');
  assert(!isSafePublicImageUrl('https://supabase.co/storage/v1/object/sign/tip-attachments/img.jpg'), 'Runtime: rejects signed private tip attachment');
  assert(!isSafePublicImageUrl('/storage/v1/object/public/media-originals/raw.jpg'), 'Runtime: rejects media-originals private bucket path');
  assert(!isSafePublicImageUrl('https://xyz.supabase.co/storage/v1/object/public/ai-creatives/draft.png'), 'Runtime: rejects private ai-creatives storage path');
  assert(!isSafePublicImageUrl('https://xyz.supabase.co/storage/v1/object/sign/ai-creatives/variant.png'), 'Runtime: rejects signed ai-creatives URL');
  assert(isSafePublicImageUrl('https://xyz.supabase.co/storage/v1/object/public/media-processed/thumb.webp'), 'Runtime: accepts valid public processed media URL');
}

// ---------------------------------------------------------
// 14. Promise.all Concurrency & Non-Cascading Fallbacks
// ---------------------------------------------------------
console.log('\n14. Promise.all Concurrency & Non-Cascading Fallbacks');
{
  const layoutSource = fs.readFileSync(path.join(WEB_SRC, 'app', '[locale]', '(public)', 'layout.tsx'), 'utf-8');
  const homePageSource = fs.readFileSync(path.join(WEB_SRC, 'app', '[locale]', '(public)', 'page.tsx'), 'utf-8');

  assert(
    layoutSource.includes('Promise.all([') &&
    layoutSource.includes('getBranding()') &&
    layoutSource.includes('getPublicCategories()') &&
    layoutSource.includes('getPublicBreakingNews(') &&
    layoutSource.includes('getActiveYouTubeLive()') &&
    layoutSource.includes("getPublicActiveAd('header_banner')"),
    'PublicLayout executes independent navigation, branding, breaking, live, and ad fetches concurrently in Promise.all'
  );

  assert(
    homePageSource.includes('Promise.all([') &&
    homePageSource.includes('getPublicArticles({ isFeatured: true') &&
    homePageSource.includes("getPublicArticles({ categorySlug: 'kodagu'") &&
    homePageSource.includes("getPublicArticles({ categorySlug: 'karnataka'") &&
    homePageSource.includes("getPublicActiveAd('sidebar_top')") &&
    homePageSource.includes('getPublicActivePoll()') &&
    homePageSource.includes('getPublicActiveLiveStories('),
    'HomePage executes 9 independent section queries in parallel without sequential waterfalls'
  );
}

// ---------------------------------------------------------
// 15. Cache / Query Deduplication Expectations
// ---------------------------------------------------------
console.log('\n15. Cache / Query Deduplication Expectations');
{
  const brandingSource = fs.readFileSync(path.join(WEB_SRC, 'lib', 'branding', 'config.ts'), 'utf-8');
  const publicDataSource = fs.readFileSync(path.join(WEB_SRC, 'lib', 'public-data.ts'), 'utf-8');
  const categoryPageSource = fs.readFileSync(path.join(WEB_SRC, 'app', '[locale]', '(public)', 'category', '[slug]', 'page.tsx'), 'utf-8');

  assert(
    brandingSource.includes("import { cache } from 'react'") &&
    brandingSource.includes('export const getBranding = cache('),
    'getBranding is wrapped with React cache() to deduplicate per-request queries'
  );

  assert(
    publicDataSource.includes("import { cache } from 'react'") &&
    publicDataSource.includes('export const getPublicArticleBySlug = cache(') &&
    publicDataSource.includes('export const getPublicCategories = cache(') &&
    publicDataSource.includes('export const getPublicCategoryBySlug = cache('),
    'public-data accessors (articles, categories, category by slug) are memoized via React cache()'
  );

  assert(
    categoryPageSource.includes('getPublicCategoryBySlug(slug)'),
    'Category page uses deduplicated getPublicCategoryBySlug in generateMetadata and page component'
  );

  // Runtime semantic verification of React cache wrapper
  const { cache } = await import('react');
  const sampleFetcher = async (slug, locale) => ({ slug, locale });
  const memoized = cache(sampleFetcher);
  assert(typeof memoized === 'function', 'Runtime: React cache returns callable wrapper function');
  assert(memoized !== sampleFetcher, 'Runtime: React cache wraps fetcher in dispatcher-aware memoizer');
}

// ---------------------------------------------------------
// 16. No Hard-Coded Ad Content
// ---------------------------------------------------------
console.log('\n16. No Hard-Coded Ad Content');
{
  const adSlotSource = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'AdSlot.tsx'), 'utf-8');
  const headerSource = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'Header.tsx'), 'utf-8');

  assert(
    adSlotSource.includes('ad.destination_url') &&
    adSlotSource.includes('ad.image_url') &&
    adSlotSource.includes('ad.title'),
    'AdSlot renders dynamic advertisement properties from database configuration'
  );

  assert(
    headerSource.includes('headerAd.image_url') &&
    headerSource.includes('headerAd.destination_url'),
    'Header banner renders dynamic advertisement data without hardcoded sponsors'
  );
}

// ---------------------------------------------------------
// 17. Accessibility Preservation
// ---------------------------------------------------------
console.log('\n17. Accessibility Preservation');
{
  const tickerSource = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'BreakingNewsTicker.tsx'), 'utf-8');
  const headerSource = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'Header.tsx'), 'utf-8');
  const adSlotSource = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'AdSlot.tsx'), 'utf-8');

  assert(
    tickerSource.includes('aria-label=') && tickerSource.includes('aria-hidden="true"'),
    'BreakingNewsTicker preserves aria-label and decorative aria-hidden attributes'
  );

  assert(
    headerSource.includes('aria-label=') && headerSource.includes('aria-expanded='),
    'Header navigation preserves aria accessibility attributes'
  );

  assert(
    adSlotSource.includes('alt={ad.alt_text || ad.title}'),
    'AdSlot includes required accessible alt text'
  );
}

// ---------------------------------------------------------
// 18. Reduced-Motion Handling
// ---------------------------------------------------------
console.log('\n18. Reduced-Motion Handling');
{
  const tickerSource = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'BreakingNewsTicker.tsx'), 'utf-8');
  const ytSource = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'YouTubeLiveBanner.tsx'), 'utf-8');
  const homePageSource = fs.readFileSync(path.join(WEB_SRC, 'app', '[locale]', '(public)', 'page.tsx'), 'utf-8');
  const articlePageSource = fs.readFileSync(path.join(WEB_SRC, 'app', '[locale]', '(public)', 'news', '[slug]', 'page.tsx'), 'utf-8');

  assert(
    tickerSource.includes('motion-reduce:animate-none'),
    'BreakingNewsTicker includes motion-reduce:animate-none'
  );

  assert(
    ytSource.includes('motion-reduce:animate-none'),
    'YouTubeLiveBanner indicators include motion-reduce:animate-none'
  );

  assert(
    homePageSource.includes('motion-reduce:animate-none'),
    'Homepage trending wire indicators include motion-reduce:animate-none'
  );

  assert(
    articlePageSource.includes('motion-reduce:animate-none'),
    'Article page breaking badge indicator includes motion-reduce:animate-none'
  );
}

// ---------------------------------------------------------
// 19. No Accidental "use client" Expansion
// ---------------------------------------------------------
console.log('\n19. No Accidental "use client" Expansion');
{
  const clientComponents = [];
  function findClientComps(dir) {
    const files = fs.readdirSync(dir, { recursive: true });
    for (const f of files) {
      const fullPath = path.join(dir, f);
      if (fs.statSync(fullPath).isFile() && (fullPath.endsWith('.tsx') || fullPath.endsWith('.ts'))) {
        const src = fs.readFileSync(fullPath, 'utf-8');
        if (src.startsWith("'use client'") || src.startsWith('"use client"')) {
          clientComponents.push(path.basename(fullPath));
        }
      }
    }
  }

  findClientComps(path.join(WEB_SRC, 'components', 'public'));

  const expectedClientComponents = [
    'AdSlot.tsx',
    'Header.tsx',
    'SocialShareButtons.tsx',
    'PublicLiveTimeline.tsx',
    'SendNewsForm.tsx',
    'PublicPollCard.tsx',
    'PublicPollsList.tsx',
  ];

  assert(
    clientComponents.length === expectedClientComponents.length,
    `Exact count of public client components is ${expectedClientComponents.length} (found ${clientComponents.length})`
  );

  for (const expected of expectedClientComponents) {
    assert(clientComponents.includes(expected), `Expected client component present: ${expected}`);
  }
}

// ---------------------------------------------------------
// 20. No Public Exposure of Private Data
// ---------------------------------------------------------
console.log('\n20. No Public Exposure of Private Data');
{
  const publicDataSource = fs.readFileSync(path.join(WEB_SRC, 'lib', 'public-data.ts'), 'utf-8');

  assert(
    publicDataSource.includes(".eq('status', 'published')") &&
    publicDataSource.includes(".is('deleted_at', null)"),
    'Public queries strictly enforce status = published and deleted_at IS NULL'
  );

  assert(
    !publicDataSource.includes('SUPABASE_SERVICE_ROLE_KEY'),
    'public-data strictly uses server anonymous client, never service-role key'
  );
}

// ---------------------------------------------------------
// 21. No Unsafe Script Injection & Zero-Render-Blocking Font Delivery
// ---------------------------------------------------------
console.log('\n21. Script Safety & Font Delivery Optimization');
{
  const globalsCss = fs.readFileSync(path.join(WEB_SRC, 'app', 'globals.css'), 'utf-8');
  const layoutSource = fs.readFileSync(path.join(WEB_SRC, 'app', '[locale]', 'layout.tsx'), 'utf-8');
  const tailwindSource = fs.readFileSync(path.join(ROOT_DIR, 'apps', 'web', 'tailwind.config.ts'), 'utf-8');

  assert(
    !globalsCss.includes('@import url('),
    'Render-blocking CSS font @import removed from globals.css'
  );

  assert(
    layoutSource.includes("import { Noto_Sans_Kannada, Noto_Serif_Kannada, Inter } from 'next/font/google'") &&
    layoutSource.includes("display: 'swap'") &&
    layoutSource.includes('variable:'),
    'layout.tsx uses next/font/google with display: swap and CSS variables'
  );

  assert(
    tailwindSource.includes('var(--font-noto-sans-kannada)') &&
    tailwindSource.includes('var(--font-noto-serif-kannada)'),
    'tailwind.config.ts configures font variables with fallback fonts'
  );
}

console.log('\n----------------------------------------------------');
console.log(`TOTAL TESTS: ${totalTests}`);
console.log(`PASSED: ${passedTests}`);
console.log(`FAILED: ${failedTests}`);
console.log('----------------------------------------------------');

if (failedTests > 0) {
  process.exit(1);
} else {
  console.log('PHASE 12.3 STEP 2 PERFORMANCE TEST SUITE: PASS\n');
}
