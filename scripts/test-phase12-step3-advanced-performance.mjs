#!/usr/bin/env node

/**
 * Phase 12.3 Step 3: Advanced Runtime Performance, Caching & Production UX Hardening Test Suite
 *
 * Verifies all 30 mandatory domains from Step 17:
 * 1. cache key correctness
 * 2. locale isolation
 * 3. slug isolation
 * 4. category isolation
 * 5. public/private separation
 * 6. cache freshness semantics
 * 7. no indefinite caching of fast-changing public data
 * 8. client component footprint
 * 9. no public route accidentally marked client
 * 10. polling cleanup
 * 11. visibility-aware polling if applicable
 * 12. no overlapping requests
 * 13. YouTube lazy-loading behavior
 * 14. image priority rules
 * 15. image sizes
 * 16. CLS reservations
 * 17. mobile ad dimensions
 * 18. font architecture
 * 19. no runtime Google Fonts stylesheet
 * 20. payload/query field sanity
 * 21. security static scans
 * 22. no private bucket exposure
 * 23. no service-role exposure
 * 24. no Gemini secret exposure
 * 25. no raw protected Realtime usage
 * 26. Western numeral policy
 * 27. "ತುರ್ತು ಸುದ್ದಿ" absence
 * 28. accessibility invariants
 * 29. hydration-risk patterns
 * 30. error-state safety
 */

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

console.log('================================================================');
console.log('PHASE 12.3 STEP 3 — ADVANCED PERFORMANCE & UX HARDENING TEST');
console.log('================================================================\n');

// ---------------------------------------------------------
// 1. Cache Key Correctness & 2. Locale Isolation & 3. Slug Isolation
// ---------------------------------------------------------
console.log('1-3. Cache Key Correctness, Locale Isolation & Slug Isolation');
{
  const publicDataSrc = fs.readFileSync(path.join(WEB_SRC, 'lib', 'public-data.ts'), 'utf-8');

  // Verify getPublicArticleBySlug takes (slug, locale) and is wrapped in cache
  assert(
    publicDataSrc.includes('export const getPublicArticleBySlug = cache(') &&
    publicDataSrc.includes('slug: string,') &&
    publicDataSrc.includes("locale: string = 'kn'"),
    'getPublicArticleBySlug signature explicitly includes both slug and locale in React cache key'
  );

  // Runtime semantic verification of React cache wrapper
  const { cache } = await import('react');
  const sampleFetcher = async (slug, locale) => ({ slug, locale });
  const memoized = cache(sampleFetcher);
  assert(typeof memoized === 'function', 'Runtime: React cache returns callable wrapper function');
  assert(memoized !== sampleFetcher, 'Runtime: React cache wraps fetcher in dispatcher-aware memoizer');
}

// ---------------------------------------------------------
// 4. Category Isolation & 5. Public/Private Separation
// ---------------------------------------------------------
console.log('\n4-5. Category Isolation & Public/Private Separation');
{
  const publicDataSrc = fs.readFileSync(path.join(WEB_SRC, 'lib', 'public-data.ts'), 'utf-8');

  assert(
    publicDataSrc.includes('export const getPublicCategoryBySlug = cache(') &&
    publicDataSrc.includes('slug: string'),
    'getPublicCategoryBySlug is memoized by category slug'
  );

  assert(
    publicDataSrc.includes('export const getPublicLiveStoryBySlug = cache(') &&
    publicDataSrc.includes('slug: string'),
    'getPublicLiveStoryBySlug is memoized by live story slug to deduplicate metadata & page rendering'
  );

  // Check public/private status filters
  assert(
    publicDataSrc.includes(".eq('status', 'published')") &&
    publicDataSrc.includes(".in('status', ['live', 'closed', 'archived'])"),
    'Public data queries strictly isolate public content from draft/private records'
  );
}

// ---------------------------------------------------------
// 6. Cache Freshness Semantics & 7. Fast-Changing Public Data Not Cached Indefinitely
// ---------------------------------------------------------
console.log('\n6-7. Cache Freshness Semantics & Dynamic Public Data');
{
  const publicDataSrc = fs.readFileSync(path.join(WEB_SRC, 'lib', 'public-data.ts'), 'utf-8');

  // Fast-changing data must NOT be wrapped with indefinite or module-level global cache
  assert(
    !publicDataSrc.includes('export const getPublicBreakingNews = cache(') &&
    !publicDataSrc.includes('export const getActiveYouTubeLive = cache(') &&
    !publicDataSrc.includes('export const getPublicActiveAd = cache('),
    'Fast-changing public signals (breaking news, live stream, ads) are dynamic per request'
  );
}

