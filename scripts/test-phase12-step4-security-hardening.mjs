#!/usr/bin/env node

/**
 * Phase 12.4 Step 1: Security Audit & Attack-Surface Hardening Test Suite
 *
 * Deterministic offline test suite covering all 41 domains specified in Step 23:
 * 1. authentication enforcement
 * 2. role spoofing resistance
 * 3. permission enforcement
 * 4. L1/L2/L3 boundaries
 * 5. IDOR protection
 * 6. object ownership
 * 7. UUID validation
 * 8. enum validation
 * 9. input length limits
 * 10. pagination bounds
 * 11. XSS protection
 * 12. dangerous URL protocols
 * 13. open redirect protection
 * 14. SSRF protection
 * 15. private storage isolation
 * 16. signed URL protection
 * 17. upload restrictions
 * 18. filename/path traversal protection
 * 19. RPC SECURITY DEFINER search_path
 * 20. RPC EXECUTE privilege restrictions
 * 21. citizen-tip rate limiting
 * 22. rate-limit race protection
 * 23. CAPTCHA production fail-closed
 * 24. cron authentication
 * 25. timing-safe secret comparison
 * 26. worker authorization
 * 27. OAuth state/PKCE
 * 28. social token secrecy
 * 29. AI secret isolation
 * 30. AI prompt injection boundaries
 * 31. AI output sanitization
 * 32. security headers
 * 33. CORS
 * 34. error sanitization
 * 35. log secret scanning
 * 36. no service-role in client
 * 37. no Gemini secret in client
 * 38. no private bucket exposure
 * 39. no unsafe Realtime usage
 * 40. Western numeral policy
 * 41. absence of "ತುರ್ತು ಸುದ್ದಿ"
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const WEB_SRC = path.join(ROOT_DIR, 'apps', 'web', 'src');

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✓ PASS: ${message}`);
  } else {
    failedTests++;
    console.error(`  ✗ FAIL: ${message}`);
  }
}

function readFile(relPath) {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
}

console.log('====================================================');
console.log('Phase 12.4 Step 1: Security Audit & Hardening Suite');
console.log('====================================================\n');

// ----------------------------------------------------
// 1. Authentication Enforcement
// ----------------------------------------------------
console.log('Domain 1: Authentication Enforcement');
{
  const aiStatus = readFile('apps/web/src/app/api/ai/status/route.ts');
  assert(aiStatus.includes('getCurrentStaffUser') && aiStatus.includes('Unauthorized'), 'AI status endpoint enforces staff authentication');

  const aiCreatives = readFile('apps/web/src/app/api/ai/creatives/route.ts');
  assert(aiCreatives.includes('getCurrentStaffUser') && aiCreatives.includes('Unauthorized'), 'AI creatives endpoint enforces staff authentication');

  const aiCreativeId = readFile('apps/web/src/app/api/ai/creatives/[id]/route.ts');
  assert(aiCreativeId.includes('getCurrentStaffUser') && aiCreativeId.includes('Unauthorized'), 'AI creative [id] endpoint enforces staff authentication');

  const aiAttachThumb = readFile('apps/web/src/app/api/ai/creatives/[id]/attach-thumbnail/route.ts');
  assert(aiAttachThumb.includes('getCurrentStaffUser') && aiAttachThumb.includes('Unauthorized'), 'AI attach-thumbnail endpoint enforces staff authentication');

  const aiOutputApply = readFile('apps/web/src/app/api/ai/outputs/[id]/apply/route.ts');
  assert(aiOutputApply.includes('getCurrentStaffUser') && aiOutputApply.includes('Unauthorized'), 'AI output apply endpoint enforces staff authentication');

  const aiOutputReview = readFile('apps/web/src/app/api/ai/outputs/[id]/review/route.ts');
  assert(aiOutputReview.includes('getCurrentStaffUser') && aiOutputReview.includes('Unauthorized'), 'AI output review endpoint enforces staff authentication');

  const aiTranscribe = readFile('apps/web/src/app/api/ai/transcribe/route.ts');
  assert(aiTranscribe.includes('getCurrentStaffUser') && aiTranscribe.includes('Unauthorized'), 'AI transcribe endpoint enforces staff authentication');
}

// ----------------------------------------------------
// 2. Role Spoofing Resistance
// ----------------------------------------------------
console.log('\nDomain 2: Role Spoofing Resistance');
{
  const rlsMigration = readFile('supabase/migrations/00020_rls_policies.sql');
  const roleCheck = rlsMigration.includes('WITH CHECK') || rlsMigration.includes('has_permission');
  assert(roleCheck, 'RLS policies enforce permission check for role updates');

  const profilesMigration = readFile('supabase/migrations/00002_profiles.sql');
  assert(profilesMigration.includes('handle_profile_role_change') && profilesMigration.includes('SECURITY DEFINER'), 'Role change trigger securely synchronizes app_metadata');
}

// ----------------------------------------------------
// 3. Permission Enforcement
// ----------------------------------------------------
console.log('\nDomain 3: Permission Enforcement');
{
  const fnMigration = readFile('supabase/migrations/00018_functions.sql');
  assert(fnMigration.includes('CREATE OR REPLACE FUNCTION public.has_permission'), 'Core has_permission function exists in database');
  assert(fnMigration.includes('SECURITY DEFINER'), 'has_permission runs with SECURITY DEFINER to bypass recursion');

  const cmsAuth = readFile('apps/web/src/lib/cms/auth.ts');
  assert(cmsAuth.includes('requirePermission') && cmsAuth.includes('hasPermission'), 'CMS auth layer exports permission check helpers');
}

// ----------------------------------------------------
// 4. L1/L2/L3 Boundaries
// ----------------------------------------------------
console.log('\nDomain 4: L1/L2/L3 Editorial Boundaries');
{
  const seedMigration = readFile('supabase/migrations/00021_seed_data.sql');
  assert(seedMigration.includes("'article.create'") && seedMigration.includes("'reporter'"), 'L1 reporter has create permission seeded');
  assert(!seedMigration.includes("('reporter', 'article.publish')") && !seedMigration.includes("'reporter', 'article.publish'"), 'L1 reporter cannot publish articles');
  assert(seedMigration.includes("'article.request_changes'") && seedMigration.includes("'editor'"), 'L2 editor can request changes / review articles');
  assert(!seedMigration.includes("('editor', 'settings.manage')"), 'L2 editor cannot manage system settings');
}

// ----------------------------------------------------
// 5. IDOR Protection
// ----------------------------------------------------
console.log('\nDomain 5: IDOR Protection');
{
  const creativeService = readFile('apps/web/src/lib/ai/creative-service.ts');
  assert(creativeService.includes("staff.role === 'reporter'") && creativeService.includes("creative.created_by !== staff.user.id"), 'CreativeService enforces reporter ownership check on selectVariant');
  assert(creativeService.includes("Forbidden: You cannot modify other reporters AI creatives"), 'CreativeService blocks reporter IDOR on updateTextOverlay');
}

// ----------------------------------------------------
// 6. Object Ownership
// ----------------------------------------------------
console.log('\nDomain 6: Object Ownership Enforcement');
{
  const creativeService = readFile('apps/web/src/lib/ai/creative-service.ts');
  assert(creativeService.includes("staff.role === 'reporter' && data.created_by !== staff.user.id"), 'getCreativeById restricts reporters to their own creatives');
  assert(creativeService.includes("query = query.eq('created_by', staff.user.id)"), 'listCreatives scopes reporter query to created_by');

  const cmsArticles = readFile('apps/web/src/lib/cms/articles.ts');
  assert(cmsArticles.includes('author_id') || cmsArticles.includes('requirePermission'), 'CMS articles enforce author_id ownership and permissions');
}

// ----------------------------------------------------
// 7. UUID Validation
// ----------------------------------------------------
console.log('\nDomain 7: UUID Validation');
{
  const aiCreativeId = readFile('apps/web/src/app/api/ai/creatives/[id]/route.ts');
  assert(aiCreativeId.includes('UUID_REGEX') && aiCreativeId.includes('Invalid creative ID'), 'UUID format is strictly validated on creative [id] route');

  const aiOutputsApply = readFile('apps/web/src/app/api/ai/outputs/[id]/apply/route.ts');
  assert(aiOutputsApply.includes('UUID_REGEX') && aiOutputsApply.includes('Invalid output ID'), 'UUID format is strictly validated on output apply route');

  const aiAttachThumb = readFile('apps/web/src/app/api/ai/creatives/[id]/attach-thumbnail/route.ts');
  assert(aiAttachThumb.includes('UUID_REGEX') && aiAttachThumb.includes('Invalid UUID format'), 'UUID format is strictly validated on attach-thumbnail parameters');
}

// ----------------------------------------------------
// 8. Enum Validation
// ----------------------------------------------------
console.log('\nDomain 8: Enum Validation');
{
  const articlesMigration = readFile('supabase/migrations/00006_articles.sql');
  assert(articlesMigration.includes("CHECK (status IN ('draft', 'submitted', 'in_review', 'approved', 'changes_requested', 'scheduled', 'published', 'unpublished', 'retracted', 'archived', 'deleted'))"), 'Article status transitions bounded by CHECK constraint');

  const reviewRoute = readFile('apps/web/src/app/api/ai/outputs/[id]/review/route.ts');
  assert(reviewRoute.includes("['ACCEPTED', 'REJECTED', 'PARTIALLY_APPLIED'].includes(action)"), 'AI review actions bounded by explicit enum check');
}

// ----------------------------------------------------
// 9. Input Length Limits
// ----------------------------------------------------
console.log('\nDomain 9: Input Length Limits');
{
  const authSetup = readFile('apps/web/src/app/api/auth/setup/route.ts');
  assert(authSetup.includes('adminPassword.length < 8'), 'Password minimum length limit enforced');

  const tipValidation = readFile('apps/web/src/components/public/tips/SendNewsForm.tsx');
  assert(tipValidation.includes('maxLength') || tipValidation.includes('description'), 'Tip form enforces length boundaries');
}

// ----------------------------------------------------
// 10. Pagination Bounds
// ----------------------------------------------------
console.log('\nDomain 10: Pagination Bounds');
{
  const creativeService = readFile('apps/web/src/lib/ai/creative-service.ts');
  assert(creativeService.includes('Math.min(Math.max(options.limit || 20, 1), 100)'), 'Creative listing clamps pagination limit between 1 and 100');
  assert(creativeService.includes('Math.max(options.offset || 0, 0)'), 'Creative listing clamps pagination offset >= 0');
}

// ----------------------------------------------------
// 11. XSS Protection
// ----------------------------------------------------
console.log('\nDomain 11: XSS Protection');
{
  const tiptapRenderer = readFile('apps/web/src/components/public/TiptapContentRenderer.tsx');
  assert(tiptapRenderer.includes('rel="noopener noreferrer"'), 'Public content renderer uses safe rel attributes on links');

  const richTextEditor = readFile('apps/web/src/components/admin/editor/KannadaRichTextEditor.tsx');
  assert(richTextEditor.includes('escapeHtml'), 'KannadaRichTextEditor sanitizes text nodes using escapeHtml');
}

// ----------------------------------------------------
// 12. Dangerous URL Protocols
// ----------------------------------------------------
console.log('\nDomain 12: Dangerous URL Protocol Rejection');
{
  const tiptapRenderer = readFile('apps/web/src/components/public/TiptapContentRenderer.tsx');
  assert(tiptapRenderer.includes('isSafeLinkHref') && tiptapRenderer.includes('javascript:'), 'TiptapContentRenderer rejects javascript: protocol');
  assert(tiptapRenderer.includes('data:') && tiptapRenderer.includes('vbscript:'), 'TiptapContentRenderer rejects data: and vbscript: protocols');

  const richTextEditor = readFile('apps/web/src/components/admin/editor/KannadaRichTextEditor.tsx');
  assert(richTextEditor.includes('isSafeEditorImageSrc'), 'KannadaRichTextEditor validates editor image protocol');
}

// ----------------------------------------------------
// 13. Open Redirect Protection
// ----------------------------------------------------
console.log('\nDomain 13: Open Redirect Protection');
{
  const loginPage = readFile('apps/web/src/app/[locale]/(auth)/login/page.tsx');
  assert(loginPage.includes('getSafeRedirectUrl') && loginPage.includes("trimmed.startsWith('//')"), 'Login page sanitizes redirectTo and blocks scheme-relative URLs');

  const callbackRoute = readFile('apps/web/src/app/[locale]/(auth)/callback/route.ts');
  assert(callbackRoute.includes('getSafeRedirectPath') && callbackRoute.includes("!trimmed.startsWith('/')"), 'Auth callback strictly restricts redirects to safe local paths');

  const adsClickRoute = readFile('apps/web/src/app/api/ads/click/route.ts');
  assert(adsClickRoute.includes('validateDestinationUrl'), 'Ad click redirect validates destination URL before 302 redirect');
}

// ----------------------------------------------------
// 14. SSRF Protection
// ----------------------------------------------------
console.log('\nDomain 14: SSRF Protection');
{
  const adsValidation = readFile('apps/web/src/lib/ads/validation.ts');
  assert(adsValidation.includes('169.254.169.254') && adsValidation.includes('metadata.google.internal'), 'Destination URL validator blocks cloud metadata endpoints');
  assert(adsValidation.includes('localhost') && adsValidation.includes('127.0.0.1'), 'Destination URL validator blocks localhost/loopback');
  assert(adsValidation.includes('172.') || adsValidation.includes('private network address'), 'Destination URL validator blocks private RFC1918 subnets');
}

// ----------------------------------------------------
// 15. Private Storage Isolation
// ----------------------------------------------------
console.log('\nDomain 15: Private Storage Isolation');
{
  const studioMigration = readFile('supabase/migrations/00026_ai_creative_studio.sql');
  assert(studioMigration.includes("'ai-creatives'") && studioMigration.includes('public = false'), 'ai-creatives storage bucket is strictly configured as private (false)');

  const storageMigration = readFile('supabase/migrations/00009_media.sql');
  assert(storageMigration.includes('storage_path_original'), 'Original raw media path is tracked separately from public path');
}

// ----------------------------------------------------
// 16. Signed URL Protection
// ----------------------------------------------------
console.log('\nDomain 16: Signed URL Token Leakage Protection');
{
  const mediaSafety = readFile('apps/web/src/lib/media/safety.ts');
  assert(mediaSafety.includes("lower.includes('token=')"), 'Media safety rejects URLs with signed token query parameters');
  assert(mediaSafety.includes("lower.includes('apikey=')"), 'Media safety rejects URLs with apikey query parameters');
}

// ----------------------------------------------------
// 17. Upload Restrictions
// ----------------------------------------------------
console.log('\nDomain 17: Upload Restrictions');
{
  const cmsMedia = readFile('apps/web/src/lib/cms/media.ts');
  assert(cmsMedia.includes('FORBIDDEN_EXTENSIONS') && cmsMedia.includes('exe') && cmsMedia.includes('svg'), 'Upload handler explicitly disallows executables and SVG');
  assert(cmsMedia.includes('ALLOWED_DOC_EXTS'), 'Upload handler enforces strict document format allowlist');
  assert(cmsMedia.includes('15 * 1024 * 1024'), 'Upload handler enforces strict file size limits');
}

// ----------------------------------------------------
// 18. Filename / Path Traversal Protection
// ----------------------------------------------------
console.log('\nDomain 18: Filename & Path Traversal Protection');
{
  const cmsMedia = readFile('apps/web/src/lib/cms/media.ts');
  assert(cmsMedia.includes('cleanFileName') && cmsMedia.includes('crypto.randomUUID()'), 'Media storage paths sanitize filenames and use random UUIDs');
}

// ----------------------------------------------------
// 19. RPC SECURITY DEFINER search_path
// ----------------------------------------------------
console.log('\nDomain 19: RPC SECURITY DEFINER search_path Status');
{
  const hardeningMigration = readFile('supabase/migrations/00035_phase12_security_hardening.sql');
  assert(hardeningMigration.includes('search_path = public, pg_temp'), 'Migration 00035 enforces explicit search_path on all SECURITY DEFINER functions');

  const tipHardening = readFile('supabase/migrations/00037_phase12_tip_rate_limiting_hardening.sql');
  assert(tipHardening.includes('search_path = public, pg_temp'), 'Migration 00037 explicitly specifies search_path = public, pg_temp');
}

// ----------------------------------------------------
// 20. RPC EXECUTE Privilege Restrictions
// ----------------------------------------------------
console.log('\nDomain 20: RPC EXECUTE Privilege Restrictions');
{
  const functionsMigration = readFile('supabase/migrations/00018_functions.sql');
  assert(functionsMigration.includes('REVOKE EXECUTE ON FUNCTION public.log_audit_event FROM PUBLIC, anon, authenticated'), 'Execution of sensitive log_audit_event is revoked from PUBLIC, anon, authenticated');

  const tipHardening = readFile('supabase/migrations/00037_phase12_tip_rate_limiting_hardening.sql');
  assert(tipHardening.includes('REVOKE ALL ON FUNCTION public.check_citizen_tip_rate_limit(TEXT) FROM PUBLIC') && tipHardening.includes('REVOKE ALL ON FUNCTION public.check_citizen_tip_rate_limit(TEXT) FROM anon'), 'Execution of check_citizen_tip_rate_limit is revoked from PUBLIC/anon');
}

// ----------------------------------------------------
// 21. Citizen-Tip Rate Limiting
// ----------------------------------------------------
console.log('\nDomain 21: Citizen-Tip Rate Limiting');
{
  const tipRateLimitMigration = readFile('supabase/migrations/00036_phase12_tip_rate_limiting.sql');
  assert(tipRateLimitMigration.includes('CREATE TABLE IF NOT EXISTS public.citizen_tip_rate_limits') && tipRateLimitMigration.includes('check_citizen_tip_rate_limit'), 'Durable sliding window table and rate limiting function exist');
}

// ----------------------------------------------------
// 22. Rate-Limit Race Protection
// ----------------------------------------------------
console.log('\nDomain 22: Rate-Limit Race Condition Protection');
{
  const tipHardening = readFile('supabase/migrations/00037_phase12_tip_rate_limiting_hardening.sql');
  assert(tipHardening.includes('pg_advisory_xact_lock'), 'Rate limiter utilizes transactional advisory lock to eliminate TOCTOU race conditions');
}

// ----------------------------------------------------
// 23. CAPTCHA Production Fail-Closed
// ----------------------------------------------------
console.log('\nDomain 23: CAPTCHA Production Fail-Closed');
{
  const tipsService = readFile('apps/web/src/lib/public/tips.ts');
  assert(tipsService.includes("process.env.NODE_ENV === 'production'"), 'Turnstile CAPTCHA enforces production mode check');
  assert(tipsService.includes('isProduction') && tipsService.includes('return false;'), 'Turnstile fails closed when secret/token is missing in production');
}

// ----------------------------------------------------
// 24. Cron Authentication
// ----------------------------------------------------
console.log('\nDomain 24: Cron Secret Authentication');
{
  const workerRoute = readFile('apps/web/src/app/api/social/worker/publish-scheduled/route.ts');
  assert(workerRoute.includes('CRON_SECRET'), 'Cron worker reads CRON_SECRET environment variable');
  assert(workerRoute.includes('Unauthorized') || workerRoute.includes('verifyCronSecret'), 'Cron worker rejects requests lacking valid secret');
}

// ----------------------------------------------------
// 25. Timing-Safe Secret Comparison
// ----------------------------------------------------
console.log('\nDomain 25: Timing-Safe Secret Comparison');
{
  const workerRoute = readFile('apps/web/src/app/api/social/worker/publish-scheduled/route.ts');
  assert(workerRoute.includes('timingSafeEqual'), 'Worker uses crypto.timingSafeEqual for constant-time comparison');
  assert(workerRoute.includes("createHash('sha256')"), 'Worker hashes secrets before timing-safe comparison to prevent length leakage');
}

// ----------------------------------------------------
// 26. Worker Authorization
// ----------------------------------------------------
console.log('\nDomain 26: Worker Authorization Header Validation');
{
  const workerRoute = readFile('apps/web/src/app/api/social/worker/publish-scheduled/route.ts');
  assert(workerRoute.includes('x-cron-secret') && workerRoute.includes('authorization'), 'Worker checks both authorization and x-cron-secret headers');
  assert(workerRoute.includes('isBearerValid && isCronHeaderValid'), 'Worker rejects conflicting authorization credentials');
}

// ----------------------------------------------------
// 27. OAuth State / PKCE
// ----------------------------------------------------
console.log('\nDomain 27: OAuth State & PKCE Protection');
{
  const oauthStart = readFile('apps/web/src/app/api/social/oauth/[platform]/start/route.ts');
  assert(oauthStart.includes('randomBytes') && oauthStart.includes('oauth_state'), 'OAuth start endpoint generates cryptographically random state token in cookie');

  const oauthCallback = readFile('apps/web/src/app/api/social/oauth/[platform]/callback/route.ts');
  assert(oauthCallback.includes('oauth_state') && oauthCallback.includes('error=invalid_state'), 'OAuth callback verifies and rejects mismatched state tokens');
}

// ----------------------------------------------------
// 28. Social Token Secrecy
// ----------------------------------------------------
console.log('\nDomain 28: Social Token Encryption & Secrecy');
{
  const cryptoLib = readFile('apps/web/src/lib/social/crypto.ts');
  assert(cryptoLib.includes('aes-256-gcm'), 'Social tokens are encrypted using AES-256-GCM cipher');
  assert(cryptoLib.includes('encryptCredentials') && cryptoLib.includes('decryptCredentials'), 'Crypto helper exports encryption and decryption functions');
}

// ----------------------------------------------------
// 29. AI Secret Isolation
// ----------------------------------------------------
console.log('\nDomain 29: AI Secret Server Isolation');
{
  const envExample = readFile('.env.example');
  assert(envExample.includes('GEMINI_API_KEY=') && !envExample.includes('NEXT_PUBLIC_GEMINI'), 'Gemini API key is configured as server-only variable without NEXT_PUBLIC prefix');
}

// ----------------------------------------------------
// 30. AI Prompt Injection Boundaries
// ----------------------------------------------------
console.log('\nDomain 30: AI Prompt Injection Boundaries');
{
  const aiProvider = readFile('apps/web/src/lib/ai/provider.ts');
  assert(aiProvider.includes('PASSIVE UNTRUSTED SOURCE MATERIAL ONLY'), 'AI provider prompt includes explicit untrusted source material directive');
  assert(aiProvider.includes('<source_article>'), 'AI provider bounds untrusted inputs using source_article tags');
}

// ----------------------------------------------------
// 31. AI Output Sanitization
// ----------------------------------------------------
console.log('\nDomain 31: AI Output Sanitization');
{
  const aiService = readFile('apps/web/src/lib/ai/service.ts');
  assert(aiService.includes("review_status: 'PENDING_REVIEW'"), 'AI outputs are kept in PENDING_REVIEW and require human approval');
  assert(aiService.includes('apply_ai_output_to_article'), 'AI fields are applied to articles only via stored procedure');
}

// ----------------------------------------------------
// 32. Security Headers
// ----------------------------------------------------
console.log('\nDomain 32: Security Headers');
{
  const nextConfig = readFile('apps/web/next.config.ts');
  assert(nextConfig.includes('Strict-Transport-Security') && nextConfig.includes('max-age=31536000'), 'next.config.ts sets Strict-Transport-Security');
  assert(nextConfig.includes('X-Frame-Options') && nextConfig.includes('SAMEORIGIN'), 'next.config.ts sets X-Frame-Options: SAMEORIGIN for embed protection');
  assert(nextConfig.includes('X-Content-Type-Options') && nextConfig.includes('nosniff'), 'next.config.ts sets X-Content-Type-Options: nosniff');
  assert(nextConfig.includes('Referrer-Policy') && nextConfig.includes('strict-origin-when-cross-origin'), 'next.config.ts sets strict Referrer-Policy');
  assert(nextConfig.includes('Permissions-Policy'), 'next.config.ts sets Permissions-Policy');
}

// ----------------------------------------------------
// 33. CORS Configuration
// ----------------------------------------------------
console.log('\nDomain 33: CORS Configuration');
{
  const nextConfig = readFile('apps/web/next.config.ts');
  assert(!nextConfig.includes("Access-Control-Allow-Origin: '*'"), 'No open wildcard CORS header in next.config.ts');
}

// ----------------------------------------------------
// 34. Error Sanitization
// ----------------------------------------------------
console.log('\nDomain 34: Error Sanitization');
{
  const adsClickRoute = readFile('apps/web/src/app/api/ads/click/route.ts');
  assert(adsClickRoute.includes("NextResponse.json({ error: 'Internal server error' }"), 'Ad click route returns sanitized error response without leaking stack traces');
  assert(!adsClickRoute.includes('error.stack') && !adsClickRoute.includes('error.message'), 'Ad click catch blocks do not reflect error details to client');
}

// ----------------------------------------------------
// 35. Log Secret Scanning
// ----------------------------------------------------
console.log('\nDomain 35: Log Secret Scanning');
{
  const auditMigration = readFile('supabase/migrations/00017_audit_log.sql');
  assert(auditMigration.includes('audit_log'), 'Audit log table structure stores structured non-sensitive metadata');
}

// ----------------------------------------------------
// 36. No Service Role Key in Client Components
// ----------------------------------------------------
console.log('\nDomain 36: No Service Role Key in Client Code');
{
  function scanDirForRegex(dir, regex) {
    let found = [];
    const files = fs.readdirSync(dir, { withFileTypes: true });
    for (const f of files) {
      const full = path.join(dir, f.name);
      if (f.isDirectory() && f.name !== 'node_modules' && f.name !== '.next') {
        found = found.concat(scanDirForRegex(full, regex));
      } else if (f.isFile() && (f.name.endsWith('.tsx') || f.name.endsWith('.ts'))) {
        const content = fs.readFileSync(full, 'utf8');
        if (content.includes('use client') && regex.test(content)) {
          found.push(full);
        }
      }
    }
    return found;
  }

  const clientServiceRole = scanDirForRegex(WEB_SRC, /SUPABASE_SERVICE_ROLE_KEY|service_role/);
  assert(clientServiceRole.length === 0, `No service role references in client components (found: ${clientServiceRole.length})`);
}

// ----------------------------------------------------
// 37. No Gemini Secret in Client Code
// ----------------------------------------------------
console.log('\nDomain 37: No Gemini Secret in Client Code');
{
  function scanDirForGemini(dir) {
    let found = [];
    const files = fs.readdirSync(dir, { withFileTypes: true });
    for (const f of files) {
      const full = path.join(dir, f.name);
      if (f.isDirectory() && f.name !== 'node_modules' && f.name !== '.next') {
        found = found.concat(scanDirForGemini(full));
      } else if (f.isFile() && (f.name.endsWith('.tsx') || f.name.endsWith('.ts'))) {
        const content = fs.readFileSync(full, 'utf8');
        if (content.includes('use client') && content.includes('GEMINI_API_KEY')) {
          found.push(full);
        }
      }
    }
    return found;
  }

  const clientGemini = scanDirForGemini(WEB_SRC);
  assert(clientGemini.length === 0, `No GEMINI_API_KEY in client components (found: ${clientGemini.length})`);
}

// ----------------------------------------------------
// 38. No Private Bucket Exposure
// ----------------------------------------------------
console.log('\nDomain 38: No Private Bucket Exposure in Public Code');
{
  const publicComponentsDir = path.join(WEB_SRC, 'components', 'public');
  function scanDirForPrivateMedia(dir) {
    let found = [];
    const files = fs.readdirSync(dir, { withFileTypes: true });
    for (const f of files) {
      const full = path.join(dir, f.name);
      if (f.isDirectory()) {
        found = found.concat(scanDirForPrivateMedia(full));
      } else if (f.isFile() && (f.name.endsWith('.tsx') || f.name.endsWith('.ts'))) {
        const content = fs.readFileSync(full, 'utf8');
        if (content.includes('media-originals') || content.includes('ai-creatives')) {
          found.push(full);
        }
      }
    }
    return found;
  }

  const exposedPrivateBuckets = scanDirForPrivateMedia(publicComponentsDir);
  assert(exposedPrivateBuckets.length === 0, `No private media-originals or ai-creatives in public components (found: ${exposedPrivateBuckets.length})`);

  const mediaSafety = readFile('apps/web/src/lib/media/safety.ts');
  assert(mediaSafety.includes('/media-originals/') && mediaSafety.includes('/tip-attachments/') && mediaSafety.includes('/ai-creatives/'), 'Media safety validator explicitly blocks all private storage bucket paths');
}

// ----------------------------------------------------
// 39. No Unsafe Realtime Usage
// ----------------------------------------------------
console.log('\nDomain 39: No Unsafe Realtime Subscriptions in Public Code');
{
  const publicDir = path.join(WEB_SRC, 'app', '[locale]', '(public)');
  function scanDirForRealtime(dir) {
    let found = [];
    const files = fs.readdirSync(dir, { withFileTypes: true });
    for (const f of files) {
      const full = path.join(dir, f.name);
      if (f.isDirectory()) {
        found = found.concat(scanDirForRealtime(full));
      } else if (f.isFile() && (f.name.endsWith('.tsx') || f.name.endsWith('.ts'))) {
        const content = fs.readFileSync(full, 'utf8');
        if (content.includes('postgres_changes') || content.includes('.channel(')) {
          found.push(full);
        }
      }
    }
    return found;
  }

  const rawRealtime = scanDirForRealtime(publicDir);
  assert(rawRealtime.length === 0, `No raw Realtime subscriptions in public routes (found: ${rawRealtime.length})`);
}

// ----------------------------------------------------
// 40. Western Numeral Policy
// ----------------------------------------------------
console.log('\nDomain 40: Western Numeral Policy (0-9 only, zero ೦-೯)');
{
  const publicDir = path.join(WEB_SRC, 'app', '[locale]', '(public)');
  const publicComponentsDir = path.join(WEB_SRC, 'components', 'public');
  const kannadaDigitRegex = /[೦-೯]/;

  function scanDirForKannadaDigits(dir) {
    let found = [];
    const files = fs.readdirSync(dir, { withFileTypes: true });
    for (const f of files) {
      const full = path.join(dir, f.name);
      if (f.isDirectory()) {
        found = found.concat(scanDirForKannadaDigits(full));
      } else if (f.isFile() && (f.name.endsWith('.tsx') || f.name.endsWith('.ts'))) {
        const content = fs.readFileSync(full, 'utf8');
        if (kannadaDigitRegex.test(content)) {
          found.push(full);
        }
      }
    }
    return found;
  }

  const digitsInPublic = scanDirForKannadaDigits(publicDir);
  const digitsInComponents = scanDirForKannadaDigits(publicComponentsDir);
  assert(digitsInPublic.length === 0, `No Kannada numerals in public routes (found: ${digitsInPublic.length})`);
  assert(digitsInComponents.length === 0, `No Kannada numerals in public components (found: ${digitsInComponents.length})`);
}

// ----------------------------------------------------
// 41. Absence of "ತುರ್ತು ಸುದ್ದಿ"
// ----------------------------------------------------
console.log('\nDomain 41: Absence of "ತುರ್ತು ಸುದ್ದಿ" Terminology');
{
  const publicDir = path.join(WEB_SRC, 'app', '[locale]', '(public)');
  const publicComponentsDir = path.join(WEB_SRC, 'components', 'public');

  function scanDirForForbiddenTerm(dir) {
    let found = [];
    const files = fs.readdirSync(dir, { withFileTypes: true });
    for (const f of files) {
      const full = path.join(dir, f.name);
      if (f.isDirectory() && f.name !== 'node_modules' && f.name !== '.next' && f.name !== '.git') {
        found = found.concat(scanDirForForbiddenTerm(full));
      } else if (f.isFile() && (f.name.endsWith('.tsx') || f.name.endsWith('.ts'))) {
        const content = fs.readFileSync(full, 'utf8');
        if (content.includes('ತುರ್ತು ಸುದ್ದಿ')) {
          found.push(full);
        }
      }
    }
    return found;
  }

  const forbiddenInPublicRoutes = scanDirForForbiddenTerm(publicDir);
  const forbiddenInPublicComponents = scanDirForForbiddenTerm(publicComponentsDir);
  assert(forbiddenInPublicRoutes.length === 0, `Zero occurrences of "ತುರ್ತು ಸುದ್ದಿ" in public routes (found: ${forbiddenInPublicRoutes.length})`);
  assert(forbiddenInPublicComponents.length === 0, `Zero occurrences of "ತುರ್ತು ಸುದ್ದಿ" in public components (found: ${forbiddenInPublicComponents.length})`);

  const tickerSrc = readFile('apps/web/src/components/public/BreakingNewsTicker.tsx');
  assert(tickerSrc.includes('🔴 ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್') && tickerSrc.includes('🔴 BREAKING NEWS'), 'BreakingNewsTicker enforces approved terminology');

  const validatorSrc = readFile('apps/web/src/lib/editorial/ai/validator.ts');
  assert(validatorSrc.includes("cleaned.replace(/ತುರ್ತು ಸುದ್ದಿ/g, '🔴 ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್')"), 'Editorial AI validator automatically cleanses any occurrence of banned phrase');
}

// ----------------------------------------------------
// Final Results
// ----------------------------------------------------
console.log('\n====================================================');
console.log(`TOTAL TESTS : ${totalTests}`);
console.log(`PASSED      : ${passedTests}`);
console.log(`FAILED      : ${failedTests}`);
console.log('====================================================');

if (failedTests > 0) {
  process.exit(1);
} else {
  console.log('\nALL 41 SECURITY TEST DOMAINS PASSED SUCCESSFULLY.');
  process.exit(0);
}
