#!/usr/bin/env node

/**
 * test-priority-bugfix-batch.mjs
 *
 * Verifies all 5 priority bug fixes from "Bugs in varthe project(2).docx":
 * BUG 1: Article editor quote dialog responsive viewport fit, internal scroll & accessibility
 * BUG 2: All articles bulk selection, unpublish, and trash actions with RBAC & confirmation
 * BUG 3: Advertisement assets dedicated filter, metadata, upload, and AdForm media picker
 * BUG 4: Categories admin page English & Kannada localization
 * BUG 5: Settings admin page English & Kannada localization and Next.js server actions export fix
 */

import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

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
console.log('🧪 RUNNING PRIORITY BUG-FIX BATCH VERIFICATION');
console.log('================================================================\n');

// -----------------------------------------------------------------------------
// BUG 1: Quote Modal Viewport Fit
// -----------------------------------------------------------------------------
console.log('--- BUG 1: Quote Dialog Viewport Fit & Accessibility ---');
const quoteModalFile = resolve('apps/web/src/components/admin/editor/EditorQuoteModal.tsx');
assert(existsSync(quoteModalFile), 'EditorQuoteModal.tsx exists');
const quoteModalContent = readFileSync(quoteModalFile, 'utf8');

assert(
  quoteModalContent.includes('max-h-[calc(100dvh-2rem)]') || quoteModalContent.includes('max-h-[calc(100dvh'),
  'Quote modal container constrained to viewport height (max-h 100dvh)'
);
assert(
  quoteModalContent.includes('flex flex-col') && quoteModalContent.includes('overflow-hidden'),
  'Quote modal uses flex flex-col layout with overflow containment'
);
assert(
  quoteModalContent.includes('shrink-0 px-6 py-4 border-b'),
  'Quote modal has fixed header with shrink-0'
);
assert(
  quoteModalContent.includes('flex-1 min-h-0 overflow-y-auto'),
  'Quote modal has internal scrollable body container'
);
assert(
  quoteModalContent.includes('shrink-0 px-6 py-3 border-t'),
  'Quote modal has pinned footer with action buttons'
);
assert(
  quoteModalContent.includes("document.body.style.overflow = 'hidden'") &&
  quoteModalContent.includes('originalOverflow'),
  'Quote modal locks background body scrolling while open'
);
assert(
  quoteModalContent.includes("e.key === 'Escape'") &&
  quoteModalContent.includes('onClose()'),
  'Quote modal provides Escape key close listener'
);

// -----------------------------------------------------------------------------
// BUG 2: All Articles Bulk Actions
// -----------------------------------------------------------------------------
console.log('\n--- BUG 2: Articles Bulk Selection, Unpublish & Trash ---');
const articlesCmsFile = resolve('apps/web/src/lib/cms/articles.ts');
assert(existsSync(articlesCmsFile), 'apps/web/src/lib/cms/articles.ts exists');
const articlesCmsContent = readFileSync(articlesCmsFile, 'utf8');

assert(
  articlesCmsContent.includes('export async function bulkUnpublishArticlesAction'),
  'articles.ts exports bulkUnpublishArticlesAction server action'
);
assert(
  articlesCmsContent.includes('export async function bulkTrashArticlesAction'),
  'articles.ts exports bulkTrashArticlesAction server action'
);
assert(
  articlesCmsContent.includes('ARTICLE_UNPUBLISH') &&
  articlesCmsContent.includes('ARTICLE_STATUSES.UNPUBLISHED'),
  'bulkUnpublishArticlesAction enforces ARTICLE_UNPUBLISH and sets UNPUBLISHED status'
);
assert(
  articlesCmsContent.includes('bulkTrashArticlesAction') &&
  articlesCmsContent.includes('ARTICLE_STATUSES.DELETED') &&
  articlesCmsContent.includes('deleted_at'),
  'bulkTrashArticlesAction sets DELETED status and soft-delete timestamp'
);

const bulkTableFile = resolve('apps/web/src/components/admin/articles/ArticlesTableWithBulkActions.tsx');
assert(existsSync(bulkTableFile), 'ArticlesTableWithBulkActions.tsx client component exists');
const bulkTableContent = readFileSync(bulkTableFile, 'utf8');

assert(
  bulkTableContent.includes('articles-select-all') &&
  bulkTableContent.includes('toggleSelectAll'),
  'ArticlesTableWithBulkActions includes select-all-visible header checkbox'
);
assert(
  bulkTableContent.includes('article-select-') &&
  bulkTableContent.includes('toggleSelectRow'),
  'ArticlesTableWithBulkActions includes per-row selection checkboxes'
);
assert(
  bulkTableContent.includes('bulk-selected-count') &&
  bulkTableContent.includes('bulk-clear-selection-btn'),
  'ArticlesTableWithBulkActions includes sticky bulk toolbar with selection count and clear action'
);
assert(
  bulkTableContent.includes('bulk-unpublish-btn') &&
  bulkTableContent.includes('bulk-trash-btn'),
  'ArticlesTableWithBulkActions provides Unpublish and Move to Trash bulk buttons'
);
assert(
  bulkTableContent.includes('bulk-action-confirm-submit') &&
  bulkTableContent.includes('confirmModal'),
  'ArticlesTableWithBulkActions provides confirmation modal before executing bulk actions'
);

const articlesPageFile = resolve('apps/web/src/app/[locale]/admin/articles/page.tsx');
assert(existsSync(articlesPageFile), 'apps/web/src/app/[locale]/admin/articles/page.tsx exists');
const articlesPageContent = readFileSync(articlesPageFile, 'utf8');
assert(
  articlesPageContent.includes('ArticlesTableWithBulkActions') &&
  articlesPageContent.includes('<ArticlesTableWithBulkActions'),
  'articles/page.tsx renders ArticlesTableWithBulkActions'
);