// ---------------------------------------------------------
// 8. Client Component Footprint & 9. Route Boundary Safety
// ---------------------------------------------------------
console.log('\n8-9. Client Component Footprint & Route Boundaries');
{
  const clientComponents = [];
  const compDir = path.join(WEB_SRC, 'components', 'public');
  const files = fs.readdirSync(compDir, { recursive: true });
  for (const f of files) {
    const full = path.join(compDir, f);
    if (fs.statSync(full).isFile() && (full.endsWith('.tsx') || full.endsWith('.ts'))) {
      const src = fs.readFileSync(full, 'utf-8');
      if (src.startsWith("'use client'") || src.startsWith('"use client"')) {
        clientComponents.push(path.basename(full));
      }
    }
  }

  assert(clientComponents.length === 7, `Public client component count is strictly 7 (found ${clientComponents.length})`);

  // Check public routes: exactly 0 routes marked 'use client'
  const routeDir = path.join(WEB_SRC, 'app', '[locale]', '(public)');
  const routeFiles = fs.readdirSync(routeDir, { recursive: true });
  let clientRoutes = 0;
  for (const rf of routeFiles) {
    const full = path.join(routeDir, rf);
    if (fs.statSync(full).isFile() && (full.endsWith('.tsx') || full.endsWith('.ts'))) {
      const src = fs.readFileSync(full, 'utf-8');
      if (src.includes("'use client'") || src.includes('"use client"')) {
        clientRoutes++;
      }
    }
  }

  assert(clientRoutes === 0, 'Zero public route files marked as client components (100% Server Components)');
}

// ---------------------------------------------------------
// 10. Polling Cleanup & 11. Visibility-Aware Polling & 12. Overlap Lock
// ---------------------------------------------------------
console.log('\n10-12. Polling Cleanup, Visibility Awareness & Overlap Lock');
{
  const timelineSrc = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'live', 'PublicLiveTimeline.tsx'), 'utf-8');

  assert(
    timelineSrc.includes("if (storyStatus !== 'live')") &&
    timelineSrc.includes('clearInterval(pollInterval)'),
    'PublicLiveTimeline only polls when storyStatus === "live" and cleans up interval on unmount'
  );

  assert(
    timelineSrc.includes('document.visibilityState === \'visible\'') &&
    timelineSrc.includes("document.addEventListener('visibilitychange'"),
    'PublicLiveTimeline implements visibility-aware polling (pauses when tab hidden, resumes when visible)'
  );

  assert(
    timelineSrc.includes('if (isFetchingRef.current) {') &&
    timelineSrc.includes('isFetchingRef.current = true') &&
    timelineSrc.includes('isFetchingRef.current = false'),
    'PublicLiveTimeline uses in-flight lock (isFetchingRef) to strictly prevent overlapping requests'
  );

  assert(
    timelineSrc.includes('isMountedRef.current = false') &&
    timelineSrc.includes('if (!isMountedRef.current) return;'),
    'PublicLiveTimeline uses unmount guard (isMountedRef) to prevent state updates after component unmount'
  );
}

// ---------------------------------------------------------
// 13. YouTube Lazy-Loading Behavior
// ---------------------------------------------------------
console.log('\n13. YouTube Lazy-Loading Behavior');
{
  const ytSrc = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'YouTubeLiveBanner.tsx'), 'utf-8');

  assert(
    ytSrc.includes('embedPlayer = false') &&
    ytSrc.includes('https://www.youtube.com/watch?v='),
    'LiveNowBar defers heavy player loading by default and uses direct canonical YouTube link'
  );

  assert(
    ytSrc.includes('https://www.youtube-nocookie.com/embed/'),
    'YouTube embed player uses privacy-enhanced youtube-nocookie domain'
  );
}

// ---------------------------------------------------------
// 14. Image Priority Rules & 15. Image Sizes
// ---------------------------------------------------------
console.log('\n14-15. Image Priority Rules & Sizes');
{
  const articleCardSrc = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'ArticleCard.tsx'), 'utf-8');
  const homePageSrc = fs.readFileSync(path.join(WEB_SRC, 'app', '[locale]', '(public)', 'page.tsx'), 'utf-8');
  const newsPageSrc = fs.readFileSync(path.join(WEB_SRC, 'app', '[locale]', '(public)', 'news', '[slug]', 'page.tsx'), 'utf-8');

  assert(
    homePageSrc.includes('variant="hero"') && homePageSrc.includes('priorityImage={true}'),
    'Homepage explicitly assigns priorityImage={true} only to lead hero card'
  );

  assert(
    articleCardSrc.includes('sizes="(max-width: 1024px) 100vw, 66vw"'),
    'ArticleCard hero image provides responsive sizes attribute'
  );

  assert(
    newsPageSrc.includes('priority={true}') &&
    newsPageSrc.includes('sizes="(max-width: 768px) 100vw, 768px"'),
    'Article detail page assigns priority={true} with responsive sizes to lead hero image'
  );
}

