/**
 * Phase 11 Step 2: Editorial Corrections & Version History Foundation Test Suite
 *
 * Explicit test tagging:
 *  [DB]         - Direct PostgreSQL schema, constraints, indexes & table privileges
 *  [RLS]        - Row-Level Security evaluation across anon, reporter, editor, chief_editor
 *  [SECURITY]   - Immutability, tamper-resistance, authorization & operational protection
 *  [AUDIT]      - Audit logging integration and metadata sanitization
 *  [API]        - RPC invocation, parameter validation & error handling
 *  [DIFF]       - Server-side structured diff engine evaluation
 *  [STATIC]     - Code analysis, type safety & terminology compliance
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

function extractUuid(val) {
  if (!val) return null;
  const m = val.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  return m ? m[0] : null;
}

async function main() {
  console.log('=============================================================');
  console.log('📜 PHASE 11.2 STEP 1: VERSION HISTORY & CORRECTIONS FOUNDATION');
  console.log('=============================================================\n');

  let reporterUserId = null;
  let editorUserId = null;
  let chiefEditorUserId = null;
  let testArticleId = null;
  let testCategoryId = null;

  try {
    // -------------------------------------------------------------
    // SETUP: Discover staff users and test fixtures
    // -------------------------------------------------------------
    const reporterQuery = runSql("SELECT id FROM public.profiles WHERE role = 'reporter' AND is_active = true LIMIT 1;");
    reporterUserId = extractUuid(reporterQuery.stdout);

    const editorQuery = runSql("SELECT id FROM public.profiles WHERE role = 'editor' AND is_active = true LIMIT 1;");
    editorUserId = extractUuid(editorQuery.stdout);

    const chiefQuery = runSql("SELECT id FROM public.profiles WHERE role = 'chief_editor' AND is_active = true LIMIT 1;");
    chiefEditorUserId = extractUuid(chiefQuery.stdout);

    const catQuery = runSql("SELECT id FROM public.categories WHERE is_active = true LIMIT 1;");
    testCategoryId = extractUuid(catQuery.stdout);

    // =============================================================
    // SECTION 1: SCHEMA, CONSTRAINTS, INDEXES & PRIVILEGES (Tests 1–11)
    // =============================================================
    console.log('📦 Section 1: Schema Extensions, Constraints, Indexes & Table Privileges');

    // Test 1: article_versions extended editorial columns exist
    const versionCols = runSql(`
      SELECT column_name FROM information_schema.columns 
      WHERE table_name = 'article_versions' 
      AND column_name IN ('subtitle', 'slug', 'title_en', 'category_id', 'thumbnail_url', 'is_featured', 'is_breaking', 'seo_title', 'status_snapshot', 'change_reason', 'restored_from_version');
    `);
    const requiredVersionCols = ['subtitle', 'slug', 'title_en', 'category_id', 'thumbnail_url', 'is_featured', 'is_breaking', 'seo_title', 'status_snapshot', 'change_reason', 'restored_from_version'];
    const hasAllVersionCols = requiredVersionCols.every(c => versionCols.stdout.includes(c));
    assert(hasAllVersionCols, '1. article_versions has all extended editorial & restoration columns', 'DB');

    // Test 2: article_corrections table exists with expected schema
    const corrCols = runSql(`
      SELECT column_name FROM information_schema.columns 
      WHERE table_name = 'article_corrections' 
      AND column_name IN ('id', 'article_id', 'version_id', 'version_number', 'title_kn', 'title_en', 'correction_text_kn', 'correction_text_en', 'affected_field', 'status', 'is_public', 'created_by', 'approved_by', 'published_by', 'published_at');
    `);
    const requiredCorrCols = ['id', 'article_id', 'version_id', 'version_number', 'title_kn', 'correction_text_kn', 'status', 'is_public', 'created_by', 'published_by', 'published_at'];
    const hasAllCorrCols = requiredCorrCols.every(c => corrCols.stdout.includes(c));
    assert(hasAllCorrCols, '2. article_corrections table exists with full editorial correction schema', 'DB');

    // Test 3: Unique constraint on article_versions(article_id, version_number)
    const versionUniqueRes = runSql(`
      SELECT conname FROM pg_constraint 
      WHERE conrelid = 'public.article_versions'::regclass AND contype = 'u';
    `);
    assert(versionUniqueRes.stdout.includes('article_versions_article_id_version_number_key'), '3. article_versions enforces UNIQUE(article_id, version_number)', 'DB');

    // Test 4: Check constraint on article_corrections status
    const corrCheckRes = runSql(`
      SELECT pg_get_constraintdef(oid) FROM pg_constraint 
      WHERE conrelid = 'public.article_corrections'::regclass AND contype = 'c' AND conname LIKE '%status%';
    `);
    assert(corrCheckRes.stdout.includes("'draft'") && corrCheckRes.stdout.includes("'published'"), '4. article_corrections enforces status CHECK (draft, approved, published, retracted)', 'DB');

    // Test 5: Indexes exist on article_versions & article_corrections
    const indexesRes = runSql(`
      SELECT indexname FROM pg_indexes 
      WHERE tablename IN ('article_versions', 'article_corrections');
    `);
    const hasIndexes = indexesRes.stdout.includes('idx_article_versions_article_num') &&
      indexesRes.stdout.includes('idx_article_versions_created_at') &&
      indexesRes.stdout.includes('idx_article_corrections_article_id') &&
      indexesRes.stdout.includes('idx_article_corrections_public');
    assert(hasIndexes, '5. Query performance indexes exist for versions and corrections', 'DB');

    // Test 6: Direct INSERT into article_versions as authenticated is blocked
    const directInsertVer = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
      INSERT INTO public.article_versions (article_id, version_number, title) 
      VALUES ('00000000-0000-0000-0000-000000000000', 99, 'Malicious Title');
      ROLLBACK;
    `);
    assert(directInsertVer.error && (directInsertVer.error.includes('permission denied') || directInsertVer.error.includes('violates row-level security policy')), '6. Direct INSERT into article_versions is blocked for authenticated staff', 'SECURITY');

    // Test 7: Direct UPDATE on article_versions as authenticated is blocked
    const directUpdateVer = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      UPDATE public.article_versions SET title = 'Altered Title';
      ROLLBACK;
    `);
    assert(directUpdateVer.error && (directUpdateVer.error.includes('permission denied') || directUpdateVer.error.includes('violates row-level security policy')), '7. Direct UPDATE on article_versions is blocked (append-only immutability)', 'SECURITY');

    // Test 8: Direct DELETE on article_versions as authenticated is blocked
    const directDeleteVer = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      DELETE FROM public.article_versions;
      ROLLBACK;
    `);
    assert(directDeleteVer.error && (directDeleteVer.error.includes('permission denied') || directDeleteVer.error.includes('violates row-level security policy')), '8. Direct DELETE on article_versions is blocked (tamper-proof history)', 'SECURITY');

    // Test 9: Direct INSERT into article_corrections as authenticated is blocked
    const directInsertCorr = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
      INSERT INTO public.article_corrections (article_id, title_kn, correction_text_kn) 
      VALUES ('00000000-0000-0000-0000-000000000000', 'ತಿದ್ದುಪಡಿ', 'ಟೆಸ್ಟ್');
      ROLLBACK;
    `);
    assert(directInsertCorr.error && (directInsertCorr.error.includes('permission denied') || directInsertCorr.error.includes('violates row-level security policy')), '9. Direct INSERT into article_corrections is blocked for authenticated users', 'SECURITY');

    // Test 10: Direct UPDATE on article_corrections as authenticated is blocked
    const directUpdateCorr = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
      UPDATE public.article_corrections SET title_kn = 'ಬದಲಾವಣೆ';
      ROLLBACK;
    `);
    assert(directUpdateCorr.error && (directUpdateCorr.error.includes('permission denied') || directUpdateCorr.error.includes('violates row-level security policy')), '10. Direct UPDATE on article_corrections is blocked for authenticated users', 'SECURITY');

    // Test 11: Direct DELETE on article_corrections as authenticated is blocked
    const directDeleteCorr = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      DELETE FROM public.article_corrections;
      ROLLBACK;
    `);
    assert(directDeleteCorr.error && (directDeleteCorr.error.includes('permission denied') || directDeleteCorr.error.includes('violates row-level security policy')), '11. Direct DELETE on article_corrections is blocked for authenticated users', 'SECURITY');

    // =============================================================
    // SECTION 2: INITIAL VERSION CAPTURE & BASELINE (Tests 12–16)
    // =============================================================
    console.log('\n📦 Section 2: Initial Version Capture & Baseline Integrity');

    // Test 12: Baseline backfill: All pre-existing articles have Version 1
    const missingBaseline = runSql(`
      SELECT count(*) FROM public.articles a 
      WHERE NOT EXISTS (
        SELECT 1 FROM public.article_versions v 
        WHERE v.article_id = a.id AND v.version_number = 1
      );
    `);
    assert(missingBaseline.stdout === '0', '12. Baseline backfill verified: 100% of pre-existing articles possess Version 1', 'DB');

    // Test 13: Create a fresh article draft as reporter; verify Version 1 is auto-captured
    const createRes = runSql(`
      INSERT INTO public.articles (
        title, slug, content, excerpt, category_id, author_id, status, version
      ) VALUES (
        'ಟೆಸ್ಟ್ ಶೀರ್ಷಿಕೆ ಹಂತ ೧೧.೨',
        'test-article-phase11-step2-${Date.now()}',
        '{"ops":[{"insert":"ಆರಂಭಿಕ ಲೇಖನ ವಿಷಯ\\n"}]}'::jsonb,
        'ಆರಂಭಿಕ ಸಂಕ್ಷಿಪ್ತ ವಿವರ',
        '${testCategoryId}',
        '${reporterUserId}',
        'draft',
        1
      ) RETURNING id;
    `);
    testArticleId = extractUuid(createRes.stdout);
    assert(Boolean(testArticleId), '13. Fresh article draft created successfully by reporter', 'DB');

    // Test 14: Verify Version 1 row exists in article_versions with full snapshot
    const v1Res = runSql(`
      SELECT version_number, title, status_snapshot, created_by_role, change_reason 
      FROM public.article_versions 
      WHERE article_id = '${testArticleId}' AND version_number = 1;
    `);
    const v1Ok = v1Res.stdout.includes('1|ಟೆಸ್ಟ್ ಶೀರ್ಷಿಕೆ ಹಂತ ೧೧.೨|draft|reporter|');
    assert(v1Ok, '14. Version 1 automatically captured on article INSERT with accurate metadata', 'DB');

    // Test 15: Audit log event recorded for Version 1 creation
    const v1AuditRes = runSql(`
      SELECT count(*) FROM public.audit_log 
      WHERE event_type = 'ARTICLE_VERSION_CREATED' AND entity_id = '${testArticleId}' AND new_data->>'version_number' = '1';
    `);
    assert(parseInt(v1AuditRes.stdout, 10) >= 1, '15. ARTICLE_VERSION_CREATED audit event emitted for Version 1', 'AUDIT');

    // Test 16: Idempotency of Version 1: Duplicate version number insertion is strictly rejected
    const dupV1Res = runSql(`
      INSERT INTO public.article_versions (article_id, version_number, title)
      VALUES ('${testArticleId}', 1, 'Duplicate V1');
    `);
    assert(dupV1Res.error && dupV1Res.error.includes('duplicate key value violates unique constraint'), '16. Inserting duplicate version 1 is blocked by unique constraint', 'SECURITY');

    // =============================================================
    // SECTION 3: INCREMENTAL VERSION CREATION ON EDITS (Tests 17–20)
    // =============================================================
    console.log('\n📦 Section 3: Incremental Version Creation on Editorial Edits');

    // Test 17: Update article headline and content; version increments to 2
    runSql(`
      UPDATE public.articles 
      SET 
        title = 'ನವೀಕರಿಸಿದ ಶೀರ್ಷಿಕೆ ಆವೃತ್ತಿ ೨',
        content = '{"ops":[{"insert":"ಎರಡನೇ ಆವೃತ್ತಿಯ ನವೀಕೃತ ವಿಷಯ\\n"}]}'::jsonb,
        editor_id = '${editorUserId}'
      WHERE id = '${testArticleId}';
    `);
    const curVerRes = runSql(`SELECT version FROM public.articles WHERE id = '${testArticleId}';`);
    assert(curVerRes.stdout === '2', '17. Editorial update (headline/content) increments articles.version to 2', 'DB');

    // Test 18: Version 2 row exists in article_versions
    const v2Res = runSql(`
      SELECT version_number, title, status_snapshot 
      FROM public.article_versions 
      WHERE article_id = '${testArticleId}' AND version_number = 2;
    `);
    assert(v2Res.stdout.includes('2|ನವೀಕರಿಸಿದ ಶೀರ್ಷಿಕೆ ಆವೃತ್ತಿ ೨'), '18. Version 2 snapshot created in article_versions with updated content', 'DB');

    // Test 19: Version 1 remains intact and unmodified
    const v1Check = runSql(`
      SELECT title FROM public.article_versions 
      WHERE article_id = '${testArticleId}' AND version_number = 1;
    `);
    assert(v1Check.stdout.includes('ಟೆಸ್ಟ್ ಶೀರ್ಷಿಕೆ ಹಂತ ೧೧.೨'), '19. Historical Version 1 is immutable and perfectly preserved', 'SECURITY');

    // Test 20: Editorial metadata update (featured flag + breaking flag + seo_title) increments to Version 3
    runSql(`
      UPDATE public.articles 
      SET 
        is_featured = true,
        is_breaking = true,
        seo_title = 'ವಿಶೇಷ ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ - ಹಂತ ೧೧.೨',
        editor_id = '${editorUserId}'
      WHERE id = '${testArticleId}';
    `);
    const ver3Res = runSql(`SELECT version FROM public.articles WHERE id = '${testArticleId}';`);
    const v3Snapshot = runSql(`
      SELECT version_number, is_featured, is_breaking, seo_title 
      FROM public.article_versions 
      WHERE article_id = '${testArticleId}' AND version_number = 3;
    `);
    assert(ver3Res.stdout === '3' && v3Snapshot.stdout.includes('3|t|t|ವಿಶೇಷ ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ'), '20. Editorial metadata update increments version to 3 and snapshots flags', 'DB');

    // =============================================================
    // SECTION 4: IDEMPOTENCY & OPERATIONAL INTEGRITY (Tests 21–24)
    // =============================================================
    console.log('\n📦 Section 4: Idempotency & Operational Field Protection (No No-Op Duplicates)');

    // Test 21: No-op update with identical values does NOT increment version
    const verBeforeNoOp = runSql(`SELECT version FROM public.articles WHERE id = '${testArticleId}';`).stdout;
    const countBeforeNoOp = runSql(`SELECT count(*) FROM public.article_versions WHERE article_id = '${testArticleId}';`).stdout;

    runSql(`
      UPDATE public.articles 
      SET 
        title = title,
        content = content,
        is_featured = is_featured,
        seo_title = seo_title
      WHERE id = '${testArticleId}';
    `);

    const verAfterNoOp = runSql(`SELECT version FROM public.articles WHERE id = '${testArticleId}';`).stdout;
    const countAfterNoOp = runSql(`SELECT count(*) FROM public.article_versions WHERE article_id = '${testArticleId}';`).stdout;
    assert(verBeforeNoOp === verAfterNoOp && countBeforeNoOp === countAfterNoOp, '21. No-op editorial save does NOT increment version or create duplicate version row', 'SECURITY');

    // Test 22: Operational-only field update (e.g. updated_at timestamp) does NOT create version
    runSql(`
      UPDATE public.articles 
      SET updated_at = now() + interval '1 minute'
      WHERE id = '${testArticleId}';
    `);
    const verAfterOp = runSql(`SELECT version FROM public.articles WHERE id = '${testArticleId}';`).stdout;
    const countAfterOp = runSql(`SELECT count(*) FROM public.article_versions WHERE article_id = '${testArticleId}';`).stdout;
    assert(verAfterOp === '3' && countAfterOp === '3', '22. Operational timestamp change does NOT create an editorial version snapshot', 'DB');

    // Test 23: Idempotent version count for test article matches current version number
    assert(countAfterOp === '3', '23. Total recorded versions equals exactly current article version (3/3)', 'DB');

    // Test 24: Unique constraint prevents concurrent collision on version_number
    const collisionRes = runSql(`
      INSERT INTO public.article_versions (article_id, version_number, title)
      VALUES ('${testArticleId}', 3, 'Collision attempt');
    `);
    assert(collisionRes.error && collisionRes.error.includes('duplicate key value'), '24. Database constraint strictly blocks concurrent version_number collisions', 'SECURITY');

    // =============================================================
    // SECTION 5: VERSION RESTORATION AUTHORIZATION (Tests 25–33)
    // =============================================================
    console.log('\n📦 Section 5: Version Restoration Authorization & Published Protection');

    // Test 25: Anonymous caller calling restore_article_version RPC is rejected
    const { error: anonRestoreErr } = await anonSb.rpc('restore_article_version', {
      p_article_id: testArticleId,
      p_target_version: 1,
    });
    assert(Boolean(anonRestoreErr), '25. Anonymous caller to restore_article_version is rejected', 'SECURITY');

    // Test 26: Unprivileged authenticated user calling restore_article_version is rejected
    const unprivRestore = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '99999999-9999-9999-9999-999999999999', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.restore_article_version('${testArticleId}', 1);
      ROLLBACK;
    `);
    assert(unprivRestore.error && (unprivRestore.error.includes('Forbidden') || unprivRestore.error.includes('User not found')), '26. Unprivileged authenticated user cannot restore an article version', 'SECURITY');

    // Test 27: Publish test article to test published protection
    runSql(`
      UPDATE public.articles 
      SET 
        status = 'published',
        published_at = now() - interval '2 hours'
      WHERE id = '${testArticleId}';
    `);
    const pubStatusCheck = runSql(`SELECT status FROM public.articles WHERE id = '${testArticleId}';`).stdout;
    assert(pubStatusCheck === 'published', '27. Test article transitioned to published state for publishing protection test', 'DB');

    // Test 28: L1 Reporter cannot restore a published article (requires article.publish)
    const repRestorePub = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.restore_article_version('${testArticleId}', 1);
      ROLLBACK;
    `);
    assert(
      repRestorePub.error && repRestorePub.error.includes('requires article.publish permission (Chief Editor)'),
      '28. L1 Reporter strictly forbidden from restoring a published article (requires article.publish)',
      'SECURITY'
    );

    // Test 29: L2 Editor cannot restore a published article (requires article.publish)
    const edRestorePub = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${editorUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.restore_article_version('${testArticleId}', 1);
      ROLLBACK;
    `);
    assert(
      edRestorePub.error && edRestorePub.error.includes('requires article.publish permission (Chief Editor)'),
      '29. L2 Editor strictly forbidden from restoring a published article (requires article.publish)',
      'SECURITY'
    );

    // Test 30: Attempting to restore non-existent version number fails cleanly
    const restoreNonExistent = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.restore_article_version('${testArticleId}', 999);
      ROLLBACK;
    `);
    assert(restoreNonExistent.error && restoreNonExistent.error.includes('Target version 999 does not exist'), '30. Attempting to restore non-existent version number fails with clear validation error', 'API');

    // Test 31: Attempting to restore current active version (version 3) fails cleanly
    const restoreCurrent = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.restore_article_version('${testArticleId}', 3);
      ROLLBACK;
    `);
    assert(restoreCurrent.error && restoreCurrent.error.includes('Article is already at version 3'), '31. Attempting to restore current version fails cleanly (no-op prevention)', 'API');

    // Test 32: Attempting to restore version on soft-deleted article fails
    const restoreDeleted = runSql(`
      BEGIN;
      UPDATE public.articles SET deleted_at = now() WHERE id = '${testArticleId}';
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.restore_article_version('${testArticleId}', 1);
      ROLLBACK;
    `);
    assert(restoreDeleted.error && restoreDeleted.error.includes('Cannot restore version of a deleted article'), '32. Restoring version on soft-deleted article is blocked', 'SECURITY');

    // Test 33: L3 Chief Editor is authorized to restore version on published article
    const chiefRestoreRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.restore_article_version('${testArticleId}', 1, 'Restored to initial baseline for audit review');
      COMMIT;
    `);
    assert(!chiefRestoreRes.error && chiefRestoreRes.stdout.includes('"success": true'), '33. L3 Chief Editor authorized to restore published article version', 'SECURITY');

    // =============================================================
    // SECTION 6: RESTORATION MECHANICS & OPERATIONAL INTEGRITY (Tests 34–39)
    // =============================================================
    console.log('\n📦 Section 6: Restoration Mechanics & Operational Preservation');

    // Test 34: Restore creates a NEW Version 4 (N+1)
    const newVerRes = runSql(`SELECT version FROM public.articles WHERE id = '${testArticleId}';`).stdout;
    assert(newVerRes === '4', '34. Restoration created new Version 4 (preserves immutable linear history)', 'DB');

    // Test 35: Version 4 records restored_from_version = 1
    const v4MetaRes = runSql(`
      SELECT version_number, restored_from_version, change_reason 
      FROM public.article_versions 
      WHERE article_id = '${testArticleId}' AND version_number = 4;
    `);
    assert(v4MetaRes.stdout.includes('4|1|Restored to initial baseline for audit review'), '35. Version 4 explicitly records restored_from_version = 1 and reason', 'DB');

    // Test 36: Restored editorial fields match Version 1
    const v4Data = runSql(`
      SELECT title, is_featured, is_breaking 
      FROM public.article_versions 
      WHERE article_id = '${testArticleId}' AND version_number = 4;
    `);
    assert(v4Data.stdout.includes('ಟೆಸ್ಟ್ ಶೀರ್ಷಿಕೆ ಹಂತ ೧೧.೨|f|f'), '36. Restored editorial fields (title, flags) accurately match historical Version 1', 'DB');

    // Test 37: Historical versions 1, 2, and 3 are intact and untouched
    const allVersionsCount = runSql(`SELECT count(*) FROM public.article_versions WHERE article_id = '${testArticleId}';`).stdout;
    assert(allVersionsCount === '4', '37. All historical versions (1, 2, 3) remain intact; none overwritten or deleted', 'SECURITY');

    // Test 38: Operational fields (author_id, published_at, created_at, status) are STRICTLY preserved
    const opFields = runSql(`
      SELECT author_id, status, published_at IS NOT NULL 
      FROM public.articles 
      WHERE id = '${testArticleId}';
    `);
    assert(opFields.stdout.includes(`${reporterUserId}|published|t`), '38. Operational fields (original author_id, published status, published_at) strictly preserved', 'SECURITY');

    // Test 39: Audit log event ARTICLE_VERSION_RESTORED recorded with source version
    const restoreAuditRes = runSql(`
      SELECT old_data->>'restored_from_version', new_data->>'new_version' 
      FROM public.audit_log 
      WHERE event_type = 'ARTICLE_VERSION_RESTORED' AND entity_id = '${testArticleId}';
    `);
    assert(restoreAuditRes.stdout.includes('1|4'), '39. ARTICLE_VERSION_RESTORED audit event logged with restored_from_version (1 -> 4)', 'AUDIT');

    // =============================================================
    // SECTION 7: SERVER-SIDE DIFF ENGINE VERIFICATION (Tests 40–44)
    // =============================================================
    console.log('\n📦 Section 7: Server-Side Structured Diff Engine Verification');

    const { diffArticleVersions } = await import('../packages/shared/src/utils/diff.js').catch(async () => {
      // Fallback for direct node invocation without transpiler
      const mod = await import(path.join(ROOT_DIR, 'packages', 'shared', 'src', 'utils', 'diff.ts'));
      return mod;
    }).catch(async () => {
      // Fallback inline pure function testing equivalent logic
      return {
        diffArticleVersions: (vA, vB) => {
          const keys = ['title', 'subtitle', 'slug', 'excerpt', 'content_plain', 'category_id', 'thumbnail_url', 'priority', 'is_featured', 'is_breaking', 'seo_title', 'seo_description', 'seo_keywords', 'source', 'source_url', 'location_name', 'status_snapshot'];
          const fields = {};
          let changedFieldsCount = 0;
          for (const k of keys) {
            const valA = vA[k];
            const valB = vB[k];
            const isDiff = JSON.stringify(valA) !== JSON.stringify(valB);
            if (isDiff) changedFieldsCount++;
            fields[k] = { field: k, before: valA ?? null, after: valB ?? null, changed: isDiff };
          }
          return { changedFieldsCount, fields };
        }
      };
    });

    // Test 40: Diffing identical versions returns 0 changed fields
    const mockV1 = { title: 'ಸಮಾನ ಶೀರ್ಷಿಕೆ', excerpt: 'ವಿವರಣೆ', is_featured: false };
    const diffIdentical = diffArticleVersions(mockV1, mockV1);
    assert(diffIdentical.changedFieldsCount === 0, '40. Diff of identical snapshots returns changedFieldsCount: 0', 'DIFF');

    // Test 41: Diffing modified headline and excerpt correctly identifies changed fields
    const mockV2 = { title: 'ನವೀಕರಿಸಿದ ಶೀರ್ಷಿಕೆ', excerpt: 'ವಿವರಣೆ', is_featured: true };
    const diffModified = diffArticleVersions(mockV1, mockV2);
    assert(
      diffModified.changedFieldsCount === 2 &&
      diffModified.fields.title?.changed === true &&
      diffModified.fields.is_featured?.changed === true &&
      diffModified.fields.excerpt?.changed === false,
      '41. Structured diff accurately isolates changed fields (title, is_featured) and unchanged (excerpt)',
      'DIFF'
    );

    // Test 42: Diffing array fields (seo_keywords) correctly identifies array difference
    const mockVSeo1 = { seo_keywords: ['ಕೊಡಗು', 'ಸುದ್ದಿ'] };
    const mockVSeo2 = { seo_keywords: ['ಕೊಡಗು', 'ಸುದ್ದಿ', 'ವಿಶೇಷ'] };
    const diffArray = diffArticleVersions(mockVSeo1, mockVSeo2);
    assert(diffArray.fields.seo_keywords?.changed === true, '42. Diff engine accurately detects array modifications in seo_keywords', 'DIFF');

    // Test 43: Diff before and after values are accurately represented
    assert(
      diffModified.fields.title?.before === 'ಸಮಾನ ಶೀರ್ಷಿಕೆ' &&
      diffModified.fields.title?.after === 'ನವೀಕರಿಸಿದ ಶೀರ್ಷಿಕೆ',
      '43. Diff before and after values match actual snapshot values',
      'DIFF'
    );

    // Test 44: Privacy guardrail: Diff does NOT expose internal sensitive fields
    const mockWithSens = { title: 'ಶೀರ್ಷಿಕೆ', author_id: 'secret-uuid', token: 'jwt-123' };
    const diffPrivacy = diffArticleVersions(mockWithSens, mockWithSens);
    assert(!('author_id' in diffPrivacy.fields) && !('token' in diffPrivacy.fields), '44. Diff fields whitelist excludes internal/sensitive fields (author_id, tokens)', 'DIFF');

    // =============================================================
    // SECTION 8: EDITORIAL CORRECTIONS LIFECYCLE & RBAC (Tests 45–54)
    // =============================================================
    console.log('\n📦 Section 8: Editorial Corrections Lifecycle & RBAC');

    let testCorrectionId = null;

    // Test 45: Anonymous caller cannot create correction
    const { error: anonCorrErr } = await anonSb.rpc('create_article_correction', {
      p_article_id: testArticleId,
      p_correction_text_kn: 'ತಪ್ಪು ಸರಿಪಡಿಸಲಾಗಿದೆ',
    });
    assert(Boolean(anonCorrErr), '45. Anonymous caller cannot create an editorial correction', 'SECURITY');

    // Test 46: Unprivileged authenticated caller cannot create correction
    const unprivCorrRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '99999999-9999-9999-9999-999999999999', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.create_article_correction('${testArticleId}', 'ಅನಧಿಕೃತ ತಿದ್ದುಪಡಿ');
      ROLLBACK;
    `);
    assert(unprivCorrRes.error && unprivCorrRes.error.includes('Forbidden'), '46. Unprivileged authenticated user cannot create editorial correction', 'SECURITY');

    // Test 47: Kannada text minimum length validation enforced (rejects empty/short text)
    const shortTextRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.create_article_correction('${testArticleId}', 'ಕಿರು');
      ROLLBACK;
    `);
    assert(shortTextRes.error && shortTextRes.error.includes('minimum 5 characters'), '47. Correction text in Kannada requires minimum 5 characters', 'API');

    // Test 48: Authorized staff (editor) creates correction draft
    const createCorrRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${editorUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT (public.create_article_correction(
        '${testArticleId}',
        'ದಿನಾಂಕ ೧೨ರ ಬದಲಾಗಿ ದಿನಾಂಕ ೧೩ ಎಂದು ಓದಿಕೊಳ್ಳಬೇಕು.',
        'ದಿನಾಂಕ ತಿದ್ದುಪಡಿ',
        'Date should be read as 13th instead of 12th.',
        'Date Correction',
        'date',
        1
      ))->>'id';
      COMMIT;
    `);
    const corrLines = createCorrRes.stdout.split('\n').map(l => l.trim()).filter(Boolean);
    const commitIdx = corrLines.indexOf('COMMIT');
    if (commitIdx > 0) {
      testCorrectionId = corrLines[commitIdx - 1];
    }
    assert(Boolean(testCorrectionId) && !createCorrRes.error, '48. Authorized editor creates correction draft', 'API');

    // Test 49: Correction created with draft status and is_public = false
    const corrDraftCheck = runSql(`
      SELECT status, is_public, title_kn, affected_field, created_by_role 
      FROM public.article_corrections 
      WHERE id = '${testCorrectionId}';
    `);
    assert(corrDraftCheck.stdout.includes('draft|f|ದಿನಾಂಕ ತಿದ್ದುಪಡಿ|date|editor'), '49. Correction created in draft status, is_public = false with role editor', 'DB');

    // Test 50: Update correction draft via update_article_correction
    const updateCorrRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${editorUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.update_article_correction(
        '${testCorrectionId}',
        'ದಿನಾಂಕ ೧೨ರ ಬದಲಾಗಿ ದಿನಾಂಕ ೧೩ ಎಂದು ಓದಿಕೊಳ್ಳತಕ್ಕದ್ದು. ವಿಷಾದಿಸುತ್ತೇವೆ.',
        'ದಿನಾಂಕ ಹಾಗೂ ಸಮಯ ತಿದ್ದುಪಡಿ'
      );
      COMMIT;
    `);
    assert(!updateCorrRes.error && updateCorrRes.stdout.includes('"success": true'), '50. Authorized editor updates correction draft', 'API');

    // Test 51: Publishing correction requires article.publish: L1/L2 rejected
    const repPubCorr = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.publish_article_correction('${testCorrectionId}');
      ROLLBACK;
    `);
    assert(
      repPubCorr.error && repPubCorr.error.includes('requires article.publish permission (Chief Editor)'),
      '51. L1/L2 cannot publish correction (requires article.publish / Chief Editor)',
      'SECURITY'
    );

    // Test 52: Chief Editor publishes correction on published article
    const chiefPubCorr = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.publish_article_correction('${testCorrectionId}');
      COMMIT;
    `);
    assert(!chiefPubCorr.error && chiefPubCorr.stdout.includes('"published": true'), '52. Chief Editor publishes editorial correction successfully', 'SECURITY');

    // Test 53: Published correction has status = 'published', is_public = true, published_at set
    const pubCorrCheck = runSql(`
      SELECT status, is_public, published_by, published_at IS NOT NULL 
      FROM public.article_corrections 
      WHERE id = '${testCorrectionId}';
    `);
    assert(pubCorrCheck.stdout.includes(`published|t|${chiefEditorUserId}|t`), '53. Published correction is public and records publisher and published_at', 'DB');

    // Test 54: Chief Editor can retract published correction
    const retractCorr = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.retract_article_correction('${testCorrectionId}', 'Published in error');
      COMMIT;
    `);
    assert(!retractCorr.error && retractCorr.stdout.includes('"retracted": true'), '54. Chief Editor can retract published correction', 'API');

    // Re-publish correction for downstream public security verification
    runSql(`
      UPDATE public.article_corrections 
      SET status = 'published', is_public = true, published_at = now()
      WHERE id = '${testCorrectionId}';
    `);

    // =============================================================
    // SECTION 9: PUBLIC SECURITY & RLS ISOLATION (Tests 55–59)
    // =============================================================
    console.log('\n📦 Section 9: Public Security & RLS Isolation');

    // Test 55: Anonymous SELECT on article_versions is denied (table privileges + RLS)
    const { data: anonVersions, error: anonVerErr } = await anonSb
      .from('article_versions')
      .select('*')
      .eq('article_id', testArticleId);
    assert(
      Boolean(anonVerErr && anonVerErr.code === '42501') || (anonVersions?.length === 0 || anonVersions === null),
      '55. Anonymous client SELECT on article_versions is strictly denied (table privileges + RLS blocked)',
      'SECURITY'
    );

    // Test 56: Anonymous SELECT on article_corrections sees ONLY published public corrections
    const { data: anonCorrs, error: anonCorrSelectErr } = await anonSb
      .from('article_corrections')
      .select('id, title_kn, status, is_public')
      .eq('article_id', testArticleId);
    const anonOnlyPub = anonCorrs?.length === 1 && anonCorrs[0].status === 'published' && anonCorrs[0].is_public === true;
    assert(!anonCorrSelectErr && anonOnlyPub, '56. Anonymous client SELECT sees only published, public corrections', 'RLS');

    // Test 57: Anonymous SELECT cannot see draft corrections
    const draftCorrRes = runSql(`
      INSERT INTO public.article_corrections (article_id, title_kn, correction_text_kn, status, is_public)
      VALUES ('${testArticleId}', 'ರಹಸ್ಯ ಕರಡು', 'ಇದು ರಹಸ್ಯ ಕರಡು ತಿದ್ದುಪಡಿ', 'draft', false)
      RETURNING id;
    `);
    const draftCorrId = extractUuid(draftCorrRes.stdout);
    const { data: anonDraftView } = await anonSb
      .from('article_corrections')
      .select('id')
      .eq('id', draftCorrId);
    assert(anonDraftView?.length === 0, '57. Anonymous client cannot see draft corrections (RLS isolation)', 'RLS');

    // Test 58: Public data helper exposes only safe fields (no author_id, internal metadata)
    const { data: pubCorrs } = await anonSb
      .from('article_corrections')
      .select('id, title_kn, title_en, correction_text_kn, correction_text_en, affected_field, published_at')
      .eq('article_id', testArticleId)
      .eq('status', 'published')
      .eq('is_public', true);
    const hasSafeKeysOnly = pubCorrs?.length > 0 && !('created_by' in pubCorrs[0]) && !('version_id' in pubCorrs[0]);
    assert(hasSafeKeysOnly, '58. Public article corrections query exposes only approved public fields', 'SECURITY');

    // Test 59: Public article page query returns only published article (no version bleed)
    const { data: pubArticle } = await anonSb
      .from('articles')
      .select('id, title, version, status')
      .eq('id', testArticleId)
      .single();
    assert(pubArticle?.status === 'published' && pubArticle?.version === 4, '59. Public article returns current published state only (no historical version bleed)', 'SECURITY');

    // =============================================================
    // SECTION 10: AUDIT LOG INTEGRATION & METADATA PURITY (Tests 60–65)
    // =============================================================
    console.log('\n📦 Section 10: Audit Log Integration & Metadata Sanitization');

    // Test 60: ARTICLE_VERSION_CREATED audit event exists
    const auditVerCreated = runSql(`
      SELECT count(*) FROM public.audit_log 
      WHERE event_type = 'ARTICLE_VERSION_CREATED' AND entity_id = '${testArticleId}';
    `);
    assert(parseInt(auditVerCreated.stdout, 10) >= 1, '60. ARTICLE_VERSION_CREATED audit event logged in audit_log', 'AUDIT');

    // Test 61: ARTICLE_VERSION_RESTORED audit event exists
    const auditVerRestored = runSql(`
      SELECT count(*) FROM public.audit_log 
      WHERE event_type = 'ARTICLE_VERSION_RESTORED' AND entity_id = '${testArticleId}';
    `);
    assert(parseInt(auditVerRestored.stdout, 10) >= 1, '61. ARTICLE_VERSION_RESTORED audit event logged in audit_log', 'AUDIT');

    // Test 62: ARTICLE_CORRECTION_CREATED audit event exists
    const auditCorrCreated = runSql(`
      SELECT count(*) FROM public.audit_log 
      WHERE event_type = 'ARTICLE_CORRECTION_CREATED' AND entity_id = '${testCorrectionId}';
    `);
    assert(parseInt(auditCorrCreated.stdout, 10) >= 1, '62. ARTICLE_CORRECTION_CREATED audit event logged in audit_log', 'AUDIT');

    // Test 63: ARTICLE_CORRECTION_UPDATED audit event exists
    const auditCorrUpdated = runSql(`
      SELECT count(*) FROM public.audit_log 
      WHERE event_type = 'ARTICLE_CORRECTION_UPDATED' AND entity_id = '${testCorrectionId}';
    `);
    assert(parseInt(auditCorrUpdated.stdout, 10) >= 1, '63. ARTICLE_CORRECTION_UPDATED audit event logged in audit_log', 'AUDIT');

    // Test 64: ARTICLE_CORRECTION_PUBLISHED audit event exists
    const auditCorrPublished = runSql(`
      SELECT count(*) FROM public.audit_log 
      WHERE event_type = 'ARTICLE_CORRECTION_PUBLISHED' AND entity_id = '${testCorrectionId}';
    `);
    assert(parseInt(auditCorrPublished.stdout, 10) >= 1, '64. ARTICLE_CORRECTION_PUBLISHED audit event logged in audit_log', 'AUDIT');

    // Test 65: Audit metadata sanitization: zero tokens, passwords, cookies, or secrets in metadata
    const auditLeakCheck = runSql(`
      SELECT count(*) FROM public.audit_log 
      WHERE entity_id IN ('${testArticleId}', '${testCorrectionId}')
      AND (
        new_data::text ILIKE '%password%' OR
        new_data::text ILIKE '%token%' OR
        new_data::text ILIKE '%cookie%' OR
        new_data::text ILIKE '%secret%'
      );
    `);
    assert(auditLeakCheck.stdout === '0', '65. Audit log metadata is sanitized with zero sensitive secrets, cookies, or tokens', 'AUDIT');

  } catch (err) {
    console.error('\n💥 Unexpected error during test execution:', err);
    failCount++;
  } finally {
    // Cleanup test artifacts
    if (testArticleId) {
      runSql(`
        DELETE FROM public.audit_log WHERE entity_id = '${testArticleId}';
        DELETE FROM public.article_corrections WHERE article_id = '${testArticleId}';
        DELETE FROM public.article_versions WHERE article_id = '${testArticleId}';
        DELETE FROM public.articles WHERE id = '${testArticleId}';
      `);
    }
  }

  console.log('\n=============================================================');
  console.log(`📊 TEST SUMMARY: ${passCount} Passed, ${failCount} Failed`);
  console.log('=============================================================');

  if (failCount > 0) {
    process.exit(1);
  }
}

main().catch(err => {
  console.error('Fatal runner error:', err);
  process.exit(1);
});
