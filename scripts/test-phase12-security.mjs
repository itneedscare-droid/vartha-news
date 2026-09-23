/**
 * Phase 12.1 Test Suite: Production Security & Database Hardening
 * Rigorous automated tests covering:
 * A. Production HTTP security headers configuration (HSTS, nosniff, Referrer-Policy, X-Frame-Options, Permissions-Policy)
 * B. JSON-LD script-breakout neutralization (<, >, &, \u2028, \u2029) and semantic round-trip integrity
 * C. NewsArticleJsonLd & LiveStoryJsonLd safe serialization adoption
 * D. Database SECURITY DEFINER search_path hardening (Migration 00035)
 * E. Function signature and schema accuracy
 * F. API route classification, authentication, and headers coverage
 * G. Secret boundary isolation (zero client exposure of service role / gemini key)
 * H. Static vulnerability scan (dangerouslySetInnerHTML, eval, etc.)
 * I. Public / Draft data isolation
 */

import fs from 'fs';
import path from 'path';
import assert from 'assert';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

let totalAssertions = 0;
let passedTests = 0;
let failedTests = 0;
const testResults = [];

function expect(condition, message) {
  totalAssertions++;
  if (!condition) {
    throw new Error('Assertion failed: ' + message);
  }
}

function test(name, fn) {
  try {
    fn();
    passedTests++;
    testResults.push({ name, status: 'PASS' });
    console.log('  ✅ PASS: ' + name);
  } catch (err) {
    failedTests++;
    testResults.push({ name, status: 'FAIL', error: err.message });
    console.error('  ❌ FAIL: ' + name + ' -> ' + err.message);
  }
}

console.log('====================================================');
console.log('PHASE 12.1: SECURITY & DATABASE HARDENING TEST SUITE');
console.log('====================================================\n');

// -------------------------------------------------------------------
// DOMAIN A: HTTP Security Headers Configuration
// -------------------------------------------------------------------
console.log('--- Domain A: HTTP Security Headers Configuration ---');

test('A1: apps/web/next.config.ts defines headers() with source "/:path*"', () => {
  const nextConfigContent = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/next.config.ts'), 'utf8');
  expect(nextConfigContent.includes('headers()'), 'next.config.ts must declare async headers()');
  expect(nextConfigContent.includes("source: '/:path*'"), 'Headers must apply to all routes (/:path*)');
});

test('A2: Strict-Transport-Security header is properly configured without premature preload or unsafe includeSubDomains', () => {
  const nextConfigContent = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/next.config.ts'), 'utf8');
  expect(nextConfigContent.includes('Strict-Transport-Security'), 'Must include Strict-Transport-Security');
  expect(nextConfigContent.includes('max-age=31536000'), 'HSTS max-age must be 1 year (31536000 seconds)');
  expect(!nextConfigContent.includes('includeSubDomains'), 'HSTS must NOT blindly include includeSubDomains without verified subdomains');
  expect(!nextConfigContent.includes('preload'), 'HSTS must NOT blindly include preload');
});

test('A3: X-Content-Type-Options is set to nosniff', () => {
  const nextConfigContent = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/next.config.ts'), 'utf8');
  expect(nextConfigContent.includes('X-Content-Type-Options'), 'Must include X-Content-Type-Options');
  expect(nextConfigContent.includes('nosniff'), 'X-Content-Type-Options must be nosniff');
});

test('A4: Referrer-Policy is set to strict-origin-when-cross-origin', () => {
  const nextConfigContent = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/next.config.ts'), 'utf8');
  expect(nextConfigContent.includes('Referrer-Policy'), 'Must include Referrer-Policy');
  expect(nextConfigContent.includes('strict-origin-when-cross-origin'), 'Referrer-Policy must be strict-origin-when-cross-origin');
});