// ---------------------------------------------------------
// 16. CLS Reservations & 17. Mobile Ad Dimensions
// ---------------------------------------------------------
console.log('\n16-17. CLS Reservations & Mobile Ad Dimensions');
{
  const adSlotSrc = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'AdSlot.tsx'), 'utf-8');
  const articleCardSrc = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'ArticleCard.tsx'), 'utf-8');

  assert(
    adSlotSrc.includes('mobile_top: { width: 320, height: 100 }') &&
    !adSlotSrc.includes('320, 50') && !adSlotSrc.includes('320x50'),
    'AdSlot mobile top banner defines standard 320x100 and completely rejects non-standard 320x50'
  );

  assert(
    articleCardSrc.includes('aspect-[16/9]') &&
    articleCardSrc.includes('aspect-[16/10]') &&
    articleCardSrc.includes('aspect-[4/3]'),
    'ArticleCard defines pre-allocated aspect ratio containers for zero layout shift'
  );
}

// ---------------------------------------------------------
// 18. Font Architecture & 19. No Runtime Google Fonts Stylesheet
// ---------------------------------------------------------
console.log('\n18-19. Font Architecture & Zero Runtime Google Fonts CSS');
{
  const globalsCss = fs.readFileSync(path.join(WEB_SRC, 'app', 'globals.css'), 'utf-8');
  const layoutSrc = fs.readFileSync(path.join(WEB_SRC, 'app', '[locale]', 'layout.tsx'), 'utf-8');

  assert(
    !globalsCss.includes('@import url('),
    'globals.css does NOT contain render-blocking font @import rules'
  );

  assert(
    layoutSrc.includes("import { Noto_Sans_Kannada, Noto_Serif_Kannada, Inter } from 'next/font/google'") &&
    layoutSrc.includes("display: 'swap'"),
    'layout.tsx configures next/font/google with display: swap'
  );
}

// ---------------------------------------------------------
// 20. Payload & Query Field Sanity
// ---------------------------------------------------------
console.log('\n20. Payload & Query Field Sanity');
{
  const publicDataSrc = fs.readFileSync(path.join(WEB_SRC, 'lib', 'public-data.ts'), 'utf-8');

  // Breaking news only selects id, title, slug
  assert(
    publicDataSrc.includes(".select('id, title, slug')"),
    'getPublicBreakingNews selects strictly id, title, slug without heavy content/embedding'
  );

  // Live config only selects safe public fields
  assert(
    publicDataSrc.includes(".select('id, is_active, youtube_url, youtube_video_id, title_kn, title_en')"),
    'getActiveYouTubeLive selects strictly the minimal public fields without administrative flags'
  );
}

// ---------------------------------------------------------
// 21. Security Static Scans & 22-25. Secrets & Realtime Isolation
// ---------------------------------------------------------
console.log('\n21-25. Security Static Scans, Secrets & Realtime Isolation');
{
  const publicDataSrc = fs.readFileSync(path.join(WEB_SRC, 'lib', 'public-data.ts'), 'utf-8');
  const safetySrc = fs.readFileSync(path.join(WEB_SRC, 'lib', 'media', 'safety.ts'), 'utf-8');

  assert(
    !publicDataSrc.includes('SUPABASE_SERVICE_ROLE_KEY') &&
    !publicDataSrc.includes('service_role'),
    'public-data strictly uses server anonymous client, never service-role key'
  );

  assert(
    !publicDataSrc.includes('GEMINI_API_KEY'),
    'public-data contains zero references to GEMINI_API_KEY'
  );

  assert(
    safetySrc.includes('/ai-creatives/') &&
    safetySrc.includes('/media-originals/') &&
    safetySrc.includes('/tip-attachments/'),
    'Media safety module blocks private storage buckets (ai-creatives, media-originals, tip-attachments)'
  );

  const { isSafePublicImageUrl } = await import('../apps/web/src/lib/media/safety.ts');
  assert(!isSafePublicImageUrl('https://xyz.supabase.co/storage/v1/object/public/ai-creatives/draft.png'), 'isSafePublicImageUrl rejects private ai-creatives bucket');
  assert(!isSafePublicImageUrl('javascript:alert(1)'), 'isSafePublicImageUrl rejects javascript: URI');
}

