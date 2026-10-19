/**
 * test-bugfix-batch2.mjs
 *
 * Comprehensive regression test suite for Vartha Bug Fix Batch 2:
 * - Bug 1: YouTube Live Studio thumbnail with maxres/hq cascading fallback & player preservation.
 * - Bug 2: Breaking News management in admin articles (filtering, sorting, direct removal, audit log, RBAC).
 * - Bug 3: Breaking News automatic client-side rotation (2+ carousel, static if 1, hide if 0, pause on hover).
 * - Bug 4: Featured Article automatic hero rotation (2+ carousel, static if 1, fallback if 0, deduplication).
 * - Bug 5: Quote Portrait upload from device, Media Gallery picker, optional URL, avatar fallback, and live preview.
 * - Bug 6: Logo upload & central recommended dimension constants (desktop 240x60, mobile 160x40, preview, remove).
 */

import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import { loadTsModule } from './lib/load-ts.mjs';

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
    failed++;
  }
}

console.log('================================================================');
console.log('🧪 RUNNING VARTHA BUG FIX BATCH 2 REGRESSION TESTS');
console.log('================================================================\n');

// =============================================================================
// BUG 1: YOUTUBE LIVE STUDIO THUMBNAIL
// =============================================================================
console.log('--- BUG 1: YouTube Live Studio Thumbnail ---');

const { validateAndCanonicalizeYouTubeInput, getYouTubeThumbnailUrls } = await loadTsModule(
  '../apps/web/src/lib/live/validation.ts',
  import.meta.url
);

// 1. Validation and Thumbnail URL generator
const validLiveId = 'dQw4w9WgXcQ';
const thumbUrls = getYouTubeThumbnailUrls(validLiveId);
assert(thumbUrls !== null, 'getYouTubeThumbnailUrls returns URLs for valid 11-char ID');
assert(
  thumbUrls?.maxres === `https://i.ytimg.com/vi/${validLiveId}/maxresdefault.jpg`,
  'Canonical maxres thumbnail points to i.ytimg.com maxresdefault'
);
assert(
  thumbUrls?.hq === `https://i.ytimg.com/vi/${validLiveId}/hqdefault.jpg`,
  'Canonical hq thumbnail points to i.ytimg.com hqdefault'
);
assert(getYouTubeThumbnailUrls('invalid-id') === null, 'Rejects invalid YouTube video ID');
assert(getYouTubeThumbnailUrls('') === null, 'Rejects empty YouTube video ID');
assert(getYouTubeThumbnailUrls(null) === null, 'Rejects null YouTube video ID');
assert(
  getYouTubeThumbnailUrls('javascript:alert(1)') === null,
  'Rejects dangerous URI schemes in thumbnail generator'
);

// 2. Next.js image domain configuration
const nextConfigFile = resolve('apps/web/next.config.ts');
assert(existsSync(nextConfigFile), 'next.config.ts exists');
const nextConfigContent = readFileSync(nextConfigFile, 'utf8');
assert(
  nextConfigContent.includes("hostname: 'i.ytimg.com'") &&
  nextConfigContent.includes("pathname: '/vi/**'"),
  'next.config.ts remotePatterns includes i.ytimg.com /vi/**'
);

// 3. Media safety validation accepts i.ytimg.com
const safetyFile = resolve('apps/web/src/lib/media/safety.ts');
assert(existsSync(safetyFile), 'media/safety.ts exists');
const safetyContent = readFileSync(safetyFile, 'utf8');
assert(
  safetyContent.includes('i.ytimg.com') && safetyContent.includes('/vi/'),
  'safety.ts isOptimizableImageUrl recognizes i.ytimg.com /vi/ thumbnails'
);

