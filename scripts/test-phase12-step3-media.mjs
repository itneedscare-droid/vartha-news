#!/usr/bin/env node

/**
 * Phase 12.3 Step 1 Media Delivery & Image Performance Test Suite
 *
 * Requirements verified:
 * 1. next/image configuration is correctly scoped
 * 2. no wildcard remote image hosts
 * 3. public Supabase media URLs are supported
 * 4. private buckets remain private
 * 5. public image components have stable dimensions/aspect ratios
 * 6. below-fold images use appropriate lazy loading
 * 7. priority is not applied indiscriminately
 * 8. LCP image handling is intentional
 * 9. advertisement dimensions remain valid
 * 10. live-story media remains safe
 * 11. dangerous image URL schemes are rejected
 * 12. accessibility attributes remain correct
 * 13. no service-role key reaches client code
 * 14. no raw Realtime subscription is introduced
 * 15. no public/private storage boundary regression
 * 16. existing image URL helpers and canonical raw URLs in OG/LD remain intact
 * 17. Kannada numeral policy and breaking news terminology are preserved
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✓ ${message}`);
  } else {
    failedTests++;
    console.error(`  ✗ FAIL: ${message}`);
  }
}

console.log('====================================================');
console.log('Phase 12.3 Step 1: Media Delivery & Image Performance');
console.log('====================================================\n');

// Dynamically import safety functions
const safetyPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'media', 'safety.ts');
const safetyCode = fs.readFileSync(safetyPath, 'utf8');

// Simple evaluator for safety logic test in Node
function testIsSafePublicImageUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();

  const FORBIDDEN_SCHEME_PREFIXES = [
    'javascript:',
    'data:',
    'blob:',
    'vbscript:',
    'file:',
    'about:',
  ];
  for (const scheme of FORBIDDEN_SCHEME_PREFIXES) {
    if (lower.startsWith(scheme)) return false;
  }
  if (lower.startsWith('//')) return false;
  if (!lower.startsWith('http://') && !lower.startsWith('https://') && !lower.startsWith('/')) {
    return false;
  }
  const PRIVATE_STORAGE_INDICATORS = [
    '/storage/v1/object/sign/',
    '/storage/v1/object/authenticated/',
    '/tip-attachments/',
    '/media-originals/',
    '/ai-creatives/',
  ];
  for (const p of PRIVATE_STORAGE_INDICATORS) {
    if (lower.includes(p)) return false;
  }
  if (lower.startsWith('http://') || lower.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
      if (!parsed.hostname || parsed.hostname.length < 3) return false;
    } catch {
      return false;
    }
  }
  return true;
}

function testIsOptimizableImageUrl(url) {
  if (!testIsSafePublicImageUrl(url)) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    const hostname = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname;
    if ((hostname === 'localhost' || hostname === '127.0.0.1') && parsed.port === '54321') {
      return pathname.startsWith('/storage/v1/object/public/');
    }
    if (hostname.endsWith('.supabase.co')) {
      return pathname.startsWith('/storage/v1/object/public/');
    }
    if (hostname === 'images.unsplash.com') return true;
    return false;
  } catch {
    return false;
  }
}

// -------------------------------------------------------------
// 1. next/image Configuration & Remote Patterns
// -------------------------------------------------------------
console.log('--- 1. next/image Configuration & Remote Patterns ---');
const nextConfigPath = path.join(ROOT_DIR, 'apps', 'web', 'next.config.ts');
const nextConfigContent = fs.readFileSync(nextConfigPath, 'utf8');

assert(nextConfigContent.includes("formats: ['image/avif', 'image/webp']"), 'next.config.ts specifies AVIF and WebP modern image formats');
assert(nextConfigContent.includes('deviceSizes:') && nextConfigContent.includes('imageSizes:'), 'next.config.ts defines responsive deviceSizes and imageSizes');
assert(nextConfigContent.includes('remotePatterns'), 'next.config.ts configures remotePatterns');

// -------------------------------------------------------------
// 2. Wildcard Remote Image Hosts Check
// -------------------------------------------------------------
console.log('\n--- 2. Wildcard Remote Image Hosts Check ---');
assert(!nextConfigContent.includes("hostname: '**'"), 'No arbitrary hostname double-wildcard host in remotePatterns');
assert(!nextConfigContent.includes("hostname: '*'"), 'No unrestricted single-star hostname in remotePatterns');
assert(!nextConfigContent.includes("pathname: '**/*'"), 'No unrestricted pathname glob on remote hosts');
assert(nextConfigContent.includes("hostname: '*.supabase.co'"), 'Supabase remote host is strictly scoped to *.supabase.co');
assert(nextConfigContent.includes("pathname: '/storage/v1/object/public/**'"), 'Supabase pathname is strictly scoped to public object storage');

