/**
 * Vartha Platform — Public Advertisement Placement & Rendering Regression Suite
 *
 * Verifies:
 * 1. AdSlot component:
 *    - AdData interface supports nullable destination_url and optional image_mobile_url
 *    - Dimension definitions for article_top (728x90), article_middle (728x90), article_bottom (728x90), in_feed (300x250), header_banner (728x90), sidebar_top (300x250)
 *    - Empty/null destination URL does not suppress banner and renders clean <div> without broken <a>
 *    - Valid destination URL renders clickable <a> with tracking & security rel
 *    - Unsafe/dangerous image URLs are strictly suppressed
 *    - Responsive picture and max-width bounds prevent horizontal overflow on mobile
 * 2. public-data.ts:
 *    - getPublicActiveAd selects all necessary fields including image_mobile_url and alt_text
 *    - Query filters is_active = true, deleted_at is null, and valid date schedule
 *    - Query sorts by priority DESC
 * 3. Article Detail Page (news/[slug]/page.tsx):
 *    - Queries article_top, article_middle, article_bottom, and in_feed concurrently in Promise.all
 *    - Renders article_top near the top of the article (before header)
 *    - Renders article_middle inside the article body content via TiptapContentRenderer middleSlot
 *    - Renders in_feed after the article body
 *    - Renders article_bottom before Related Stories/footer
 *    - Enforces duplicate prevention (renderedAdIds) across all slots
 * 4. TiptapContentRenderer Component:
 *    - Accepts middleSlot prop
 *    - getMiddleInsertionIndex handles short articles (fallback after first node)
 *    - getMiddleInsertionIndex handles long articles (approximate middle of content)
 *    - Heading proximity avoidance prevents placing ads immediately following headings
 *    - Wraps middleSlot in not-prose wrapper to preserve typography
 * 5. Header & Homepage:
 *    - Header safely renders headerAd with non-empty link check
 *    - Homepage continues to fetch and render sidebar_top
 */

import fs from 'fs';
import path from 'path';
import assert from 'assert';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

let totalTests = 0;
let passedTests = 0;

function test(name, fn) {
  totalTests++;
  try {
    fn();
    passedTests++;
    console.log(`  ✅ PASS: ${name}`);
  } catch (err) {
    console.error(`  ❌ FAIL: ${name}`);
    console.error(`     Error: ${err.message}`);
  }
}

console.log('================================================================');
console.log('🧪 RUNNING PUBLIC ADVERTISEMENT PLACEMENT & RENDERING TESTS');
console.log('================================================================\n');

// -----------------------------------------------------------------------------
// TRACK 1: AdSlot Component & AdData Interface
// -----------------------------------------------------------------------------
console.log('--- TRACK 1: AdSlot Component & AdData Interface ---');

const adSlotPath = path.join(ROOT_DIR, 'apps/web/src/components/public/AdSlot.tsx');
test('AdSlot.tsx exists', () => {
  assert(fs.existsSync(adSlotPath), 'AdSlot.tsx must exist');
});

const adSlotCode = fs.readFileSync(adSlotPath, 'utf8');

test('AdData interface accepts nullable destination_url', () => {
  assert(
    adSlotCode.includes('destination_url: string | null;') ||
    adSlotCode.includes('destination_url?: string | null;'),
    'AdData must declare destination_url as string | null'
  );
});

test('AdData interface supports optional image_mobile_url', () => {
  assert(
    adSlotCode.includes('image_mobile_url?: string | null;'),
    'AdData must support optional image_mobile_url'
  );
});

test('AdSlot defines standard dimensions for all article placements (728x90)', () => {
  assert(adSlotCode.includes('article_top: { width: 728, height: 90 }'), 'article_top must be 728x90');
  assert(adSlotCode.includes('article_middle: { width: 728, height: 90 }'), 'article_middle must be 728x90');
  assert(adSlotCode.includes('article_bottom: { width: 728, height: 90 }'), 'article_bottom must be 728x90');
  assert(adSlotCode.includes('in_feed: { width: 300, height: 250 }'), 'in_feed must be 300x250');
  assert(adSlotCode.includes('header_banner: { width: 728, height: 90 }'), 'header_banner must be 728x90');
  assert(adSlotCode.includes('sidebar_top: { width: 300, height: 250 }'), 'sidebar_top must be 300x250');
});

test('AdSlot determines linkability strictly by non-empty trimmed destination_url', () => {
  assert(
    adSlotCode.includes('const hasLink = Boolean(ad.destination_url && ad.destination_url.trim());'),
    'hasLink must check destination_url and trim'
  );
});

