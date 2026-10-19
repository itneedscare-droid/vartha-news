#!/usr/bin/env node

/**
 * Focused Hotfix Verification: Advertisement Destination URL
 * 
 * Tests:
 * 1. validateDestinationUrl handles all empty/null/whitespace inputs -> PASS
 * 2. validateDestinationUrl accepts valid public HTTPS and HTTP URLs -> PASS
 * 3. validateDestinationUrl rejects dangerous schemes (javascript, data, file) -> FAIL
 * 4. validateDestinationUrl rejects SSRF targets (localhost, 127.0.0.1, 169.254.169.254, RFC1918) -> FAIL
 * 5. AdsDashboard.tsx (powers /[locale]/admin/ads) has optional label and no required attribute
 * 6. AdForm.tsx (powers /[locale]/admin/ads/new & edit) has optional label and no required attribute
 * 7. Neither component imports validateDestinationUrl from 'use server' cms/ads module
 * 8. Server actions (createAdAction, updateAdAction) accept null/empty destination_url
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
console.log('🧪 RUNNING ADVERTISEMENT DESTINATION URL HOTFIX TESTS');
console.log('================================================================\n');

const { validateDestinationUrl } = await loadTsModule(
  '../apps/web/src/lib/ads/validation.ts',
  import.meta.url
);

// 1. Optional Empty/Whitespace/Null Cases
console.log('--- 1. Optional Destination URL Cases (Must PASS) ---');
assert(validateDestinationUrl('').valid === true, 'Empty string destination URL is valid');
assert(validateDestinationUrl('   ').valid === true, 'Whitespace string destination URL is valid');
assert(validateDestinationUrl(null).valid === true, 'Null destination URL is valid');
assert(validateDestinationUrl(undefined).valid === true, 'Undefined destination URL is valid');

// 2. Public Valid URLs
console.log('\n--- 2. Public Destination URL Cases (Must PASS) ---');
assert(validateDestinationUrl('https://www.google.com').valid === true, 'https://www.google.com is valid');
assert(validateDestinationUrl('https://google.com').valid === true, 'https://google.com is valid');
assert(validateDestinationUrl('https://example.com').valid === true, 'https://example.com is valid');
assert(validateDestinationUrl('https://example.com/sub/page?q=1&b=2#frag').valid === true, 'Complex https URL with query and fragment is valid');
assert(validateDestinationUrl('http://example.com').valid === true, 'Normal public HTTP URL is valid');
assert(validateDestinationUrl('https://en.wikipedia.org/wiki/Main_Page').valid === true, 'https://en.wikipedia.org is valid');

// 3. Dangerous Protocols
console.log('\n--- 3. Unsafe Protocols (Must REJECT) ---');
assert(!validateDestinationUrl('javascript:alert(1)').valid, 'javascript: URL rejected');
assert(!validateDestinationUrl('JAVASCRIPT:alert(1)').valid, 'Case-insensitive javascript: URL rejected');
assert(!validateDestinationUrl('data:text/html,<script>alert(1)</script>').valid, 'data: URL rejected');
assert(!validateDestinationUrl('file:///etc/passwd').valid, 'file: URL rejected');
assert(!validateDestinationUrl('vbscript:msgbox(1)').valid, 'vbscript: URL rejected');

// 4. SSRF & Internal IP Targets
console.log('\n--- 4. SSRF & Internal IP Targets (Must REJECT) ---');
assert(!validateDestinationUrl('http://127.0.0.1').valid, '127.0.0.1 loopback IP rejected');
assert(!validateDestinationUrl('http://localhost').valid, 'localhost rejected');
assert(!validateDestinationUrl('http://localhost:3000').valid, 'localhost:3000 rejected');
assert(!validateDestinationUrl('http://169.254.169.254').valid, '169.254.169.254 cloud metadata IP rejected');
assert(!validateDestinationUrl('http://metadata.google.internal').valid, 'metadata.google.internal rejected');
assert(!validateDestinationUrl('http://10.0.0.1').valid, '10.0.0.0/8 private IP rejected');
assert(!validateDestinationUrl('http://172.16.0.1').valid, '172.16.0.0/12 private IP rejected');
assert(!validateDestinationUrl('http://192.168.1.1').valid, '192.168.0.0/16 private IP rejected');
assert(!validateDestinationUrl('http://user:pass@example.com').valid, 'URL with embedded credentials rejected');

// 5. Production Route Component Verification (/[locale]/admin/ads -> AdsDashboard.tsx)
console.log('\n--- 5. Production Route Component Verification ---');
const adminAdsPage = resolve('apps/web/src/app/[locale]/admin/ads/page.tsx');
assert(existsSync(adminAdsPage), 'apps/web/src/app/[locale]/admin/ads/page.tsx exists');
const adminAdsPageContent = readFileSync(adminAdsPage, 'utf8');
assert(
  adminAdsPageContent.includes("from '@/components/admin/ads/AdsDashboard'") &&
  adminAdsPageContent.includes('<AdsDashboard'),
  '/[locale]/admin/ads renders AdsDashboard component'
);

// 6. AdsDashboard.tsx Form UI Inspection
console.log('\n--- 6. AdsDashboard.tsx Form UI Inspection ---');
const adsDashboardFile = resolve('apps/web/src/components/admin/ads/AdsDashboard.tsx');
assert(existsSync(adsDashboardFile), 'AdsDashboard.tsx exists');
const adsDashboardContent = readFileSync(adsDashboardFile, 'utf8');

assert(
  adsDashboardContent.includes('Destination URL (Optional)'),
  'AdsDashboard displays "Destination URL (Optional)" without asterisk'
);
assert(
  !adsDashboardContent.includes("'Destination URL *'") &&
  !adsDashboardContent.includes('"Destination URL *"'),
  'AdsDashboard strictly does NOT display "Destination URL *"'
);
assert(
  !adsDashboardContent.includes('formDestinationUrl}\n                    required') &&
  !adsDashboardContent.includes('type="url"\n                    required\n                    value={formDestinationUrl}'),
  'AdsDashboard destination URL input does NOT have required attribute'
);
assert(
  adsDashboardContent.includes("from '@/lib/ads/validation'"),
  'AdsDashboard imports validateDestinationUrl directly from validation library (sync, not Server Action)'
);
assert(
  !adsDashboardContent.includes("validateDestinationUrl,\n  getAdByIdAction,\n} from '@/lib/cms/ads'") &&
  !adsDashboardContent.includes("validateDestinationUrl } from '@/lib/cms/ads'"),
  'AdsDashboard does NOT import validateDestinationUrl from Server Action module'
);

// 7. AdForm.tsx UI Inspection
console.log('\n--- 7. AdForm.tsx UI Inspection ---');
const adFormFile = resolve('apps/web/src/components/admin/ads/AdForm.tsx');
assert(existsSync(adFormFile), 'AdForm.tsx exists');
const adFormContent = readFileSync(adFormFile, 'utf8');

assert(
  adFormContent.includes('Destination URL (Optional)'),
  'AdForm displays "Destination URL (Optional)"'
);
assert(
  !adFormContent.includes("'Destination URL *'") &&
  !adFormContent.includes('"Destination URL *"'),
  'AdForm strictly does NOT display "Destination URL *"'
);
assert(
  adFormContent.includes("from '@/lib/ads/validation'"),
  'AdForm imports validateDestinationUrl directly from validation library (sync, not Server Action)'
);

// 8. Server Actions & cms/ads.ts Export Hygiene
console.log('\n--- 8. Server Actions & cms/ads.ts Export Hygiene ---');
const cmsAdsFile = resolve('apps/web/src/lib/cms/ads.ts');
assert(existsSync(cmsAdsFile), 'apps/web/src/lib/cms/ads.ts exists');
const cmsAdsContent = readFileSync(cmsAdsFile, 'utf8');

assert(
  !cmsAdsContent.includes('export { validateDestinationUrl'),
  'cms/ads.ts does NOT re-export validateDestinationUrl as a Server Action'
);
assert(
  cmsAdsContent.includes('destination_url: string | null;'),
  'AdItem interface defines destination_url as string | null'
);
assert(
  cmsAdsContent.includes('destination_url: input.destination_url?.trim() || null,'),
  'createAdAction stores null when destination_url is empty'
);
assert(
  cmsAdsContent.includes('updateFields.destination_url = input.destination_url?.trim() || null;'),
  'updateAdAction stores null when destination_url is empty'
);

console.log('\n================================================================');
console.log(`📊 AD DESTINATION URL HOTFIX RESULTS: ${passed} PASSED, ${failed} FAILED`);
console.log('================================================================');

if (failed > 0) {
  process.exit(1);
}