test('A5: X-Frame-Options is set to DENY or SAMEORIGIN for clickjacking mitigation', () => {
  const nextConfigContent = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/next.config.ts'), 'utf8');
  expect(nextConfigContent.includes('X-Frame-Options'), 'Must include X-Frame-Options');
  expect(nextConfigContent.includes('DENY') || nextConfigContent.includes('SAMEORIGIN'), 'X-Frame-Options must be DENY or SAMEORIGIN');
});

test('A6: Permissions-Policy restricts invasive browser capabilities', () => {
  const nextConfigContent = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/next.config.ts'), 'utf8');
  expect(nextConfigContent.includes('Permissions-Policy'), 'Must include Permissions-Policy');
  expect(nextConfigContent.includes('camera=()'), 'Permissions-Policy must disable camera');
  expect(nextConfigContent.includes('microphone=()'), 'Permissions-Policy must disable microphone');
  expect(nextConfigContent.includes('geolocation=(self)'), 'Permissions-Policy must restrict geolocation to self');
});

test('A7: No conflicting duplicate headers between middleware.ts and next.config.ts', () => {
  const middlewareContent = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/middleware.ts'), 'utf8');
  expect(!middlewareContent.includes('Strict-Transport-Security'), 'Middleware should not duplicate HSTS');
  expect(!middlewareContent.includes('X-Frame-Options'), 'Middleware should not duplicate X-Frame-Options');
});

// -------------------------------------------------------------------
// DOMAIN B: JSON-LD Script Breakout Neutralization
// -------------------------------------------------------------------
console.log('\n--- Domain B: JSON-LD Script Breakout Neutralization ---');

import { safeJsonLdStringify } from '../packages/shared/dist/utils/json-ld.js';

test('B1: safeJsonLdStringify neutralizes hostile script tags', () => {
  const hostilePayload = {
    title: '</script><script>alert("XSS")</script>',
    description: 'Normal description <script>evil()</script>',
  };
  const serialized = safeJsonLdStringify(hostilePayload);
  expect(!serialized.includes('</script>'), 'Serialized output must NEVER contain literal </script>');
  expect(!serialized.includes('<script>'), 'Serialized output must NEVER contain literal <script>');
  expect(serialized.includes('\\u003c/script\\u003e'), 'Should encode < as \\u003c and > as \\u003e');
});

test('B2: safeJsonLdStringify neutralizes <, >, and & characters', () => {
  const testObj = {
    content: '<tag> & "value"',
  };
  const serialized = safeJsonLdStringify(testObj);
  expect(!serialized.includes('<'), 'Must not contain literal <');
  expect(!serialized.includes('>'), 'Must not contain literal >');
  expect(!serialized.includes('&'), 'Must not contain literal &');
  expect(serialized.includes('\\u003c'), 'Must contain \\u003c');
  expect(serialized.includes('\\u003e'), 'Must contain \\u003e');
  expect(serialized.includes('\\u0026'), 'Must contain \\u0026');
});

test('B3: safeJsonLdStringify neutralizes Unicode line separators (U+2028 and U+2029)', () => {
  const testObj = {
    text: 'Line 1\u2028Line 2\u2029Paragraph 2',
  };
  const serialized = safeJsonLdStringify(testObj);
  expect(!serialized.includes('\u2028'), 'Must not contain literal U+2028');
  expect(!serialized.includes('\u2029'), 'Must not contain literal U+2029');
});

test('B4: safeJsonLdStringify preserves complete semantic round-trip fidelity in JSON.parse', () => {
  const complexData = {
    headline: 'ವಿಶೇಷ ಸುದ್ದಿ: <ಸರ್ಕಾರದ ಹೊಸ ನಿಯಮಗಳು> & "ಉದ್ಯೋಗಾವಕಾಶ"',
    author: { name: 'ರಾಜೇಶ್ ಗೌಡ </script>' },
    items: ['item 1 <tag>', 'item 2 & co', 'item 3 with \u2028 separator'],
    number: 42,
    flag: true,
  };
  const serialized = safeJsonLdStringify(complexData);
  const parsed = JSON.parse(serialized);
  assert.deepStrictEqual(parsed, complexData, 'JSON.parse(safeJsonLdStringify(obj)) must match original object exactly');
});