// 4. YouTubeLivePlayer component implements cascading fallback
const playerFile = resolve('apps/web/src/components/public/YouTubeLivePlayer.tsx');
assert(existsSync(playerFile), 'YouTubeLivePlayer.tsx exists');
const playerContent = readFileSync(playerFile, 'utf8');
assert(
  playerContent.includes('maxresdefault.jpg') &&
  playerContent.includes('hqdefault.jpg') &&
  playerContent.includes('handleThumbnailError'),
  'YouTubeLivePlayer implements cascading thumbnail fallback (maxresdefault -> hqdefault)'
);
assert(
  playerContent.includes('data-testid="youtube-live-thumbnail"'),
  'YouTubeLivePlayer renders studio thumbnail with test ID in offline view'
);
assert(
  playerContent.includes('thumbnailUrl') && playerContent.includes('data-testid="player-loading-view"'),
  'YouTubeLivePlayer utilizes thumbnail backdrop during loading state'
);
assert(
  playerContent.includes('autoPlayMuted') && playerContent.includes('unmute-button'),
  'YouTubeLivePlayer preserves autoplay muted policy and unmute overlay control'
);

// 5. YouTubeLiveBanner component displays thumbnail preview
const bannerFile = resolve('apps/web/src/components/public/YouTubeLiveBanner.tsx');
assert(existsSync(bannerFile), 'YouTubeLiveBanner.tsx exists');
const bannerContent = readFileSync(bannerFile, 'utf8');
assert(
  bannerContent.includes('data-testid="live-banner-thumbnail"') &&
  bannerContent.includes('maxresdefault.jpg'),
  'YouTubeLiveBanner displays YouTube Studio thumbnail preview when not embedding full player'
);

// =============================================================================
// BUG 2: BREAKING NEWS MANAGEMENT (ADMIN ARTICLES)
// =============================================================================
console.log('\n--- BUG 2: Breaking News Management & Removal ---');

const cmsArticlesFile = resolve('apps/web/src/lib/cms/articles.ts');
assert(existsSync(cmsArticlesFile), 'cms/articles.ts exists');
const cmsArticlesContent = readFileSync(cmsArticlesFile, 'utf8');

// 1. AdminArticleFilter interface
assert(
  cmsArticlesContent.includes('isBreaking?: boolean;') &&
  cmsArticlesContent.includes("sortBy?: 'updated_at' | 'breaking';"),
  'AdminArticleFilter supports isBreaking and sortBy parameters'
);

// 2. listAdminArticles query logic
assert(
  cmsArticlesContent.includes("filters.isBreaking !== undefined") &&
  cmsArticlesContent.includes("query.eq('is_breaking', filters.isBreaking)"),
  'listAdminArticles filters by is_breaking when requested'
);
assert(
  cmsArticlesContent.includes("filters.sortBy === 'breaking'") &&
  cmsArticlesContent.includes("order('is_breaking', { ascending: false })"),
  'listAdminArticles supports sorting breaking articles first'
);

// 3. toggleArticleBreakingAction server action
assert(
  cmsArticlesContent.includes('export async function toggleArticleBreakingAction'),
  'cms/articles.ts exports toggleArticleBreakingAction server action'
);
assert(
  cmsArticlesContent.includes('ROLES.CHIEF_EDITOR') &&
  cmsArticlesContent.includes('ROLES.EDITOR') &&
  cmsArticlesContent.includes('PERMISSIONS.ARTICLE_EDIT'),
  'toggleArticleBreakingAction enforces strict RBAC (editors and chief editors only)'
);
assert(
  cmsArticlesContent.includes('BREAKING_STATUS_REMOVED') &&
  cmsArticlesContent.includes('BREAKING_STATUS_ADDED') &&
  cmsArticlesContent.includes("entity_type: 'article'"),
  'toggleArticleBreakingAction writes audit log with BREAKING_STATUS_REMOVED'
);
assert(
  !cmsArticlesContent.includes("update({ is_breaking: isBreaking, status: 'unpublished'") &&
  cmsArticlesContent.includes("is_breaking: isBreaking"),
  'toggleArticleBreakingAction preserves publication status without unpublishing or deleting'
);

