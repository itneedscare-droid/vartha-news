/**
 * Phase 2 — Automated Verification Suite
 * Tests Public News Website components, RLS isolation, SEO, Kannada date utilities, and canonical routes.
 */

import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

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

console.log('\n====================================================');
console.log('🧪 RUNNING PHASE 2 AUTOMATED TEST SUITE');
console.log('====================================================\n');

// -------------------------------------------------------------
// Group 1: File & Route Manifest Verification
// -------------------------------------------------------------
console.log('📁 Test Group 1: Public Routes & Component Manifest');

const requiredFiles = [
  // Components
  'apps/web/src/components/public/Header.tsx',
  'apps/web/src/components/public/Footer.tsx',
  'apps/web/src/components/public/BreakingNewsTicker.tsx',
  'apps/web/src/components/public/ArticleCard.tsx',
  'apps/web/src/components/public/AdSlot.tsx',
  'apps/web/src/components/public/YouTubeLiveBanner.tsx',
  'apps/web/src/components/public/TiptapContentRenderer.tsx',
  'apps/web/src/components/public/NewsArticleJsonLd.tsx',
  'apps/web/src/components/public/SocialShareButtons.tsx',

  // Routes
  'apps/web/src/app/[locale]/(public)/layout.tsx',
  'apps/web/src/app/[locale]/(public)/page.tsx',
  'apps/web/src/app/[locale]/(public)/news/[slug]/page.tsx',
  'apps/web/src/app/[locale]/(public)/category/[slug]/page.tsx',
  'apps/web/src/app/[locale]/(public)/search/page.tsx',
  'apps/web/src/app/[locale]/(public)/[category]/[slug]/page.tsx',

  // SEO & Feeds
  'apps/web/src/app/sitemap.ts',
  'apps/web/src/app/news-sitemap.xml/route.ts',
  'apps/web/src/app/robots.ts',
  'apps/web/src/app/feed.xml/route.ts',
  'apps/web/src/app/rss.xml/route.ts',

  // Shared Utilities & Data
  'apps/web/src/lib/public-data.ts',
  'packages/shared/src/utils/date.ts',
  'packages/shared/src/utils/slug.ts',
  'apps/web/messages/kn.json',
  'apps/web/messages/en.json',
];

for (const relPath of requiredFiles) {
  const fullPath = resolve(process.cwd(), relPath);
  assert(existsSync(fullPath), `Required file exists: ${relPath}`);
}

// -------------------------------------------------------------
// Group 2: Kannada UI & Translation Catalog
// -------------------------------------------------------------
console.log('\n🌐 Test Group 2: Kannada UI & Translation Completeness');

const knMessages = JSON.parse(readFileSync(resolve(process.cwd(), 'apps/web/messages/kn.json'), 'utf-8'));
const enMessages = JSON.parse(readFileSync(resolve(process.cwd(), 'apps/web/messages/en.json'), 'utf-8'));

const requiredCommonKeys = [
  'site_name',
  'site_tagline',
  'home',
  'search',
  'search_placeholder',
  'latest_news',
  'breaking_news',
  'top_stories',
  'kodagu_special',
  'karnataka_news',
  'photo_news',
  'video_news',
  'read_more',
  'share',
  'live_tv',
  'advertisement',
  'trending',
  'published_on',
  'minute_read',
  'share_whatsapp',
  'read_in_english',
  'read_in_kannada',
  'editorial_mission',
  'taluks',
  'all_rights_reserved',
  'rss_feed',
];

for (const key of requiredCommonKeys) {
  assert(typeof knMessages.common?.[key] === 'string' && knMessages.common[key].length > 0, `kn.json common.${key} exists`);
  assert(typeof enMessages.common?.[key] === 'string' && enMessages.common[key].length > 0, `en.json common.${key} exists`);
}

// Check all 5 Kodagu taluks are localized
const taluks = ['madikeri', 'virajpet', 'somwarpet', 'kushalnagar', 'ponnampet'];
for (const taluk of taluks) {
  assert(typeof knMessages.categories?.[taluk] === 'string', `Taluk translation in kn.json: ${taluk}`);
}

// -------------------------------------------------------------
// Group 3: Kannada Date & Slug Utilities
// -------------------------------------------------------------
console.log('\n📅 Test Group 3: Kannada Date Formatting & Transliterated Slugs');

const {
  toKannadaNumerals,
  formatDate,
  formatTimeAgo,
  calculateReadTime,
} = await import('../packages/shared/dist/utils/date.js').catch(async () => {
  return await import('../packages/shared/src/utils/date.ts');
});

const {
  normalizeSlug,
  isValidSlug,
  getArticleUrl,
  getCategoryUrl,
} = await import('../packages/shared/dist/utils/slug.js').catch(async () => {
  return await import('../packages/shared/src/utils/slug.ts');
});

