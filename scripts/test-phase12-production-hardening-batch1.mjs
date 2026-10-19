#!/usr/bin/env node

/**
 * test-phase12-production-hardening-batch1.mjs
 *
 * Verifies Phase 12 Production Hardening Batch 1:
 * 1. Content Security Policy allows https://i.ytimg.com in img-src
 * 2. .env.example documents NEXT_PUBLIC_TURNSTILE_SITE_KEY
 * 3. Public layout includes accessible skip-to-content link and id="main-content"
 * 4. HeroFeaturedRotator respects prefers-reduced-motion
 * 5. GitHub Actions CI workflow exists and defines valid test & build pipeline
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
console.log('🧪 RUNNING PHASE 12 PRODUCTION HARDENING BATCH 1 TESTS');
console.log('================================================================\n');

// -----------------------------------------------------------------------------
// 1. YouTube Live Studio Thumbnail CSP Directive
// -----------------------------------------------------------------------------
console.log('--- 1. Content Security Policy: YouTube Live Thumbnail Support ---');
const middlewareFile = resolve('apps/web/src/middleware.ts');
assert(existsSync(middlewareFile), 'apps/web/src/middleware.ts exists');
const middlewareContent = readFileSync(middlewareFile, 'utf8');

assert(
  middlewareContent.includes("https://i.ytimg.com"),
  'middleware.ts includes https://i.ytimg.com in Content-Security-Policy directives'
);

const imgSrcMatch = middlewareContent.match(/img-src[^;]+/);
assert(
  Boolean(imgSrcMatch && imgSrcMatch[0].includes('https://i.ytimg.com')),
  'img-src directive explicitly contains https://i.ytimg.com for studio thumbnails'
);

assert(
  Boolean(imgSrcMatch && imgSrcMatch[0].includes('https://*.supabase.co')),
  'img-src directive preserves Supabase storage domain'
);

assert(
  Boolean(imgSrcMatch && imgSrcMatch[0].includes('https://images.unsplash.com')),
  'img-src directive preserves Unsplash domain'
);

assert(
  Boolean(imgSrcMatch && imgSrcMatch[0].includes('https://img.youtube.com')),
  'img-src directive preserves legacy img.youtube.com domain'
);

// -----------------------------------------------------------------------------
// 2. Cloudflare Turnstile Environment Variable Documentation
// -----------------------------------------------------------------------------
console.log('\n--- 2. Turnstile Environment Documentation ---');
const envExampleFile = resolve('.env.example');
assert(existsSync(envExampleFile), '.env.example exists');
const envExampleContent = readFileSync(envExampleFile, 'utf8');

assert(
  envExampleContent.includes('NEXT_PUBLIC_TURNSTILE_SITE_KEY='),
  '.env.example documents NEXT_PUBLIC_TURNSTILE_SITE_KEY'
);

assert(
  envExampleContent.includes('TURNSTILE_SECRET_KEY='),
  '.env.example retains TURNSTILE_SECRET_KEY'
);

// -----------------------------------------------------------------------------
// 3. Accessible Skip-to-Content Navigation
// -----------------------------------------------------------------------------
console.log('\n--- 3. Accessible Skip-to-Content Navigation ---');
const layoutFile = resolve('apps/web/src/app/[locale]/(public)/layout.tsx');
assert(existsSync(layoutFile), 'apps/web/src/app/[locale]/(public)/layout.tsx exists');
const layoutContent = readFileSync(layoutFile, 'utf8');

assert(
  layoutContent.includes('href="#main-content"'),
  'Public layout renders an anchor linking to #main-content'
);

assert(
  layoutContent.includes('sr-only') && layoutContent.includes('focus:not-sr-only'),
  'Skip link uses sr-only and focus:not-sr-only for keyboard-only visibility'
);

assert(
  layoutContent.includes('id="main-content"'),
  'Main container specifies id="main-content" target'
);

assert(
  layoutContent.includes('tabIndex={-1}'),
  'Main container sets tabIndex={-1} for cross-browser keyboard focus receipt'
);

assert(
  layoutContent.includes('ಮುಖ್ಯ ವಿಷಯಕ್ಕೆ ತೆರಳಿ') && layoutContent.includes('Skip to main content'),
  'Skip link is localized with Kannada and English text'
);

// -----------------------------------------------------------------------------
// 4. Reduced-Motion Preferences in HeroFeaturedRotator
// -----------------------------------------------------------------------------
console.log('\n--- 4. Reduced-Motion Preferences in HeroFeaturedRotator ---');
const rotatorFile = resolve('apps/web/src/components/public/HeroFeaturedRotator.tsx');
assert(existsSync(rotatorFile), 'HeroFeaturedRotator.tsx exists');
const rotatorContent = readFileSync(rotatorFile, 'utf8');

assert(
  rotatorContent.includes('(prefers-reduced-motion: reduce)'),
  'HeroFeaturedRotator queries prefers-reduced-motion media query'
);

assert(
  rotatorContent.includes('prefersReducedMotion'),
  'HeroFeaturedRotator tracks prefersReducedMotion state'
);

assert(
  rotatorContent.includes('isPaused || prefersReducedMotion'),
  'HeroFeaturedRotator disables automatic interval timer when reduced motion is preferred'
);

assert(
  rotatorContent.includes('handleNext') && rotatorContent.includes('handlePrev'),
  'HeroFeaturedRotator preserves manual carousel navigation'
);

// -----------------------------------------------------------------------------
// 5. GitHub Actions CI Workflow Definition
// -----------------------------------------------------------------------------
console.log('\n--- 5. GitHub Actions CI Workflow ---');
const ciFile = resolve('.github/workflows/ci.yml');
assert(existsSync(ciFile), '.github/workflows/ci.yml exists');
if (existsSync(ciFile)) {
  const ciContent = readFileSync(ciFile, 'utf8');
  assert(ciContent.includes('name:'), 'ci.yml defines workflow name');
  assert(ciContent.includes('pull_request:'), 'ci.yml triggers on pull_request');
  assert(ciContent.includes('push:'), 'ci.yml triggers on push');
  assert(ciContent.includes('npm run type-check'), 'ci.yml includes type-check step');
  assert(ciContent.includes('npm run lint'), 'ci.yml includes lint step');
  assert(ciContent.includes('npm run build'), 'ci.yml includes production build step');
  assert(ciContent.includes('apps/reporter_app'), 'ci.yml configures correct Flutter project path (apps/reporter_app)');
  assert(!ciContent.includes('apps/mobile'), 'ci.yml does not use incorrect apps/mobile path');
  assert(ciContent.includes('flutter analyze') && ciContent.includes('flutter test'), 'ci.yml runs flutter analyze and test');
}

// -----------------------------------------------------------------------------
// 6. CI Reproducibility Fixes (Node 20 TS Loader & Flutter Assets)
// -----------------------------------------------------------------------------
console.log('\n--- 6. CI Reproducibility Fixes ---');
const loaderFile = resolve('scripts/lib/load-ts.mjs');
assert(existsSync(loaderFile), 'scripts/lib/load-ts.mjs portable TypeScript loader exists');
if (existsSync(loaderFile)) {
  const loaderContent = readFileSync(loaderFile, 'utf8');
  assert(loaderContent.includes('export async function loadTsModule'), 'load-ts.mjs exports loadTsModule');
}

const pubspecFile = resolve('apps/reporter_app/pubspec.yaml');
assert(existsSync(pubspecFile), 'apps/reporter_app/pubspec.yaml exists');
if (existsSync(pubspecFile)) {
  const pubspecContent = readFileSync(pubspecFile, 'utf8');
  assert(!pubspecContent.includes('assets/branding/'), 'pubspec.yaml does not reference absent assets/branding/ directory');
}

console.log('\n================================================================');
console.log(`📊 PHASE 12 BATCH 1 RESULTS: ${passed} PASSED, ${failed} FAILED`);
console.log('================================================================\n');

if (failed > 0) {
  process.exit(1);
}
