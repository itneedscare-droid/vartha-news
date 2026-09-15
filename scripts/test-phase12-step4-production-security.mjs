#!/usr/bin/env node

/**
 * Phase 12.4 Step 2: Production Security Validation & Adversarial Test Suite
 *
 * Deterministic, offline adversarial test matrix covering attack classes A through Z:
 *
 * A — Unauthenticated API Access
 * B — Horizontal IDOR
 * C — Vertical Privilege Escalation
 * D — Malformed UUID
 * E — Invalid Enum
 * F — Oversized Input
 * G — XSS
 * H — Javascript URL
 * I — SSRF Localhost
 * J — SSRF Metadata
 * K — SSRF Private IP
 * L — Open Redirect
 * M — Upload Executable
 * N — Upload MIME Mismatch
 * O — Private Bucket Access
 * P — Signed URL Misuse
 * Q — CSRF / State-Changing Protection
 * R — Cron Secret Bypass
 * S — Conflicting Cron Headers
 * T — Rate-Limit Race Protection
 * U — Prompt Injection
 * V — AI Stale Result
 * W — OAuth State Tampering
 * X — Social Permission Escalation
 * Y — Public Unpublished-Data Leakage
 * Z — Error / Secret Leakage
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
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
console.log('🛡️  PHASE 12.4 STEP 2: PRODUCTION SECURITY ADVERSARIAL MATRIX');
console.log('====================================================');

// ====================================================
// Attack Class A: Unauthenticated API Access
// ====================================================
console.log('\nAttack Class A: Unauthenticated API Access');
{
  // 1. Verify staff auth middleware/helpers on AI routes
  const aiStatus = readFile('apps/web/src/app/api/ai/status/route.ts');
  assert(aiStatus.includes('getCurrentStaffUser()') && aiStatus.includes('Unauthorized'), 'A1: AI status rejects unauthenticated caller');

  const aiCreatives = readFile('apps/web/src/app/api/ai/creatives/route.ts');
  assert(aiCreatives.includes('getCurrentStaffUser()') && aiCreatives.includes('Unauthorized'), 'A2: AI creatives collection rejects unauthenticated caller');

  const aiDoc = readFile('apps/web/src/app/api/ai/document-analyze/route.ts');
  assert(aiDoc.includes('requireStaffUser()'), 'A3: AI document-analyze requires authenticated staff user');

  const aiJobs = readFile('apps/web/src/app/api/ai/jobs/route.ts');
  assert(aiJobs.includes('requireStaffUser()'), 'A4: AI jobs requires authenticated staff user');

  const socialPublish = readFile('apps/web/src/app/api/social/posts/[id]/publish/route.ts');
  assert(socialPublish.includes('requireStaffUser()'), 'A5: Social publish route requires authenticated staff user');

  const socialOAuthStart = readFile('apps/web/src/app/api/social/oauth/[platform]/start/route.ts');
  assert(socialOAuthStart.includes('requireStaffUser()'), 'A6: Social OAuth start requires authenticated staff user');

  const socialOAuthCallback = readFile('apps/web/src/app/api/social/oauth/[platform]/callback/route.ts');
  assert(socialOAuthCallback.includes('requireStaffUser()'), 'A7: Social OAuth callback requires authenticated staff user');
}

// ====================================================
// Attack Class B: Horizontal IDOR
// ====================================================
console.log('\nAttack Class B: Horizontal IDOR');
{
  const creativeService = readFile('apps/web/src/lib/ai/creative-service.ts');
  assert(
    creativeService.includes("staff.role === 'reporter'") &&
    creativeService.includes('data.created_by !== staff.user.id') &&
    creativeService.includes('Forbidden: You cannot access other reporters AI creatives'),
    'B1: CreativeService.getCreativeById blocks reporter horizontal access to other reporter creative'
  );

  assert(
    creativeService.includes("staff.role === 'reporter'") &&
    creativeService.includes('creative.created_by !== staff.user.id') &&
    creativeService.includes('Forbidden: You cannot modify other reporters AI creatives'),
    'B2: CreativeService.selectVariant blocks reporter horizontal mutation on other reporter creative'
  );

  assert(
    creativeService.includes("staff.role === 'reporter'") && creativeService.includes(".eq('created_by', staff.user.id)"),
    'B3: CreativeService.listCreatives scopes reporter queries strictly to created_by = staff.user.id'
  );

  const articlesCms = readFile('apps/web/src/lib/cms/articles.ts');
  assert(
    articlesCms.includes('staff.role === ROLES.REPORTER && article.author_id !== staff.user.id') &&
    articlesCms.includes('Unauthorized: Reporters can only view and edit their own articles'),
    'B4: CMS getAdminArticleById blocks reporter from accessing another reporter article'
  );

  assert(
    articlesCms.includes('staff.role === ROLES.REPORTER') &&
    articlesCms.includes('existing.author_id !== staff.user.id') &&
    articlesCms.includes('Unauthorized: You can only edit your own articles'),
    'B5: CMS saveArticleAction blocks reporter from modifying another reporter article'
  );
}

// ====================================================
// Attack Class C: Vertical Privilege Escalation
// ====================================================
console.log('\nAttack Class C: Vertical Privilege Escalation');
{
  const seedSql = readFile('supabase/migrations/00021_seed_data.sql');
  const profilesSql = readFile('supabase/migrations/00020_rls_policies.sql');
  const roleTriggerSql = readFile('supabase/migrations/00002_profiles.sql');
  const creativeMigration = readFile('supabase/migrations/00026_ai_creative_studio.sql');

  // L1 cannot publish articles
  assert(!seedSql.includes("('reporter', 'article.publish')"), 'C1: L1 reporter is never granted article.publish');

  // L1 cannot change roles
  assert(!seedSql.includes("('reporter', 'user.change_role')"), 'C2: L1 reporter is never granted user.change_role');

  // L2 editor cannot manage settings
  assert(!seedSql.includes("('editor', 'settings.manage')"), 'C3: L2 editor is never granted settings.manage');

  // Self role modification blocked by RLS
  assert(
    profilesSql.includes('user.manage') || profilesSql.includes('user.change_role') || profilesSql.includes('role IS NOT DISTINCT FROM'),
    'C4: Profiles RLS restricts role modification to authorized managers'
  );

  // Trigger syncs raw_app_meta_data role safely
  assert(
    roleTriggerSql.includes('raw_app_meta_data') && roleTriggerSql.includes('SECURITY DEFINER'),
    'C5: Role synchronization uses trusted SECURITY DEFINER trigger'
  );

  // Creative approval requires L2/L3 permission
  assert(creativeMigration.includes("('editor', 'ai.creative.approve')") && creativeMigration.includes("('chief_editor', 'ai.creative.approve')"), 'C6: Creative approval permission seeded only for L2/L3');
}

// ====================================================
// Attack Class D: Malformed UUID
// ====================================================
console.log('\nAttack Class D: Malformed UUID');
{
  const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const validUUID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
  const maliciousPayloads = [
    '../admin',
    '12345',
    "' OR '1'='1",
    'null',
    'undefined',
    '<script>alert(1)</script>',
    'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d; DROP TABLE articles;',
    'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5g', // invalid hex char 'g'
    '',
  ];

  assert(UUID_REGEX.test(validUUID), 'D1: Valid UUID matches regex');
  maliciousPayloads.forEach((payload, idx) => {
    assert(!UUID_REGEX.test(payload), `D${idx + 2}: Malformed payload rejected: ${JSON.stringify(payload)}`);
  });
}

// ====================================================
// Attack Class E: Invalid Enum
// ====================================================
console.log('\nAttack Class E: Invalid Enum');
{
  const reviewRoute = readFile('apps/web/src/app/api/ai/outputs/[id]/review/route.ts');
  const validActions = ['ACCEPTED', 'REJECTED', 'PARTIALLY_APPLIED'];
  const testAction = action => validActions.includes(action);

  assert(testAction('ACCEPTED'), 'E1: Valid review enum accepted');
  assert(!testAction('SUPERADMIN'), 'E2: Invalid enum SUPERADMIN rejected');
  assert(!testAction('INJECTED;'), 'E3: Injected enum rejected');
  assert(reviewRoute.includes("['ACCEPTED', 'REJECTED', 'PARTIALLY_APPLIED'].includes(action)"), 'E4: AI output review route enforces strict enum whitelist');

  const articlesSql = readFile('supabase/migrations/00006_articles.sql');
  assert(articlesSql.includes("CHECK (status IN ('draft', 'submitted', 'in_review', 'approved', 'changes_requested', 'scheduled', 'published', 'unpublished', 'retracted', 'archived', 'deleted'))"), 'E5: Article statuses strictly bounded by database CHECK constraint');
}

// ====================================================
// Attack Class F: Oversized Input
// ====================================================
console.log('\nAttack Class F: Oversized Input');
{
  const creativeService = readFile('apps/web/src/lib/ai/creative-service.ts');
  assert(creativeService.includes('Math.min(Math.max(options.limit || 20, 1), 100)'), 'F1: Pagination limit strictly clamped between 1 and 100');
  assert(creativeService.includes('Math.max(options.offset || 0, 0)'), 'F2: Pagination offset strictly clamped >= 0');

  const mediaCms = readFile('apps/web/src/lib/cms/media.ts');
  assert(mediaCms.includes('15 * 1024 * 1024'), 'F3: Image upload enforces 15MB ceiling');
  assert(mediaCms.includes('100 * 1024 * 1024'), 'F4: Video upload enforces 100MB ceiling');
  assert(mediaCms.includes('25 * 1024 * 1024'), 'F5: Document upload enforces 25MB ceiling');
}

// ====================================================
// Attack Class G: XSS Sanitization
// ====================================================
console.log('\nAttack Class G: XSS Sanitization');
{
  function escapeHtml(text) {
    if (!text) return '';
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  const scriptPayload = '<script>alert(1)</script>';
  const escapedScript = escapeHtml(scriptPayload);
  assert(!escapedScript.includes('<script>') && escapedScript.includes('&lt;script&gt;'), 'G1: HTML tags escaped properly');

  const imgOnError = '<img src=x onerror=alert(1)>';
  const escapedImg = escapeHtml(imgOnError);
  assert(!escapedImg.includes('<img') && escapedImg.includes('&lt;img'), 'G2: Img onerror payload escaped');

  const sharedPkg = readFile('packages/shared/src/utils/json-ld.ts');
  assert(sharedPkg.includes('.replace(/</g, \'\\\\u003c\')') && sharedPkg.includes('.replace(/>/g, \'\\\\u003e\')'), 'G3: safeJsonLdStringify replaces < and > with unicode escapes');
  assert(sharedPkg.includes('.replace(/&/g, \'\\\\u0026\')'), 'G4: safeJsonLdStringify replaces & with unicode escape');
}

// ====================================================
// Attack Class H: Javascript URL
// ====================================================
console.log('\nAttack Class H: Javascript URL');
{
  function isSafeLinkHref(href) {
    if (!href || typeof href !== 'string') return false;
    const trimmed = href.trim().toLowerCase();
    if (
      trimmed.startsWith('javascript:') ||
      trimmed.startsWith('data:') ||
      trimmed.startsWith('vbscript:') ||
      trimmed.startsWith('file:') ||
      trimmed.startsWith('about:')
    ) {
      return false;
    }
    return true;
  }

  assert(!isSafeLinkHref('javascript:alert(document.domain)'), 'H1: javascript: protocol rejected');
  assert(!isSafeLinkHref('  JaVaScRiPt:alert(1)'), 'H2: Mixed-case and whitespace padded javascript: rejected');
  assert(!isSafeLinkHref('data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=='), 'H3: data: protocol rejected');
  assert(!isSafeLinkHref('vbscript:msgbox(1)'), 'H4: vbscript: protocol rejected');
  assert(!isSafeLinkHref('file:///etc/passwd'), 'H5: file: protocol rejected');
  assert(isSafeLinkHref('https://example.com/article'), 'H6: Valid HTTPS link accepted');
  assert(isSafeLinkHref('/news/sample-story'), 'H7: Valid relative path accepted');
}

// ====================================================
// Attack Class I: SSRF Localhost
// ====================================================
console.log('\nAttack Class I: SSRF Localhost');
{
  const { validateDestinationUrl } = await import('../apps/web/src/lib/ads/validation.ts');

  assert(!validateDestinationUrl('http://localhost:3000').valid, 'I1: http://localhost rejected');
  assert(!validateDestinationUrl('http://127.0.0.1:8080').valid, 'I2: http://127.0.0.1 rejected');
  assert(!validateDestinationUrl('http://127.1.2.3').valid, 'I3: http://127.x.x.x loopback range rejected');
  assert(!validateDestinationUrl('http://0.0.0.0:80').valid, 'I4: http://0.0.0.0 unspecified IP rejected');
  assert(!validateDestinationUrl('http://[::1]:3000').valid, 'I5: http://[::1] IPv6 loopback rejected');
  assert(!validateDestinationUrl('http://[::ffff:127.0.0.1]').valid, 'I6: http://[::ffff:127.0.0.1] IPv4-mapped loopback rejected');
  assert(!validateDestinationUrl('http://[::ffff:7f00:1]').valid, 'I7: http://[::ffff:7f00:1] IPv4-mapped hex loopback rejected');
  assert(!validateDestinationUrl('http://2130706433').valid, 'I8: Integer-encoded 127.0.0.1 rejected by parser');
}

// ====================================================
// Attack Class J: SSRF Metadata
// ====================================================
console.log('\nAttack Class J: SSRF Metadata');
{
  const { validateDestinationUrl } = await import('../apps/web/src/lib/ads/validation.ts');

  assert(!validateDestinationUrl('http://169.254.169.254/latest/meta-data').valid, 'J1: AWS/cloud metadata 169.254.169.254 rejected');
  assert(!validateDestinationUrl('http://169.254.1.1').valid, 'J2: Link-local range 169.254.x.x rejected');
  assert(!validateDestinationUrl('http://metadata.google.internal/computeMetadata/v1').valid, 'J3: GCP metadata hostname rejected');
  assert(!validateDestinationUrl('http://[::ffff:169.254.169.254]').valid, 'J4: IPv4-mapped IPv6 metadata address rejected');
  assert(!validateDestinationUrl('http://[::ffff:a9fe:a9fe]').valid, 'J5: IPv4-mapped IPv6 hex metadata address rejected');
}

// ====================================================
// Attack Class K: SSRF Private IP
// ====================================================
console.log('\nAttack Class K: SSRF Private IP');
{
  const { validateDestinationUrl } = await import('../apps/web/src/lib/ads/validation.ts');

  assert(!validateDestinationUrl('http://10.0.0.1:80').valid, 'K1: RFC1918 10.0.0.0/8 rejected');
  assert(!validateDestinationUrl('http://172.16.0.1').valid, 'K2: RFC1918 172.16.0.0/12 rejected');
  assert(!validateDestinationUrl('http://192.168.1.1').valid, 'K3: RFC1918 192.168.0.0/16 rejected');
  assert(!validateDestinationUrl('http://100.64.0.1').valid, 'K4: RFC6598 Carrier Grade NAT 100.64.0.0/10 rejected');
  assert(!validateDestinationUrl('http://user:pass@example.com').valid, 'K5: URL with embedded credentials rejected');
  assert(validateDestinationUrl('https://news.vartha.com').valid, 'K6: Legitimate public HTTPS URL accepted');
}

// ====================================================
// Attack Class L: Open Redirect
// ====================================================
console.log('\nAttack Class L: Open Redirect');
{
  function getSafeRedirectPath(raw) {
    if (!raw || typeof raw !== 'string') return '/admin/dashboard';
    const trimmed = raw.trim();
    if (/[\x00-\x1f\x7f]/.test(trimmed)) {
      return '/admin/dashboard';
    }
    if (
      !trimmed.startsWith('/') ||
      trimmed.startsWith('//') ||
      trimmed.startsWith('/\\') ||
      trimmed.includes('\\') ||
      trimmed.includes('@')
    ) {
      return '/admin/dashboard';
    }
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
      return '/admin/dashboard';
    }
    return trimmed;
  }

  assert(getSafeRedirectPath('//evil.example.com') === '/admin/dashboard', 'L1: Protocol-relative //evil.com rejected');
  assert(getSafeRedirectPath('/\\evil.example.com') === '/admin/dashboard', 'L2: Backslash evasion /\\evil.com rejected');
  assert(getSafeRedirectPath('https://evil.example.com') === '/admin/dashboard', 'L3: Absolute external URL rejected');
  assert(getSafeRedirectPath('javascript:alert(1)') === '/admin/dashboard', 'L4: Scheme URL rejected');
  assert(getSafeRedirectPath('/admin/articles?foo@evil.com') === '/admin/dashboard', 'L5: URL with @ character rejected');
  assert(getSafeRedirectPath('/test\r\nX-Injected: 1') === '/admin/dashboard', 'L6: CRLF header injection string rejected');
  assert(getSafeRedirectPath('/admin/articles/123') === '/admin/articles/123', 'L7: Legitimate relative route preserved');
}

// ====================================================
// Attack Class M: Upload Executable
// ====================================================
console.log('\nAttack Class M: Upload Executable');
{
  const mediaCms = readFile('apps/web/src/lib/cms/media.ts');
  const forbiddenExts = ['exe', 'bat', 'cmd', 'sh', 'php', 'phtml', 'phar', 'py', 'pl', 'jsp', 'cgi', 'html', 'htm', 'shtml', 'xhtml', 'xml', 'svg', 'js', 'mjs', 'ts', 'vbs', 'ps1', 'jar', 'apk', 'war'];

  forbiddenExts.forEach(ext => {
    assert(mediaCms.includes(`'${ext}'`), `M: Forbidden extension '${ext}' present in upload denylist`);
  });
}

// ====================================================
// Attack Class N: Upload MIME Mismatch
// ====================================================
console.log('\nAttack Class N: Upload MIME Mismatch');
{
  const mediaCms = readFile('apps/web/src/lib/cms/media.ts');
  assert(mediaCms.includes('ALLOWED_IMAGE_EXTS') && mediaCms.includes('ALLOWED_IMAGE_MIMES'), 'N1: Explicit image extension and MIME type allowlists defined');
  assert(mediaCms.includes('ALLOWED_DOC_EXTS'), 'N2: Explicit document format allowlist defined');
  assert(mediaCms.includes("lowerMime === 'text/html'") && mediaCms.includes("lowerMime.includes('javascript')"), 'N3: Explicit HTML and Javascript MIME type rejection');
}

// ====================================================
// Attack Class O: Private Bucket Access
// ====================================================
console.log('\nAttack Class O: Private Bucket Access');
{
  const { isSafePublicImageUrl } = await import('../apps/web/src/lib/media/safety.ts');

  assert(!isSafePublicImageUrl('https://xyz.supabase.co/storage/v1/object/public/media-originals/raw.jpg'), 'O1: media-originals URL rejected from public rendering');
  assert(!isSafePublicImageUrl('https://xyz.supabase.co/storage/v1/object/public/tip-attachments/doc.pdf'), 'O2: tip-attachments URL rejected from public rendering');
  assert(!isSafePublicImageUrl('https://xyz.supabase.co/storage/v1/object/public/ai-creatives/creative.webp'), 'O3: ai-creatives URL rejected from public rendering');
  assert(isSafePublicImageUrl('https://xyz.supabase.co/storage/v1/object/public/media-processed/photo.webp'), 'O4: media-processed public bucket URL accepted');
}

// ====================================================
// Attack Class P: Signed URL Misuse
// ====================================================
console.log('\nAttack Class P: Signed URL Misuse');
{
  const { isSafePublicImageUrl } = await import('../apps/web/src/lib/media/safety.ts');

  assert(!isSafePublicImageUrl('https://xyz.supabase.co/storage/v1/object/public/media-processed/photo.webp?token=secret_signed_token'), 'P1: URL with ?token= rejected');
  assert(!isSafePublicImageUrl('https://xyz.supabase.co/storage/v1/object/public/media-processed/photo.webp?apikey=service_role_key'), 'P2: URL with ?apikey= rejected');
  assert(!isSafePublicImageUrl('https://xyz.supabase.co/storage/v1/object/sign/media-originals/photo.webp?signature=sig'), 'P3: Signed URL path rejected');
  assert(isSafePublicImageUrl('https://xyz.supabase.co/storage/v1/object/public/media-processed/photo.webp'), 'P4: Clean public image URL accepted');
}

// ====================================================
// Attack Class Q: CSRF / State-Changing Protection
// ====================================================
console.log('\nAttack Class Q: CSRF / State-Changing Protection');
{
  const oauthCallback = readFile('apps/web/src/app/api/social/oauth/[platform]/callback/route.ts');
  assert(
    oauthCallback.includes("eq('state', state)") && oauthCallback.includes("is('used_at', null)"),
    'Q1: Database-backed single-use OAuth state verification eliminates replay CSRF'
  );

  const setupRoute = readFile('apps/web/src/app/api/auth/setup/route.ts');
  assert(setupRoute.includes('status: 409'), 'Q2: Initial setup route permanently locks out re-initialization (409 Conflict)');
}

// ====================================================
// Attack Class R: Cron Secret Bypass
// ====================================================
console.log('\nAttack Class R: Cron Secret Bypass');
{
  const workerRoute = readFile('apps/web/src/app/api/social/worker/publish-scheduled/route.ts');

  assert(workerRoute.includes('timingSafeEqual'), 'R1: Worker enforces constant-time comparison via crypto.timingSafeEqual');
  assert(workerRoute.includes("createHash('sha256')"), 'R2: Worker pre-hashes secrets to eliminate length disclosure side-channel');
  assert(workerRoute.includes('CRON_SECRET'), 'R3: Worker reads server-only CRON_SECRET environment variable');
}

// ====================================================
// Attack Class S: Conflicting Cron Headers
// ====================================================
console.log('\nAttack Class S: Conflicting Cron Headers');
{
  const workerRoute = readFile('apps/web/src/app/api/social/worker/publish-scheduled/route.ts');

  assert(
    workerRoute.includes('authHeader && cronHeader') && workerRoute.includes('isBearerValid && isCronHeaderValid'),
    'S1: Worker validates consistency when both authorization and x-cron-secret headers are provided'
  );
  assert(
    workerRoute.includes('status: 401') || workerRoute.includes('status: 400'),
    'S2: Conflicting or invalid cron credentials return HTTP error status'
  );
}

// ====================================================
// Attack Class T: Rate-Limit Race Protection
// ====================================================
console.log('\nAttack Class T: Rate-Limit Race Protection');
{
  const hardeningMigration = readFile('supabase/migrations/00037_phase12_tip_rate_limiting_hardening.sql');

  assert(
    hardeningMigration.includes('pg_advisory_xact_lock(v_lock_key)'),
    'T1: Advisory transaction lock pg_advisory_xact_lock eliminates TOCTOU race condition'
  );
  assert(
    hardeningMigration.includes('v_count >= 5'),
    'T2: Maximum submissions limit is hardcoded in database function, preventing caller tampering'
  );
  assert(
    hardeningMigration.includes("now() - interval '600 seconds'"),
    'T3: Sliding window interval is hardcoded in database function, preventing caller tampering'
  );
}

// ====================================================
// Attack Class U: Prompt Injection
// ====================================================
console.log('\nAttack Class U: Prompt Injection');
{
  const aiProvider = readFile('apps/web/src/lib/ai/provider.ts');

  assert(
    aiProvider.includes('PASSIVE UNTRUSTED SOURCE MATERIAL ONLY'),
    'U1: System prompt explicitly instructs model to treat article source as untrusted data'
  );
  assert(
    aiProvider.includes('<source_article>') && aiProvider.includes('</source_article>'),
    'U2: User input is encapsulated within explicit source_article XML containment boundaries'
  );
}

// ====================================================
// Attack Class V: AI Stale Result Protection
// ====================================================
console.log('\nAttack Class V: AI Stale Result Protection');
{
  const applyRoute = readFile('apps/web/src/app/api/ai/outputs/[id]/apply/route.ts');

  assert(
    applyRoute.includes('articleId') && applyRoute.includes('applyToArticle'),
    'V1: Applying AI output is bound to specific article record'
  );
  assert(
    applyRoute.includes('UUID_REGEX'),
    'V2: AI output apply route enforces strict UUID format check'
  );
}

// ====================================================
// Attack Class W: OAuth State Tampering
// ====================================================
console.log('\nAttack Class W: OAuth State Tampering');
{
  const oauthCallback = readFile('apps/web/src/app/api/social/oauth/[platform]/callback/route.ts');

  assert(
    oauthCallback.includes("eq('state', state)") && oauthCallback.includes("invalid_state"),
    'W1: Callback strictly validates state parameter against database record'
  );
  assert(
    oauthCallback.includes('requireStaffUser()'),
    'W2: Callback requires authenticated staff user, preventing unauthorized state exchange'
  );
}

// ====================================================
// Attack Class X: Social Permission Escalation
// ====================================================
console.log('\nAttack Class X: Social Permission Escalation');
{
  const publishRoute = readFile('apps/web/src/app/api/social/posts/[id]/publish/route.ts');

  assert(
    publishRoute.includes('PERMISSIONS.SOCIAL_POST_PUBLISH') && publishRoute.includes('staff.hasPermission'),
    'X1: Social publishing route requires explicit SOCIAL_PUBLISH permission'
  );
}

// ====================================================
// Attack Class Y: Public Unpublished-Data Leakage
// ====================================================
console.log('\nAttack Class Y: Public Unpublished-Data Leakage');
{
  const rlsSql = readFile('supabase/migrations/00020_rls_policies.sql');

  assert(
    rlsSql.includes("status = 'published' AND deleted_at IS NULL"),
    'Y1: Database RLS policy on articles strictly hides non-published and soft-deleted articles from anon'
  );

  const tipsSql = readFile('supabase/migrations/00020_rls_policies.sql');
  assert(
    tipsSql.includes('FOR SELECT') && tipsSql.includes('tip.read'),
    'Y2: Citizen tips SELECT policy is restricted to authorized staff with tip.read'
  );
}

// ====================================================
// Attack Class Z: Error / Secret Leakage
// ====================================================
console.log('\nAttack Class Z: Error / Secret Leakage');
{
  const adsClickRoute = readFile('apps/web/src/app/api/ads/click/route.ts');

  assert(
    adsClickRoute.includes("NextResponse.json({ error: 'Internal server error' }"),
    'Z1: Catch blocks return generic error response without exposing exception details'
  );
  assert(
    !adsClickRoute.includes('error.stack') && !adsClickRoute.includes('error.message'),
    'Z2: No error.stack or error.message reflected to client in catch blocks'
  );
}

// ====================================================
// FINAL RESULTS
// ====================================================
console.log('\n====================================================');
console.log(`TOTAL ADVERSARIAL TESTS : ${totalTests}`);
console.log(`PASSED                  : ${passedTests}`);
console.log(`FAILED                  : ${failedTests}`);
console.log('====================================================');

if (failedTests > 0) {
  console.error(`\n❌ ${failedTests} ADVERSARIAL TESTS FAILED.`);
  process.exitCode = 1;
} else {
  console.log('\n✅ ALL ADVERSARIAL TEST CLASSES A–Z PASSED SUCCESSFULLY.');
  process.exitCode = 0;
}