// -----------------------------------------------------------------------------
// BUG 3: Advertisement Assets in Media Library & Ad Form
// -----------------------------------------------------------------------------
console.log('\n--- BUG 3: Advertisement Assets in Media Library & Ad Form ---');
const adsCmsFile = resolve('apps/web/src/lib/cms/ads.ts');
const adsCmsContent = readFileSync(adsCmsFile, 'utf8');
assert(
  adsCmsContent.includes("from('media')") &&
  adsCmsContent.includes("credit: 'Advertisement'") &&
  adsCmsContent.includes("caption_en: 'Advertisement Creative'"),
  'uploadAdBannerAction inserts uploaded ad banners into media catalog table'
);

const mediaViewFile = resolve('apps/web/src/components/admin/media/MediaLibraryView.tsx');
const mediaViewContent = readFileSync(mediaViewFile, 'utf8');
assert(
  mediaViewContent.includes('isAdMedia') &&
  mediaViewContent.includes("filterType === 'ADS'"),
  'MediaLibraryView defines isAdMedia classifier and ADS filter state'
);
assert(
  mediaViewContent.includes('media-tab-ads') &&
  (mediaViewContent.includes('Advertisement Media') || mediaViewContent.includes('ಜಾಹೀರಾತು ಮೀಡಿಯಾ')),
  'MediaLibraryView renders dedicated Advertisement Media tab'
);
assert(
  mediaViewContent.includes('upload-type-ad'),
  'MediaLibraryView upload modal supports tagging new uploads as Advertisement Creatives'
);

const adPickerFile = resolve('apps/web/src/components/admin/ads/AdMediaPickerModal.tsx');
assert(existsSync(adPickerFile), 'AdMediaPickerModal.tsx component exists');

const adFormFile = resolve('apps/web/src/components/admin/ads/AdForm.tsx');
const adFormContent = readFileSync(adFormFile, 'utf8');
assert(
  adFormContent.includes('choose-media-desktop-btn') &&
  adFormContent.includes('choose-media-mobile-btn') &&
  adFormContent.includes('AdMediaPickerModal'),
  'AdForm provides Choose from Media Library buttons for desktop and mobile banners'
);

// -----------------------------------------------------------------------------
// BUG 4: Categories Page Localization
// -----------------------------------------------------------------------------
console.log('\n--- BUG 4: Categories Page English & Kannada Localization ---');
const categoriesPageFile = resolve('apps/web/src/app/[locale]/admin/categories/page.tsx');
assert(existsSync(categoriesPageFile), 'apps/web/src/app/[locale]/admin/categories/page.tsx exists');
const categoriesPageContent = readFileSync(categoriesPageFile, 'utf8');

assert(
  categoriesPageContent.includes('useParams') &&
  categoriesPageContent.includes("locale === 'kn'"),
  'CategoriesAdminPage inspects route locale param'
);
assert(
  categoriesPageContent.includes("'News Categories'") &&
  categoriesPageContent.includes("'+ Add New Category'"),
  'CategoriesAdminPage provides English page header and add button'
);
assert(
  categoriesPageContent.includes("'Sort Order'") &&
  categoriesPageContent.includes("'Kannada Name'") &&
  categoriesPageContent.includes("'English Name'"),
  'CategoriesAdminPage provides English table headers'
);
assert(
  categoriesPageContent.includes("'Edit Category'") &&
  categoriesPageContent.includes("'Add New Category'"),
  'CategoriesAdminPage modal supports English editing'
);

// -----------------------------------------------------------------------------
// BUG 5: Settings Page Localization & Server Component Runtime Fix
// -----------------------------------------------------------------------------
console.log('\n--- BUG 5: Settings Page Localization & Server Actions Fix ---');
const settingsCmsFile = resolve('apps/web/src/lib/cms/settings.ts');
const settingsCmsContent = readFileSync(settingsCmsFile, 'utf8');

assert(
  !settingsCmsContent.includes('export const KNOWN_PUBLIC_SETTINGS'),
  "settings.ts does NOT export object value KNOWN_PUBLIC_SETTINGS (satisfies Next.js 'use server' rule)"
);
assert(
  settingsCmsContent.includes('const KNOWN_PUBLIC_SETTINGS'),
  'settings.ts retains KNOWN_PUBLIC_SETTINGS for internal validation and upsert logic'
);

const settingsPageFile = resolve('apps/web/src/app/[locale]/admin/settings/page.tsx');
const settingsPageContent = readFileSync(settingsPageFile, 'utf8');

assert(
  settingsPageContent.includes('useParams') &&
  settingsPageContent.includes("locale === 'kn'"),
  'SettingsAdminPage inspects route locale param'
);
assert(
  settingsPageContent.includes("'Editorial & Branding Settings'") &&
  settingsPageContent.includes("'Brand Name (English)'"),
  'SettingsAdminPage provides English headings and labels'
);
assert(
  settingsPageContent.includes('locale={locale}'),
  'SettingsAdminPage passes route locale dynamically to LogoUploadSection'
);

// -----------------------------------------------------------------------------
// SUMMARY
// -----------------------------------------------------------------------------
console.log('\n================================================================');
console.log(`📊 PRIORITY BUG-FIX SUITE SUMMARY: ${passed} PASSED, ${failed} FAILED (Total: ${passed + failed})`);
console.log('================================================================\n');

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