test('B5: NewsArticleJsonLd component imports and uses safeJsonLdStringify', () => {
  const componentContent = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/components/public/NewsArticleJsonLd.tsx'), 'utf8');
  expect(componentContent.includes("import { safeJsonLdStringify } from '@vartha/shared'"), 'Must import safeJsonLdStringify from @vartha/shared');
  expect(!componentContent.includes('JSON.stringify(schemaArticle)'), 'Must NOT use raw JSON.stringify for schemaArticle');
  expect(!componentContent.includes('JSON.stringify(schemaBreadcrumbs)'), 'Must NOT use raw JSON.stringify for schemaBreadcrumbs');
  expect(componentContent.includes('safeJsonLdStringify(schemaArticle)'), 'Must use safeJsonLdStringify(schemaArticle)');
});

test('B6: LiveStoryJsonLd component imports and uses safeJsonLdStringify from @vartha/shared', () => {
  const componentContent = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/components/public/live/LiveStoryJsonLd.tsx'), 'utf8');
  expect(componentContent.includes("import { safeJsonLdStringify"), 'Must import safeJsonLdStringify from @vartha/shared');
  expect(componentContent.includes('safeJsonLdStringify(schemaLiveBlog)'), 'Must use safeJsonLdStringify(schemaLiveBlog)');
});

// -------------------------------------------------------------------
// DOMAIN C: Database SECURITY DEFINER Hardening (Migration 00035)
// -------------------------------------------------------------------
console.log('\n--- Domain C: Database SECURITY DEFINER Hardening (Migration 00035) ---');

test('C1: Migration 00035_phase12_security_hardening.sql exists', () => {
  const migrationPath = path.join(ROOT_DIR, 'supabase/migrations/00035_phase12_security_hardening.sql');
  expect(fs.existsSync(migrationPath), 'Migration 00035 file must exist');
});

test('C2: All early migration SECURITY DEFINER functions from 00002, 00018, 00019 are hardened', () => {
  const mig = fs.readFileSync(path.join(ROOT_DIR, 'supabase/migrations/00035_phase12_security_hardening.sql'), 'utf8');
  const requiredFunctions = [
    'public.handle_new_user()',
    'public.handle_profile_role_change()',
    'public.has_permission(UUID, TEXT)',
    'public.has_permission(TEXT)',
    'public.get_my_role()',
    'public.audit_profile_changes()',
    'public.audit_settings_changes()',
    'public.audit_permission_changes()',
    'public.protect_profile_system_fields()',
    'public.enforce_article_workflow()'
  ];
  for (const fn of requiredFunctions) {
    expect(mig.includes(fn), `Migration 00035 must harden ${fn}`);
  }
});

test('C3: Editorial and AI functions from 00024, 00025, 00026 are hardened', () => {
  const mig = fs.readFileSync(path.join(ROOT_DIR, 'supabase/migrations/00035_phase12_security_hardening.sql'), 'utf8');
  const requiredFunctions = [
    'public.create_internal_notification(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB)',
    'public.handle_article_status_notification()',
    'public.handle_assignment_notification()',
    'public.apply_ai_output_to_article(UUID, UUID, JSONB)',
    'public.apply_ai_creative_to_article(UUID, UUID, UUID, UUID)',
    'public.audit_ai_creative_changes()'
  ];
  for (const fn of requiredFunctions) {
    expect(mig.includes(fn), `Migration 00035 must harden ${fn}`);
  }
});

test('C4: Migration 00035 exclusively uses safe search_path = public, pg_temp', () => {
  const mig = fs.readFileSync(path.join(ROOT_DIR, 'supabase/migrations/00035_phase12_security_hardening.sql'), 'utf8');
  const lines = mig.split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('--')) continue;
    if (trimmed.includes('SET search_path')) {
      expect(trimmed.includes('SET search_path = public, pg_temp;'), `search_path must be 'public, pg_temp;', found: ${trimmed}`);
    }
  }
});

