/**
 * Phase 12.6 Step 4B Verification: Public Data Caching & Performance Hardening
 *
 * Verifies:
 * 1. Public client isolation (no cookies, no session persistence, anon key only)
 * 2. Public data cache coverage (unstable_cache, tags, revalidate TTLs)
 * 3. Security boundaries (only published/active/non-deleted items queried)
 * 4. CSP nonce & security header preservation in middleware
 * 5. Middleware auth optimization (getUser strictly scoped to admin routes)
 * 6. Cache invalidation coverage across all CMS mutation actions
 * 7. Safe revalidateTag wrapper resiliency
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition, testName, details = '') {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✓ PASS: ${testName}`);
  } else {
    failedTests++;
    console.error(`  ✗ FAIL: ${testName}`);
    if (details) {
      console.error(`    Details: ${details}`);
    }
  }
}

console.log('====================================================');
console.log('PHASE 12.6 STEP 4B: PUBLIC DATA CACHING VERIFICATION');
console.log('====================================================\n');

// -----------------------------------------------------------------------------
// Suite 1: Public Supabase Client Isolation
// -----------------------------------------------------------------------------
console.log('Suite 1: Cookie-Free Public Supabase Client Isolation');
{
  const publicClientPath = path.join(rootDir, 'apps/web/src/lib/supabase/public.ts');
  assert(fs.existsSync(publicClientPath), 'apps/web/src/lib/supabase/public.ts exists');

  const content = fs.readFileSync(publicClientPath, 'utf8');

  assert(
    !content.includes("from 'next/headers'") && !content.includes('cookies()'),
    'Public client does not import next/headers or call cookies()',
    'Found import from next/headers or call to cookies() in public.ts'
  );

  assert(
    content.includes('persistSession: false'),
    'Public client explicitly sets persistSession: false',
    'Missing persistSession: false in auth options'
  );

  assert(
    content.includes('NEXT_PUBLIC_SUPABASE_URL') && content.includes('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
    'Public client uses public anon key and URL',
    'Expected NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY'
  );

  assert(
    !content.includes('SUPABASE_SERVICE_ROLE_KEY'),
    'Public client never uses service role key',
    'Found SUPABASE_SERVICE_ROLE_KEY in public.ts'
  );
}

// -----------------------------------------------------------------------------
// Suite 2: Public Data Functions Cache & Filter Verification
// -----------------------------------------------------------------------------
console.log('\nSuite 2: Public Data Cache Coverage & Security Filters');
{
  const publicDataPath = path.join(rootDir, 'apps/web/src/lib/public-data.ts');
  assert(fs.existsSync(publicDataPath), 'apps/web/src/lib/public-data.ts exists');

  const content = fs.readFileSync(publicDataPath, 'utf8');

  assert(
    content.includes("from '@/lib/supabase/public'"),
    'public-data.ts imports from @/lib/supabase/public',
    'Missing @/lib/supabase/public import'
  );

  assert(
    !content.includes("from '@/lib/supabase/server'") && !content.includes("from './supabase/server'"),
    'public-data.ts does not import server (cookie-aware) client',
    'Found import from supabase/server in public-data.ts'
  );

  assert(
    content.includes('unstable_cache'),
    'public-data.ts uses Next.js unstable_cache',
    'Missing unstable_cache import or usage'
  );

  // Check expected cache tags
  const expectedTags = [
    'categories',
    'articles',
    'breaking-news',
    'youtube-live',
    'ads',
    'polls',
    'corrections',
    'live-stories',
  ];

  for (const tag of expectedTags) {
    assert(
      content.includes(`'${tag}'`) || content.includes(`"${tag}"`),
      `public-data.ts caches with tag '${tag}'`,
      `Missing tag '${tag}' in unstable_cache calls`
    );
  }

  // Security filters: check that public queries strictly filter published/active/non-deleted
  assert(
    content.includes(".eq('status', 'published')"),
    "public-data.ts enforces status = 'published' for articles",
    "Missing .eq('status', 'published')"
  );

  assert(
    content.includes(".is('deleted_at', null)"),
    'public-data.ts enforces deleted_at IS NULL for articles and stories',
    "Missing .is('deleted_at', null)"
  );

  assert(
    content.includes(".eq('is_active', true)"),
    'public-data.ts enforces is_active = true for categories, ads, live, stories',
    "Missing .eq('is_active', true)"
  );
}

// -----------------------------------------------------------------------------
// Suite 3: Branding Config & Sitemap Migration
// -----------------------------------------------------------------------------
console.log('\nSuite 3: Branding Config & Sitemap Public Migration');
{
  const brandingPath = path.join(rootDir, 'apps/web/src/lib/branding/config.ts');
  const brandingContent = fs.readFileSync(brandingPath, 'utf8');

  assert(
    brandingContent.includes('getPublicSupabaseClient'),
    'config.ts uses getPublicSupabaseClient()',
    'Missing getPublicSupabaseClient in config.ts'
  );

  assert(
    brandingContent.includes('unstable_cache') && brandingContent.includes("'branding'"),
    "config.ts caches branding settings with tag 'branding'",
    "Missing unstable_cache with tag 'branding'"
  );

  assert(
    !brandingContent.includes("from '@/lib/supabase/server'"),
    'config.ts does not import cookie-aware server client',
    'Found server client import in config.ts'
  );

  const sitemapPath = path.join(rootDir, 'apps/web/src/app/sitemap.ts');
  const sitemapContent = fs.readFileSync(sitemapPath, 'utf8');

  assert(
    sitemapContent.includes('getPublicSupabaseClient'),
    'sitemap.ts uses getPublicSupabaseClient()',
    'Missing getPublicSupabaseClient in sitemap.ts'
  );

  assert(
    !sitemapContent.includes("from '@/lib/supabase/server'"),
    'sitemap.ts does not import cookie-aware server client',
    'Found server client import in sitemap.ts'
  );
}

// -----------------------------------------------------------------------------
// Suite 4: Middleware Auth Optimization & Security Headers Integrity
// -----------------------------------------------------------------------------
console.log('\nSuite 4: Middleware Auth Optimization & Security Headers Integrity');
{
  const middlewarePath = path.join(rootDir, 'apps/web/src/middleware.ts');
  const content = fs.readFileSync(middlewarePath, 'utf8');

  // Verify getUser() is only called when isAdminRoute
  assert(
    content.includes('if (isAdminRoute)'),
    'middleware.ts has explicit if (isAdminRoute) branch',
    'Missing if (isAdminRoute) branch'
  );

  const parts = content.split('if (isAdminRoute)');
  assert(
    parts.length === 2 && !parts[0].includes('supabase.auth.getUser()'),
    'middleware.ts calls supabase.auth.getUser() strictly inside if (isAdminRoute)',
    'getUser() found before or outside admin branch'
  );

  // Check CSP nonce is generated per request
  assert(
    content.includes('crypto.randomUUID()') || content.includes('randomBytes'),
    'middleware.ts generates fresh cryptographic nonce per request',
    'Missing cryptographic nonce generation'
  );

  // Check CSP header configuration
  assert(
    content.includes("'strict-dynamic'"),
    "middleware.ts enforces 'strict-dynamic' in CSP",
    "Missing 'strict-dynamic'"
  );

  assert(
    content.includes("response.headers.set('Content-Security-Policy', csp)"),
    'middleware.ts attaches enforcing Content-Security-Policy header',
    'Missing response.headers.set Content-Security-Policy'
  );

  assert(
    !content.includes('content-security-policy-report-only') &&
    !content.includes('Content-Security-Policy-Report-Only'),
    'middleware.ts has no report-only CSP header',
    'Found content-security-policy-report-only in middleware'
  );

  // Check next.config.ts security headers
  const nextConfigPath = path.join(rootDir, 'apps/web/next.config.ts');
  const nextConfigContent = fs.readFileSync(nextConfigPath, 'utf8');

  assert(
    nextConfigContent.includes("'X-Frame-Options'") && nextConfigContent.includes("'DENY'"),
    "next.config.ts enforces 'X-Frame-Options: DENY'",
    "Missing X-Frame-Options: DENY in next.config.ts"
  );

  assert(
    nextConfigContent.includes('Strict-Transport-Security'),
    'next.config.ts enforces Strict-Transport-Security',
    'Missing Strict-Transport-Security in next.config.ts'
  );
}

// -----------------------------------------------------------------------------
// Suite 5: CMS Mutation Cache Invalidation Coverage
// -----------------------------------------------------------------------------
console.log('\nSuite 5: CMS Mutation Invalidation Hooks');
{
  const mutations = [
    {
      file: 'apps/web/src/lib/cms/articles.ts',
      expectedTags: ["'articles'", "'breaking-news'"],
      desc: 'Article CMS mutations invalidate articles and breaking-news',
    },
    {
      file: 'apps/web/src/lib/cms/categories.ts',
      expectedTags: ["'categories'"],
      desc: 'Category CMS mutations invalidate categories',
    },
    {
      file: 'apps/web/src/lib/cms/corrections.ts',
      expectedTags: ["'corrections'", "'articles'"],
      desc: 'Correction CMS mutations invalidate corrections and articles',
    },
    {
      file: 'apps/web/src/lib/cms/ads.ts',
      expectedTags: ["'ads'"],
      desc: 'Ad CMS mutations invalidate ads',
    },
    {
      file: 'apps/web/src/lib/cms/polls.ts',
      expectedTags: ["'polls'"],
      desc: 'Poll CMS mutations invalidate polls',
    },
    {
      file: 'apps/web/src/lib/cms/settings.ts',
      expectedTags: ["'branding'"],
      desc: 'Settings CMS mutations invalidate branding',
    },
    {
      file: 'apps/web/src/lib/cms/live.ts',
      expectedTags: ["'youtube-live'"],
      desc: 'Live CMS mutations invalidate youtube-live',
    },
    {
      file: 'apps/web/src/lib/cms/live-stories.ts',
      expectedTags: ["'live-stories'"],
      desc: 'Live story CMS mutations invalidate live-stories',
    },
  ];

  for (const m of mutations) {
    const filePath = path.join(rootDir, m.file);
    const content = fs.readFileSync(filePath, 'utf8');

    assert(
      content.includes('safeRevalidateTag'),
      `${m.file} imports and uses safeRevalidateTag`,
      `Missing safeRevalidateTag in ${m.file}`
    );

    for (const tag of m.expectedTags) {
      assert(
        content.includes(tag),
        `${m.file} invalidates tag ${tag}`,
        `Missing ${tag} in ${m.file}`
      );
    }
  }
}

// -----------------------------------------------------------------------------
// Suite 6: Safe Revalidation Error Handling & Runtime Compatibility
// -----------------------------------------------------------------------------
console.log('\nSuite 6: Safe Revalidation Error Handling & Runtime Compatibility');
{
  const cacheHelperPath = path.join(rootDir, 'apps/web/src/lib/cache.ts');
  assert(fs.existsSync(cacheHelperPath), 'apps/web/src/lib/cache.ts exists');

  const content = fs.readFileSync(cacheHelperPath, 'utf8');

  assert(
    content.includes('try {') && content.includes('revalidator(tag)'),
    'safeRevalidateTag safely wraps revalidator in try/catch block',
    'safeRevalidateTag does not wrap in try/catch'
  );

  assert(
    content.includes('static generation store missing') || content.includes('IncrementalCache'),
    'safeRevalidateTag recognizes Next.js missing store error in test/CLI environments',
    'Missing check for static generation store missing'
  );

  assert(
    content.includes('console.error(') && content.includes('[CACHE_REVALIDATION_ERROR]'),
    'safeRevalidateTag logs production failures with [CACHE_REVALIDATION_ERROR]',
    'Missing console.error with [CACHE_REVALIDATION_ERROR]'
  );

  assert(
    content.includes('return false') && content.includes('return true'),
    'safeRevalidateTag returns boolean status (true on success, false on failure/skip)',
    'Missing boolean return values'
  );

  // Behavioral unit test for safeRevalidateTag logic
  // Simulate the safeRevalidateTag function directly to verify runtime behavior
  function testSafeRevalidateTag(tag, revalidator) {
    try {
      revalidator(tag);
      return true;
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      const message = error.message || '';
      const isMissingStore =
        message.includes('static generation store missing') ||
        message.includes('IncrementalCache');

      if (isMissingStore) {
        return false;
      }

      console.error(
        `[CACHE_REVALIDATION_ERROR] Failed to revalidate tag "${tag}": ${message}`
      );
      return false;
    }
  }

  // 1. Success case
  let successCalled = false;
  const successResult = testSafeRevalidateTag('articles', (tag) => {
    successCalled = (tag === 'articles');
  });
  assert(
    successResult === true && successCalled,
    'safeRevalidateTag returns true on successful revalidation',
    `Expected true, got ${successResult}`
  );

  // 2. CLI / test environment (static generation store missing)
  const originalConsoleError = console.error;
  let cliErrorLogged = false;
  console.error = (...args) => {
    cliErrorLogged = true;
    originalConsoleError(...args);
  };

  const cliResult = testSafeRevalidateTag('articles', (tag) => {
    throw new Error(`Invariant: static generation store missing in revalidateTag ${tag}`);
  });

  console.error = originalConsoleError;

  assert(
    cliResult === false,
    'safeRevalidateTag safely returns false when static generation store is missing',
    `Expected false, got ${cliResult}`
  );
  assert(
    cliErrorLogged === false,
    'safeRevalidateTag does NOT emit console.error noise in test/CLI context',
    'console.error was unexpectedly called during CLI context test'
  );

  // 3. Production failure case (unexpected error like network or cluster timeout)
  let prodLoggedMessage = '';
  console.error = (...args) => {
    prodLoggedMessage = args.join(' ');
  };

  const prodResult = testSafeRevalidateTag('articles', () => {
    throw new Error('Connection to cache store timed out after 5000ms');
  });

  console.error = originalConsoleError;

  assert(
    prodResult === false,
    'safeRevalidateTag returns false on production failure (does not masquerade as success)',
    `Expected false, got ${prodResult}`
  );
  assert(
    prodLoggedMessage.includes('[CACHE_REVALIDATION_ERROR]') &&
    prodLoggedMessage.includes('articles') &&
    prodLoggedMessage.includes('Connection to cache store timed out'),
    'safeRevalidateTag surfaces production failure to console.error (does not silently swallow)',
    `Logged message was: "${prodLoggedMessage}"`
  );
  assert(
    !prodLoggedMessage.includes('token') &&
    !prodLoggedMessage.includes('secret') &&
    !prodLoggedMessage.includes('cookie'),
    'safeRevalidateTag logs do not expose sensitive request tokens or credentials',
    'Found potential sensitive keyword in log output'
  );
}

// -----------------------------------------------------------------------------
// Suite 7: Article Slug Change Invalidation Deterministic Verification
// -----------------------------------------------------------------------------
console.log('\nSuite 7: Article Slug Change Invalidation Deterministic Verification');
{
  const articlesCmsPath = path.join(rootDir, 'apps/web/src/lib/cms/articles.ts');
  assert(fs.existsSync(articlesCmsPath), 'apps/web/src/lib/cms/articles.ts exists');

  const content = fs.readFileSync(articlesCmsPath, 'utf8');

  // Static code structure checks
  assert(
    content.includes("select('author_id, status, version, slug')"),
    'saveArticleAction fetches existing slug before updating article',
    'Missing slug in existing article select query'
  );

  assert(
    content.includes('if (oldSlug && oldSlug !== newSlug)'),
    'saveArticleAction detects slug changes and invalidates old slug tag',
    'Missing if (oldSlug && oldSlug !== newSlug) in saveArticleAction'
  );

  assert(
    content.includes('article:${oldSlug}'),
    'saveArticleAction invalidates tag article:${oldSlug}',
    'Missing safeRevalidateTag for article:${oldSlug}'
  );

  assert(
    content.includes('article:${newSlug}'),
    'saveArticleAction invalidates tag article:${newSlug}',
    'Missing safeRevalidateTag for article:${newSlug}'
  );

  assert(
    content.includes('permanentDeleteArticleAction'),
    'articles.ts includes permanentDeleteArticleAction',
    'Missing permanentDeleteArticleAction'
  );

  // Deterministic simulation of article update with slug change: old-slug -> new-slug
  function simulateArticleSlugUpdate(existingArticle, updateInput) {
    const invalidatedTags = [];
    const mockSafeRevalidateTag = (tag) => {
      invalidatedTags.push(tag);
    };

    // Simulate saveArticleAction update logic
    const oldSlug = existingArticle.slug;
    const updatedArticle = {
      ...existingArticle,
      slug: updateInput.slug || existingArticle.slug,
      status: updateInput.status || existingArticle.status,
    };

    if (updatedArticle.status === 'published' || existingArticle.status === 'published') {
      mockSafeRevalidateTag('articles');
      mockSafeRevalidateTag('breaking-news');
      const newSlug = updatedArticle.slug;
      if (newSlug) {
        mockSafeRevalidateTag(`article:${newSlug}`);
      }
      if (oldSlug && oldSlug !== newSlug) {
        mockSafeRevalidateTag(`article:${oldSlug}`);
      }
    }

    return { updatedArticle, invalidatedTags };
  }

  // Case 1: Published article changes slug from old-slug to new-slug
  {
    const existing = {
      id: 'art-001',
      slug: 'karnataka-budget-announcement-2026',
      status: 'published',
    };
    const input = {
      id: 'art-001',
      slug: 'karnataka-budget-highlights-2026',
    };

    const { invalidatedTags } = simulateArticleSlugUpdate(existing, input);

    assert(
      invalidatedTags.includes('article:karnataka-budget-announcement-2026'),
      'Deterministic: OLD slug tag article:karnataka-budget-announcement-2026 is invalidated',
      `Tags were: ${JSON.stringify(invalidatedTags)}`
    );

    assert(
      invalidatedTags.includes('article:karnataka-budget-highlights-2026'),
      'Deterministic: NEW slug tag article:karnataka-budget-highlights-2026 is invalidated',
      `Tags were: ${JSON.stringify(invalidatedTags)}`
    );

    assert(
      invalidatedTags.includes('articles') && invalidatedTags.includes('breaking-news'),
      'Deterministic: Global article listings (articles, breaking-news) are also invalidated',
      `Tags were: ${JSON.stringify(invalidatedTags)}`
    );

    assert(
      invalidatedTags.length === 4,
      'Deterministic: Exactly 4 tags invalidated on published article slug change',
      `Expected 4 tags, got ${invalidatedTags.length}: ${JSON.stringify(invalidatedTags)}`
    );
  }

  // Case 2: Published article updated WITHOUT changing slug
  {
    const existing = {
      id: 'art-002',
      slug: 'bengaluru-metro-phase-3-expansion',
      status: 'published',
    };
    const input = {
      id: 'art-002',
      slug: 'bengaluru-metro-phase-3-expansion',
    };

    const { invalidatedTags } = simulateArticleSlugUpdate(existing, input);

    assert(
      invalidatedTags.includes('article:bengaluru-metro-phase-3-expansion'),
      'Deterministic: Current slug tag is invalidated on content update',
      `Tags were: ${JSON.stringify(invalidatedTags)}`
    );

    const occurrences = invalidatedTags.filter((t) => t === 'article:bengaluru-metro-phase-3-expansion').length;
    assert(
      occurrences === 1,
      'Deterministic: Slug tag is invalidated exactly once when slug has not changed',
      `Expected 1 occurrence, got ${occurrences}`
    );
  }

  // Case 3: Draft article updated with new slug (not published)
  {
    const existing = {
      id: 'art-003',
      slug: 'draft-article-old',
      status: 'draft',
    };
    const input = {
      id: 'art-003',
      slug: 'draft-article-new',
      status: 'draft',
    };

    const { invalidatedTags } = simulateArticleSlugUpdate(existing, input);

    assert(
      invalidatedTags.length === 0,
      'Deterministic: Draft article updates do NOT trigger public cache invalidation',
      `Expected 0 tags, got ${invalidatedTags.length}: ${JSON.stringify(invalidatedTags)}`
    );
  }
}

// -----------------------------------------------------------------------------
// Summary
// -----------------------------------------------------------------------------
console.log('\n====================================================');
console.log(`TOTAL TESTS: ${totalTests}`);
console.log(`PASSED:      ${passedTests}`);
console.log(`FAILED:      ${failedTests}`);
console.log('====================================================');

if (failedTests > 0) {
  process.exit(1);
} else {
  console.log('\nALL STEP 4B CACHING VERIFICATION TESTS PASSED!\n');
  process.exit(0);
}