test('AdSlot renders clickable anchor only when hasLink is true', () => {
  assert(adSlotCode.includes('{hasLink ? ('), 'must conditionally branch on hasLink');
  assert(adSlotCode.includes('rel="sponsored noopener noreferrer"'), 'clickable anchor must have security attributes');
  assert(adSlotCode.includes('trackAdClick('), 'clickable anchor must track ad click');
});

test('AdSlot renders clean non-clickable wrapper when hasLink is false without broken anchor', () => {
  assert(adSlotCode.includes(': (\n        <div') || adSlotCode.includes(': (\r\n        <div'), 'fallback must be a div');
  assert(adSlotCode.includes('data-placement={placement}'), 'both branches must carry data-placement');
  assert(adSlotCode.includes('data-ad-id={ad.id}'), 'both branches must carry data-ad-id');
});

test('AdSlot strictly suppresses ads with unsafe image URLs', () => {
  assert(
    adSlotCode.includes('if (!ad || !isSafePublicImageUrl(ad.image_url))'),
    'must return null if ad or image_url is missing/unsafe'
  );
});

test('AdSlot renders responsive picture element supporting mobile source override', () => {
  assert(adSlotCode.includes('<picture className="block max-w-full">'), 'must wrap in picture');
  assert(adSlotCode.includes('<source media="(max-width: 640px)" srcSet={ad.image_mobile_url!} />'), 'must supply mobile source');
});

test('AdSlot enforces horizontal containment preventing mobile screen overflow', () => {
  assert(adSlotCode.includes('w-full max-w-full overflow-hidden'), 'outer container must have max-w-full overflow-hidden');
  assert(adSlotCode.includes('max-w-full h-auto object-cover'), 'img element must have max-w-full h-auto');
});

// -----------------------------------------------------------------------------
// TRACK 2: Database Query & public-data.ts
// -----------------------------------------------------------------------------
console.log('\n--- TRACK 2: Database Query & public-data.ts ---');

const publicDataPath = path.join(ROOT_DIR, 'apps/web/src/lib/public-data.ts');
test('public-data.ts exists', () => {
  assert(fs.existsSync(publicDataPath), 'public-data.ts must exist');
});

const publicDataCode = fs.readFileSync(publicDataPath, 'utf8');

test('getPublicActiveAd selects image_mobile_url and alt_text alongside core columns', () => {
  assert(
    publicDataCode.includes("select('id, title, image_url, image_mobile_url, destination_url, alt_text')"),
    'must select image_mobile_url and alt_text'
  );
});

test('getPublicActiveAd explicitly filters out soft-deleted advertisements', () => {
  assert(
    publicDataCode.includes(".is('deleted_at', null)"),
    'must filter deleted_at is null'
  );
});

test('getPublicActiveAd filters is_active = true', () => {
  assert(
    publicDataCode.includes(".eq('is_active', true)"),
    'must filter is_active true'
  );
});

test('getPublicActiveAd enforces valid date schedule filtering', () => {
  assert(
    publicDataCode.includes('.or(`start_date.is.null,start_date.lte.${now}`)'),
    'must filter start_date is null or <= now'
  );
  assert(
    publicDataCode.includes('.or(`end_date.is.null,end_date.gte.${now}`)'),
    'must filter end_date is null or >= now'
  );
});

test('getPublicActiveAd orders by priority descending to respect operator priority rules', () => {
  assert(
    publicDataCode.includes(".order('priority', { ascending: false })"),
    'must order by priority descending'
  );
});

// -----------------------------------------------------------------------------
// TRACK 3: Public Article Detail Page (news/[slug]/page.tsx)
// -----------------------------------------------------------------------------
console.log('\n--- TRACK 3: Public Article Detail Page Integration ---');

const articlePagePath = path.join(ROOT_DIR, 'apps/web/src/app/[locale]/(public)/news/[slug]/page.tsx');
test('news/[slug]/page.tsx exists', () => {
  assert(fs.existsSync(articlePagePath), 'news/[slug]/page.tsx must exist');
});

const articlePageCode = fs.readFileSync(articlePagePath, 'utf8');

test('ArticleDetailPage queries article_top via getPublicActiveAd', () => {
  assert(
    articlePageCode.includes("getPublicActiveAd('article_top')"),
    'must query article_top'
  );
});

test('ArticleDetailPage queries article_middle via getPublicActiveAd', () => {
  assert(
    articlePageCode.includes("getPublicActiveAd('article_middle')"),
    'must query article_middle'
  );
});