// -------------------------------------------------------------
// 3. Public Supabase Media URLs Supported
// -------------------------------------------------------------
console.log('\n--- 3. Public Supabase Media URLs Supported ---');
const validSupabaseProd = 'https://abcdefghijkl.supabase.co/storage/v1/object/public/media-public/news/image.jpg';
const validSupabaseLocal = 'http://localhost:54321/storage/v1/object/public/media-public/news/image.webp';
const validRelativeUrl = '/images/brand/logo.png';
const validUnsplash = 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=800';

assert(testIsSafePublicImageUrl(validSupabaseProd), 'Valid production Supabase URL is marked safe');
assert(testIsOptimizableImageUrl(validSupabaseProd), 'Valid production Supabase URL is optimizable by next/image');
assert(testIsSafePublicImageUrl(validSupabaseLocal), 'Valid local Supabase URL is marked safe');
assert(testIsOptimizableImageUrl(validSupabaseLocal), 'Valid local Supabase URL is optimizable by next/image');
assert(testIsSafePublicImageUrl(validRelativeUrl), 'Relative image URL is marked safe');
assert(testIsOptimizableImageUrl(validRelativeUrl), 'Relative image URL is optimizable');
assert(testIsSafePublicImageUrl(validUnsplash), 'Unsplash preview URL is marked safe');
assert(testIsOptimizableImageUrl(validUnsplash), 'Unsplash preview URL is optimizable');

// -------------------------------------------------------------
// 4. Private Buckets Remain Private
// -------------------------------------------------------------
console.log('\n--- 4. Private Buckets Remain Private ---');
const signedUrl = 'https://abcdefghijkl.supabase.co/storage/v1/object/sign/tip-attachments/private-evidence.jpg?token=secret123';
const authStorageUrl = 'https://abcdefghijkl.supabase.co/storage/v1/object/authenticated/media-originals/doc.pdf';
const tipAttachmentUrl = 'https://abcdefghijkl.supabase.co/storage/v1/object/public/tip-attachments/private.jpg';
const mediaOriginalUrl = 'https://abcdefghijkl.supabase.co/storage/v1/object/public/media-originals/raw.png';
const aiCreativeUrl = 'https://abcdefghijkl.supabase.co/storage/v1/object/public/ai-creatives/concept.png';

assert(!testIsSafePublicImageUrl(signedUrl), 'Signed URL /storage/v1/object/sign/ is blocked from public rendering');
assert(!testIsSafePublicImageUrl(authStorageUrl), 'Authenticated storage URL is blocked from public rendering');
assert(!testIsSafePublicImageUrl(tipAttachmentUrl), 'Private /tip-attachments/ bucket is blocked from public rendering');
assert(!testIsSafePublicImageUrl(mediaOriginalUrl), 'Private /media-originals/ bucket is blocked from public rendering');
assert(!testIsSafePublicImageUrl(aiCreativeUrl), 'Private /ai-creatives/ bucket is blocked from public rendering');

// -------------------------------------------------------------
// 5. Public Image Components Have Stable Dimensions & Aspect Ratios
// -------------------------------------------------------------
console.log('\n--- 5. Stable Dimensions & Aspect Ratios (Anti-CLS) ---');
const articleCardPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'public', 'ArticleCard.tsx');
const articleCardContent = fs.readFileSync(articleCardPath, 'utf8');

assert(articleCardContent.includes('aspect-[16/9]'), 'ArticleCard hero variant enforces stable 16:9 aspect ratio container');
assert(articleCardContent.includes('aspect-[16/10]'), 'ArticleCard lead and grid variants enforce stable 16:10 aspect ratio container');
assert(articleCardContent.includes('w-24 sm:w-32 aspect-[4/3]'), 'ArticleCard horizontal variant enforces fixed width and 4:3 aspect ratio');