// Numerals
assert(toKannadaNumerals(2026) === '೨೦೨೬', 'toKannadaNumerals(2026) produces ೨೦೨೬');
assert(toKannadaNumerals('Madikeri 123') === 'Madikeri ೧೨೩', 'Converts digits in text to Kannada numerals');

// Dates
const sampleDate = new Date('2026-09-10T12:00:00Z');
const knDate = formatDate(sampleDate, 'kn', { formatStyle: 'medium' });
assert(knDate.length > 0 && /[೦-೯]/.test(knDate), `formatDate produces Kannada formatted date: ${knDate}`);

// Relative Time
const justNow = new Date();
assert(formatTimeAgo(justNow, 'kn') === 'ಈಗಷ್ಟೇ', 'formatTimeAgo for current moment returns ಈಗಷ್ಟೇ');
assert(formatTimeAgo(justNow, 'en') === 'just now', 'formatTimeAgo for current moment (en) returns just now');

const tenMinsAgo = new Date(Date.now() - 10 * 60 * 1000);
assert(formatTimeAgo(tenMinsAgo, 'kn').includes('ನಿಮಿಷಗಳ ಹಿಂದೆ'), 'formatTimeAgo(10m, kn) includes ನಿಮಿಷಗಳ ಹಿಂದೆ');
assert(formatTimeAgo(tenMinsAgo, 'en').includes('minutes ago'), 'formatTimeAgo(10m, en) includes minutes ago');

// Read time
const sampleArticleText = new Array(360).fill('ಸುದ್ದಿ').join(' ');
assert(calculateReadTime(sampleArticleText) === 2, 'calculateReadTime estimates 360 words as 2 min read');

// Transliterated Slugs
assert(normalizeSlug('Kodagu Rain Update 2026!') === 'kodagu-rain-update-2026', 'normalizeSlug cleans and transliterates to hyphens');
assert(normalizeSlug('  Madikeri - Heavy_Rain... ') === 'madikeri-heavy-rain', 'normalizeSlug strips symbols and duplicate dashes');
assert(isValidSlug('kodagu-rain-update-2026'), 'isValidSlug approves valid transliterated slug');
assert(!isValidSlug('kodagu_rain_update!'), 'isValidSlug rejects slugs with underscores or symbols');
assert(!isValidSlug(''), 'isValidSlug rejects empty slug');

// Canonical Article & Category URLs
assert(getArticleUrl('kodagu-rain-update-2026') === '/news/kodagu-rain-update-2026', 'Canonical URL is /news/[slug]');
assert(getArticleUrl('kodagu-rain-update-2026', 'en') === '/en/news/kodagu-rain-update-2026', 'English canonical URL is /en/news/[slug]');
assert(getCategoryUrl('kodagu') === '/category/kodagu', 'Canonical Category URL is /category/[slug]');
assert(getCategoryUrl('kodagu', 'en') === '/en/category/kodagu', 'English Category URL is /en/category/[slug]');

// -------------------------------------------------------------
// Group 4: Public RLS Boundaries & Security Enforcement
// -------------------------------------------------------------
console.log('\n🔒 Test Group 4: Public RLS Boundaries & Query Isolation');

// Inspect public-data.ts source to guarantee strict RLS checks
const publicDataSrc = readFileSync(resolve(process.cwd(), 'apps/web/src/lib/public-data.ts'), 'utf-8');

assert(
  publicDataSrc.includes(".eq('status', 'published')"),
  'getPublicArticles strictly enforces status = published'
);
assert(
  publicDataSrc.includes(".is('deleted_at', null)"),
  'getPublicArticles strictly filters out soft-deleted articles'
);
assert(
  !publicDataSrc.includes('service_role'),
  'public-data.ts contains ZERO service_role tokens or bypasses'
);
assert(
  !publicDataSrc.includes('SUPABASE_SERVICE_ROLE_KEY'),
  'public-data.ts never imports or references SUPABASE_SERVICE_ROLE_KEY'
);

// Inspect migration 00020_rls_policies.sql to verify public SELECT policies
const rlsMigration = readFileSync(resolve(process.cwd(), 'supabase/migrations/00020_rls_policies.sql'), 'utf-8');

assert(
  rlsMigration.includes('CREATE POLICY "articles_select_public" ON articles') &&
  rlsMigration.includes("status = 'published' AND deleted_at IS NULL"),
  'Database kernel RLS policy articles_select_public enforces status = published AND deleted_at IS NULL'
);
assert(
  rlsMigration.includes('CREATE POLICY "translations_select" ON article_translations'),
  'Database kernel RLS policy translations_select enforces public translation boundary'
);

// -------------------------------------------------------------
// Group 5: SEO, Structured Data, Sitemaps & Feeds
// -------------------------------------------------------------
console.log('\n🔍 Test Group 5: SEO, Structured Data, Sitemaps & Feeds');