test('ArticleDetailPage queries article_bottom via getPublicActiveAd', () => {
  assert(
    articlePageCode.includes("getPublicActiveAd('article_bottom')"),
    'must query article_bottom'
  );
});

test('ArticleDetailPage queries in_feed via getPublicActiveAd', () => {
  assert(
    articlePageCode.includes("getPublicActiveAd('in_feed')"),
    'must query in_feed'
  );
});

test('ArticleDetailPage executes all four ad queries concurrently in Promise.all', () => {
  const promiseAllIdx = articlePageCode.indexOf('const [\n    relatedArticles,') !== -1
    ? articlePageCode.indexOf('const [\n    relatedArticles,')
    : articlePageCode.indexOf('const [\r\n    relatedArticles,');
  assert(promiseAllIdx !== -1, 'must have relatedArticles Promise.all');
  const promiseAllBlock = articlePageCode.substring(promiseAllIdx, promiseAllIdx + 900);
  assert(promiseAllBlock.includes("getPublicActiveAd('in_feed')"), 'in_feed in Promise.all');
  assert(promiseAllBlock.includes("getPublicActiveAd('article_top')"), 'article_top in Promise.all');
  assert(promiseAllBlock.includes("getPublicActiveAd('article_middle')"), 'article_middle in Promise.all');
  assert(promiseAllBlock.includes("getPublicActiveAd('article_bottom')"), 'article_bottom in Promise.all');
});

test('ArticleDetailPage renders article_top near the top of the article', () => {
  const topAdIdx = articlePageCode.indexOf('<AdSlot placement="article_top"');
  const headerIdx = articlePageCode.indexOf('<header className="mb-6">');
  assert(topAdIdx !== -1, 'article_top AdSlot must be rendered');
  assert(headerIdx !== -1, 'article header must exist');
  assert(topAdIdx < headerIdx, 'article_top must appear before the article title header');
});

test('ArticleDetailPage passes middleAdSlot to TiptapContentRenderer for inline body rendering', () => {
  assert(
    articlePageCode.includes('middleSlot={middleAdSlot}'),
    'must pass middleSlot to TiptapContentRenderer'
  );
  assert(
    articlePageCode.includes('<AdSlot placement="article_middle" ad={articleMiddleAd}'),
    'must instantiate AdSlot with placement="article_middle"'
  );
});

test('ArticleDetailPage renders article_bottom after article body and before Related Stories/footer', () => {
  const bodyIdx = articlePageCode.indexOf('<TiptapContentRenderer');
  const bottomAdIdx = articlePageCode.indexOf('<AdSlot placement="article_bottom"');
  const relatedIdx = articlePageCode.indexOf('aria-label="Related News"');
  assert(bodyIdx !== -1, 'article body must exist');
  assert(bottomAdIdx !== -1, 'article_bottom AdSlot must be rendered');
  assert(relatedIdx !== -1, 'Related Stories must exist');
  assert(bodyIdx < bottomAdIdx, 'article_bottom must appear after the article body');
  assert(bottomAdIdx < relatedIdx, 'article_bottom must appear before Related Stories');
});

test('ArticleDetailPage enforces comprehensive deduplication across all 4 slots via renderedAdIds', () => {
  assert(
    articlePageCode.includes('const renderedAdIds = new Set<string>();'),
    'must initialize renderedAdIds Set'
  );
  assert(
    articlePageCode.includes('isTopAdEligible') &&
    articlePageCode.includes('isMiddleAdEligible') &&
    articlePageCode.includes('isInlineAdEligible') &&
    articlePageCode.includes('isBottomAdEligible'),
    'must enforce eligibility checks for top, middle, inline, and bottom'
  );
});

// -----------------------------------------------------------------------------
// TRACK 4: TiptapContentRenderer In-Body Ad Placement
// -----------------------------------------------------------------------------
console.log('\n--- TRACK 4: TiptapContentRenderer In-Body Ad Placement ---');

const tiptapPath = path.join(ROOT_DIR, 'apps/web/src/components/public/TiptapContentRenderer.tsx');
test('TiptapContentRenderer.tsx exists', () => {
  assert(fs.existsSync(tiptapPath), 'TiptapContentRenderer.tsx must exist');
});

const tiptapCode = fs.readFileSync(tiptapPath, 'utf8');

test('TiptapContentRendererProps accepts middleSlot', () => {
  assert(
    tiptapCode.includes('middleSlot?: React.ReactNode;'),
    'TiptapContentRendererProps must declare optional middleSlot'
  );
});

test('TiptapContentRenderer implements getMiddleInsertionIndex algorithm', () => {
  assert(
    tiptapCode.includes('function getMiddleInsertionIndex'),
    'must define getMiddleInsertionIndex'
  );
});