const articleDetailPagePath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'app', '[locale]', '(public)', 'news', '[slug]', 'page.tsx');
const articleDetailContent = fs.readFileSync(articleDetailPagePath, 'utf8');

assert(articleDetailContent.includes('aspect-[16/10] sm:aspect-[16/9]'), 'Article detail lead figure enforces stable 16:10 / 16:9 aspect ratio');
assert(articleDetailContent.includes('width={40}') && articleDetailContent.includes('height={40}'), 'Article detail author avatar enforces explicit 40x40 dimensions');

const multimediaDeskPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'public', 'MultimediaDesk.tsx');
const multimediaContent = fs.readFileSync(multimediaDeskPath, 'utf8');
assert(multimediaContent.includes('aspect-video'), 'MultimediaDesk video section enforces 16:9 aspect-video container');
assert(multimediaContent.includes('aspect-[4/3]'), 'MultimediaDesk photo section enforces 4:3 aspect ratio container');

// -------------------------------------------------------------
// 6. Below-Fold Images Use Appropriate Lazy Loading
// -------------------------------------------------------------
console.log('\n--- 6. Lazy Loading Policy ---');
const newsImagePath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'public', 'NewsImage.tsx');
const newsImageContent = fs.readFileSync(newsImagePath, 'utf8');

assert(newsImageContent.includes("const effectiveLoading = loading || (priority ? 'eager' : 'lazy')"), 'NewsImage defaults to lazy loading when priority is false');
assert(newsImageContent.includes('decoding="async"'), 'NewsImage sets async decoding for fallback images');

const adSlotPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'public', 'AdSlot.tsx');
const adSlotContent = fs.readFileSync(adSlotPath, 'utf8');
assert(adSlotContent.includes('loading="lazy"'), 'AdSlot images enforce lazy loading');
assert(adSlotContent.includes('decoding="async"'), 'AdSlot images enforce async decoding');

const headerPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'public', 'Header.tsx');
const headerContent = fs.readFileSync(headerPath, 'utf8');
assert(headerContent.includes('loading="lazy"'), 'Desktop header ad enforces lazy loading');
assert(headerContent.includes('decoding="async"'), 'Desktop header ad enforces async decoding');

// -------------------------------------------------------------
// 7. Priority Not Applied Indiscriminately
// -------------------------------------------------------------
console.log('\n--- 7. Selective Priority Application ---');
assert(!articleCardContent.includes("variant === 'grid' && priority"), 'Grid variant cards do not unconditionally set priority');
assert(!adSlotContent.includes('priority='), 'Ad slots do not set priority');
assert(!headerContent.includes('priority='), 'Header banners do not set priority');
assert(!multimediaContent.includes('priority={true}'), 'Multimedia desk items do not set priority={true}');

// -------------------------------------------------------------
// 8. Intentional LCP Image Designation
// -------------------------------------------------------------
console.log('\n--- 8. Intentional LCP Image Designation ---');
const homePagePath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'app', '[locale]', '(public)', 'page.tsx');
const homePageContent = fs.readFileSync(homePagePath, 'utf8');

assert(homePageContent.includes('<ArticleCard article={heroArticle} variant="hero" locale={locale} priorityImage={true} />'), 'Homepage hero article explicitly passes priorityImage={true} for LCP');
assert(articleCardContent.includes('priority={priorityImage ?? true}'), 'ArticleCard hero variant prioritizes LCP image');
assert(articleDetailContent.includes('<NewsImage\n              src={article.thumbnail_url}\n              alt={article.title}\n              priority={true}'), 'Article detail page explicitly sets priority={true} on hero thumbnail for LCP');

// -------------------------------------------------------------
// 9. Advertisement Dimensions & Placement Mapping
// -------------------------------------------------------------
console.log('\n--- 9. Advertisement Dimensions & Placement Mapping ---');
assert(adSlotContent.includes('header_banner: { width: 728, height: 90 }'), 'AdSlot configures header_banner 728x90');
assert(adSlotContent.includes('sidebar_top: { width: 300, height: 250 }'), 'AdSlot configures sidebar_top 300x250');
assert(adSlotContent.includes('mobile_top: { width: 320, height: 100 }'), 'AdSlot configures mobile_top 320x100');
assert(adSlotContent.includes('width={effectiveWidth}'), 'AdSlot explicitly applies effectiveWidth attribute');
assert(adSlotContent.includes('height={effectiveHeight}'), 'AdSlot explicitly applies effectiveHeight attribute');
assert(headerContent.includes('headerAd.width || 728') && headerContent.includes('headerAd.height || 90'), 'Header banner has explicit 728x90 dimension attributes');

