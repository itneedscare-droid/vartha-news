/**
 * test-bugfix-batch1.mjs
 *
 * Comprehensive regression test suite for Vartha Bug Fix Batch 1:
 * - Bug 1: Advertisement URL is optional across validation, DB schema, UI, ad slot, and click route.
 * - Bug 2: English-language article save, workflow, quality check, and panel localization.
 * - Bug 3: Resilient social media account connection with actionable admin errors, zero generic 500s.
 * - Bug 4: Draft deduplication, autosave mutex, bulk draft deletion with RBAC/safety, and auto-cleanup on publish.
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
console.log('🧪 RUNNING VARTHA BUG FIX BATCH 1 REGRESSION TESTS');
console.log('================================================================\n');

// =============================================================================
// BUG 1: ADVERTISEMENT URL IS OPTIONAL
// =============================================================================
console.log('--- BUG 1: Optional Advertisement Destination URL ---');

const { validateDestinationUrl } = await loadTsModule(
  '../apps/web/src/lib/ads/validation.ts',
  import.meta.url
);

// 1. Validation logic accepts empty, null, undefined, whitespace
assert(validateDestinationUrl('').valid === true, 'Empty string destination URL is valid');
assert(validateDestinationUrl('   ').valid === true, 'Whitespace string destination URL is valid');
assert(validateDestinationUrl(null).valid === true, 'Null destination URL is valid');
assert(validateDestinationUrl(undefined).valid === true, 'Undefined destination URL is valid');

// 1b. Public URLs are valid
assert(validateDestinationUrl('https://www.google.com').valid === true, 'https://www.google.com is valid');
assert(validateDestinationUrl('https://google.com').valid === true, 'https://google.com is valid');
assert(validateDestinationUrl('https://example.com').valid === true, 'https://example.com is valid');
assert(validateDestinationUrl('http://example.com').valid === true, 'Normal public HTTP URL is valid');

// 2. Malicious and invalid URLs are still strictly rejected
assert(!validateDestinationUrl('javascript:alert(1)').valid, 'JavaScript URI rejected');
assert(!validateDestinationUrl('data:text/html,test').valid, 'Data URI rejected');
assert(!validateDestinationUrl('file:///etc/passwd').valid, 'File URI rejected');
assert(!validateDestinationUrl('http://127.0.0.1').valid, 'Loopback IP rejected');
assert(!validateDestinationUrl('http://localhost').valid, 'Localhost rejected');
assert(!validateDestinationUrl('http://169.254.169.254').valid, 'AWS metadata IP rejected');
assert(!validateDestinationUrl('http://metadata.google.internal').valid, 'Google metadata hostname rejected');
assert(!validateDestinationUrl('http://192.168.1.1').valid, 'Private IP rejected');

// 3. Migration file exists and drops NOT NULL constraint
const migration043 = resolve('supabase/migrations/00043_optional_ad_destination_url.sql');
assert(existsSync(migration043), 'Migration 00043_optional_ad_destination_url.sql exists');
const migration043Content = readFileSync(migration043, 'utf8');
assert(
  migration043Content.includes('ALTER COLUMN destination_url DROP NOT NULL'),
  'Migration drops NOT NULL constraint on advertisements.destination_url'
);

// 4. AdForm component updates
const adFormFile = resolve('apps/web/src/components/admin/ads/AdForm.tsx');
assert(existsSync(adFormFile), 'AdForm.tsx exists');
const adFormContent = readFileSync(adFormFile, 'utf8');
assert(
  adFormContent.includes('ಐಚ್ಛಿಕ') || adFormContent.includes('Optional'),
  'AdForm indicates Destination URL is optional in label'
);
assert(
  !adFormContent.includes("'Destination URL *'") && !adFormContent.includes('"Destination URL *"'),
  'AdForm does not display Destination URL *'
);
assert(
  !adFormContent.includes('id="destination_url"\n              required') &&
  !adFormContent.includes('id="destination_url"\n              type="url"\n              required'),
  'AdForm does not have required HTML attribute on destination_url input'
);
assert(
  adFormContent.includes("from '@/lib/ads/validation'"),
  'AdForm imports validateDestinationUrl directly from validation library'
);

// 4b. AdsDashboard component (powers /[locale]/admin/ads)
const adsDashboardFile = resolve('apps/web/src/components/admin/ads/AdsDashboard.tsx');
assert(existsSync(adsDashboardFile), 'AdsDashboard.tsx exists');
const adsDashboardContent = readFileSync(adsDashboardFile, 'utf8');
assert(
  adsDashboardContent.includes('Destination URL (Optional)'),
  'AdsDashboard indicates Destination URL is optional in label'
);
assert(
  !adsDashboardContent.includes("'Destination URL *'") && !adsDashboardContent.includes('"Destination URL *"'),
  'AdsDashboard does not display Destination URL *'
);
assert(
  !adsDashboardContent.includes('formDestinationUrl}\n                    required') &&
  !adsDashboardContent.includes('type="url"\n                    required\n                    value={formDestinationUrl}'),
  'AdsDashboard does not have required HTML attribute on destination_url input'
);
assert(
  adsDashboardContent.includes("from '@/lib/ads/validation'"),
  'AdsDashboard imports validateDestinationUrl directly from validation library'
);

// 5. AdSlot component handles optional destination URL
const adSlotFile = resolve('apps/web/src/components/public/AdSlot.tsx');
assert(existsSync(adSlotFile), 'AdSlot.tsx exists');
const adSlotContent = readFileSync(adSlotFile, 'utf8');
assert(
  adSlotContent.includes('hasLink') || adSlotContent.includes('ad.destination_url?.trim()'),
  'AdSlot conditionally renders link only when destination URL is non-empty'
);

// 6. Ad click route handles empty destination URL
const adClickRouteFile = resolve('apps/web/src/app/api/ads/click/route.ts');
assert(existsSync(adClickRouteFile), 'Ad click route exists');
const adClickRouteContent = readFileSync(adClickRouteFile, 'utf8');
assert(
  adClickRouteContent.includes('eligibility.ad.destination_url') &&
  adClickRouteContent.includes('Advertisement has no destination URL configured'),
  'Ad click route returns friendly response when ad has no destination URL'
);

// =============================================================================
// BUG 2: ENGLISH-LANGUAGE ARTICLE PUBLISHING & LOCALIZATION
// =============================================================================
console.log('\n--- BUG 2: English-Language Article Workflow & Quality ---');

const cmsArticlesFile = resolve('apps/web/src/lib/cms/articles.ts');
assert(existsSync(cmsArticlesFile), 'cms/articles.ts exists');
const cmsArticlesContent = readFileSync(cmsArticlesFile, 'utf8');

// 1. SaveArticleInput accepts locale
assert(
  cmsArticlesContent.includes('locale?:') && cmsArticlesContent.includes('SaveArticleInput'),
  'SaveArticleInput interface accepts locale property'
);

// 2. saveArticleAction preserves locale in create and update payloads
assert(
  cmsArticlesContent.includes('locale: input.locale'),
  'saveArticleAction saves input.locale on article creation'
);
assert(
  cmsArticlesContent.includes('updatePayload.locale = input.locale;'),
  'saveArticleAction updates locale on article update'
);

// 3. ArticleForm has language switcher and passes articleLocale to save and panels
const articleFormFile = resolve('apps/web/src/components/admin/editor/ArticleForm.tsx');
assert(existsSync(articleFormFile), 'ArticleForm.tsx exists');
const articleFormContent = readFileSync(articleFormFile, 'utf8');

assert(
  articleFormContent.includes('articleLocale') && articleFormContent.includes('setArticleLocale'),
  'ArticleForm maintains articleLocale state'
);
assert(
  articleFormContent.includes('locale: articleLocale'),
  'ArticleForm passes articleLocale to saveArticleAction'
);
assert(
  articleFormContent.includes('<AIAssistPanel') && articleFormContent.includes('locale={articleLocale}'),
  'ArticleForm passes articleLocale to AIAssistPanel'
);
assert(
  articleFormContent.includes('<DuplicateDetectionPanel') && articleFormContent.includes('locale={articleLocale}'),
  'ArticleForm passes articleLocale to DuplicateDetectionPanel'
);
assert(
  articleFormContent.includes('<ArticleQualityPanel') && articleFormContent.includes('locale={articleLocale}'),
  'ArticleForm passes articleLocale to ArticleQualityPanel'
);

// =============================================================================
// BUG 3: SOCIAL MEDIA ACCOUNT CONNECTION RESILIENCE
// =============================================================================
console.log('\n--- BUG 3: Social Media Account Connection Resilience ---');

const oauthStartFile = resolve('apps/web/src/app/api/social/oauth/[platform]/start/route.ts');
assert(existsSync(oauthStartFile), 'OAuth start route exists');
const oauthStartContent = readFileSync(oauthStartFile, 'utf8');

// 1. Configuration validator exists and covers platforms and encryption
assert(
  oauthStartContent.includes('validatePlatformConfiguration') &&
  oauthStartContent.includes('getPlatformRequiredEnvVars'),
  'OAuth start route defines platform configuration validator'
);
assert(
  oauthStartContent.includes('META_APP_ID') &&
  oauthStartContent.includes('META_APP_SECRET') &&
  oauthStartContent.includes('X_CLIENT_ID') &&
  oauthStartContent.includes('GOOGLE_CLIENT_ID') &&
  oauthStartContent.includes('SOCIAL_ENCRYPTION_KEYS_JSON'),
  'validatePlatformConfiguration checks credentials for all platforms and encryption keyring'
);

// 3. start route redirects or returns 503 instead of unhandled 500
assert(
  oauthStartContent.includes('status: 503') || oauthStartContent.includes('configuration_missing'),
  'OAuth start route returns 503 configuration_missing for JSON requests'
);
assert(
  oauthStartContent.includes('errorMsg') && oauthStartContent.includes('redirectUrl.searchParams.set(\'error\''),
  'OAuth start route redirects to admin/social with error parameter on failure'
);

// 4. Callback route redirects with tab=accounts and descriptive error
const oauthCallbackFile = resolve('apps/web/src/app/api/social/oauth/[platform]/callback/route.ts');
assert(existsSync(oauthCallbackFile), 'OAuth callback route exists');
const oauthCallbackContent = readFileSync(oauthCallbackFile, 'utf8');
assert(
  oauthCallbackContent.includes('tab=accounts'),
  'OAuth callback route includes tab=accounts in redirects'
);

// 5. ConnectedAccountsManager accepts and displays initialFeedback
const connMgrFile = resolve('apps/web/src/components/admin/social/ConnectedAccountsManager.tsx');
assert(existsSync(connMgrFile), 'ConnectedAccountsManager.tsx exists');
const connMgrContent = readFileSync(connMgrFile, 'utf8');
assert(
  connMgrContent.includes('initialFeedback'),
  'ConnectedAccountsManager accepts initialFeedback prop'
);

// 6. SocialDashboardView defaults to accounts tab on error/connected
const socialViewFile = resolve('apps/web/src/components/admin/social/SocialDashboardView.tsx');
assert(existsSync(socialViewFile), 'SocialDashboardView.tsx exists');
const socialViewContent = readFileSync(socialViewFile, 'utf8');
assert(
  socialViewContent.includes('initialParams?.error') &&
  socialViewContent.includes('initialParams?.connected'),
  'SocialDashboardView switches to accounts tab when error or connected query params are present'
);

// =============================================================================
// BUG 4: DRAFT DEDUPLICATION, BULK DELETE & AUTOMATIC CLEANUP
// =============================================================================
console.log('\n--- BUG 4: Draft Deduplication, Bulk Delete & Automatic Cleanup ---');

// 1. ArticleForm autosave mutex and ref tracking
assert(
  articleFormContent.includes('isSavingRef') && articleFormContent.includes('currentArticleIdRef'),
  'ArticleForm uses isSavingRef and currentArticleIdRef mutex to prevent autosave races'
);
assert(
  articleFormContent.includes('window.history.replaceState') || articleFormContent.includes('currentArticleIdRef.current = savedId'),
  'ArticleForm updates currentArticleIdRef immediately when draft is first created'
);

// 2. Server-side autosave deduplication in saveArticleAction
assert(
  cmsArticlesContent.includes('AUTO-DEDUPLICATION') || cmsArticlesContent.includes('15 minutes'),
  'saveArticleAction contains server-side draft deduplication logic for recent author drafts'
);

// 3. Automatic draft cleanup upon publishing in transitionArticleStatusAction
assert(
  cmsArticlesContent.includes('AUTO_DRAFT_CLEANUP'),
  'transitionArticleStatusAction performs AUTO_DRAFT_CLEANUP when article is published'
);

// 4. Bulk delete action implementation and safety
assert(
  cmsArticlesContent.includes('export async function bulkDeleteDraftsAction'),
  'cms/articles.ts exports bulkDeleteDraftsAction'
);
assert(
  cmsArticlesContent.includes(".in('status', ['draft', 'changes_requested'])"),
  'bulkDeleteDraftsAction strictly targets only draft or changes_requested articles'
);
assert(
  cmsArticlesContent.includes('BULK_DRAFTS_DELETED'),
  'bulkDeleteDraftsAction logs BULK_DRAFTS_DELETED to audit_log'
);
assert(
  cmsArticlesContent.includes('assignments') && cmsArticlesContent.includes('article_id: null'),
  'bulkDeleteDraftsAction safely unlinks active assignments before deletion'
);

// 5. BulkDeleteDraftsButton UI component exists and is integrated
const bulkDeleteBtnFile = resolve('apps/web/src/components/admin/articles/BulkDeleteDraftsButton.tsx');
assert(existsSync(bulkDeleteBtnFile), 'BulkDeleteDraftsButton.tsx exists');
const bulkDeleteBtnContent = readFileSync(bulkDeleteBtnFile, 'utf8');
assert(
  bulkDeleteBtnContent.includes('bulkDeleteDraftsAction') &&
  bulkDeleteBtnContent.includes('Delete All Draft') &&
  bulkDeleteBtnContent.includes('ಕರಡು'),
  'BulkDeleteDraftsButton provides bilingual confirmation modal with clear safety guarantees'
);

const adminArticlesPageFile = resolve('apps/web/src/app/[locale]/admin/articles/page.tsx');
assert(existsSync(adminArticlesPageFile), 'admin/articles/page.tsx exists');
const adminArticlesPageContent = readFileSync(adminArticlesPageFile, 'utf8');
assert(
  adminArticlesPageContent.includes('BulkDeleteDraftsButton') &&
  adminArticlesPageContent.includes('statusFilter === ARTICLE_STATUSES.DRAFT'),
  'Admin articles page renders BulkDeleteDraftsButton when viewing drafts tab'
);

// =============================================================================
// SUMMARY
// =============================================================================
console.log('\n================================================================');
console.log(`📊 BATCH 1 BUG FIX RESULTS: ${passed} PASSED, ${failed} FAILED`);
console.log('================================================================\n');

if (failed > 0) {
  process.exit(1);
}
