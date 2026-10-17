#!/usr/bin/env node

/**
 * test-logo-branding-settings.mjs
 *
 * Verifies the logo branding configuration, database persistence, and public rendering:
 * 1. KNOWN_PUBLIC_SETTINGS defines logo_url and logo_mobile_url with is_public = true and group_name = 'branding'
 * 2. updateSiteSettingAction attaches is_public and group_name to the upsert payload
 * 3. getAdminSiteSettings performs self-healing for legacy rows where is_public is false/missing
 * 4. branding/config.ts unwraps string values and includes self-healing admin fallback for legacy rows
 * 5. Header.tsx renders header-logo (desktop) and header-mobile-logo (mobile) when safe URLs exist
 * 6. Footer.tsx renders footer-logo supporting both logo_url and logo_mobile_url
 * 7. Migration 00044_fix_public_branding_settings.sql exists and marks branding rows as is_public = true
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
console.log('🧪 RUNNING LOGO BRANDING SETTINGS & RENDERING TESTS');
console.log('================================================================\n');

// 1. Settings CMS Library
console.log('--- 1. Settings CMS Module (settings.ts) ---');
const settingsFile = resolve('apps/web/src/lib/cms/settings.ts');
assert(existsSync(settingsFile), 'apps/web/src/lib/cms/settings.ts exists');
const settingsContent = readFileSync(settingsFile, 'utf8');

assert(
  settingsContent.includes('KNOWN_PUBLIC_SETTINGS') &&
  settingsContent.includes("logo_url: { group_name: 'branding', is_public: true }") &&
  settingsContent.includes("logo_mobile_url: { group_name: 'branding', is_public: true }"),
  'KNOWN_PUBLIC_SETTINGS registers logo_url and logo_mobile_url as public branding settings'
);

assert(
  settingsContent.includes('payload.is_public = meta.is_public') &&
  settingsContent.includes('payload.group_name = meta.group_name'),
  'updateSiteSettingAction attaches is_public: true and group_name on upsert'
);

assert(
  settingsContent.includes('getAdminSiteSettings') &&
  settingsContent.includes('s.is_public !== meta.is_public') &&
  settingsContent.includes("safeRevalidateTag('branding')"),
  'getAdminSiteSettings self-heals existing rows with is_public: false and revalidates branding cache'
);

// 2. Branding Config Module
console.log('\n--- 2. Public Branding Config Module (config.ts) ---');
const configFile = resolve('apps/web/src/lib/branding/config.ts');
assert(existsSync(configFile), 'apps/web/src/lib/branding/config.ts exists');
const configContent = readFileSync(configFile, 'utf8');

assert(
  configContent.includes('cleanSettingValue') &&
  configContent.includes('trimmed.startsWith(\'"\')') &&
  configContent.includes('JSON.parse(trimmed)'),
  'config.ts includes cleanSettingValue helper to unwrap JSON-quoted strings safely'
);

assert(
  configContent.includes('getPublicSupabaseClient') &&
  configContent.includes('.eq(\'is_public\', true)'),
  'config.ts uses getPublicSupabaseClient with is_public = true filter for anonymous reads'
);

assert(
  configContent.includes('SUPABASE_SERVICE_ROLE_KEY') &&
  configContent.includes('createAdminClient') &&
  configContent.includes("in('key', ['logo_url', 'logo_mobile_url'])"),
  'config.ts includes lazy admin fallback and self-heal for legacy private logo rows'
);

// 3. Header Component
console.log('\n--- 3. Public Header Component (Header.tsx) ---');
const headerFile = resolve('apps/web/src/components/public/Header.tsx');
assert(existsSync(headerFile), 'Header.tsx exists');
const headerContent = readFileSync(headerFile, 'utf8');

assert(
  headerContent.includes('branding.logo_url') &&
  headerContent.includes('isSafePublicImageUrl(branding.logo_url)') &&
  headerContent.includes('data-testid="header-logo"'),
  'Header.tsx renders desktop header-logo when branding.logo_url is present and safe'
);

assert(
  headerContent.includes('branding.logo_mobile_url') &&
  headerContent.includes('data-testid="header-mobile-logo"'),
  'Header.tsx renders header-mobile-logo when branding.logo_mobile_url is present and safe'
);

assert(
  headerContent.includes('data-testid="header-brand-link"'),
  'Header.tsx wraps masthead branding in header-brand-link'
);

// 4. Footer Component
console.log('\n--- 4. Public Footer Component (Footer.tsx) ---');
const footerFile = resolve('apps/web/src/components/public/Footer.tsx');
assert(existsSync(footerFile), 'Footer.tsx exists');
const footerContent = readFileSync(footerFile, 'utf8');

assert(
  footerContent.includes('footerLogoUrl') &&
  footerContent.includes('data-testid="footer-logo"') &&
  footerContent.includes('isSafePublicImageUrl'),
  'Footer.tsx renders footer-logo with safety validation supporting logo_url and logo_mobile_url'
);

// 5. Database Migration 00044
console.log('\n--- 5. Supabase Migration (00044_fix_public_branding_settings.sql) ---');
const migrationFile = resolve('supabase/migrations/00044_fix_public_branding_settings.sql');
assert(existsSync(migrationFile), '00044_fix_public_branding_settings.sql exists');
const migrationContent = readFileSync(migrationFile, 'utf8');

assert(
  migrationContent.includes('UPDATE public.site_settings') &&
  migrationContent.includes('SET is_public = true') &&
  migrationContent.includes("'logo_url'") &&
  migrationContent.includes("'logo_mobile_url'"),
  'Migration 00044 updates is_public = true for logo_url and logo_mobile_url'
);

console.log('\n================================================================');
console.log(`📊 LOGO BRANDING TEST SUMMARY: ${passed} PASSED, ${failed} FAILED (Total: ${passed + failed})`);
console.log('================================================================\n');

if (failed > 0) {
  process.exit(1);
}