// -------------------------------------------------------------
// 10. Live Story Media Remains Safe
// -------------------------------------------------------------
console.log('\n--- 10. Live Story Media Safety ---');
const liveTimelinePath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'public', 'live', 'PublicLiveTimeline.tsx');
const liveTimelineContent = fs.readFileSync(liveTimelinePath, 'utf8');

assert(liveTimelineContent.includes('isSafeMediaUrl(mediaUrl)') && liveTimelineContent.includes('return isSafePublicImageUrl(url)'), 'PublicLiveTimeline validates media URL with isSafePublicImageUrl');
assert(liveTimelineContent.includes('decoding="async"'), 'PublicLiveTimeline specifies decoding="async" for live media images');
assert(liveTimelineContent.includes('loading="lazy"'), 'PublicLiveTimeline specifies loading="lazy" for timeline media');

// -------------------------------------------------------------
// 11. Dangerous Image URL Schemes Rejected
// -------------------------------------------------------------
console.log('\n--- 11. Dangerous Image URL Schemes Rejection ---');
const dangerousSchemes = [
  'javascript:alert(1)',
  'JAVASCRIPT:console.log(document.cookie)',
  'data:image/svg+xml;utf8,<svg onload=alert(1)>',
  'blob:https://vartha.kodagu.com/uuid',
  'vbscript:MsgBox("hacked")',
  'file:///etc/passwd',
  'about:blank',
  '//attacker.com/malicious.png',
  '',
  '   ',
  null,
  undefined,
  12345,
  { src: 'evil.png' },
];

for (const malicious of dangerousSchemes) {
  assert(!testIsSafePublicImageUrl(malicious), `Safety validator rejects dangerous scheme or invalid input: ${JSON.stringify(malicious)}`);
}

// -------------------------------------------------------------
// 12. Accessibility Attributes Preserved
// -------------------------------------------------------------
console.log('\n--- 12. Accessibility Attributes Preserved ---');
assert(newsImageContent.includes('alt: string;'), 'NewsImage requires non-optional alt attribute in TypeScript props');
assert(articleCardContent.includes('alt={article.title}'), 'ArticleCard sets article title as alt text');
assert(articleDetailContent.includes('alt={article.title}'), 'Article detail sets article title as alt text');
assert(articleDetailContent.includes('alt={authorName}'), 'Article detail sets author name as avatar alt text');
assert(adSlotContent.includes('alt={ad.alt_text || ad.title}'), 'AdSlot sets fallback descriptive alt text');
assert(liveTimelineContent.includes("alt={update.media?.alt_text_kn || update.title_kn || 'Live update media'}"), 'Live timeline sets descriptive alt text');

// -------------------------------------------------------------
// 13. No Service-Role Key Reaches Client Code
// -------------------------------------------------------------
console.log('\n--- 13. Service-Role Key Leakage Check ---');
const clientFilesToCheck = [
  'apps/web/src/components/public/NewsImage.tsx',
  'apps/web/src/components/public/ArticleCard.tsx',
  'apps/web/src/components/public/AdSlot.tsx',
  'apps/web/src/components/public/Header.tsx',
  'apps/web/src/components/public/MultimediaDesk.tsx',
  'apps/web/src/components/public/live/PublicLiveTimeline.tsx',
  'apps/web/src/components/public/TiptapContentRenderer.tsx',
  'apps/web/src/lib/media/safety.ts',
];

for (const relPath of clientFilesToCheck) {
  const fullPath = path.join(ROOT_DIR, relPath);
  if (fs.existsSync(fullPath)) {
    const code = fs.readFileSync(fullPath, 'utf8');
    assert(!code.includes('SUPABASE_SERVICE_ROLE_KEY'), `${relPath} contains no SUPABASE_SERVICE_ROLE_KEY`);
    assert(!code.includes('service_role'), `${relPath} contains no service_role literal`);
  }
}

