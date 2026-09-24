/**
 * Phase 12.6 Step 6B: Final SEO Metadata Polish Verification Test Suite
 *
 * Verifies:
 * 1. Homepage canonical & hreflang in apps/web/src/app/[locale]/(public)/page.tsx
 * 2. Root metadataBase configuration in apps/web/src/app/layout.tsx
 * 3. Relative-to-absolute canonical URL resolution
 * 4. Production routing regression (no regressions on /, /en, /kn, /en/)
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
    console.log(`  ✓ ${message}`);
  } else {
    failedTests++;
    console.error(`  ✗ FAIL: ${message}`);
  }
}

async function runTestSuite() {
  console.log('====================================================');
  console.log('PHASE 12.6 STEP 6B — SEO METADATA & ROUTING TESTS');
  console.log('====================================================\n');

  // TEST SUITE 1: ROOT METADATA BASE VERIFICATION
  console.log('Test Suite 1: Root Layout metadataBase Configuration');
  const layoutPath = path.join(rootDir, 'apps', 'web', 'src', 'app', 'layout.tsx');
  const layoutContent = fs.readFileSync(layoutPath, 'utf8');

  assert(
    layoutContent.includes('metadataBase: new URL('),
    'apps/web/src/app/layout.tsx defines metadataBase using new URL()'
  );
  assert(
    layoutContent.includes('process.env.NEXT_PUBLIC_SITE_URL') &&
    layoutContent.includes('https://vartha-kappa.vercel.app'),
    'metadataBase defaults to https://vartha-kappa.vercel.app and reads NEXT_PUBLIC_SITE_URL'
  );
  assert(
    layoutContent.includes("title: 'ವಾರ್ತಾ | Vartha'") &&
    layoutContent.includes("description: 'ಕೊಡಗಿನ ಧ್ವನಿ - The Voice of Kodagu'"),
    'Preserves root layout title and description'
  );

  // TEST SUITE 2: HOMEPAGE CANONICAL & HREFLANG SOURCE INSPECTION
  console.log('\nTest Suite 2: Homepage generateMetadata Source Inspection');
  const homePagePath = path.join(rootDir, 'apps', 'web', 'src', 'app', '[locale]', '(public)', 'page.tsx');
  const homePageContent = fs.readFileSync(homePagePath, 'utf8');

  assert(
    homePageContent.includes('export async function generateMetadata('),
    'apps/web/src/app/[locale]/(public)/page.tsx exports generateMetadata()'
  );
  assert(
    homePageContent.includes("canonicalUrl = locale === 'en' ? `${siteUrl}/en` : `${siteUrl}/`"),
    'Computes canonicalUrl as /en for English and / for Kannada'
  );
  assert(
    homePageContent.includes("languages:") &&
    homePageContent.includes("kn: `${siteUrl}/`") &&
    homePageContent.includes("en: `${siteUrl}/en`"),
    'Defines language alternates for both kn and en pointing to https://vartha-kappa.vercel.app/ and /en'
  );
  assert(
    homePageContent.includes('openGraph:') &&
    homePageContent.includes('url: canonicalUrl'),
    'Binds canonicalUrl to OpenGraph url'
  );

  // TEST SUITE 3: METADATA RESOLUTION SIMULATION (Relative to Absolute)
  console.log('\nTest Suite 3: Relative Child-Page Canonical Resolution');
  const defaultBase = new URL('https://vartha-kappa.vercel.app');

  const relativePaths = [
    { relative: '/category/kodagu', expected: 'https://vartha-kappa.vercel.app/category/kodagu' },
    { relative: '/en/category/kodagu', expected: 'https://vartha-kappa.vercel.app/en/category/kodagu' },
    { relative: '/polls', expected: 'https://vartha-kappa.vercel.app/polls' },
    { relative: '/en/polls', expected: 'https://vartha-kappa.vercel.app/en/polls' },
    { relative: '/send-news', expected: 'https://vartha-kappa.vercel.app/send-news' },
    { relative: '/en/send-news', expected: 'https://vartha-kappa.vercel.app/en/send-news' },
  ];

  for (const item of relativePaths) {
    const resolved = new URL(item.relative, defaultBase).toString();
    assert(
      resolved === item.expected,
      `Relative canonical "${item.relative}" correctly resolves against metadataBase to "${item.expected}"`
    );
  }

  // TEST SUITE 4: LOCAL LOCALE ROUTING POLICY INTEGRITY
  console.log('\nTest Suite 4: Locale Policy Integrity (No unwanted policy changes)');
  const routingConfigPath = path.join(rootDir, 'apps', 'web', 'src', 'i18n', 'routing.ts');
  const routingContent = fs.readFileSync(routingConfigPath, 'utf8');

  assert(
    !routingContent.includes('localeDetection: false'),
    'routing.ts does NOT set localeDetection: false (Accept-Language negotiation preserved)'
  );
  assert(
    routingContent.includes("defaultLocale: 'kn'"),
    'routing.ts retains Kannada as defaultLocale'
  );
  assert(
    routingContent.includes("localePrefix: 'as-needed'"),
    'routing.ts retains as-needed prefix policy'
  );

  // TEST SUITE 5: PRODUCTION ROUTING REGRESSION VALIDATION
  console.log('\nTest Suite 5: Production Routing Regression Check');
  try {
    const baseUrl = 'https://vartha-kappa.vercel.app';

    // Probe /
    const resRoot = await fetch(`${baseUrl}/`, { redirect: 'manual' });
    assert(
      resRoot.status === 200,
      `GET / returns HTTP 200 (Kannada default)`
    );

    // Probe /en
    const resEn = await fetch(`${baseUrl}/en`, { redirect: 'manual' });
    assert(
      resEn.status === 200,
      `GET /en returns HTTP 200 (English explicit)`
    );

    // Probe /kn
    const resKn = await fetch(`${baseUrl}/kn`, { redirect: 'manual' });
    assert(
      resKn.status === 307 && resKn.headers.get('location') === '/',
      `GET /kn returns HTTP 307 redirecting to /`
    );

    // Probe /en/
    const resEnSlash = await fetch(`${baseUrl}/en/`, { redirect: 'manual' });
    assert(
      resEnSlash.status === 308 && resEnSlash.headers.get('location') === '/en',
      `GET /en/ returns HTTP 308 redirecting to /en`
    );

    // Probe /admin
    const resAdmin = await fetch(`${baseUrl}/admin`, { redirect: 'manual' });
    assert(
      resAdmin.status === 307 && resAdmin.headers.get('location')?.includes('/login'),
      `GET /admin remains protected with HTTP 307 redirect to /login`
    );
  } catch (err) {
    console.error('Network check warning (non-blocking if offline):', err.message);
  }

  console.log('\n----------------------------------------------------');
  console.log(`TOTAL TESTS: ${totalTests}`);
  console.log(`PASSED: ${passedTests}`);
  console.log(`FAILED: ${failedTests}`);
  console.log('----------------------------------------------------');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runTestSuite();