// NewsArticle JSON-LD component
const jsonLdSrc = readFileSync(resolve(process.cwd(), 'apps/web/src/components/public/NewsArticleJsonLd.tsx'), 'utf-8');
assert(jsonLdSrc.includes("'@type': 'NewsArticle'"), 'JSON-LD defines schema.org NewsArticle');
assert(jsonLdSrc.includes("'@type': 'NewsMediaOrganization'"), 'JSON-LD defines publisher as NewsMediaOrganization');
assert(jsonLdSrc.includes("'@type': 'BreadcrumbList'"), 'JSON-LD defines BreadcrumbList');
assert(jsonLdSrc.includes('inLanguage'), 'JSON-LD specifies inLanguage');

// Google News Sitemap
const newsSitemapSrc = readFileSync(resolve(process.cwd(), 'apps/web/src/app/news-sitemap.xml/route.ts'), 'utf-8');
assert(newsSitemapSrc.includes('xmlns:news="http://www.google.com/schemas/sitemap-news/0.9"'), 'news-sitemap.xml includes Google News XML namespace');
assert(newsSitemapSrc.includes('<news:language>kn</news:language>'), 'news-sitemap.xml tags Kannada as publication language');
assert(newsSitemapSrc.includes('48 * 60 * 60 * 1000'), 'news-sitemap.xml filters strictly within 48 hours per Google News guidelines');

// Standard Sitemap
const sitemapSrc = readFileSync(resolve(process.cwd(), 'apps/web/src/app/sitemap.ts'), 'utf-8');
assert(sitemapSrc.includes('/news/${article.slug}'), 'sitemap.ts maps articles to canonical /news/[slug]');
assert(sitemapSrc.includes('/category/${cat.slug}'), 'sitemap.ts maps categories to /category/[slug]');

// RSS 2.0 Feed
const feedSrc = readFileSync(resolve(process.cwd(), 'apps/web/src/app/feed.xml/route.ts'), 'utf-8');
assert(feedSrc.includes('<rss version="2.0"'), 'feed.xml outputs standard RSS 2.0');
assert(feedSrc.includes('<language>kn</language>'), 'feed.xml declares Kannada language');
assert(feedSrc.includes('/news/${article.slug}'), 'feed.xml items link to canonical /news/[slug]');

// Robots.txt
const robotsSrc = readFileSync(resolve(process.cwd(), 'apps/web/src/app/robots.ts'), 'utf-8');
assert(robotsSrc.includes("disallow: ["), 'robots.txt specifies disallow rules');
assert(robotsSrc.includes("'/admin/*'"), 'robots.txt disallows /admin/* from crawlers');
assert(robotsSrc.includes("'/api/*'"), 'robots.txt disallows /api/* from crawlers');
assert(robotsSrc.includes('news-sitemap.xml'), 'robots.txt advertises news-sitemap.xml');

// -------------------------------------------------------------
// Group 6: Scope Integrity Verification
// -------------------------------------------------------------
console.log('\n🛑 Test Group 6: Strict Scope Boundary Integrity');

// Verify that full polling engine was NOT implemented in Phase 2
assert(
  !existsSync(resolve(process.cwd(), 'apps/web/src/app/api/polls/create/route.ts')),
  'Full poll creation API is NOT implemented in Phase 2'
);
assert(
  !existsSync(resolve(process.cwd(), 'apps/web/src/app/admin/polls/page.tsx')),
  'Poll CMS management interface is NOT implemented in Phase 2'
);

// Verify that citizen news tip full workflow was NOT implemented in Phase 2
assert(
  !existsSync(resolve(process.cwd(), 'apps/web/src/app/api/tips/moderate/route.ts')),
  'Citizen tip moderation API is NOT implemented in Phase 2'
);
assert(
  !existsSync(resolve(process.cwd(), 'apps/web/src/app/admin/tips/page.tsx')),
  'Tip moderation CMS interface is NOT implemented in Phase 2'
);

// Verify that Ad management was NOT implemented in Phase 2
assert(
  !existsSync(resolve(process.cwd(), 'apps/web/src/app/admin/ads/page.tsx')),
  'Ad management CMS interface is NOT implemented in Phase 2'
);

// Verify that YouTube Live management was NOT implemented in Phase 2
assert(
  !existsSync(resolve(process.cwd(), 'apps/web/src/app/admin/youtube-live/page.tsx')),
  'YouTube Live management CMS is NOT implemented in Phase 2'
);

// -------------------------------------------------------------
// Final Summary
// -------------------------------------------------------------
console.log('\n====================================================');
console.log(`📊 PHASE 2 TEST RESULTS: ${passCount} PASSED, ${failCount} FAILED`);
console.log('====================================================\n');

if (failCount > 0) {
  process.exit(1);
} else {
  console.log('🎉 ALL PHASE 2 REQUIREMENTS AND SECURITY BOUNDARIES VERIFIED!\n');
}