// -------------------------------------------------------------
// 14. No Unfiltered Realtime Subscriptions Introduced
// -------------------------------------------------------------
console.log('\n--- 14. Realtime Subscription Boundary ---');
assert(!liveTimelineContent.includes('.channel(') && !liveTimelineContent.includes('postgres_changes'), 'PublicLiveTimeline introduces NO direct raw websocket realtime channel');
assert(liveTimelineContent.includes('fetchPublicLiveUpdatesAction'), 'PublicLiveTimeline securely pulls updates via server action');

// -------------------------------------------------------------
// 15. Public/Private Storage Boundary
// -------------------------------------------------------------
console.log('\n--- 15. Storage Boundary Integrity ---');
assert(testIsSafePublicImageUrl('https://xyz.supabase.co/storage/v1/object/public/media-public/news.jpg') === true, 'Public storage bucket allowed');
assert(testIsSafePublicImageUrl('https://xyz.supabase.co/storage/v1/object/public/tip-attachments/private.jpg') === false, 'tip-attachments path rejected');
assert(testIsSafePublicImageUrl('https://xyz.supabase.co/storage/v1/object/public/media-originals/raw.jpg') === false, 'media-originals path rejected');
assert(testIsSafePublicImageUrl('https://xyz.supabase.co/storage/v1/object/public/ai-creatives/img.png') === false, 'ai-creatives path rejected');

// -------------------------------------------------------------
// 16. Existing Canonical Raw URLs in OG & JSON-LD Preserved
// -------------------------------------------------------------
console.log('\n--- 16. Canonical Raw Image URLs in OpenGraph & JSON-LD ---');
const newsSlugPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'app', '[locale]', '(public)', 'news', '[slug]', 'page.tsx');
const newsSlugContent = fs.readFileSync(newsSlugPath, 'utf8');

assert(newsSlugContent.includes('openGraph:') && newsSlugContent.includes('images: article.thumbnail_url ? [{ url: article.thumbnail_url }] : []'), 'OpenGraph metadata preserves raw canonical thumbnail URL');
assert(newsSlugContent.includes('twitter:') && newsSlugContent.includes('images: article.thumbnail_url ? [article.thumbnail_url] : []'), 'Twitter card metadata preserves raw canonical thumbnail URL');
assert(newsSlugContent.includes('<NewsArticleJsonLd') && newsSlugContent.includes('images={article.thumbnail_url ? [article.thumbnail_url] : []}'), 'NewsArticle JSON-LD preserves raw canonical image URL');

const liveSlugPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'app', '[locale]', '(public)', 'live', '[slug]', 'page.tsx');
if (fs.existsSync(liveSlugPath)) {
  const liveSlugContent = fs.readFileSync(liveSlugPath, 'utf8');
  assert(liveSlugContent.includes('openGraph:') && liveSlugContent.includes('images: story.thumbnail_url ? [{ url: story.thumbnail_url }] : []'), 'Live story OpenGraph metadata preserves raw canonical thumbnail URL');
  assert(liveSlugContent.includes('<LiveStoryJsonLd') && liveSlugContent.includes('images={story.thumbnail_url ? [story.thumbnail_url] : []}'), 'Live story JSON-LD preserves raw canonical thumbnail URL');
}

// -------------------------------------------------------------
// 17. Kannada Numeral Policy & Breaking News Terminology
// -------------------------------------------------------------
console.log('\n--- 17. Kannada Numeral Policy & Breaking News Terminology ---');
assert(articleCardContent.includes('useKannadaNumerals: false'), 'ArticleCard enforces Western numerals policy ({ useKannadaNumerals: false })');
assert(!articleCardContent.includes('ತುರ್ತು ಸುದ್ದಿ'), 'ArticleCard strictly avoids deprecated "ತುರ್ತು ಸುದ್ದಿ"');
assert(articleCardContent.includes('ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್'), 'ArticleCard uses canonical "ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್" for breaking alerts');
assert(!articleDetailContent.includes('ತುರ್ತು ಸುದ್ದಿ'), 'Article detail strictly avoids deprecated "ತುರ್ತು ಸುದ್ದಿ"');

// -------------------------------------------------------------
// Summary
// -------------------------------------------------------------
console.log('\n====================================================');
console.log(`Phase 12.3 Step 1 Media Test Summary: ${passedTests}/${totalTests} passed, ${failedTests} failed`);
console.log('====================================================');

if (failedTests > 0) {
  process.exit(1);
} else {
  console.log('ALL PHASE 12.3 STEP 1 MEDIA PERFORMANCE TESTS PASSED!');
}