test('getMiddleInsertionIndex places ad near middle for long articles and provides fallback for short articles', () => {
  // Extract and test getMiddleInsertionIndex directly in sandbox
  const fnMatch = tiptapCode.match(/function getMiddleInsertionIndex\([\s\S]*?^}/m);
  assert(fnMatch, 'must match getMiddleInsertionIndex function implementation');
  const jsCode = fnMatch[0]
    .replace(/\?\s*:\s*[a-zA-Z0-9_\[\]]+/g, '')
    .replace(/:\s*[a-zA-Z0-9_\[\]]+/g, '');
  const getMiddleInsertionIndex = new Function('totalNodes', 'nodes', `${jsCode}; return getMiddleInsertionIndex(totalNodes, nodes);`);

  // 1 node (short article): returns 1 (after the single node)
  assert.strictEqual(getMiddleInsertionIndex(1, [{ type: 'paragraph' }]), 1, '1 node should return index 1');

  // 2 nodes: returns 1 (halfway: between node 0 and node 1)
  assert.strictEqual(getMiddleInsertionIndex(2, [{ type: 'paragraph' }, { type: 'paragraph' }]), 1, '2 nodes should return index 1');

  // 4 nodes: returns 2 (halfway: after node 0, 1 and before 2, 3)
  assert.strictEqual(getMiddleInsertionIndex(4, [
    { type: 'paragraph' }, { type: 'paragraph' }, { type: 'paragraph' }, { type: 'paragraph' }
  ]), 2, '4 nodes should return index 2');

  // 6 nodes: returns 3 (halfway: after node 0, 1, 2 and before 3, 4, 5)
  assert.strictEqual(getMiddleInsertionIndex(6, [
    { type: 'paragraph' }, { type: 'paragraph' }, { type: 'paragraph' },
    { type: 'paragraph' }, { type: 'paragraph' }, { type: 'paragraph' }
  ]), 3, '6 nodes should return index 3');

  // Heading proximity check: if node at index-1 is a heading, advance by 1
  const nodesWithHeading = [
    { type: 'paragraph' },
    { type: 'heading' },
    { type: 'paragraph' },
    { type: 'paragraph' },
  ];
  assert.strictEqual(getMiddleInsertionIndex(4, nodesWithHeading), 3, 'should advance index past heading to avoid orphaned headings');
});

test('TiptapContentRenderer wraps middleSlot in not-prose container', () => {
  assert(
    tiptapCode.includes('not-prose') && tiptapCode.includes('data-testid="article-middle-ad-wrapper"'),
    'middleSlot must be wrapped in not-prose container to preserve layout'
  );
});

// -----------------------------------------------------------------------------
// TRACK 5: Header & Homepage Ad Compatibility
// -----------------------------------------------------------------------------
console.log('\n--- TRACK 5: Header & Homepage Ad Compatibility ---');

const headerPath = path.join(ROOT_DIR, 'apps/web/src/components/public/Header.tsx');
test('Header.tsx exists', () => {
  assert(fs.existsSync(headerPath), 'Header.tsx must exist');
});

const headerCode = fs.readFileSync(headerPath, 'utf8');

test('Header safely checks destination_url before wrapping headerAd in anchor tag', () => {
  assert(
    headerCode.includes('headerAd.destination_url && headerAd.destination_url.trim() ?'),
    'Header must check destination_url is non-empty before rendering <a>'
  );
});

const homePagePath = path.join(ROOT_DIR, 'apps/web/src/app/[locale]/(public)/page.tsx');
test('page.tsx (Homepage) exists', () => {
  assert(fs.existsSync(homePagePath), 'Homepage page.tsx must exist');
});

const homePageCode = fs.readFileSync(homePagePath, 'utf8');

test('Homepage continues to fetch sidebar_top via getPublicActiveAd', () => {
  assert(
    homePageCode.includes("getPublicActiveAd('sidebar_top')"),
    'Homepage must fetch sidebar_top'
  );
});

test('Homepage renders sidebarAd in AdSlot', () => {
  assert(
    homePageCode.includes('<AdSlot placement="sidebar_top" ad={sidebarAd} locale={locale} />'),
    'Homepage must render sidebar_top AdSlot'
  );
});

console.log('\n================================================================');
console.log(`📊 AD PLACEMENT RESULTS: ${passedTests} PASSED, ${totalTests - passedTests} FAILED`);
console.log('================================================================\n');

if (totalTests !== passedTests) {
  process.exit(1);
}