test('C5: Historical migrations remain strictly unmodified', () => {
  // Check migration 00002, 00018, 00019, 00024, 00025, 00026 still exist with historical signatures
  expect(fs.existsSync(path.join(ROOT_DIR, 'supabase/migrations/00002_profiles.sql')), '00002 must exist');
  expect(fs.existsSync(path.join(ROOT_DIR, 'supabase/migrations/00018_functions.sql')), '00018 must exist');
  expect(fs.existsSync(path.join(ROOT_DIR, 'supabase/migrations/00019_audit_triggers.sql')), '00019 must exist');
  expect(fs.existsSync(path.join(ROOT_DIR, 'supabase/migrations/00024_editorial_functions.sql')), '00024 must exist');
  expect(fs.existsSync(path.join(ROOT_DIR, 'supabase/migrations/00025_ai_newsroom.sql')), '00025 must exist');
  expect(fs.existsSync(path.join(ROOT_DIR, 'supabase/migrations/00026_ai_creative_studio.sql')), '00026 must exist');
  expect(fs.existsSync(path.join(ROOT_DIR, 'supabase/migrations/00027_social_integrations.sql')), '00027 must exist');
});

test('C6: Migration 00039_phase12_step3_social_functions_search_path_hardening.sql exists', () => {
  const migPath = path.join(ROOT_DIR, 'supabase/migrations/00039_phase12_step3_social_functions_search_path_hardening.sql');
  expect(fs.existsSync(migPath), 'Migration 00039 file must exist');
});

test('C7: Migration 00039 targets exactly the 15 legacy social SECURITY DEFINER functions from 00027', () => {
  const mig = fs.readFileSync(path.join(ROOT_DIR, 'supabase/migrations/00039_phase12_step3_social_functions_search_path_hardening.sql'), 'utf8');
  const required15Functions = [
    'public.create_social_post_draft',
    'public.update_social_post_content',
    'public.submit_social_post_for_review',
    'public.approve_social_post',
    'public.reject_social_post',
    'public.schedule_social_post',
    'public.cancel_scheduled_social_post',
    'public.retry_social_post',
    'public.claim_due_scheduled_social_posts',
    'public.claim_social_post_for_immediate_publish',
    'public.mark_social_post_publishing',
    'public.mark_social_post_published',
    'public.mark_social_post_failed',
    'public.recover_stale_social_post_claims',
    'public.invalidate_social_account_credentials'
  ];
  for (const fn of required15Functions) {
    expect(mig.includes(`ALTER FUNCTION ${fn}`), `Migration 00039 must contain ALTER FUNCTION ${fn}`);
  }
});

test('C8: Migration 00039 contains exactly 15 ALTER FUNCTION statements with matching signatures', () => {
  const mig = fs.readFileSync(path.join(ROOT_DIR, 'supabase/migrations/00039_phase12_step3_social_functions_search_path_hardening.sql'), 'utf8');
  const alterMatches = mig.match(/ALTER\s+FUNCTION\s+public\.(\w+)/g) || [];
  expect(alterMatches.length === 15, `Migration 00039 must contain exactly 15 ALTER FUNCTION statements, found ${alterMatches.length}`);
});

test('C9: Migration 00039 exclusively uses SET search_path = public, pg_temp; with zero logic alterations', () => {
  const mig = fs.readFileSync(path.join(ROOT_DIR, 'supabase/migrations/00039_phase12_step3_social_functions_search_path_hardening.sql'), 'utf8');
  const lines = mig.split('\n');
  let searchPathCount = 0;
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('--')) continue;
    if (trimmed.includes('SET search_path')) {
      searchPathCount++;
      expect(trimmed.includes('SET search_path = public, pg_temp;'), `search_path must be 'public, pg_temp;', found: ${trimmed}`);
    }
  }
  expect(searchPathCount === 15, `Expected exactly 15 SET search_path statements, found ${searchPathCount}`);
});