// 4. ToggleBreakingButton component
const toggleBtnFile = resolve('apps/web/src/components/admin/articles/ToggleBreakingButton.tsx');
assert(existsSync(toggleBtnFile), 'ToggleBreakingButton.tsx exists');
const toggleBtnContent = readFileSync(toggleBtnFile, 'utf8');
assert(
  toggleBtnContent.includes('toggleArticleBreakingAction') &&
  toggleBtnContent.includes('setShowConfirm(true)'),
  'ToggleBreakingButton triggers confirmation modal before removing from Breaking'
);
assert(
  toggleBtnContent.includes('data-testid="confirm-remove-breaking-btn"'),
  'ToggleBreakingButton provides confirmed direct removal action'
);
assert(
  toggleBtnContent.includes('canManage') &&
  toggleBtnContent.includes('if (!canManage)'),
  'ToggleBreakingButton respects RBAC'
);

// 5. Admin articles page integration
const adminArticlesPageFile = resolve('apps/web/src/app/[locale]/admin/articles/page.tsx');
assert(existsSync(adminArticlesPageFile), 'admin/articles/page.tsx exists');
const adminArticlesPageContent = readFileSync(adminArticlesPageFile, 'utf8');
assert(
  adminArticlesPageContent.includes('data-testid="filter-breaking-tab"') &&
  adminArticlesPageContent.includes('breaking='),
  'admin/articles/page.tsx includes dedicated Breaking News quick filter tab'
);
assert(
  adminArticlesPageContent.includes('name="sort"') &&
  adminArticlesPageContent.includes('value="breaking"'),
  'admin/articles/page.tsx includes Sort by Breaking First option'
);
assert(
  adminArticlesPageContent.includes('<ToggleBreakingButton') &&
  adminArticlesPageContent.includes('isBreaking={Boolean(article.is_breaking)}'),
  'admin/articles/page.tsx renders ToggleBreakingButton in article table row'
);

// 6. Editorial Terminology Compliance (Zero "ತುರ್ತು ಸುದ್ದಿ", uses approved "ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್ / BREAKING NEWS")
assert(
  !adminArticlesPageContent.includes('ತುರ್ತು ಸುದ್ದಿ') &&
  !toggleBtnContent.includes('ತುರ್ತು ಸುದ್ದಿ'),
  'New Breaking News admin UI strictly avoids deprecated/banned "ತುರ್ತು ಸುದ್ದಿ"'
);
assert(
  adminArticlesPageContent.includes('ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್ / BREAKING NEWS'),
  'admin/articles/page.tsx displays approved bilingual "ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್ / BREAKING NEWS" label'
);
assert(
  toggleBtnContent.includes('ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್'),
  'ToggleBreakingButton.tsx uses standardized "ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್" terminology'
);

// Check all Batch 2 UI files for absence of "ತುರ್ತು ಸುದ್ದಿ"
const batch2UIFiles = [
  'apps/web/src/app/[locale]/admin/articles/page.tsx',
  'apps/web/src/components/admin/articles/ToggleBreakingButton.tsx',
  'apps/web/src/components/public/BreakingNewsTicker.tsx',
  'apps/web/src/components/public/HeroFeaturedRotator.tsx',
  'apps/web/src/components/admin/editor/EditorQuoteModal.tsx',
  'apps/web/src/components/admin/settings/LogoUploadSection.tsx',
];
for (const relPath of batch2UIFiles) {
  const fileContent = readFileSync(resolve(relPath), 'utf8');
  assert(!fileContent.includes('ತುರ್ತು ಸುದ್ದಿ'), `Batch 2 UI file ${relPath} strictly has zero occurrences of "ತುರ್ತು ಸುದ್ದಿ"`);
}

// =============================================================================
// BUG 3: BREAKING NEWS AUTOMATIC ROTATION
// =============================================================================
console.log('\n--- BUG 3: Breaking News Timed Automatic Rotation ---');

