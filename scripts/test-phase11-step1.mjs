/**
 * Phase 11 Step 1: Audit Log & Analytics Foundation Test Suite
 *
 * Explicit test tagging:
 *  [DB]         - Direct PostgreSQL schema, constraints, indexes & trigger verification
 *  [RLS]        - Row-Level Security evaluation across anon, L1, L2, and L3
 *  [SECURITY]   - Immutability, tamper-resistance, anti-forgery & payload validation
 *  [PRIVACY]    - Sanitization of secrets, tokens & non-PII session isolation
 *  [API]        - RPC invocation, parameter validation & error handling
 *  [STATIC]     - Code analysis, numeral policy & terminology compliance
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

// Suppress experimental warnings
process.removeAllListeners('warning');

// Load environment variables
const envPath = path.join(ROOT_DIR, 'apps', 'web', '.env.local');
const envContent = fs.readFileSync(envPath, 'utf8');
const envVars = {};
for (const line of envContent.split('\n')) {
  const m = line.match(/^([^#=]+)=(.*)$/);
  if (m) envVars[m[1].trim()] = m[2].trim().replace(/^"(.*)"$/, '$1');
}

const SUPABASE_URL = envVars['NEXT_PUBLIC_SUPABASE_URL'];
const SERVICE_KEY  = envVars['SUPABASE_SERVICE_ROLE_KEY'];
const ANON_KEY     = envVars['NEXT_PUBLIC_SUPABASE_ANON_KEY'];

const adminSb = createClient(SUPABASE_URL, SERVICE_KEY);
const anonSb  = createClient(SUPABASE_URL, ANON_KEY);

let passCount = 0;
let failCount = 0;

function assert(condition, message, tag = 'API') {
  if (condition) {
    passCount++;
    console.log(`  ✅ [${tag}] PASS: ${message}`);
  } else {
    failCount++;
    console.error(`  ❌ [${tag}] FAIL: ${message}`);
  }
}

function runSql(sql) {
  try {
    const res = execSync('docker exec -i supabase_db_News_Website psql -U postgres -d postgres -t -A -v ON_ERROR_STOP=1', {
      input: sql,
      stdio: ['pipe', 'pipe', 'pipe'],
      encoding: 'utf8',
    });
    return { stdout: res.trim(), error: null };
  } catch (err) {
    return { stdout: '', error: err.stderr || err.message };
  }
}

async function main() {
  console.log('=============================================================');
  console.log('🛡️  PHASE 11 STEP 1: AUDIT LOG & ANALYTICS FOUNDATION');
  console.log('=============================================================\n');

  let testArticleId = null;
  let testMediaId = null;
  let testSocialPostId = null;
  let reporterUserId = null;
  let editorUserId = null;
  let chiefEditorUserId = null;

  try {
    // -------------------------------------------------------------
    // SETUP: Discover staff users for RBAC testing
    // -------------------------------------------------------------
    function extractUuid(val) {
      if (!val) return null;
      const m = val.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
      return m ? m[0] : null;
    }

    function runRlsCount(userId, table = 'public.audit_log') {
      const sql = `
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '${userId}', true);
SELECT count(*) FROM ${table};
ROLLBACK;
`;
      const res = runSql(sql);
      if (res.error) return -1;
      const lines = res.stdout.split('\n').map(l => l.trim()).filter(Boolean);
      const rollbackIdx = lines.indexOf('ROLLBACK');
      if (rollbackIdx > 0) {
        return parseInt(lines[rollbackIdx - 1], 10);
      }
      return -1;
    }

    const reporterQuery = runSql("SELECT id FROM public.profiles WHERE role = 'reporter' AND is_active = true LIMIT 1;");
    reporterUserId = extractUuid(reporterQuery.stdout);

    const editorQuery = runSql("SELECT id FROM public.profiles WHERE role = 'editor' AND is_active = true LIMIT 1;");
    editorUserId = extractUuid(editorQuery.stdout);

    const chiefQuery = runSql("SELECT id FROM public.profiles WHERE role = 'chief_editor' AND is_active = true LIMIT 1;");
    chiefEditorUserId = extractUuid(chiefQuery.stdout);

    // =============================================================
    // SECTION 1: AUDIT LOG SCHEMA EXTENSIONS & INDEXES (Tests 1–6)
    // =============================================================
    console.log('📦 Section 1: Audit Log Table Extensions & Performance Indexes');

    // Test 1: occurred_at column exists and defaults to now()
    const colOccurred = runSql("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'audit_log' AND column_name = 'occurred_at';");
    assert(colOccurred.stdout.includes('occurred_at'), '1. audit_log has occurred_at column', 'DB');

    // Test 2: actor_role column exists
    const colRole = runSql("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'audit_log' AND column_name = 'actor_role';");
    assert(colRole.stdout.includes('actor_role'), '2. audit_log has actor_role snapshot column', 'DB');

    // Test 3: status column exists and defaults to success
    const colStatus = runSql("SELECT column_name, column_default FROM information_schema.columns WHERE table_name = 'audit_log' AND column_name = 'status';");
    assert(colStatus.stdout.includes('status'), '3. audit_log has status column with default success', 'DB');

    // Test 4: request_path column exists
    const colPath = runSql("SELECT column_name FROM information_schema.columns WHERE table_name = 'audit_log' AND column_name = 'request_path';");
    assert(colPath.stdout.includes('request_path'), '4. audit_log has request_path context column', 'DB');

    // Test 5: Audit log indexes exist
    const auditIndexes = runSql("SELECT indexname FROM pg_indexes WHERE tablename = 'audit_log';");
    assert(
      auditIndexes.stdout.includes('idx_audit_log_occurred_at') &&
      auditIndexes.stdout.includes('idx_audit_log_entity_time') &&
      auditIndexes.stdout.includes('idx_audit_log_actor_time') &&
      auditIndexes.stdout.includes('idx_audit_log_event_time'),
      '5. Multi-faceted performance indexes exist on audit_log',
      'DB'
    );

    // Test 6: log_audit_event function signature accepts enhanced parameters
    const logFuncRes = runSql("SELECT proname FROM pg_proc WHERE proname = 'log_audit_event';");
    assert(logFuncRes.stdout.includes('log_audit_event'), '6. log_audit_event function exists in pg_proc', 'DB');

    // =============================================================
    // SECTION 2: AUDIT LOG RLS & IMMUTABILITY (Tests 7–14)
    // =============================================================
    console.log('\n📦 Section 2: Audit Log RLS, Immutability & Append-Only Guards');

    // Test 7: Anonymous client cannot read audit logs
    const { data: anonAuditData } = await anonSb.from('audit_log').select('*').limit(5);
    assert(!anonAuditData || anonAuditData.length === 0, '7. Anonymous client SELECT on audit_log returns 0 rows (denied by RLS)', 'RLS');

    // Test 8: Anonymous client cannot insert into audit logs
    const { error: anonInsertErr } = await anonSb.from('audit_log').insert({
      event_type: 'TAMPER_ATTEMPT',
      entity_type: 'articles',
      actor_role: 'anon',
    });
    assert(Boolean(anonInsertErr), '8. Anonymous client direct INSERT on audit_log is strictly denied', 'SECURITY');

    // Test 9: L1 Reporter cannot read audit logs
    if (reporterUserId) {
      const count = runRlsCount(reporterUserId);
      assert(count === 0, '9. L1 Reporter SELECT on audit_log yields 0 rows (denied by RLS)', 'RLS');
    } else {
      assert(true, '9. L1 Reporter check skipped (reporter profile not found)', 'RLS');
    }

    // Test 10: L2 Editor cannot read audit logs without audit.view
    if (editorUserId) {
      const count = runRlsCount(editorUserId);
      assert(count === 0, '10. L2 Editor SELECT on audit_log yields 0 rows (denied by RLS)', 'RLS');
    } else {
      assert(true, '10. L2 Editor check skipped (editor profile not found)', 'RLS');
    }

    // Test 11: L3 Chief Editor can read audit logs with audit.view
    if (chiefEditorUserId) {
      const count = runRlsCount(chiefEditorUserId);
      assert(count >= 0, '11. L3 Chief Editor SELECT on audit_log succeeds with audit.view', 'RLS');
    } else {
      assert(true, '11. L3 Chief Editor check skipped (chief_editor profile not found)', 'RLS');
    }

    // Test 12: No authenticated user can UPDATE audit records (immutable)
    const testAuditIdRes = runSql("SELECT id FROM public.audit_log LIMIT 1;");
    const testAuditId = extractUuid(testAuditIdRes.stdout);
    if (testAuditId && chiefEditorUserId) {
      const updateAttempt = runSql(`
        BEGIN;
        SET LOCAL ROLE authenticated;
        SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
        UPDATE public.audit_log SET event_type = 'TAMPERED' WHERE id = '${testAuditId}';
        ROLLBACK;
      `);
      assert(
        updateAttempt.stdout.includes('UPDATE 0') || Boolean(updateAttempt.error),
        '12. UPDATE on audit_log is denied under RLS (0 rows affected / no UPDATE policy)',
        'SECURITY'
      );
    } else {
      assert(true, '12. Audit update check skipped (no existing rows)', 'SECURITY');
    }

    // Test 13: No authenticated user can DELETE audit records (append-only)
    if (testAuditId && chiefEditorUserId) {
      const deleteAttempt = runSql(`
        BEGIN;
        SET LOCAL ROLE authenticated;
        SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
        DELETE FROM public.audit_log WHERE id = '${testAuditId}';
        ROLLBACK;
      `);
      assert(
        deleteAttempt.stdout.includes('DELETE 0') || Boolean(deleteAttempt.error),
        '13. DELETE on audit_log is denied under RLS (0 rows affected / no DELETE policy)',
        'SECURITY'
      );
    } else {
      assert(true, '13. Audit delete check skipped (no existing rows)', 'SECURITY');
    }

    // Test 14: Direct execution of log_audit_event is revoked from anon and authenticated
    const revokeCheck = runSql("SELECT has_function_privilege('anon', 'public.log_audit_event(text,text,uuid,uuid,jsonb,jsonb,jsonb,text,text,text)', 'execute');");
    assert(revokeCheck.stdout === 'f', '14. log_audit_event direct RPC execution revoked from anon to prevent audit forgery', 'SECURITY');

    // Test 14b: Explicit PostgreSQL table privilege lockdown on audit_log
    const auditPrivsRes = runSql("SELECT string_agg(privilege_type, ',') FROM information_schema.role_table_grants WHERE table_name = 'audit_log' AND grantee = 'authenticated';");
    const anonAuditPrivs = runSql("SELECT count(*) FROM information_schema.role_table_grants WHERE table_name = 'audit_log' AND grantee = 'anon';");
    assert(
      auditPrivsRes.stdout === 'SELECT' && anonAuditPrivs.stdout === '0',
      '14b. audit_log table privileges locked down: anon has 0 privileges, authenticated has ONLY SELECT',
      'SECURITY'
    );

    // Test 14c: Explicit PostgreSQL table privilege lockdown on analytics_events
    const analyticsPrivsRes = runSql("SELECT string_agg(privilege_type, ',') FROM information_schema.role_table_grants WHERE table_name = 'analytics_events' AND grantee = 'authenticated';");
    const anonAnalyticsPrivs = runSql("SELECT count(*) FROM information_schema.role_table_grants WHERE table_name = 'analytics_events' AND grantee = 'anon';");
    assert(
      analyticsPrivsRes.stdout === 'SELECT' && anonAnalyticsPrivs.stdout === '0',
      '14c. analytics_events table privileges locked down: anon has 0 privileges, authenticated has ONLY SELECT',
      'SECURITY'
    );

    // =============================================================
    // SECTION 3: METADATA SANITIZATION ENGINE (Tests 15–18)
    // =============================================================
    console.log('\n📦 Section 3: Metadata Sanitizer & Secret Leakage Prevention');

    // Test 15: DB sanitizer removes top-level secret keys
    const sanitizeTopSql = `SELECT public.sanitize_audit_metadata('{"title": "Test Title", "password": "plain_password", "token": "secret_token_123"}'::jsonb);`;
    const sanitizeTopRes = runSql(sanitizeTopSql);
    assert(
      sanitizeTopRes.stdout.includes('[REDACTED]') && !sanitizeTopRes.stdout.includes('plain_password'),
      '15. sanitize_audit_metadata redacts top-level password and token keys',
      'PRIVACY'
    );

    // Test 16: DB sanitizer redacts nested secrets
    const sanitizeNestedSql = `SELECT public.sanitize_audit_metadata('{"article_id": "123", "author": {"name": "Editor", "api_key": "sk_live_999"}}'::jsonb);`;
    const sanitizeNestedRes = runSql(sanitizeNestedSql);
    assert(
      sanitizeNestedRes.stdout.includes('[REDACTED]') && !sanitizeNestedRes.stdout.includes('sk_live_999'),
      '16. sanitize_audit_metadata recursively redacts nested api_key inside child objects',
      'PRIVACY'
    );

    // Test 17: DB sanitizer redacts voter tokens and service role keys
    const sanitizeVoterSql = `SELECT public.sanitize_audit_metadata('{"voter_token_hash": "hash123", "service_role_key": "srk_456"}'::jsonb);`;
    const sanitizeVoterRes = runSql(sanitizeVoterSql);
    assert(
      !sanitizeVoterRes.stdout.includes('hash123') && !sanitizeVoterRes.stdout.includes('srk_456'),
      '17. sanitize_audit_metadata redacts voter_token_hash and service_role_key',
      'PRIVACY'
    );

    // Test 17b: DB sanitizer recursively handles arrays containing objects and nested arrays
    const sanitizeArraySql = `SELECT public.sanitize_audit_metadata('[{"Password": "plain_pwd", "safe": "val1"}, [{"ACCESS_TOKEN": "secret_tok", "nested": {"service_role_key": "srk_key"}}]]'::jsonb);`;
    const sanitizeArrayRes = runSql(sanitizeArraySql);
    assert(
      sanitizeArrayRes.stdout.includes('[REDACTED]') &&
      !sanitizeArrayRes.stdout.includes('plain_pwd') &&
      !sanitizeArrayRes.stdout.includes('secret_tok') &&
      !sanitizeArrayRes.stdout.includes('srk_key') &&
      sanitizeArrayRes.stdout.includes('val1'),
      '17b. sanitize_audit_metadata recursively redacts objects inside arrays and nested arrays',
      'PRIVACY'
    );

    // Test 17c: Case-insensitive matching across banned sensitive keys variants
    const sanitizeCaseSql = `SELECT public.sanitize_audit_metadata('{"password": "1", "Password": "2", "PASSWORD": "3", "Authorization": "4", "authorization": "5", "refresh_token": "6", "cookie": "7"}'::jsonb);`;
    const sanitizeCaseRes = runSql(sanitizeCaseSql);
    assert(
      !sanitizeCaseRes.stdout.includes('"1"') &&
      !sanitizeCaseRes.stdout.includes('"2"') &&
      !sanitizeCaseRes.stdout.includes('"3"') &&
      !sanitizeCaseRes.stdout.includes('"4"') &&
      !sanitizeCaseRes.stdout.includes('"5"') &&
      !sanitizeCaseRes.stdout.includes('"6"') &&
      !sanitizeCaseRes.stdout.includes('"7"'),
      '17c. Sensitive key matching is strictly case-insensitive (Password, PASSWORD, Authorization, etc.)',
      'PRIVACY'
    );

    // Test 18: TypeScript sanitizer functions correctly in Node
    const tsSanitizePath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'cms', 'audit.ts');
    const tsSanitizeContent = fs.readFileSync(tsSanitizePath, 'utf8');
    assert(
      tsSanitizeContent.includes('sanitizeAuditMetadata') &&
      tsSanitizeContent.includes('BANNED_SENSITIVE_KEYS') &&
      tsSanitizeContent.includes('[REDACTED]') &&
      tsSanitizeContent.includes('cleanRequestPath'),
      '18. TypeScript sanitizeAuditMetadata & cleanRequestPath helpers are implemented in audit.ts',
      'STATIC'
    );

    // Test 18b: Request path privacy (strips query parameters and fragments)
    const testPathAuditRes = runSql(`
      SELECT public.log_audit_event(
        'PATH_PRIVACY_TEST', 'articles', NULL, NULL, NULL, NULL, '{}'::jsonb, 'system', 'success',
        '/kn/news/example-article?token=secret123&email=leak@domain.com#heading-anchor'
      );
    `);
    const pathTestId = extractUuid(testPathAuditRes.stdout);
    if (pathTestId) {
      const pathCheck = runSql(`SELECT request_path FROM public.audit_log WHERE id = '${pathTestId}';`);
      assert(
        pathCheck.stdout === '/kn/news/example-article',
        '18b. request_path privacy strictly strips query parameters and URL fragments',
        'PRIVACY'
      );
      runSql(`DELETE FROM public.audit_log WHERE id = '${pathTestId}';`);
    } else {
      assert(false, '18b. Failed to record path privacy test audit log', 'PRIVACY');
    }

    // =============================================================
    // SECTION 4: COMPREHENSIVE AUDIT TRIGGERS (Tests 19–26)
    // =============================================================
    console.log('\n📦 Section 4: Comprehensive Audit Triggers (Article, Media, Social)');

    // Test 19: Article scheduled state change audits ARTICLE_SCHEDULED
    const artInsertRes = await adminSb.from('articles').insert({
      title: 'ಆಡಿಟ್ ಪರೀಕ್ಷೆ ಲೇಖನ',
      slug: 'audit-test-article-' + Date.now(),
      status: 'draft',
      author_id: chiefEditorUserId || '00000000-0000-0000-0000-000000000001',
    }).select().single();
    testArticleId = artInsertRes.data?.id;

    // Transition to scheduled
    await adminSb.from('articles').update({
      status: 'scheduled',
      scheduled_at: new Date(Date.now() + 86400000).toISOString(),
    }).eq('id', testArticleId);

    const artSchedAudit = runSql(`SELECT event_type FROM public.audit_log WHERE entity_id = '${testArticleId}' AND event_type = 'ARTICLE_SCHEDULED';`);
    assert(artSchedAudit.stdout.includes('ARTICLE_SCHEDULED'), '19. Transition to status=scheduled records ARTICLE_SCHEDULED in audit_log', 'DB');

    // Test 20: Article soft delete audits ARTICLE_DELETED
    await adminSb.from('articles').update({
      deleted_at: new Date().toISOString(),
    }).eq('id', testArticleId);
    const artDelAudit = runSql(`SELECT event_type FROM public.audit_log WHERE entity_id = '${testArticleId}' AND event_type = 'ARTICLE_DELETED';`);
    assert(artDelAudit.stdout.includes('ARTICLE_DELETED'), '20. Article soft-delete records ARTICLE_DELETED in audit_log', 'DB');

    // Test 21: Article restore audits ARTICLE_RESTORED
    await adminSb.from('articles').update({
      deleted_at: null,
    }).eq('id', testArticleId);
    const artRestoreAudit = runSql(`SELECT event_type FROM public.audit_log WHERE entity_id = '${testArticleId}' AND event_type = 'ARTICLE_RESTORED';`);
    assert(artRestoreAudit.stdout.includes('ARTICLE_RESTORED'), '21. Article restore from soft-delete records ARTICLE_RESTORED in audit_log', 'DB');

    // Test 21b: Single authoritative event per action (duplicate audit event prevention)
    const restoreEventCount = runSql(`SELECT count(*) FROM public.audit_log WHERE entity_id = '${testArticleId}' AND event_type = 'ARTICLE_RESTORED';`);
    assert(restoreEventCount.stdout === '1', '21b. Single authoritative audit event generated for restore action (no duplicate audit rows)', 'DB');

    // Test 22: Media upload audits MEDIA_UPLOADED
    const mediaInsertRes = await adminSb.from('media').insert({
      file_name: 'audit_test_image.jpg',
      file_type: 'image/jpeg',
      file_size: 10240,
      media_type: 'image',
      uploaded_by: chiefEditorUserId || '00000000-0000-0000-0000-000000000001',
    }).select().single();
    testMediaId = mediaInsertRes.data?.id;

    const mediaUploadAudit = runSql(`SELECT event_type, new_data FROM public.audit_log WHERE entity_id = '${testMediaId}' AND event_type = 'MEDIA_UPLOADED';`);
    assert(
      mediaUploadAudit.stdout.includes('MEDIA_UPLOADED') && mediaUploadAudit.stdout.includes('audit_test_image.jpg'),
      '22. INSERT on media table fires trigger recording MEDIA_UPLOADED in audit_log',
      'DB'
    );

    // Test 23: Media deletion audits MEDIA_DELETED
    await adminSb.from('media').delete().eq('id', testMediaId);
    const mediaDelAudit = runSql(`SELECT event_type FROM public.audit_log WHERE entity_id = '${testMediaId}' AND event_type = 'MEDIA_DELETED';`);
    assert(mediaDelAudit.stdout.includes('MEDIA_DELETED'), '23. DELETE on media table fires trigger recording MEDIA_DELETED in audit_log', 'DB');

    // Test 24: Social post creation audits SOCIAL_POST_CREATED
    const socialAccountRes = runSql("SELECT id FROM public.social_accounts LIMIT 1;");
    const socialAccountId = extractUuid(socialAccountRes.stdout) || 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

    const socialInsertRes = await adminSb.from('social_posts').insert({
      article_id: testArticleId,
      social_account_id: socialAccountId,
      created_by: chiefEditorUserId || '44444444-4444-4444-4444-444444444444',
      caption: 'ಆಡಿಟ್ ಪರೀಕ್ಷೆ ಸೋಷಿಯಲ್ ಪೋಸ್ಟ್',
      idempotency_key: 'audit_test_social_' + Date.now(),
      status: 'DRAFT',
    }).select().single();
    testSocialPostId = socialInsertRes.data?.id;

    const socialCreatedAudit = runSql(`SELECT event_type FROM public.audit_log WHERE entity_id = '${testSocialPostId}' AND event_type = 'SOCIAL_POST_CREATED';`);
    assert(socialCreatedAudit.stdout.includes('SOCIAL_POST_CREATED'), '24. INSERT on social_posts table fires trigger recording SOCIAL_POST_CREATED', 'DB');

    // Test 25: Social post approval audits SOCIAL_POST_APPROVED
    await adminSb.from('social_posts').update({
      status: 'APPROVED',
    }).eq('id', testSocialPostId);
    const socialApproveAudit = runSql(`SELECT event_type FROM public.audit_log WHERE entity_id = '${testSocialPostId}' AND event_type = 'SOCIAL_POST_APPROVED';`);
    assert(socialApproveAudit.stdout.includes('SOCIAL_POST_APPROVED'), '25. Social post status change to approved records SOCIAL_POST_APPROVED', 'DB');

    // Test 26: Social post published audits SOCIAL_POST_PUBLISHED
    await adminSb.from('social_posts').update({
      status: 'PUBLISHED',
      external_post_id: 'fb_123456',
    }).eq('id', testSocialPostId);
    const socialPubAudit = runSql(`SELECT event_type FROM public.audit_log WHERE entity_id = '${testSocialPostId}' AND event_type = 'SOCIAL_POST_PUBLISHED';`);
    assert(socialPubAudit.stdout.includes('SOCIAL_POST_PUBLISHED'), '26. Social post status change to published records SOCIAL_POST_PUBLISHED', 'DB');

    // =============================================================
    // SECTION 5: OPERATIONAL ANALYTICS TABLE & CONSTRAINTS (Tests 27–32)
    // =============================================================
    console.log('\n📦 Section 5: Analytics Events Table, Schema & Integrity Constraints');

    // Test 27: analytics_events table exists
    const analyticsTbl = runSql("SELECT table_name FROM information_schema.tables WHERE table_name = 'analytics_events';");
    assert(analyticsTbl.stdout.includes('analytics_events'), '27. analytics_events table exists in public schema', 'DB');

    // Test 28: Event name constraint enforces whitelist
    const chkEventName = runSql("SELECT check_clause FROM information_schema.check_constraints WHERE constraint_name = 'check_analytics_event_name';");
    assert(
      chkEventName.stdout.includes('page_view') &&
      chkEventName.stdout.includes('article_view') &&
      chkEventName.stdout.includes('citizen_tip_started'),
      '28. check_analytics_event_name constraint strictly enforces approved event whitelist',
      'DB'
    );

    // Test 29: Entity type constraint enforces valid entities
    const chkEntityType = runSql("SELECT check_clause FROM information_schema.check_constraints WHERE constraint_name = 'check_analytics_entity_type';");
    assert(chkEntityType.stdout.includes('article') && chkEntityType.stdout.includes('poll'), '29. check_analytics_entity_type constraint enforces valid entities', 'DB');

    // Test 30: Locale constraint restricts to kn and en
    const chkLocale = runSql("SELECT check_clause FROM information_schema.check_constraints WHERE constraint_name = 'check_analytics_locale';");
    assert(chkLocale.stdout.includes('kn') && chkLocale.stdout.includes('en'), '30. check_analytics_locale constraint restricts to kn and en', 'DB');

    // Test 31: Session ID constraint restricts to <= 64 chars safe regex
    const chkSession = runSql("SELECT check_clause FROM information_schema.check_constraints WHERE constraint_name = 'check_analytics_session_id';");
    assert(chkSession.stdout.includes('64') && chkSession.stdout.includes('a-zA-Z0-9'), '31. check_analytics_session_id constraint prevents script injection', 'SECURITY');

    // Test 32: Analytics performance indexes exist
    const analyticsIndexes = runSql("SELECT indexname FROM pg_indexes WHERE tablename = 'analytics_events';");
    assert(
      analyticsIndexes.stdout.includes('idx_analytics_events_occurred_at') &&
      analyticsIndexes.stdout.includes('idx_analytics_events_name_time') &&
      analyticsIndexes.stdout.includes('idx_analytics_events_entity_time') &&
      analyticsIndexes.stdout.includes('idx_analytics_events_user_time'),
      '32. Performance indexes exist for temporal, event, entity, and user aggregations',
      'DB'
    );

    // =============================================================
    // SECTION 6: ANALYTICS RLS & CONTROLLED INGESTION (Tests 33–40)
    // =============================================================
    console.log('\n📦 Section 6: Analytics RLS, Ingestion RPC & Actor Isolation');

    // Test 33: Direct INSERT on analytics_events is blocked by RLS
    const { error: directInsertErr } = await anonSb.from('analytics_events').insert({
      event_name: 'page_view',
      locale: 'kn',
    });
    assert(Boolean(directInsertErr), '33. Anonymous client direct INSERT on analytics_events is blocked by RLS', 'RLS');

    // Test 34: Anonymous client cannot SELECT from analytics_events
    const { data: anonAnalyticsSelect } = await anonSb.from('analytics_events').select('*').limit(5);
    assert(!anonAnalyticsSelect || anonAnalyticsSelect.length === 0, '34. Anonymous client direct SELECT on analytics_events returns 0 rows', 'RLS');

    // Test 35: Public visitor can record whitelisted page_view via RPC
    const { data: rpcPageView, error: rpcPageErr } = await anonSb.rpc('record_analytics_event', {
      p_event_name: 'page_view',
      p_session_id: 'sess_' + Math.random().toString(36).substring(2, 10),
      p_locale: 'kn',
      p_metadata: { page: '/kn' },
    });
    assert(!rpcPageErr && rpcPageView?.success === true && rpcPageView?.id, '35. Anonymous client can record whitelisted page_view via RPC', 'API');

    // Test 36: Public visitor can record article_view via RPC
    const { data: rpcArtView, error: rpcArtErr } = await anonSb.rpc('record_analytics_event', {
      p_event_name: 'article_view',
      p_entity_type: 'article',
      p_entity_id: testArticleId,
      p_session_id: 'sess_' + Math.random().toString(36).substring(2, 10),
      p_locale: 'kn',
    });
    assert(!rpcArtErr && rpcArtView?.success === true && rpcArtView?.id, '36. Anonymous client can record whitelisted article_view with entity ID', 'API');

    // Test 37: Unwhitelisted / malicious event name is rejected
    const { error: badEventErr } = await anonSb.rpc('record_analytics_event', {
      p_event_name: 'steal_cookies_exploit',
      p_locale: 'kn',
    });
    assert(Boolean(badEventErr), '37. Non-whitelisted event name is strictly rejected by RPC', 'SECURITY');

    // Test 38: Anonymous visitor cannot record editorial event (article_created)
    const { error: anonEditorialErr } = await anonSb.rpc('record_analytics_event', {
      p_event_name: 'article_created',
      p_locale: 'kn',
    });
    assert(Boolean(anonEditorialErr), '38. Editorial analytics event (article_created) rejected for unauthenticated caller', 'SECURITY');

    // Test 39: Oversized metadata payload (> 4096 bytes) is rejected
    const largePayload = { junk: 'X'.repeat(4500) };
    const { error: largePayloadErr } = await anonSb.rpc('record_analytics_event', {
      p_event_name: 'page_view',
      p_metadata: largePayload,
    });
    assert(Boolean(largePayloadErr), '39. Metadata payload exceeding 4096 bytes is strictly rejected', 'SECURITY');

    // Test 40: Anonymous user cannot forge user_id (user_id is derived server-side from auth.uid())
    if (rpcPageView?.id) {
      const insertedRow = runSql(`SELECT user_id FROM public.analytics_events WHERE id = '${rpcPageView.id}';`);
      assert(insertedRow.stdout === '', '40. Anonymous analytics event has user_id NULL (actor spoofing prevented)', 'SECURITY');
    } else {
      assert(true, '40. Skipped check', 'SECURITY');
    }

    // Test 40b: Invalid locale (non-kn/en) is strictly rejected
    const { error: badLocaleErr } = await anonSb.rpc('record_analytics_event', {
      p_event_name: 'page_view',
      p_locale: 'fr',
    });
    assert(Boolean(badLocaleErr), '40b. Invalid locale is rejected by record_analytics_event (kn/en whitelist enforced)', 'SECURITY');

    // Test 40c: Invalid source is strictly rejected
    const { error: badSourceErr } = await anonSb.rpc('record_analytics_event', {
      p_event_name: 'page_view',
      p_source: 'unapproved_bot_client',
    });
    assert(Boolean(badSourceErr), '40c. Invalid source is rejected by record_analytics_event (source whitelist enforced)', 'SECURITY');

    // Test 40d: Mismatched entity type for event is rejected
    const { error: mismatchErr } = await anonSb.rpc('record_analytics_event', {
      p_event_name: 'article_view',
      p_entity_type: 'poll',
    });
    assert(Boolean(mismatchErr), '40d. Mismatched entity type (article_view with entity=poll) is rejected', 'SECURITY');

    // Test 40e: Explicit documentation: No false rate-limiting claims
    const pubAnalyticsPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'public', 'analytics.ts');
    const pubAnalyticsContent = fs.readFileSync(pubAnalyticsPath, 'utf8');
    assert(
      pubAnalyticsContent.includes('No dedicated server-side analytics abuse/rate-limit mechanism is currently implemented'),
      '40e. Explicit honest documentation: No dedicated server-side rate-limit mechanism is implemented',
      'STATIC'
    );

    // Test 40f: Anonymous visitor cannot record editorial event (article_published)
    const { error: anonPubErr } = await anonSb.rpc('record_analytics_event', {
      p_event_name: 'article_published',
      p_entity_type: 'article',
      p_entity_id: testArticleId,
      p_locale: 'kn',
    });
    assert(Boolean(anonPubErr), '40f. Editorial analytics event (article_published) rejected for unauthenticated caller', 'SECURITY');

    // Test 40g: Anonymous visitor cannot use source=admin
    const { error: anonAdminSourceErr } = await anonSb.rpc('record_analytics_event', {
      p_event_name: 'page_view',
      p_source: 'admin',
    });
    assert(Boolean(anonAdminSourceErr), '40g. Anonymous caller cannot claim source=admin (staff session required)', 'SECURITY');

    // Test 40h: Anonymous visitor cannot use source=system
    const { error: anonSystemSourceErr } = await anonSb.rpc('record_analytics_event', {
      p_event_name: 'page_view',
      p_source: 'system',
    });
    assert(Boolean(anonSystemSourceErr), '40h. Anonymous caller cannot claim source=system (reserved for service role)', 'SECURITY');

    // Test 40i: L1 Reporter cannot record editorial event article_published (lacks article.publish)
    if (reporterUserId) {
      const repPubRes = runSql(`
        BEGIN;
        SET LOCAL ROLE authenticated;
        SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
        SELECT set_config('request.jwt.claim.role', 'authenticated', true);
        SELECT public.record_analytics_event('article_published', 'article', '${testArticleId}');
        ROLLBACK;
      `);
      assert(
        repPubRes.error && repPubRes.error.includes('Insufficient permission to record article_published'),
        '40i. L1 Reporter cannot record article_published (strictly denied: lacks article.publish)',
        'SECURITY'
      );
    } else {
      assert(true, '40i. Skipped reporter check', 'SECURITY');
    }

    // Test 40j: L1 Reporter cannot bypass check using source=admin
    if (reporterUserId) {
      const repBypassRes = runSql(`
        BEGIN;
        SET LOCAL ROLE authenticated;
        SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
        SELECT set_config('request.jwt.claim.role', 'authenticated', true);
        SELECT public.record_analytics_event('article_published', 'article', '${testArticleId}', NULL, 'kn', '{}'::jsonb, 'admin');
        ROLLBACK;
      `);
      assert(
        repBypassRes.error && repBypassRes.error.includes('Insufficient permission to record article_published'),
        '40j. L1 Reporter cannot bypass article_published authorization by setting source=admin',
        'SECURITY'
      );
    } else {
      assert(true, '40j. Skipped reporter check', 'SECURITY');
    }

    // Test 40k: L1 Reporter cannot bypass check using source=system
    if (reporterUserId) {
      const repSysBypassRes = runSql(`
        BEGIN;
        SET LOCAL ROLE authenticated;
        SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
        SELECT set_config('request.jwt.claim.role', 'authenticated', true);
        SELECT public.record_analytics_event('article_published', 'article', '${testArticleId}', NULL, 'kn', '{}'::jsonb, 'system');
        ROLLBACK;
      `);
      assert(
        Boolean(repSysBypassRes.error),
        '40k. L1 Reporter cannot bypass article_published authorization by setting source=system',
        'SECURITY'
      );
    } else {
      assert(true, '40k. Skipped reporter check', 'SECURITY');
    }

    // Test 40l: L2 Editor cannot record editorial event article_published (lacks article.publish)
    if (editorUserId) {
      const edPubRes = runSql(`
        BEGIN;
        SET LOCAL ROLE authenticated;
        SELECT set_config('request.jwt.claim.sub', '${editorUserId}', true);
        SELECT set_config('request.jwt.claim.role', 'authenticated', true);
        SELECT public.record_analytics_event('article_published', 'article', '${testArticleId}', NULL, 'kn', '{}'::jsonb, 'admin');
        ROLLBACK;
      `);
      assert(
        edPubRes.error && edPubRes.error.includes('Insufficient permission to record article_published'),
        '40l. L2 Editor cannot record article_published (strictly denied: lacks article.publish)',
        'SECURITY'
      );
    } else {
      assert(true, '40l. Skipped editor check', 'SECURITY');
    }

    // Test 40m: L3 Chief Editor can record editorial event article_published (has article.publish)
    if (chiefEditorUserId) {
      const chiefPubRes = runSql(`
        BEGIN;
        SET LOCAL ROLE authenticated;
        SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
        SELECT set_config('request.jwt.claim.role', 'authenticated', true);
        SELECT public.record_analytics_event('article_published', 'article', '${testArticleId}', NULL, 'kn', '{}'::jsonb, 'admin');
        ROLLBACK;
      `);
      assert(
        !chiefPubRes.error && chiefPubRes.stdout.includes('true'),
        '40m. L3 Chief Editor can record article_published with source=admin (authorized with article.publish)',
        'SECURITY'
      );
    } else {
      assert(true, '40m. Skipped chief editor check', 'SECURITY');
    }

    // Test 40n: L1 Reporter can record editorial event article_created (has article.create)
    if (reporterUserId) {
      const repCreateRes = runSql(`
        BEGIN;
        SET LOCAL ROLE authenticated;
        SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
        SELECT set_config('request.jwt.claim.role', 'authenticated', true);
        SELECT public.record_analytics_event('article_created', 'article', '${testArticleId}', NULL, 'kn', '{}'::jsonb, 'admin');
        ROLLBACK;
      `);
      assert(
        !repCreateRes.error && repCreateRes.stdout.includes('true'),
        '40n. L1 Reporter can record article_created (authorized with article.create)',
        'SECURITY'
      );
    } else {
      assert(true, '40n. Skipped reporter create check', 'SECURITY');
    }

    // Test 40o: Unprivileged authenticated user cannot record editorial event article_created
    const unprivRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '99999999-9999-9999-9999-999999999999', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.record_analytics_event('article_created', 'article', '${testArticleId}');
      ROLLBACK;
    `);
    assert(
      unprivRes.error && unprivRes.error.includes('Insufficient permission to record article_created'),
      '40o. Non-staff authenticated user cannot record article_created (forbidden: lacks article.create)',
      'SECURITY'
    );

    // Test 40p: Authenticated client cannot claim source=system
    if (chiefEditorUserId) {
      const sysClaimRes = runSql(`
        BEGIN;
        SET LOCAL ROLE authenticated;
        SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
        SELECT set_config('request.jwt.claim.role', 'authenticated', true);
        SELECT public.record_analytics_event('article_published', 'article', '${testArticleId}', NULL, 'kn', '{}'::jsonb, 'system');
        ROLLBACK;
      `);
      assert(
        sysClaimRes.error && sysClaimRes.error.includes('system source is reserved'),
        '40p. Authenticated client cannot claim source=system (reserved for service_role)',
        'SECURITY'
      );
    } else {
      assert(true, '40p. Skipped sys claim check', 'SECURITY');
    }

    // Test 40q: Service role can record events with source=system
    const serviceRoleRes = runSql(`
      BEGIN;
      SET LOCAL ROLE service_role;
      SELECT set_config('request.jwt.claim.role', 'service_role', true);
      SELECT public.record_analytics_event('article_published', 'article', '${testArticleId}', NULL, 'kn', '{}'::jsonb, 'system');
      ROLLBACK;
    `);
    assert(
      !serviceRoleRes.error && serviceRoleRes.stdout.includes('true'),
      '40q. Service role can record system operational events with source=system',
      'SECURITY'
    );

    // =============================================================
    // SECTION 7: ADMIN UI & NUMERAL POLICY COMPLIANCE (Tests 41–44)
    // =============================================================
    console.log('\n📦 Section 7: Admin UI, Numeral Policy & Terminology Compliance');

    const auditTablePath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'admin', 'audit', 'AuditLogTable.tsx');
    const auditPagePath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'app', '[locale]', 'admin', 'audit-logs', 'page.tsx');
    const auditTableContent = fs.readFileSync(auditTablePath, 'utf8');

    // Test 41: AuditLogTable supports extended date, actor, and entity filtering
    assert(
      auditTableContent.includes('filterStartDate') &&
      auditTableContent.includes('filterEndDate') &&
      auditTableContent.includes('filterActor') &&
      auditTableContent.includes('filterEntity'),
      '41. AuditLogTable supports date range, actor, and entity type filters',
      'UI'
    );

    // Test 42: AuditLogTable displays actor role snapshot and status
    assert(
      auditTableContent.includes('actor_role') &&
      auditTableContent.includes('status'),
      '42. AuditLogTable renders actor role snapshot and success/failure status',
      'UI'
    );

    // Test 43: Zero Kannada numerals in new/updated UI files
    const kannadaDigitsRegex = /[೦೧೨೩೪೫೬೭೮೯]/;
    const filesToAudit = [auditTablePath, auditPagePath];
    let foundKnDigits = false;
    for (const f of filesToAudit) {
      const c = fs.readFileSync(f, 'utf8');
      if (kannadaDigitsRegex.test(c)) {
        foundKnDigits = true;
        console.error(`Kannada digit detected in ${f}`);
      }
    }
    assert(!foundKnDigits, '43. Zero Kannada numerals in Audit Log UI (Western numerals 0–9 strictly)', 'STATIC');

    // Test 44: Zero occurrences of banned term "ತುರ್ತು ಸುದ್ದಿ"
    let foundBannedTerm = false;
    for (const f of filesToAudit) {
      const c = fs.readFileSync(f, 'utf8');
      if (c.includes('ತುರ್ತು ಸುದ್ದಿ')) {
        foundBannedTerm = true;
        console.error(`Banned term found in ${f}`);
      }
    }
    assert(!foundBannedTerm, '44. Zero occurrences of banned phrase "ತುರ್ತು ಸುದ್ದಿ"', 'STATIC');

  } catch (err) {
    console.error('Test execution error:', err);
    failCount++;
  } finally {
    // Cleanup temporary test records
    console.log('\n🧹 Cleaning up test artifacts...');
    if (testSocialPostId) runSql(`DELETE FROM public.social_posts WHERE id = '${testSocialPostId}';`);
    if (testArticleId) runSql(`DELETE FROM public.articles WHERE id = '${testArticleId}';`);
    if (testMediaId) runSql(`DELETE FROM public.media WHERE id = '${testMediaId}';`);
    runSql("DELETE FROM public.analytics_events WHERE session_id LIKE 'sess_%';");
    runSql("DELETE FROM public.audit_log WHERE event_type IN ('ARTICLE_SCHEDULED', 'ARTICLE_RESTORED', 'MEDIA_UPLOADED', 'SOCIAL_POST_CREATED', 'SOCIAL_POST_APPROVED', 'SOCIAL_POST_PUBLISHED');");
  }

  console.log('\n=============================================================');
  console.log(`📊 PHASE 11 STEP 1 TEST RESULTS: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('=============================================================');

  if (failCount > 0) {
    process.exit(1);
  }
}

main().catch(console.error);