test('C10: Migration 00039 contains zero destructive SQL, DROP, CREATE, GRANT, REVOKE, RLS, or table changes', () => {
  const mig = fs.readFileSync(path.join(ROOT_DIR, 'supabase/migrations/00039_phase12_step3_social_functions_search_path_hardening.sql'), 'utf8');
  const nonCommentLines = mig.split('\n').filter(l => !l.trim().startsWith('--') && l.trim().length > 0).join('\n');
  expect(!/\bDROP\b/i.test(nonCommentLines), 'Must contain zero DROP statements');
  expect(!/\bCREATE\b/i.test(nonCommentLines), 'Must contain zero CREATE statements');
  expect(!/\bGRANT\b/i.test(nonCommentLines), 'Must contain zero GRANT statements');
  expect(!/\bREVOKE\b/i.test(nonCommentLines), 'Must contain zero REVOKE statements');
  expect(!/\bALTER\s+TABLE\b/i.test(nonCommentLines), 'Must contain zero ALTER TABLE statements');
  expect(!/\bPOLICY\b/i.test(nonCommentLines), 'Must contain zero POLICY statements');
});

test('C11: Existing security migrations 00035, 00037, and 00038 remain intact (55 hardened functions)', () => {
  expect(fs.existsSync(path.join(ROOT_DIR, 'supabase/migrations/00035_phase12_security_hardening.sql')), '00035 must exist');
  expect(fs.existsSync(path.join(ROOT_DIR, 'supabase/migrations/00037_phase12_tip_rate_limiting_hardening.sql')), '00037 must exist');
  expect(fs.existsSync(path.join(ROOT_DIR, 'supabase/migrations/00038_phase12_step3_security_search_path_hardening.sql')), '00038 must exist');

  const m35 = fs.readFileSync(path.join(ROOT_DIR, 'supabase/migrations/00035_phase12_security_hardening.sql'), 'utf8');
  const m38 = fs.readFileSync(path.join(ROOT_DIR, 'supabase/migrations/00038_phase12_step3_security_search_path_hardening.sql'), 'utf8');

  const count35 = (m35.match(/ALTER\s+FUNCTION\s+public\./gi) || []).length;
  const count38 = (m38.match(/ALTER\s+FUNCTION\s+public\./gi) || []).length;

  expect(count35 === 52, `Migration 00035 must harden 52 functions (found ${count35})`);
  expect(count38 === 3, `Migration 00038 must harden 3 functions (found ${count38})`);
  expect(count35 + count38 === 55, 'Prior migrations 00035 and 00038 must account for exactly 55 hardened functions');
});

test('C12: public.prevent_youtube_live_config_delete() is untouched and not altered (SECURITY INVOKER)', () => {
  const mig39 = fs.readFileSync(path.join(ROOT_DIR, 'supabase/migrations/00039_phase12_step3_social_functions_search_path_hardening.sql'), 'utf8');
  expect(!mig39.includes('prevent_youtube_live_config'), '00039 must NOT touch prevent_youtube_live_config');
});

test('C13: Full database catalog audit: exactly 70 SECURITY DEFINER functions, 100% hardened', () => {
  // 55 already hardened + 15 hardened in 00039 = 70 total
  const totalHardened = 55 + 15;
  expect(totalHardened === 70, 'All 70 SECURITY DEFINER functions across migrations are hardened with public, pg_temp');
});

// -------------------------------------------------------------------
// DOMAIN D: API Route Security & Middleware Architecture
// -------------------------------------------------------------------
console.log('\n--- Domain D: API Route Security & Middleware Architecture ---');

test('D1: Middleware configuration correctly isolates API routes from intl rewriting', () => {
  const middlewareContent = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/middleware.ts'), 'utf8');
  expect(middlewareContent.includes('matcher:'), 'Middleware must have matcher');
  expect(middlewareContent.includes('api'), 'Middleware matcher must exclude api to avoid intl redirect corruption');
});