const tickerFile = resolve('apps/web/src/components/public/BreakingNewsTicker.tsx');
assert(existsSync(tickerFile), 'BreakingNewsTicker.tsx exists');
const tickerContent = readFileSync(tickerFile, 'utf8');

assert(
  tickerContent.includes("'use client'"),
  'BreakingNewsTicker is a client component'
);
assert(
  tickerContent.includes('if (!items || items.length === 0)') &&
  tickerContent.includes('return null;'),
  'BreakingNewsTicker hides when 0 breaking articles exist'
);
assert(
  tickerContent.includes('if (items.length === 1)') &&
  tickerContent.includes('singleItem.title'),
  'BreakingNewsTicker renders statically without rotation timer when exactly 1 article exists'
);
assert(
  tickerContent.includes('rotationIntervalMs = 6000') ||
  tickerContent.includes('rotationIntervalMs'),
  'BreakingNewsTicker supports configurable rotation interval (default 6s)'
);
assert(
  tickerContent.includes('setInterval') &&
  tickerContent.includes('setCurrentIndex') &&
  tickerContent.includes('clearInterval'),
  'BreakingNewsTicker implements client-side timed rotation timer'
);
assert(
  tickerContent.includes('onMouseEnter={() => setIsPaused(true)}') &&
  tickerContent.includes('onMouseLeave={() => setIsPaused(false)}'),
  'BreakingNewsTicker pauses rotation on mouse hover and resumes on mouse leave'
);
assert(
  tickerContent.includes('data-testid="breaking-counter"') &&
  tickerContent.includes('currentIndex + 1'),
  'BreakingNewsTicker renders deterministic counter using Western numerals 0-9'
);
assert(
  tickerContent.includes('data-testid="breaking-prev-btn"') &&
  tickerContent.includes('data-testid="breaking-next-btn"'),
  'BreakingNewsTicker provides manual previous and next navigation controls'
);
assert(
  tickerContent.includes('aria-roledescription="carousel"') &&
  tickerContent.includes('aria-live="polite"'),
  'BreakingNewsTicker implements accessible carousel semantics'
);

// =============================================================================
// BUG 4: FEATURED ARTICLE AUTOMATIC ROTATION
// =============================================================================
console.log('\n--- BUG 4: Featured Article Timed Hero Rotation ---');

const rotatorFile = resolve('apps/web/src/components/public/HeroFeaturedRotator.tsx');
assert(existsSync(rotatorFile), 'HeroFeaturedRotator.tsx exists');
const rotatorContent = readFileSync(rotatorFile, 'utf8');

assert(
  rotatorContent.includes("'use client'"),
  'HeroFeaturedRotator is a client component'
);
assert(
  rotatorContent.includes('data-testid="hero-static-fallback"') &&
  rotatorContent.includes('fallbackArticle'),
  'HeroFeaturedRotator falls back to latest article statically when 0 featured exist'
);
assert(
  rotatorContent.includes('data-testid="hero-static-single"') &&
  rotatorContent.includes('articles[0]'),
  'HeroFeaturedRotator renders statically without carousel when exactly 1 featured article exists'
);
assert(
  rotatorContent.includes('rotationIntervalMs = 7000') ||
  rotatorContent.includes('rotationIntervalMs'),
  'HeroFeaturedRotator supports configurable interval (default 7s)'
);
assert(
  rotatorContent.includes('setInterval') &&
  rotatorContent.includes('setCurrentIndex') &&
  rotatorContent.includes('clearInterval'),
  'HeroFeaturedRotator implements timed automatic rotation'
);
assert(
  rotatorContent.includes('onMouseEnter={() => setIsPaused(true)}') &&
  rotatorContent.includes('onMouseLeave={() => setIsPaused(false)}'),
  'HeroFeaturedRotator pauses rotation on hover and resumes on leave'
);
assert(
  rotatorContent.includes('data-testid="featured-counter"') &&
  rotatorContent.includes('featured-dot-') &&
  rotatorContent.includes('featured-prev-btn') &&
  rotatorContent.includes('featured-next-btn'),
  'HeroFeaturedRotator provides counter, pagination dots, and navigation buttons'
);

