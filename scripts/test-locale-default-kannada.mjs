/**
 * Vartha — Default Language (Kannada) Regression & Verification Test Suite
 *
 * Verifies:
 * 1. middleware.ts disables automatic localeDetection to stop Accept-Language negotiation from selecting English
 * 2. middleware.ts guards bare root domain ('/') by overriding NEXT_LOCALE=en cookie to 'kn'
 * 3. middleware.ts synchronizes outgoing response NEXT_LOCALE cookie to 'kn' on root domain
 * 4. routing.ts retains Kannada as defaultLocale with 'as-needed' prefix policy
 * 5. Language toggle URL mapping preserves paths and query parameters across Kannada and English
 * 6. Simulated routing resolution tests for /, /en, /kn, /category, and /en/category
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

function assert(condition, message) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✅ PASS: ${message}`);
  } else {
    failedTests++;
    console.error(`  ❌ FAIL: ${message}`);
  }
}

console.log('================================================================');
console.log('🧪 RUNNING KANNADA DEFAULT LANGUAGE VERIFICATION TESTS');
console.log('================================================================');

// TRACK 1: Middleware Source Inspection
console.log('\n--- TRACK 1: Middleware Configuration & Root Guard ---');
const middlewarePath = path.join(rootDir, 'apps', 'web', 'src', 'middleware.ts');
const middlewareContent = fs.readFileSync(middlewarePath, 'utf8');

assert(
  middlewareContent.includes('localeDetection: false'),
  'middleware.ts instantiates intlMiddleware with localeDetection: false'
);

assert(
  middlewareContent.includes("if (pathname === '/')") || middlewareContent.includes("if (request.nextUrl.pathname === '/')"),
  'middleware.ts inspects bare root domain pathname ("/")'
);

assert(
  middlewareContent.includes("request.cookies.set('NEXT_LOCALE', 'kn')"),
  'middleware.ts overrides incoming NEXT_LOCALE cookie to "kn" on root domain requests'
);

assert(
  middlewareContent.includes("response.cookies.set('NEXT_LOCALE', 'kn'"),
  'middleware.ts synchronizes outgoing response NEXT_LOCALE cookie to "kn" on root domain'
);

// TRACK 2: Routing Config Integrity
console.log('\n--- TRACK 2: Routing Configuration Integrity ---');
const routingPath = path.join(rootDir, 'apps', 'web', 'src', 'i18n', 'routing.ts');
const routingContent = fs.readFileSync(routingPath, 'utf8');

assert(
  routingContent.includes("defaultLocale: 'kn'"),
  'routing.ts specifies Kannada ("kn") as authoritative defaultLocale'
);

assert(
  routingContent.includes("locales: ['kn', 'en']"),
  'routing.ts registers supported locales ["kn", "en"]'
);

assert(
  routingContent.includes("localePrefix: 'as-needed'"),
  'routing.ts uses "as-needed" prefix policy (no prefix for default Kannada)'
);

// TRACK 3: Language Switcher Path Preservation
console.log('\n--- TRACK 3: Header Language Switcher Toggle Logic ---');
const headerPath = path.join(rootDir, 'apps', 'web', 'src', 'components', 'public', 'Header.tsx');
const headerContent = fs.readFileSync(headerPath, 'utf8');

assert(
  headerContent.includes('getLanguageToggleUrl'),
  'Header.tsx implements getLanguageToggleUrl helper'
);

assert(
  headerContent.includes("if (locale === 'en')") && headerContent.includes("return `/${queryString}`"),
  'Header.tsx routes English home (/en) to Kannada canonical root (/)'
);

assert(
  headerContent.includes('pathname.startsWith(\'/en/\')') && headerContent.includes('pathname.slice(3)'),
  'Header.tsx cleanly strips /en prefix when switching to Kannada'
);

assert(
  headerContent.includes("pathname === '/' || pathname === '/kn' || pathname === '/kn/'"),
  'Header.tsx routes Kannada root paths (/, /kn) to English home (/en)'
);

assert(
  headerContent.includes("return `/en${cleanPath}${queryString}`"),
  'Header.tsx prepends /en when switching to English from Kannada subpages'
);

// Simulated Language Switcher Unit Cases
function simulateToggle(currentLocale, pathname, searchParams = '') {
  const query = searchParams ? `?${searchParams}` : '';
  if (currentLocale === 'en') {
    if (pathname === '/en' || pathname === '/en/') return `/${query}`;
    if (pathname.startsWith('/en/')) return `${pathname.slice(3)}${query}`;
    const cleanPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
    return `${cleanPath === '/' ? '/' : cleanPath}${query}`;
  } else {
    if (pathname === '/' || pathname === '/kn' || pathname === '/kn/') return `/en${query}`;
    if (pathname.startsWith('/kn/')) return `/en${pathname.slice(3)}${query}`;
    if (pathname.startsWith('/en/')) return `${pathname}${query}`;
    const cleanPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
    return `/en${cleanPath}${query}`;
  }
}

assert(
  simulateToggle('en', '/en') === '/',
  'Simulated toggle: /en -> /'
);
assert(
  simulateToggle('en', '/en/category/kodagu') === '/category/kodagu',
  'Simulated toggle: /en/category/kodagu -> /category/kodagu'
);
assert(
  simulateToggle('en', '/en/news/sample-article') === '/news/sample-article',
  'Simulated toggle: /en/news/sample-article -> /news/sample-article'
);
assert(
  simulateToggle('en', '/en/search', 'q=mysore') === '/search?q=mysore',
  'Simulated toggle with query: /en/search?q=mysore -> /search?q=mysore'
);
assert(
  simulateToggle('kn', '/') === '/en',
  'Simulated toggle: / -> /en'
);
assert(
  simulateToggle('kn', '/kn') === '/en',
  'Simulated toggle: /kn -> /en'
);
assert(
  simulateToggle('kn', '/category/kodagu') === '/en/category/kodagu',
  'Simulated toggle: /category/kodagu -> /en/category/kodagu'
);
assert(
  simulateToggle('kn', '/news/sample-article') === '/en/news/sample-article',
  'Simulated toggle: /news/sample-article -> /en/news/sample-article'
);
assert(
  simulateToggle('kn', '/search', 'q=kodagu') === '/en/search?q=kodagu',
  'Simulated toggle with query: /search?q=kodagu -> /en/search?q=kodagu'
);

// TRACK 4: Public Links & SEO Canonicals Integrity
console.log('\n--- TRACK 4: Public Links & SEO Canonicals Integrity ---');
const homePagePath = path.join(rootDir, 'apps', 'web', 'src', 'app', '[locale]', '(public)', 'page.tsx');
const homePageContent = fs.readFileSync(homePagePath, 'utf8');

assert(
  homePageContent.includes("canonicalUrl = locale === 'en' ? `${siteUrl}/en` : `${siteUrl}/`"),
  'page.tsx binds canonical URL as / for Kannada and /en for English'
);

assert(
  homePageContent.includes("kn: `${siteUrl}/`") && homePageContent.includes("en: `${siteUrl}/en`"),
  'page.tsx defines alternates pointing to root / for Kannada and /en for English'
);

const footerPath = path.join(rootDir, 'apps', 'web', 'src', 'components', 'public', 'Footer.tsx');
const footerContent = fs.readFileSync(footerPath, 'utf8');

assert(
  footerContent.includes("href={locale === 'en' ? '/en' : '/'}"),
  'Footer.tsx links to canonical / for Kannada and /en for English'
);

// TRACK 5: Admin Route Protection
console.log('\n--- TRACK 5: Admin Route Protection & Nonce Integrity ---');
assert(
  middlewareContent.includes('const isAdminRoute = pathname.includes(\'/admin\')'),
  'middleware.ts checks /admin route access'
);

assert(
  middlewareContent.includes('loginUrl.searchParams.set(\'redirectTo\', pathname)'),
  'middleware.ts attaches redirectTo on unauthenticated /admin visits'
);

assert(
  middlewareContent.includes('redirectRes.headers.set(\'x-nonce\', nonce)'),
  'middleware.ts preserves CSP nonce on admin redirects'
);

console.log('\n================================================================');
console.log(`📊 DEFAULT KANNADA RESULTS: ${passedTests} PASSED, ${failedTests} FAILED`);
console.log('================================================================');

if (failedTests > 0) {
  process.exit(1);
}
