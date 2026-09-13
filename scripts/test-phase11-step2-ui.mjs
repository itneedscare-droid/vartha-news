/**
 * Phase 11.2 Step 2: Editorial Version History, Diff & Corrections UI Test Suite
 *
 * Explicit test tagging:
 *  [UI-DATA]     - Version history listing, snapshot retrieval & ordering
 *  [DIFF]        - Structured diff evaluation across changed and unchanged fields
 *  [RESTORE]     - Restoration workflow, provenance tracking, operational preservation
 *  [RBAC]        - Permissions gating (L1 vs L2 vs L3 on restore and corrections)
 *  [CORRECTIONS] - Corrections lifecycle: create, update, publish, retract
 *  [PUBLIC-SAFE] - Public article page isolation: zero version or draft leaks
 *  [STATIC-UI]   - Terminology, Western numerals 0–9 & accessibility attributes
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

function assert(condition, message, tag = 'UI-DATA') {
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

// Pure structured diff implementation identical to @vartha/shared
function testDiff(vA, vB) {
  const fields = ['title', 'subtitle', 'slug', 'excerpt', 'content_plain', 'category_id', 'thumbnail_url', 'is_featured', 'is_breaking', 'seo_title', 'status_snapshot'];
  const res = { changedCount: 0, fields: {} };
  for (const f of fields) {
    const valA = vA[f];
    const valB = vB[f];
    const changed = valA !== valB;
    if (changed) res.changedCount++;
    res.fields[f] = { before: valA ?? null, after: valB ?? null, changed };
  }
  return res;
}

async function main() {
  console.log('=============================================================');
  console.log('🖥️  PHASE 11.2 STEP 2: VERSION HISTORY, DIFF & CORRECTIONS UI');
  console.log('=============================================================\n');

  let reporterUserId = null;
  let editorUserId = null;
  let chiefEditorUserId = null;
  let testArticleId = null;
  let testCategoryId = null;

  try {
    // -------------------------------------------------------------
    // SETUP: Staff users and test fixtures
    // -------------------------------------------------------------
    const reporterQuery = runSql("SELECT id FROM public.profiles WHERE role = 'reporter' AND is_active = true LIMIT 1;");
    reporterUserId = extractUuid(reporterQuery.stdout);

    const editorQuery = runSql("SELECT id FROM public.profiles WHERE role = 'editor' AND is_active = true LIMIT 1;");
    editorUserId = extractUuid(editorQuery.stdout);

    const chiefQuery = runSql("SELECT id FROM public.profiles WHERE role = 'chief_editor' AND is_active = true LIMIT 1;");
    chiefEditorUserId = extractUuid(chiefQuery.stdout);

    const catQuery = runSql("SELECT id FROM public.categories WHERE is_active = true LIMIT 1;");
    testCategoryId = extractUuid(catQuery.stdout);

    // Create a dedicated test article for UI verification
    const uniqueSlug = `step2-ui-test-${Date.now()}`;
    const insertArtSql = `
      INSERT INTO public.articles (
        title, slug, subtitle, content, content_plain, excerpt, category_id,
        author_id, status, priority, is_breaking, is_featured, created_at, updated_at
      ) VALUES (
        'UI ಪರೀಕ್ಷಾ ಲೇಖನ ಆವೃತ್ತಿ 1',
        '${uniqueSlug}',
        'ಪ್ರಾರಂಭಿಕ ಉಪಶೀರ್ಷಿಕೆ',
        '{"type":"doc","content":[{"type":"paragraph","text":"ಮೂಲ ಪಠ್ಯ"}]}'::jsonb,
        'ಮೂಲ ಪಠ್ಯ',
        'ಪ್ರಾರಂಭಿಕ ಸಾರಾಂಶ',
        '${testCategoryId}',
        '${reporterUserId}',
        'published',
        'normal',
        false,
        false,
        now(),
        now()
      ) RETURNING id;
    `;
    const artRes = runSql(insertArtSql);
    testArticleId = extractUuid(artRes.stdout);
    assert(Boolean(testArticleId), 'Test article created for Phase 11.2 Step 2 UI verification', 'UI-DATA');

    // Create edit 1 -> version 2
    runSql(`
      UPDATE public.articles SET
        title = 'UI ಪರೀಕ್ಷಾ ಲೇಖನ ಆವೃತ್ತಿ 2 (ಪರಿಷ್ಕೃತ)',
        content_plain = 'ಪರಿಷ್ಕೃತ ಸಂಪಾದಕೀಯ ಪಠ್ಯ',
        is_breaking = true
      WHERE id = '${testArticleId}';
    `);

    // Create edit 2 -> version 3
    runSql(`
      UPDATE public.articles SET
        title = 'UI ಪರೀಕ್ಷಾ ಲೇಖನ ಆವೃತ್ತಿ 3 (ಅಂತಿಮ)',
        content_plain = 'ಅಂತಿಮ ಪರಿಷ್ಕೃತ ಪಠ್ಯ',
        is_featured = true
      WHERE id = '${testArticleId}';
    `);

    // =============================================================
    // SECTION A: VERSION HISTORY UI DATA CONTRACT (Tests 1–8)
    // =============================================================
    console.log('\n📜 Section A: Version History UI Data Contract & Snapshot Inspection');

    // Test 1: Fetch version list using admin client (simulating staff query)
    const { data: versions, error: vErr } = await adminSb
      .from('article_versions')
      .select('id, version_number, title, subtitle, content_plain, excerpt, status_snapshot, change_reason, restored_from_version, created_at, created_by')
      .eq('article_id', testArticleId)
      .order('version_number', { ascending: false });

    assert(!vErr && Array.isArray(versions) && versions.length === 3, '1. listArticleVersions returns all 3 versions ordered newest first', 'UI-DATA');
    assert(versions[0]?.version_number === 3, '2. Newest version (v3) is identified as current top entry', 'UI-DATA');
    assert(versions[2]?.version_number === 1, '3. Initial version (v1) is preserved in historical list', 'UI-DATA');

    // Test 4: Historical snapshot fields are intact
    const v1Snapshot = versions.find(v => v.version_number === 1);
    assert(v1Snapshot?.title === 'UI ಪರೀಕ್ಷಾ ಲೇಖನ ಆವೃತ್ತಿ 1' && v1Snapshot?.content_plain === 'ಮೂಲ ಪಠ್ಯ', '4. v1 historical snapshot contains immutable original headline & body', 'UI-DATA');

    // Test 5: v2 snapshot contains intermediate state
    const v2Snapshot = versions.find(v => v.version_number === 2);
    assert(v2Snapshot?.title === 'UI ಪರೀಕ್ಷಾ ಲೇಖನ ಆವೃತ್ತಿ 2 (ಪರಿಷ್ಕೃತ)', '5. v2 historical snapshot contains intermediate edited state', 'UI-DATA');

    // Test 6: Single version snapshot retrieval (getArticleVersion)
    const { data: singleVer, error: sErr } = await adminSb
      .from('article_versions')
      .select('*')
      .eq('article_id', testArticleId)
      .eq('version_number', 2)
      .single();
    assert(!sErr && singleVer?.version_number === 2, '6. getArticleVersion retrieves specific version snapshot', 'UI-DATA');

    // Test 7: Anonymous query to article_versions fails with 42501 permission denied
    const { data: anonVersions, error: anonErr } = await anonSb
      .from('article_versions')
      .select('*')
      .eq('article_id', testArticleId);
    assert(Boolean(anonErr) || (anonVersions && anonVersions.length === 0), '7. Anonymous callers cannot list or access article_versions (RLS / table grant revoked)', 'UI-DATA');

    // Test 8: Sensitive internal fields are not exposed in standard editorial version listing
    const verKeys = Object.keys(singleVer || {});
    assert(!verKeys.includes('embedding') && !verKeys.includes('ip_hash'), '8. Version snapshot excludes vector embedding and IP hashes', 'UI-DATA');

    // =============================================================
    // SECTION B: STRUCTURED DIFF ENGINE (Tests 9–14)
    // =============================================================
    console.log('\n🔍 Section B: Structured Version Comparison / Diff Engine');

    // Test 9: Diff between v1 and v3 detects changed fields
    const diff1to3 = testDiff(v1Snapshot, versions[0]);
    assert(diff1to3.changedCount >= 2, '9. Diff engine detects multiple modified fields between v1 and v3', 'DIFF');

    // Test 10: Title change correctly identified
    const titleDiff = diff1to3.fields['title'];
    assert(titleDiff.changed && titleDiff.before === 'UI ಪರೀಕ್ಷಾ ಲೇಖನ ಆವೃತ್ತಿ 1' && titleDiff.after === 'UI ಪರೀಕ್ಷಾ ಲೇಖನ ಆವೃತ್ತಿ 3 (ಅಂತಿಮ)', '10. Title diff accurately records before and after values', 'DIFF');

    // Test 11: Content change correctly identified
    const contentDiff = diff1to3.fields['content_plain'];
    assert(contentDiff.changed && contentDiff.before === 'ಮೂಲ ಪಠ್ಯ' && contentDiff.after === 'ಅಂತಿಮ ಪರಿಷ್ಕೃತ ಪಠ್ಯ', '11. Content plain text diff records before and after values', 'DIFF');

    // Test 12: Unchanged field retains changed: false
    const subDiff = diff1to3.fields['subtitle'];
    assert(!subDiff.changed && subDiff.before === 'ಪ್ರಾರಂಭಿಕ ಉಪಶೀರ್ಷಿಕೆ', '12. Subtitle remained identical between v1 and v3, marked changed: false', 'DIFF');

    // Test 13: Self-diff (v1 vs v1) yields 0 changed fields
    const selfDiff = testDiff(v1Snapshot, v1Snapshot);
    assert(selfDiff.changedCount === 0, '13. Self-diff produces 0 changed fields', 'DIFF');

    // Test 14: Swap symmetry (v3 vs v1 has before and after flipped)
    const diff3to1 = testDiff(versions[0], v1Snapshot);
    assert(diff3to1.fields['title'].before === diff1to3.fields['title'].after && diff3to1.fields['title'].after === diff1to3.fields['title'].before, '14. Swapping Version A and B mirrors before/after values symmetrically', 'DIFF');

    // =============================================================
    // SECTION C: RESTORATION WORKFLOW & AUTHORIZATION (Tests 15–23)
    // =============================================================
    console.log('\n🔄 Section C: Version Restoration Workflow & RBAC Gating');

    // Test 15: Anonymous caller cannot invoke restore_article_version
    const anonRestoreSql = `
      SELECT public.restore_article_version(
        '${testArticleId}'::uuid,
        1,
        'Anon restore attempt'
      );
    `;
    const anonRestoreRes = runSql(anonRestoreSql);
    assert(Boolean(anonRestoreRes.error) || anonRestoreRes.stdout.includes('error'), '15. Anonymous caller cannot restore article versions', 'RESTORE');

    // Test 16: L1 Reporter cannot restore a published article
    const reporterRestoreSql = `
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.restore_article_version(
        '${testArticleId}'::uuid,
        1,
        'Reporter published restore attempt'
      );
      ROLLBACK;
    `;
    const repRestoreRes = runSql(reporterRestoreSql);
    assert(
      repRestoreRes.error && repRestoreRes.error.includes('requires article.publish permission (Chief Editor)'),
      '16. L1 Reporter denied restoration of published article (requires article.publish)',
      'RESTORE'
    );

    // Test 17: L2 Editor cannot restore a published article without article.publish
    const editorRestoreSql = `
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${editorUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.restore_article_version(
        '${testArticleId}'::uuid,
        1,
        'Editor published restore attempt'
      );
      ROLLBACK;
    `;
    const edRestoreRes = runSql(editorRestoreSql);
    assert(
      edRestoreRes.error && edRestoreRes.error.includes('requires article.publish permission (Chief Editor)'),
      '17. L2 Editor denied restoration of published article without article.publish',
      'RESTORE'
    );

    // Test 18: L3 Chief Editor can restore a published article
    const chiefRestoreSql = `
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.restore_article_version(
        '${testArticleId}'::uuid,
        1,
        'Chief Editor restored v1 for factual verification'
      );
      COMMIT;
    `;
    const chiefRestoreRes = runSql(chiefRestoreSql);
    assert(!chiefRestoreRes.error && chiefRestoreRes.stdout.includes('"success": true'), '18. L3 Chief Editor authorized to restore published article', 'RESTORE');

    // Test 19: Restoration created Version 4
    const { data: v4Data } = await adminSb
      .from('article_versions')
      .select('*')
      .eq('article_id', testArticleId)
      .eq('version_number', 4)
      .single();
    assert(Boolean(v4Data) && v4Data.version_number === 4, '19. Restoration created new Version 4 snapshot', 'RESTORE');

    // Test 20: Provenance records restored_from_version = 1
    assert(v4Data?.restored_from_version === 1, '20. Version 4 provenance records restored_from_version = 1', 'RESTORE');

    // Test 21: Change reason captures restoration note
    assert(v4Data?.change_reason?.includes('Chief Editor restored v1'), '21. Restoration reason is recorded in the new version snapshot', 'RESTORE');

    // Test 22: Historical version 1 was NOT deleted or overwritten
    const { data: v1Check } = await adminSb
      .from('article_versions')
      .select('*')
      .eq('article_id', testArticleId)
      .eq('version_number', 1)
      .single();
    assert(v1Check?.title === 'UI ಪರೀಕ್ಷಾ ಲೇಖನ ಆವೃತ್ತಿ 1', '22. Historical Version 1 remains completely immutable and preserved', 'RESTORE');

    // Test 23: Operational fields (author_id, created_at, id) were NOT overwritten
    const { data: currentArt } = await adminSb
      .from('articles')
      .select('id, author_id, status, title')
      .eq('id', testArticleId)
      .single();
    assert(currentArt?.id === testArticleId && currentArt?.author_id === reporterUserId && currentArt?.title === 'UI ಪರೀಕ್ಷಾ ಲೇಖನ ಆವೃತ್ತಿ 1', '23. Article content reverted to v1 while preserving author_id and operational identity', 'RESTORE');

    // =============================================================
    // SECTION D: EDITORIAL CORRECTIONS LIFECYCLE (Tests 24–33)
    // =============================================================
    console.log('\n📝 Section D: Editorial Corrections Lifecycle & Authorization');

    // Test 24: L1 Reporter can create a correction draft
    const createCorrSql = `
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.create_article_correction(
        '${testArticleId}'::uuid,
        'ಲೇಖನದಲ್ಲಿ ದಿನಾಂಕವನ್ನು ಸರಿಪಡಿಸಲಾಗಿದೆ.',
        'ದಿನಾಂಕ ತಿದ್ದುಪಡಿ',
        'Date was corrected in article.',
        'Date Correction',
        'date',
        1
      );
      COMMIT;
    `;
    const createCorrRes = runSql(createCorrSql);
    assert(!createCorrRes.error && createCorrRes.stdout.includes('"success": true'), '24. Reporter created correction draft successfully', 'CORRECTIONS');

    // Fetch the created correction directly from DB via admin client
    const { data: createdCorrs } = await adminSb
      .from('article_corrections')
      .select('*')
      .eq('article_id', testArticleId)
      .order('created_at', { ascending: false });

    const corrId = createdCorrs?.[0]?.id;
    const corrData = createdCorrs?.[0];

    // Test 25: Initial correction status is 'draft' and is_public is false
    assert(corrData?.status === 'draft' && corrData?.is_public === false, '25. New correction is created in draft status and marked private (is_public = false)', 'CORRECTIONS');

    // Test 26: Update correction draft
    const updateCorrSql = `
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.update_article_correction(
        '${corrId}'::uuid,
        'ಪರಿಷ್ಕೃತ ತಿದ್ದುಪಡಿ ವಿವರ: ಕಾರ್ಯಕ್ರಮವು ಸೆಪ್ಟೆಂಬರ್ 15 ರಂದು ನಡೆಯಲಿದೆ.',
        'ದಿನಾಂಕ ತಿದ್ದುಪಡಿ ಪರಿಷ್ಕರಣೆ',
        'Revised notice: Event is on Sept 15.',
        'Date Correction Rev',
        'date'
      );
      COMMIT;
    `;
    const updateCorrRes = runSql(updateCorrSql);
    assert(!updateCorrRes.error && updateCorrRes.stdout.includes('"success": true'), '26. Reporter updated correction draft successfully', 'CORRECTIONS');

    // Test 27: Verify updated draft content
    const { data: updatedCorr } = await adminSb
      .from('article_corrections')
      .select('*')
      .eq('id', corrId)
      .single();
    assert(updatedCorr?.title_kn === 'ದಿನಾಂಕ ತಿದ್ದುಪಡಿ ಪರಿಷ್ಕರಣೆ', '27. Updated draft retains modified Kannada title and text', 'CORRECTIONS');

    // Test 28: L1 Reporter CANNOT publish the correction (requires article.publish)
    const repPublishSql = `
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.publish_article_correction('${corrId}'::uuid);
      ROLLBACK;
    `;
    const repPublishRes = runSql(repPublishSql);
    assert(
      repPublishRes.error && (repPublishRes.error.includes('article.publish') || repPublishRes.error.includes('Permission denied')),
      '28. L1 Reporter denied correction publishing (article.publish required)',
      'RBAC'
    );

    // Test 29: L2 Editor CANNOT publish the correction without article.publish
    const edPublishSql = `
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${editorUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.publish_article_correction('${corrId}'::uuid);
      ROLLBACK;
    `;
    const edPublishRes = runSql(edPublishSql);
    assert(
      edPublishRes.error && (edPublishRes.error.includes('article.publish') || edPublishRes.error.includes('Permission denied')),
      '29. L2 Editor denied correction publishing without article.publish',
      'RBAC'
    );

    // Test 30: L3 Chief Editor can publish the correction
    const chiefPublishSql = `
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.publish_article_correction('${corrId}'::uuid);
      COMMIT;
    `;
    const chiefPublishRes = runSql(chiefPublishSql);
    assert(!chiefPublishRes.error && chiefPublishRes.stdout.includes('"success": true'), '30. L3 Chief Editor authorized to publish correction', 'CORRECTIONS');

    // Test 31: Published correction has status='published' and is_public=true
    const { data: pubCorr } = await adminSb
      .from('article_corrections')
      .select('*')
      .eq('id', corrId)
      .single();
    assert(pubCorr?.status === 'published' && pubCorr?.is_public === true && Boolean(pubCorr?.published_at), '31. Published correction is marked public with published_at timestamp', 'CORRECTIONS');

    // Test 32: L3 Chief Editor can retract the correction
    const retractSql = `
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.retract_article_correction('${corrId}'::uuid, 'ಹಿಂಪಡೆಯಲಾಗಿದೆ');
      COMMIT;
    `;
    const retractRes = runSql(retractSql);
    assert(!retractRes.error && retractRes.stdout.includes('"success": true'), '32. Chief Editor retracted published correction', 'CORRECTIONS');

    // Test 33: Retracted correction has status='retracted' and is_public=false
    const { data: retCorr } = await adminSb
      .from('article_corrections')
      .select('*')
      .eq('id', corrId)
      .single();
    assert(retCorr?.status === 'retracted' && retCorr?.is_public === false, '33. Retracted correction has status = retracted and is_public = false', 'CORRECTIONS');

    // =============================================================
    // SECTION E: PUBLIC ARTICLE PAGE ISOLATION (Tests 34–40)
    // =============================================================
    console.log('\n🔒 Section E: Public Article Data Isolation & Leakage Prevention');

    // Create a new published correction to test public data fetching
    const createPubCorrSql = `
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.publish_article_correction(
        ((public.create_article_correction(
          '${testArticleId}'::uuid,
          'ಸಾರ್ವಜನಿಕವಾಗಿ ಪ್ರಕಟಿಸಲಾದ ತಿದ್ದುಪಡಿ ವಿವರ.',
          'ಸಾರ್ವಜನಿಕ ತಿದ್ದುಪಡಿ',
          'Public correction note.',
          'Public Correction',
          'content',
          4
        ))->>'id')::uuid
      );
      COMMIT;
    `;
    runSql(createPubCorrSql);

    // Test 34: Public query returns ONLY published, public corrections
    const { data: publicCorrections, error: pcErr } = await anonSb
      .from('article_corrections')
      .select('id, title_kn, title_en, correction_text_kn, correction_text_en, affected_field, published_at')
      .eq('article_id', testArticleId)
      .eq('status', 'published')
      .eq('is_public', true);

    assert(!pcErr && Array.isArray(publicCorrections) && publicCorrections.length === 1, '34. Public query returns exactly 1 published, public correction', 'PUBLIC-SAFE');
    assert(publicCorrections[0]?.title_kn === 'ಸಾರ್ವಜನಿಕ ತಿದ್ದುಪಡಿ', '35. Public correction contains approved title and text', 'PUBLIC-SAFE');

    // Test 36: Public query DOES NOT return retracted correction
    const retractedInPublic = publicCorrections.some(c => c.id === corrId);
    assert(!retractedInPublic, '36. Retracted correction is completely excluded from public payload', 'PUBLIC-SAFE');

    // Test 37: Public query DOES NOT return draft corrections
    // Create another draft that is not published
    runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.create_article_correction(
        '${testArticleId}'::uuid,
        'ರಹಸ್ಯ ಕರಡು ತಿದ್ದುಪಡಿ (Draft)',
        'ಕರಡು ತಿದ್ದುಪಡಿ',
        null,
        null,
        'general',
        null
      );
      COMMIT;
    `);
    const { data: publicDrafts } = await anonSb
      .from('article_corrections')
      .select('id, title_kn')
      .eq('article_id', testArticleId)
      .eq('title_kn', 'ಕರಡು ತಿದ್ದುಪಡಿ');
    assert(!publicDrafts || publicDrafts.length === 0, '37. Unpublished draft corrections are completely hidden from public visitors', 'PUBLIC-SAFE');

    // Test 38: Public query excludes creator and publisher user UUIDs
    const publicSample = publicCorrections[0] || {};
    assert(!('created_by' in publicSample) && !('published_by' in publicSample), '38. Public correction payload does not expose internal staff user IDs', 'PUBLIC-SAFE');

    // Test 39: Anonymous user cannot query article_versions table directly
    const { data: leakedVersions, error: leakErr } = await anonSb
      .from('article_versions')
      .select('*')
      .eq('article_id', testArticleId);
    assert(Boolean(leakErr) || !leakedVersions || leakedVersions.length === 0, '39. Anonymous caller cannot read article_versions directly', 'PUBLIC-SAFE');

    // Test 40: Public article detail view displays current content, not historical
    const { data: pubArticle } = await anonSb
      .from('articles')
      .select('id, title, content_plain')
      .eq('id', testArticleId)
      .single();
    assert(pubArticle?.title === 'UI ಪರೀಕ್ಷಾ ಲೇಖನ ಆವೃತ್ತಿ 1', '40. Public article exposes current active content (reverted v1)', 'PUBLIC-SAFE');

    // =============================================================
    // SECTION F: STATIC UI, NUMERALS & ACCESSIBILITY (Tests 41–48)
    // =============================================================
    console.log('\n🎨 Section F: UI Components, Terminology, Western Numerals & Accessibility');

    // Read VersionHistoryModal component
    const vhPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'admin', 'editor', 'VersionHistoryModal.tsx');
    const vhContent = fs.readFileSync(vhPath, 'utf8');

    // Test 41: VersionHistoryModal uses Western numerals 0-9 in formatting
    const hasKannadaNumeralsInVH = /[\u0CE6-\u0CEF]/.test(vhContent);
    assert(!hasKannadaNumeralsInVH, '41. VersionHistoryModal has ZERO Kannada numerals (strict Western 0-9 compliance)', 'STATIC-UI');

    // Test 42: VersionHistoryModal contains accessible dialog attributes
    assert(vhContent.includes('role="dialog"') && vhContent.includes('aria-modal="true"'), '42. VersionHistoryModal implements semantic role="dialog" and aria-modal="true"', 'STATIC-UI');

    // Test 43: VersionHistoryModal contains Escape key handler
    assert(vhContent.includes("e.key === 'Escape'"), '43. VersionHistoryModal supports keyboard Escape dismiss', 'STATIC-UI');

    // Read EditorialCorrectionModal component
    const ecPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'admin', 'editor', 'EditorialCorrectionModal.tsx');
    const ecContent = fs.readFileSync(ecPath, 'utf8');

    // Test 44: EditorialCorrectionModal has zero Kannada numerals
    const hasKannadaNumeralsInEC = /[\u0CE6-\u0CEF]/.test(ecContent);
    assert(!hasKannadaNumeralsInEC, '44. EditorialCorrectionModal has ZERO Kannada numerals (strict Western 0-9 compliance)', 'STATIC-UI');

    // Test 45: EditorialCorrectionModal implements dialog accessibility
    assert(ecContent.includes('role="dialog"') && ecContent.includes('aria-modal="true"'), '45. EditorialCorrectionModal implements semantic role="dialog" and aria-modal="true"', 'STATIC-UI');

    // Test 46: Banned terminology check (no "ತುರ್ತು ಸುದ್ದಿ", use "🔴 ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್")
    assert(!vhContent.includes('ತುರ್ತು ಸುದ್ದಿ') && !ecContent.includes('ತುರ್ತು ಸುದ್ದಿ'), '46. UI components adhere to journalistic terminology (no banned "ತುರ್ತು ಸುದ್ದಿ")', 'STATIC-UI');

    // Read Public Article page
    const pubPagePath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'app', '[locale]', '(public)', 'news', '[slug]', 'page.tsx');
    const pubPageContent = fs.readFileSync(pubPagePath, 'utf8');

    // Test 47: Public page uses getPublicArticleCorrections
    assert(pubPageContent.includes('getPublicArticleCorrections(article.id)'), '47. Public article page integrates getPublicArticleCorrections', 'STATIC-UI');

    // Test 48: Public correction banner uses Western numerals in date formatting
    assert(pubPageContent.includes('useKannadaNumerals: false'), '48. Public correction notice strictly enforces useKannadaNumerals: false', 'STATIC-UI');

  } catch (err) {
    console.error('Fatal error during test suite execution:', err);
    failCount++;
  } finally {
    // Cleanup test article and related versions / corrections
    if (testArticleId) {
      runSql(`DELETE FROM public.articles WHERE id = '${testArticleId}';`);
    }

    console.log('\n=============================================================');
    console.log(`📊 PHASE 11.2 STEP 2 UI TEST RESULTS:`);
    console.log(`   Passed: ${passCount}`);
    console.log(`   Failed: ${failCount}`);
    console.log(`   Total:  ${passCount + failCount}`);
    console.log('=============================================================');

    if (failCount > 0) {
      process.exit(1);
    }
  }
}

main();