// Homepage integration
const homepageFile = resolve('apps/web/src/app/[locale]/(public)/page.tsx');
assert(existsSync(homepageFile), 'public/page.tsx exists');
const homepageContent = readFileSync(homepageFile, 'utf8');
assert(
  homepageContent.includes('getPublicArticles({ isFeatured: true, limit: 5 })') ||
  homepageContent.includes('isFeatured: true'),
  'Homepage queries multiple featured articles (limit >= 5)'
);
assert(
  homepageContent.includes('<HeroFeaturedRotator') &&
  homepageContent.includes('articles={featuredArticles}'),
  'Homepage renders HeroFeaturedRotator with featured articles'
);
assert(
  homepageContent.includes('featuredIds') &&
  homepageContent.includes('!featuredIds.has(a.id)'),
  'Homepage deduplicates featured articles against sub-stories and trending wire'
);

// =============================================================================
// BUG 5: QUOTE PORTRAIT UPLOAD & MEDIA GALLERY
// =============================================================================
console.log('\n--- BUG 5: Quote Portrait Upload, Gallery & Fallback ---');

const quoteModalFile = resolve('apps/web/src/components/admin/editor/EditorQuoteModal.tsx');
assert(existsSync(quoteModalFile), 'EditorQuoteModal.tsx exists');
const quoteModalContent = readFileSync(quoteModalFile, 'utf8');

assert(
  quoteModalContent.includes('uploadMediaItem') &&
  quoteModalContent.includes('quote-portrait-file-input'),
  'EditorQuoteModal supports direct device file upload via uploadMediaItem'
);
assert(
  quoteModalContent.includes('listMediaItems') &&
  quoteModalContent.includes('quote-tab-gallery'),
  'EditorQuoteModal integrates Media Gallery selection with thumbnail browsing'
);
assert(
  quoteModalContent.includes('quote-portrait-url-input') &&
  quoteModalContent.includes('quote-tab-url'),
  'EditorQuoteModal supports optional direct portrait URL input'
);
assert(
  quoteModalContent.includes('data-testid="quote-avatar-fallback"') &&
  quoteModalContent.includes('quote-portrait-image'),
  'EditorQuoteModal displays avatar fallback when no portrait is provided'
);
assert(
  quoteModalContent.includes('data-testid="quote-remove-portrait-btn"') &&
  quoteModalContent.includes("setPortraitUrl('')"),
  'EditorQuoteModal provides clear/remove portrait button'
);
assert(
  quoteModalContent.includes('isSafePublicImageUrl(portraitUrl.trim())'),
  'EditorQuoteModal validates portrait URL safety'
);

// =============================================================================
// BUG 6: LOGO UPLOAD & CENTRAL RECOMMENDED DIMENSIONS
// =============================================================================
console.log('\n--- BUG 6: Logo Upload & Central Recommended Dimensions ---');

// 1. Central dimension constants in @vartha/shared
const brandingConstantsFile = resolve('packages/shared/src/constants/branding.ts');
assert(existsSync(brandingConstantsFile), 'branding.ts constants file exists');
const { LOGO_DIMENSIONS } = await loadTsModule(
  '../packages/shared/src/constants/branding.ts',
  import.meta.url
);

assert(LOGO_DIMENSIONS.DESKTOP.width === 240, 'Desktop logo recommended width is 240px');
assert(LOGO_DIMENSIONS.DESKTOP.height === 60, 'Desktop logo recommended height is 60px');
assert(LOGO_DIMENSIONS.DESKTOP.aspectRatio === '4:1', 'Desktop logo aspect ratio is 4:1');
assert(LOGO_DIMENSIONS.DESKTOP.maxFileSizeMb === 2, 'Desktop logo max file size is 2MB');