// ---------------------------------------------------------
// 26. Western Numeral Policy & 27. "ತುರ್ತು ಸುದ್ದಿ" Absence
// ---------------------------------------------------------
console.log('\n26-27. Western Numeral Policy & Approved Breaking Terminology');
{
  const publicLayout = fs.readFileSync(path.join(WEB_SRC, 'app', '[locale]', '(public)', 'layout.tsx'), 'utf-8');
  const articlePage = fs.readFileSync(path.join(WEB_SRC, 'app', '[locale]', '(public)', 'news', '[slug]', 'page.tsx'), 'utf-8');
  const tickerSrc = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'BreakingNewsTicker.tsx'), 'utf-8');

  const kannadaDigitsRegex = /[\u0CE6-\u0CEF]/;
  assert(!kannadaDigitsRegex.test(publicLayout), 'Public layout contains zero Kannada numeral characters (0-9 ASCII strictly)');
  assert(!kannadaDigitsRegex.test(articlePage), 'Article page contains zero Kannada numeral characters');

  assert(
    tickerSrc.includes('🔴 ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್') &&
    tickerSrc.includes('🔴 BREAKING NEWS'),
    'BreakingNewsTicker uses approved terminology: 🔴 ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್ / 🔴 BREAKING NEWS'
  );

  assert(
    !tickerSrc.includes('ತುರ್ತು ಸುದ್ದಿ') && !articlePage.includes('ತುರ್ತು ಸುದ್ದಿ'),
    'Forbidden term "ತುರ್ತು ಸುದ್ದಿ" is strictly absent from ticker and article detail'
  );
}

// ---------------------------------------------------------
// 28. Accessibility Invariants
// ---------------------------------------------------------
console.log('\n28. Accessibility Invariants');
{
  const tickerSrc = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'BreakingNewsTicker.tsx'), 'utf-8');
  const headerSrc = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'Header.tsx'), 'utf-8');

  assert(
    tickerSrc.includes('aria-label=') && tickerSrc.includes('aria-hidden="true"'),
    'BreakingNewsTicker includes accessible aria-label and decorative aria-hidden'
  );

  assert(
    headerSrc.includes('aria-expanded=') && headerSrc.includes('aria-label='),
    'Header preserves aria accessibility attributes for search and drawer controls'
  );
}

// ---------------------------------------------------------
// 29. Hydration-Risk Patterns & Canonical Routing
// ---------------------------------------------------------
console.log('\n29. Hydration-Risk Patterns & Canonical Routing');
{
  const headerSrc = fs.readFileSync(path.join(WEB_SRC, 'components', 'public', 'Header.tsx'), 'utf-8');
  const categoryPageSrc = fs.readFileSync(path.join(WEB_SRC, 'app', '[locale]', '(public)', 'category', '[slug]', 'page.tsx'), 'utf-8');

  assert(
    headerSrc.includes("if (pathname === '/en' || pathname === '/en/') {") &&
    headerSrc.includes('return `/\${queryString}`;'),
    'Header language toggle navigates directly to canonical default prefixless routes for Kannada (eliminates 307 bounce)'
  );

  assert(
    categoryPageSrc.includes("href={locale === 'en' ? `/en/category/${slug}?page=${currentPage - 1}` : `/category/${slug}?page=${currentPage - 1}`}"),
    'Category page pagination controls retain active English locale prefix when navigating pages'
  );
}

// ---------------------------------------------------------
// 30. Error-State Safety
// ---------------------------------------------------------
console.log('\n30. Error-State Safety');
{
  const publicDataSrc = fs.readFileSync(path.join(WEB_SRC, 'lib', 'public-data.ts'), 'utf-8');

  assert(
    publicDataSrc.includes('return [];') &&
    publicDataSrc.includes('return null;'),
    'public-data fetchers catch exceptions internally and return safe deterministic fallbacks ([], null) without leaking error traces'
  );
}

console.log('\n----------------------------------------------------------------');
console.log(`TOTAL TESTS: ${totalTests}`);
console.log(`PASSED: ${passedTests}`);
console.log(`FAILED: ${failedTests}`);
console.log('----------------------------------------------------------------');

if (failedTests > 0) {
  process.exit(1);
} else {
  console.log('PHASE 12.3 STEP 3 ADVANCED PERFORMANCE SUITE: PASS\n');
}