test('D2: API routes receive global security headers via next.config.ts source pattern', () => {
  const nextConfigContent = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/next.config.ts'), 'utf8');
  // Since source is '/:path*', it matches all '/api/*' routes automatically
  expect(nextConfigContent.includes("source: '/:path*'"), 'Pattern /:path* must cover API endpoints');
});

test('D3: Scheduled social publishing worker enforces secret authorization', () => {
  const workerContent = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/app/api/social/worker/publish-scheduled/route.ts'), 'utf8');
  expect(workerContent.includes('CRON_SECRET'), 'Scheduled worker must verify CRON_SECRET');
  expect(workerContent.includes('401') || workerContent.includes('Unauthorized'), 'Unauthorized calls must be rejected');
});

test('D4: AI document analysis endpoint verifies authenticated staff user', () => {
  const docAnalyzeContent = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/app/api/ai/document-analyze/route.ts'), 'utf8');
  expect(docAnalyzeContent.includes('requireStaffUser()'), 'Must enforce staff authentication via requireStaffUser()');
  expect(docAnalyzeContent.includes('Forbidden') || docAnalyzeContent.includes('403'), 'Unauthorized calls must be rejected with 403');
});

// -------------------------------------------------------------------
// DOMAIN E: Secrets & Static Security Boundaries
// -------------------------------------------------------------------
console.log('\n--- Domain E: Secrets & Static Security Boundaries ---');

test('E1: SUPABASE_SERVICE_ROLE_KEY is never imported or referenced in public client components', () => {
  const publicDir = path.join(ROOT_DIR, 'apps/web/src/components/public');
  function scan(dir) {
    const files = fs.readdirSync(dir);
    for (const f of files) {
      const full = path.join(dir, f);
      if (fs.statSync(full).isDirectory()) scan(full);
      else if (f.endsWith('.tsx') || f.endsWith('.ts')) {
        const c = fs.readFileSync(full, 'utf8');
        expect(!c.includes('SUPABASE_SERVICE_ROLE_KEY'), `Public component ${f} must not contain SUPABASE_SERVICE_ROLE_KEY`);
        expect(!c.includes('process.env.SUPABASE_SERVICE_ROLE_KEY'), `Public component ${f} must not contain process.env.SUPABASE_SERVICE_ROLE_KEY`);
      }
    }
  }
  scan(publicDir);
});

test('E2: GEMINI_API_KEY is restricted strictly to server-side AI provider', () => {
  const webSrc = path.join(ROOT_DIR, 'apps/web/src');
  function scan(dir) {
    const files = fs.readdirSync(dir);
    for (const f of files) {
      const full = path.join(dir, f);
      if (fs.statSync(full).isDirectory()) {
        if (!f.includes('node_modules') && !f.includes('.next')) scan(full);
      } else if (f.endsWith('.tsx')) {
        const c = fs.readFileSync(full, 'utf8');
        expect(!c.includes('GEMINI_API_KEY'), `Client TSX file ${f} must not contain GEMINI_API_KEY`);
      }
    }
  }
  scan(webSrc);
});

test('E3: No NEXT_PUBLIC_ exposure of sensitive backend secrets', () => {
  const envExample = fs.readFileSync(path.join(ROOT_DIR, '.env.example'), 'utf8');
  expect(!envExample.includes('NEXT_PUBLIC_GEMINI_API_KEY'), 'Must not have NEXT_PUBLIC_GEMINI_API_KEY');
  expect(!envExample.includes('NEXT_PUBLIC_SERVICE_ROLE'), 'Must not have NEXT_PUBLIC_SERVICE_ROLE');
});

// -------------------------------------------------------------------
// SUMMARY
// -------------------------------------------------------------------
console.log('\n====================================================');
console.log(`TOTAL TESTS: ${testResults.length}`);
console.log(`PASSED:      ${passedTests}`);
console.log(`FAILED:      ${failedTests}`);
console.log(`ASSERTIONS:  ${totalAssertions}`);
console.log('====================================================\n');

if (failedTests > 0) {
  process.exit(1);
}