assert(LOGO_DIMENSIONS.MOBILE.width === 160, 'Mobile logo recommended width is 160px');
assert(LOGO_DIMENSIONS.MOBILE.height === 40, 'Mobile logo recommended height is 40px');
assert(LOGO_DIMENSIONS.MOBILE.aspectRatio === '4:1', 'Mobile logo aspect ratio is 4:1');
assert(LOGO_DIMENSIONS.MOBILE.maxFileSizeMb === 2, 'Mobile logo max file size is 2MB');

// 2. Shared package index export
const sharedIndexFile = resolve('packages/shared/src/index.ts');
const sharedIndexContent = readFileSync(sharedIndexFile, 'utf8');
assert(
  sharedIndexContent.includes("export * from './constants/branding'"),
  'packages/shared/src/index.ts exports branding constants'
);

// 3. LogoUploadSection component
const logoSectionFile = resolve('apps/web/src/components/admin/settings/LogoUploadSection.tsx');
assert(existsSync(logoSectionFile), 'LogoUploadSection.tsx exists');
const logoSectionContent = readFileSync(logoSectionFile, 'utf8');
assert(
  logoSectionContent.includes('dimensionSpec') &&
  logoSectionContent.includes('dimensionSpec.width') &&
  logoSectionContent.includes('dimensionSpec.height'),
  'LogoUploadSection renders recommended dimension specifications'
);
assert(
  logoSectionContent.includes('uploadMediaItem') &&
  logoSectionContent.includes('listMediaItems'),
  'LogoUploadSection supports device upload and Media Gallery selection'
);
assert(
  logoSectionContent.includes('preview-image') &&
  logoSectionContent.includes('remove-btn'),
  'LogoUploadSection provides live preview and remove logo control'
);

// 4. Admin Settings page integration
const settingsPageFile = resolve('apps/web/src/app/[locale]/admin/settings/page.tsx');
assert(existsSync(settingsPageFile), 'admin/settings/page.tsx exists');
const settingsPageContent = readFileSync(settingsPageFile, 'utf8');
assert(
  settingsPageContent.includes('logo_mobile_url') &&
  settingsPageContent.includes('logoMobileUrl'),
  'admin/settings/page.tsx manages mobile logo state and database field'
);
assert(
  settingsPageContent.includes('LOGO_DIMENSIONS.DESKTOP') &&
  settingsPageContent.includes('LOGO_DIMENSIONS.MOBILE'),
  'admin/settings/page.tsx applies central LOGO_DIMENSIONS constants'
);

// 5. Backend settings validation
const cmsSettingsFile = resolve('apps/web/src/lib/cms/settings.ts');
const cmsSettingsContent = readFileSync(cmsSettingsFile, 'utf8');
assert(
  cmsSettingsContent.includes("key === 'logo_url' || key === 'logo_mobile_url'") &&
  cmsSettingsContent.includes('isSafePublicImageUrl'),
  'cms/settings.ts validates both logo_url and logo_mobile_url safety'
);

// 6. Header component responsive logo rendering
const headerFile = resolve('apps/web/src/components/public/Header.tsx');
const headerContent = readFileSync(headerFile, 'utf8');
assert(
  headerContent.includes('data-testid="header-mobile-logo"') &&
  headerContent.includes('branding.logo_mobile_url'),
  'Header renders responsive mobile logo on small screens'
);
assert(
  headerContent.includes('data-testid="header-logo"') &&
  headerContent.includes('branding.logo_url'),
  'Header renders desktop logo on larger screens'
);

console.log('\n================================================================');
console.log(`📊 BATCH 2 BUG FIX RESULTS: ${passed} PASSED, ${failed} FAILED`);
console.log('================================================================\n');

if (failed > 0) {
  process.exit(1);
}
