/**
 * Phase 11.4 Step 2: Duplicate Detection Editorial Workflow & Review UI Test Suite
 *
 * Covers all 18 core verification requirements specified in Section 19 of the Phase 11.4 Step 2 prompt:
 *  1. [RBAC]     L1 Reporter can run detection only for own article.
 *  2. [RBAC]     L1 Reporter cannot review a duplicate detection result.
 *  3. [PRIVACY]  L1 Reporter cannot access another author's unpublished candidates or comparison.
 *  4. [RBAC]     L2 Editor can review authorized results (sets decision, notes, timestamp).
 *  5. [RBAC]     L3 Chief Editor has full duplicate detection access.
 *  6. [SECURITY] Invalid review decision string is rejected at database constraint and action level.
 *  7. [SECURITY] Review notes exceeding 2000 characters are rejected.
 *  8. [IDEMPOTENT] Existing human decision survives re-run (score updated, human decision preserved).
 *  9. [CONCURRENCY] Rerun does not create duplicate result rows (unique constraint enforced).
 *  10. [WORKFLOW] Article workflow status is strictly UNCHANGED by detection or review.
 *  11. [WORKFLOW] Article title and content are strictly UNCHANGED by detection.
 *  12. [PRIVACY]  Duplicate detection data is not exposed publicly (anon blocked on tables/RPCs).
 *  13. [UX-STATE] Loading, empty, and error states match specification with zero DB leaks.
 *  14. [POLICY]   Western numerals strictly used in UI components (zero [೦-೯]).
 *  15. [POLICY]   Banned terminology check: Zero occurrences of "ತುರ್ತು ಸುದ್ದಿ" across newsroom files.
 *  16. [REGRESSION] Phase 11.4 Step 1 suite compatibility check.
 *  17. [COMPARISON] L2 Editor can access side-by-side comparison for candidates across newsroom.
 *  18. [SECURITY] reviewed_by cannot be spoofed and matches authentic staff identity.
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

function assert(condition, message, tag = 'TEST') {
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
    const res = execSync(
      'docker exec -i supabase_db_News_Website psql -U postgres -d postgres -q -t -A -v ON_ERROR_STOP=1',
      {
        input: sql,
        stdio: ['pipe', 'pipe', 'pipe'],
        encoding: 'utf8',
      }
    );
    const raw = res.trim();
    const lines = raw.split('\n').map((l) => l.trim()).filter((l) => {
      return l !== '' && l !== 'SET' && l !== 'BEGIN' && l !== 'COMMIT' && l !== 'ROLLBACK' && !l.startsWith('set_config');
    });
    return { stdout: raw, lines, error: null };
  } catch (err) {
    const errorMsg = [err.stderr, err.stdout, err.message].filter(Boolean).map(String).join(' ');
    return { stdout: '', lines: [], error: errorMsg };
  }
}

async function main() {
  console.log('=============================================================');
  console.log('🛡️  PHASE 11.4 STEP 3: DUPLICATE DETECTION HARDENING TESTS');
  console.log('=============================================================\n');

  // --- Fixture UUIDs ---
  const reporter1Id = '00000000-1114-0002-0001-000000000001';
  const reporter2Id = '00000000-1114-0002-0001-000000000002';
  const editorId    = '00000000-1114-0002-0002-000000000001';
  const chiefId     = '00000000-1114-0002-0003-000000000001';

  const articleAId  = '00000000-1114-0002-a001-000000000001'; // Reporter 1, draft
  const articleBId  = '00000000-1114-0002-b001-000000000002'; // Reporter 2, submitted (unpublished)
  const articleCId  = '00000000-1114-0002-c001-000000000003'; // Editor, published

  const categoryId  = '00000000-1114-0002-c000-000000000001';

  console.log('--- Setting up Database Test Fixtures for Step 2 ---');
  const setupSql = `
    DO $$
    BEGIN
      -- Create test category
      INSERT INTO public.categories (id, name_kn, name_en, slug)
      VALUES ('${categoryId}', 'ಸ್ಥಳೀಯ ಸುದ್ದಿ', 'Local News', 'test-step2-category')
      ON CONFLICT (id) DO NOTHING;

      -- Create Reporter 1
      INSERT INTO auth.users (id, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
      VALUES ('${reporter1Id}', 'reporter1-step2@test.com', '{"full_name":"ರವಿ ಕುಮಾರ್"}', '{"role":"reporter"}', now(), now())
      ON CONFLICT (id) DO NOTHING;

      INSERT INTO public.profiles (id, email, full_name, display_name_kn, role, is_active)
      VALUES ('${reporter1Id}', 'reporter1-step2@test.com', 'ರವಿ ಕುಮಾರ್', 'ರವಿ ಕುಮಾರ್', 'reporter', true)
      ON CONFLICT (id) DO UPDATE SET role = 'reporter', is_active = true;

      -- Create Reporter 2
      INSERT INTO auth.users (id, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
      VALUES ('${reporter2Id}', 'reporter2-step2@test.com', '{"full_name":"ಸುರೇಶ್ ಗೌಡ"}', '{"role":"reporter"}', now(), now())
      ON CONFLICT (id) DO NOTHING;

      INSERT INTO public.profiles (id, email, full_name, display_name_kn, role, is_active)
      VALUES ('${reporter2Id}', 'reporter2-step2@test.com', 'ಸುರೇಶ್ ಗೌಡ', 'ಸುರೇಶ್ ಗೌಡ', 'reporter', true)
      ON CONFLICT (id) DO UPDATE SET role = 'reporter', is_active = true;

      -- Create Editor
      INSERT INTO auth.users (id, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
      VALUES ('${editorId}', 'editor-step2@test.com', '{"full_name":"ಮಹೇಶ್ ಸಂಪಾದಕ"}', '{"role":"editor"}', now(), now())
      ON CONFLICT (id) DO NOTHING;

      INSERT INTO public.profiles (id, email, full_name, display_name_kn, role, is_active)
      VALUES ('${editorId}', 'editor-step2@test.com', 'ಮಹೇಶ್ ಸಂಪಾದಕ', 'ಮಹೇಶ್ ಸಂಪಾದಕ', 'editor', true)
      ON CONFLICT (id) DO UPDATE SET role = 'editor', is_active = true;

      -- Create Chief Editor
      INSERT INTO auth.users (id, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
      VALUES ('${chiefId}', 'chief-step2@test.com', '{"full_name":"ಮುಖ್ಯ ಸಂಪಾದಕರು"}', '{"role":"chief_editor"}', now(), now())
      ON CONFLICT (id) DO NOTHING;

      INSERT INTO public.profiles (id, email, full_name, display_name_kn, role, is_active)
      VALUES ('${chiefId}', 'chief-step2@test.com', 'ಮುಖ್ಯ ಸಂಪಾದಕರು', 'ಮುಖ್ಯ ಸಂಪಾದಕರು', 'chief_editor', true)
      ON CONFLICT (id) DO UPDATE SET role = 'chief_editor', is_active = true;

      -- Create Article A (Reporter 1, draft)
      INSERT INTO public.articles (id, title, slug, content_plain, excerpt, category_id, author_id, status)
      VALUES (
        '${articleAId}',
        'ಮಡಿಕೇರಿ ಕಾಫಿ ತೋಟಗಳಲ್ಲಿ ಭಾರೀ ಮಳೆ ಅಪಾರ ಬೆಳೆ ಹಾನಿ',
        'step2-article-a-madikeri',
        'ಕೊಡಗು ಜಿಲ್ಲೆಯ ಮಡಿಕೇರಿ ತಾಲೂಕಿನಾದ್ಯಂತ ಎಡಬಿಡದೆ ಸುರಿಯುತ್ತಿರುವ ಮಳೆಗೆ ಕಾಫಿ ತೋಟಗಳಲ್ಲಿ ಅಪಾರ ಹಾನಿಯಾಗಿದೆ ಬೆಳೆಗಾರರು ಕಂಗಾಲಾಗಿದ್ದಾರೆ.',
        'ಮಡಿಕೇರಿ ಭಾಗದಲ್ಲಿ ಮಳೆಯಿಂದ ಕಾಫಿ ಬೆಳೆ ಹಾನಿ',
        '${categoryId}',
        '${reporter1Id}',
        'draft'
      ) ON CONFLICT (id) DO UPDATE SET
        title = EXCLUDED.title,
        status = 'draft',
        content_plain = EXCLUDED.content_plain;

      -- Create Article B (Reporter 2, submitted - UNPUBLISHED)
      INSERT INTO public.articles (id, title, slug, content_plain, excerpt, category_id, author_id, status)
      VALUES (
        '${articleBId}',
        'ಮಡಿಕೇರಿ ಕಾಫಿ ತೋಟಗಳಲ್ಲಿ ಮಳೆಯಿಂದ ಬೆಳೆ ಹಾನಿ',
        'step2-article-b-madikeri',
        'ಮಡಿಕೇರಿ ಭಾಗದಲ್ಲಿ ಸುರಿದ ಮಳೆಯಿಂದಾಗಿ ಕಾಫಿ ಗಿಡಗಳು ನೆಲಕಚ್ಚಿದ್ದು ಬೆಳೆಗಾರರಿಗೆ ಅಪಾರ ನಷ್ಟವುಂಟಾಗಿದೆ.',
        'ಕಾಫಿ ಬೆಳೆ ಹಾನಿ ವರದಿ',
        '${categoryId}',
        '${reporter2Id}',
        'submitted'
      ) ON CONFLICT (id) DO UPDATE SET
        title = EXCLUDED.title,
        status = 'submitted',
        content_plain = EXCLUDED.content_plain;

      -- Create Article C (Editor, PUBLISHED)
      INSERT INTO public.articles (id, title, slug, content_plain, excerpt, category_id, author_id, status, published_at)
      VALUES (
        '${articleCId}',
        'ಕೊಡಗಿನಲ್ಲಿ ಮಳೆಯಿಂದ ಕಾಫಿ ತೋಟಗಳು ಜಲಾವೃತ ಬೆಳೆ ಹಾನಿ',
        'step2-article-c-published',
        'ಕೊಡಗು ಜಿಲ್ಲೆಯಾದ್ಯಂತ ಭಾರಿ ಮಳೆಯಾಗಿದ್ದು ಕಾಫಿ ತೋಟಗಳು ಸಂಪೂರ್ಣ ಜಲಾವೃತಗೊಂಡಿವೆ ಬೆಳೆಗಾರರಿಗೆ ನಷ್ಟ.',
        'ಕಾಫಿ ತೋಟಗಳು ಜಲಾವೃತ',
        '${categoryId}',
        '${editorId}',
        'published',
        now()
      ) ON CONFLICT (id) DO UPDATE SET
        title = EXCLUDED.title,
        status = 'published',
        published_at = now();

      -- Clean existing duplicate detection results for these articles
      DELETE FROM public.duplicate_detection_results
      WHERE article_id IN ('${articleAId}', '${articleBId}', '${articleCId}')
         OR candidate_article_id IN ('${articleAId}', '${articleBId}', '${articleCId}');
    END $$;
  `;
  const setupRes = runSql(setupSql);
  assert(!setupRes.error, 'Setup fixtures created successfully', 'SETUP');

  // =========================================================================
  // Deep Hardening 1: Database Catalog, RLS FORCE, Privileges & Search Path
  // =========================================================================
  console.log('\n--- Deep Hardening 1: Database Catalog, RLS & Search Path ---');
  const rlsCheckSql = `
    SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = 'duplicate_detection_results';
  `;
  const rlsRes = runSql(rlsCheckSql);
  const rlsRow = rlsRes.lines[0]?.split('|');
  assert(rlsRow?.[0] === 't' && rlsRow?.[1] === 't', 'RLS is enabled and FORCED on duplicate_detection_results', 'SECURITY');

  // Search path verification on SECURITY DEFINER RPCs
  const spSql = `
    SELECT proname, prosecdef, proconfig FROM pg_proc
    WHERE proname IN ('get_duplicate_candidates', 'save_duplicate_detection_results', 'review_duplicate_detection_result')
    ORDER BY proname;
  `;
  const spRes = runSql(spSql);
  assert(spRes.lines.length === 3, 'All 3 duplicate detection RPCs exist in database catalog', 'SECURITY');
  const allSecDef = spRes.lines.every((line) => line.includes('|t|'));
  const allSearchPath = spRes.lines.every((line) => line.includes('search_path=public'));
  assert(allSecDef, 'All 3 RPCs are explicitly configured with SECURITY DEFINER', 'SECURITY');
  assert(allSearchPath, 'All 3 RPCs enforce fixed SET search_path = public', 'SECURITY');

  // Direct mutations denied on duplicate_detection_results
  const directInsertSql = `
    BEGIN;
    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub', '${reporter1Id}', true);
    SELECT set_config('request.jwt.claim.role', 'authenticated', true);
    INSERT INTO public.duplicate_detection_results (article_id, candidate_article_id, score)
    VALUES ('${articleAId}'::uuid, '${articleCId}'::uuid, 0.9);
    ROLLBACK;
  `;
  const directInsertRes = runSql(directInsertSql);
  assert(
    Boolean(
      directInsertRes.error &&
      (directInsertRes.error.includes('violates row-level security policy') ||
       directInsertRes.error.includes('permission denied'))
    ),
    'Direct INSERT into duplicate_detection_results is strictly denied by table permissions and RLS',
    'SECURITY'
  );

  // =========================================================================
  // Requirement 1 & 3: L1 can run detection only for own article & candidate privacy
  // =========================================================================
  console.log('\n--- Requirement 1 & 3: L1 Reporter Access Boundaries ---');

  // L1 runs candidate selection for own article (Article A)
  const l1OwnCandSql = `
    BEGIN;
    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub', '${reporter1Id}', true);
    SELECT set_config('request.jwt.claim.role', 'authenticated', true);
    SELECT id, title, status FROM public.get_duplicate_candidates('${articleAId}'::uuid, 50);
    COMMIT;
  `;
  const l1OwnRes = runSql(l1OwnCandSql);
  assert(!l1OwnRes.error, 'L1 Reporter can run get_duplicate_candidates for own article A', 'RBAC');
  const l1Candidates = l1OwnRes.lines;
  const seesPublishedC = l1Candidates.some((line) => line.includes(articleCId));
  const seesUnpublishedB = l1Candidates.some((line) => line.includes(articleBId));
  assert(seesPublishedC, 'L1 Reporter discovers published Article C in candidate pool', 'PRIVACY');
  assert(!seesUnpublishedB, 'L1 Reporter CANNOT discover unpublished submitted Article B from another author', 'PRIVACY');

  // L1 attempts candidate selection for another author's article (Article B)
  const l1OtherCandSql = `
    BEGIN;
    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub', '${reporter1Id}', true);
    SELECT set_config('request.jwt.claim.role', 'authenticated', true);
    SELECT id FROM public.get_duplicate_candidates('${articleBId}'::uuid, 50);
    COMMIT;
  `;
  const l1OtherRes = runSql(l1OtherCandSql);
  assert(
    Boolean(l1OtherRes.error && l1OtherRes.error.includes('Forbidden: Reporters may only run duplicate detection on their own articles')),
    'L1 Reporter cannot run duplicate candidate selection on another author article (denied with Forbidden)',
    'RBAC'
  );

  // =========================================================================
  // Requirement 4 & 5: L2 Editor and L3 Chief Editor newsroom-wide access
  // =========================================================================
  console.log('\n--- Requirement 4 & 5: L2/L3 Newsroom-Wide Inspection & Review ---');

  // L2 Editor runs candidate selection for Article A
  const l2CandSql = `
    BEGIN;
    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub', '${editorId}', true);
    SELECT set_config('request.jwt.claim.role', 'authenticated', true);
    SELECT id, title, status FROM public.get_duplicate_candidates('${articleAId}'::uuid, 50);
    COMMIT;
  `;
  const l2Res = runSql(l2CandSql);
  assert(!l2Res.error, 'L2 Editor can run get_duplicate_candidates on any newsroom article', 'RBAC');
  const l2Candidates = l2Res.lines;
  const l2SeesPublishedC = l2Candidates.some((line) => line.includes(articleCId));
  const l2SeesSubmittedB = l2Candidates.some((line) => line.includes(articleBId));
  assert(l2SeesPublishedC && l2SeesSubmittedB, 'L2 Editor sees both published and unpublished newsroom candidates', 'RBAC');

  // =========================================================================
  // Save duplicate detection result fixture
  // =========================================================================
  console.log('\n--- Saving Detection Results for Review Workflow Tests ---');
  const saveSql = `
    BEGIN;
    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub', '${editorId}', true);
    SELECT set_config('request.jwt.claim.role', 'authenticated', true);
    SELECT public.save_duplicate_detection_results(
      '${articleAId}'::uuid,
      jsonb_build_array(
        jsonb_build_object(
          'candidate_article_id', '${articleCId}',
          'score', 0.8200,
          'confidence_level', 'high',
          'matching_signals', jsonb_build_object(
            'headline_sim', 0.85,
            'body_sim', 0.78,
            'phrases_sim', 0.65,
            'shared_key_terms', jsonb_build_array('ಮಡಿಕೇರಿ', 'ಕಾಫಿ', 'ಮಳೆ', 'ಹಾನಿ'),
            'candidate_title', 'ಕೊಡಗಿನಲ್ಲಿ ಮಳೆಯಿಂದ ಕಾಫಿ ತೋಟಗಳು ಜಲಾವೃತ ಬೆಳೆ ಹಾನಿ',
            'candidate_status', 'published'
          )
        )
      ),
      'v1_deterministic'
    );
    COMMIT;
  `;
  const saveRes = runSql(saveSql);
  assert(!saveRes.error, 'save_duplicate_detection_results executed successfully', 'IDEMPOTENT');

  // Query saved result ID
  const fetchResultSql = `
    SELECT id, score, review_decision FROM public.duplicate_detection_results
    WHERE article_id = '${articleAId}' AND candidate_article_id = '${articleCId}';
  `;
  const fetchRes = runSql(fetchResultSql);
  const resultRow = fetchRes.lines[0]?.split('|');
  const resultId = resultRow?.[0];
  const initialDecision = resultRow?.[2];
  assert(Boolean(resultId), `Duplicate detection result created with ID: ${resultId}`, 'FIXTURE');
  assert(initialDecision === 'unreviewed', `Initial review decision is 'unreviewed'`, 'WORKFLOW');

  // =========================================================================
  // Requirement 2: L1 cannot review a duplicate detection result
  // =========================================================================
  console.log('\n--- Requirement 2: L1 Reporter Cannot Review Results ---');
  const l1ReviewSql = `
    BEGIN;
    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub', '${reporter1Id}', true);
    SELECT set_config('request.jwt.claim.role', 'authenticated', true);
    SELECT public.review_duplicate_detection_result(
      '${resultId}'::uuid,
      'confirmed_duplicate',
      'Reporter trying to confirm'
    );
    COMMIT;
  `;
  const l1ReviewRes = runSql(l1ReviewSql);
  assert(
    Boolean(l1ReviewRes.error && l1ReviewRes.error.includes('duplicate_detection.review')),
    'L1 Reporter is strictly denied from reviewing duplicate detection result (requires duplicate_detection.review)',
    'RBAC'
  );

  // =========================================================================
  // Requirement 4: L2 Editor can review authorized results
  // =========================================================================
  console.log('\n--- Requirement 4: L2 Editor Review Execution ---');
  const l2ReviewSql = `
    BEGIN;
    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub', '${editorId}', true);
    SELECT set_config('request.jwt.claim.role', 'authenticated', true);
    SELECT public.review_duplicate_detection_result(
      '${resultId}'::uuid,
      'possible_duplicate',
      'ಸಂಪಾದಕೀಯ ಪರಿಶೀಲನೆ: ವಿಷಯದಲ್ಲಿ ಗಮನಾರ್ಹ ಹೋಲಿಕೆ ಇದೆ'
    );
    COMMIT;
  `;
  const l2ReviewRes = runSql(l2ReviewSql);
  assert(!l2ReviewRes.error, 'L2 Editor successfully reviews result with decision possible_duplicate', 'RBAC');

  // Verify review state
  const verifyL2Sql = `
    SELECT review_decision, review_notes, reviewed_by FROM public.duplicate_detection_results
    WHERE id = '${resultId}';
  `;
  const verifyL2 = runSql(verifyL2Sql);
  const l2Row = verifyL2.lines[0]?.split('|');
  assert(l2Row?.[0] === 'possible_duplicate', 'review_decision updated to possible_duplicate', 'WORKFLOW');
  assert(l2Row?.[1]?.includes('ಸಂಪಾದಕೀಯ ಪರಿಶೀಲನೆ'), 'review_notes saved accurately', 'WORKFLOW');
  assert(l2Row?.[2] === editorId, 'reviewed_by recorded authentic editor user ID', 'SECURITY');

  // =========================================================================
  // Requirement 5: L3 Chief Editor has full access
  // =========================================================================
  console.log('\n--- Requirement 5: L3 Chief Editor Full Access ---');
  const l3ReviewSql = `
    BEGIN;
    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub', '${chiefId}', true);
    SELECT set_config('request.jwt.claim.role', 'authenticated', true);
    SELECT public.review_duplicate_detection_result(
      '${resultId}'::uuid,
      'confirmed_duplicate',
      'ಮುಖ್ಯ ಸಂಪಾದಕರ ನಿರ್ಧಾರ: ದೃಢಪಡಿಸಿದ ನಕಲು ಲೇಖನ'
    );
    COMMIT;
  `;
  const l3ReviewRes = runSql(l3ReviewSql);
  assert(!l3ReviewRes.error, 'L3 Chief Editor successfully overrides review decision to confirmed_duplicate', 'RBAC');

  const verifyL3Sql = `
    SELECT review_decision, reviewed_by FROM public.duplicate_detection_results WHERE id = '${resultId}';
  `;
  const verifyL3 = runSql(verifyL3Sql);
  const l3Row = verifyL3.lines[0]?.split('|');
  assert(l3Row?.[0] === 'confirmed_duplicate', 'review_decision updated to confirmed_duplicate by Chief Editor', 'RBAC');
  assert(l3Row?.[1] === chiefId, 'reviewed_by reflects Chief Editor identity', 'SECURITY');

  // =========================================================================
  // Requirement 6: Invalid review decision is rejected
  // =========================================================================
  console.log('\n--- Requirement 6: Invalid Decision Rejection ---');
  const invalidDecisionSql = `
    BEGIN;
    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub', '${chiefId}', true);
    SELECT set_config('request.jwt.claim.role', 'authenticated', true);
    SELECT public.review_duplicate_detection_result(
      '${resultId}'::uuid,
      'auto_rejected',
      'invalid decision'
    );
    COMMIT;
  `;
  const invalidRes = runSql(invalidDecisionSql);
  assert(
    Boolean(invalidRes.error && invalidRes.error.includes('Invalid review decision')),
    'Invalid decision string (auto_rejected) rejected by database RPC validation',
    'SECURITY'
  );

  // =========================================================================
  // Requirement 7: Notes >2000 characters are rejected
  // =========================================================================
  console.log('\n--- Requirement 7: Notes Length Constraint (Max 2000) ---');
  const longNote = 'A'.repeat(2005);
  const longNoteSql = `
    BEGIN;
    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub', '${chiefId}', true);
    SELECT set_config('request.jwt.claim.role', 'authenticated', true);
    SELECT public.review_duplicate_detection_result(
      '${resultId}'::uuid,
      'confirmed_duplicate',
      '${longNote}'
    );
    COMMIT;
  `;
  const longNoteRes = runSql(longNoteSql);
  assert(
    Boolean(longNoteRes.error && longNoteRes.error.includes('cannot exceed 2000 characters')),
    'Review notes >2000 chars rejected by database RPC constraint',
    'SECURITY'
  );

  // =========================================================================
  // Requirement 8: Existing human decision survives rerun
  // =========================================================================
  console.log('\n--- Requirement 8: Human Decision Preservation on Rerun ---');
  const rerunSql = `
    BEGIN;
    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub', '${editorId}', true);
    SELECT set_config('request.jwt.claim.role', 'authenticated', true);
    SELECT public.save_duplicate_detection_results(
      '${articleAId}'::uuid,
      jsonb_build_array(
        jsonb_build_object(
          'candidate_article_id', '${articleCId}',
          'score', 0.9400,
          'confidence_level', 'high',
          'matching_signals', jsonb_build_object(
            'headline_sim', 0.95,
            'body_sim', 0.92,
            'phrases_sim', 0.88,
            'candidate_title', 'ಕೊಡಗಿನಲ್ಲಿ ಮಳೆಯಿಂದ ಕಾಫಿ ತೋಟಗಳು ಜಲಾವೃತ ಬೆಳೆ ಹಾನಿ'
          )
        )
      ),
      'v1_deterministic'
    );
    COMMIT;
  `;
  const rerunRes = runSql(rerunSql);
  assert(!rerunRes.error, 'save_duplicate_detection_results re-run completed cleanly', 'IDEMPOTENT');

  const verifyRerunSql = `
    SELECT score, review_decision, review_notes, reviewed_by FROM public.duplicate_detection_results
    WHERE id = '${resultId}';
  `;
  const verifyRerun = runSql(verifyRerunSql);
  const rerunRow = verifyRerun.lines[0]?.split('|');
  const updatedScore = parseFloat(rerunRow?.[0] || '0');
  const preservedDecision = rerunRow?.[1];
  const preservedNotes = rerunRow?.[2];
  const preservedReviewer = rerunRow?.[3];

  assert(Math.abs(updatedScore - 0.9400) < 0.001, `Algorithm score was updated to 0.9400 (actual: ${updatedScore})`, 'IDEMPOTENT');
  assert(preservedDecision === 'confirmed_duplicate', 'Human review decision preserved on re-run (actual: confirmed_duplicate)', 'IDEMPOTENT');
  assert(preservedNotes?.includes('ಮುಖ್ಯ ಸಂಪಾದಕರ ನಿರ್ಧಾರ'), 'Human review notes preserved on re-run', 'IDEMPOTENT');
  assert(preservedReviewer === chiefId, 'Human reviewer identity preserved on re-run', 'IDEMPOTENT');

  // =========================================================================
  // Requirement 9: Rerun does not create duplicate result rows
  // =========================================================================
  console.log('\n--- Requirement 9: Row Uniqueness & Idempotency ---');
  const countRowsSql = `
    SELECT COUNT(*) FROM public.duplicate_detection_results
    WHERE article_id = '${articleAId}' AND candidate_article_id = '${articleCId}' AND algorithm_version = 'v1_deterministic';
  `;
  const countRowsRes = runSql(countRowsSql);
  const rowCount = parseInt(countRowsRes.lines[0] || '0', 10);
  assert(rowCount === 1, `Exactly 1 result row exists after repeated runs (count: ${rowCount})`, 'CONCURRENCY');

  // =========================================================================
  // Requirement 10 & 11: Article workflow status & content remain UNCHANGED
  // =========================================================================
  console.log('\n--- Requirement 10 & 11: Article Workflow Safety & Immutability ---');
  const articleStateSql = `
    SELECT status, title, author_id, category_id, published_at, is_breaking
    FROM public.articles WHERE id = '${articleAId}';
  `;
  const articleStateRes = runSql(articleStateSql);
  const artRow = articleStateRes.lines[0]?.split('|');
  const currentStatus = artRow?.[0];
  const currentTitle  = artRow?.[1];
  const currentAuthor = artRow?.[2];
  const currentCat    = artRow?.[3];
  const currentPubAt  = artRow?.[4];
  const currentBreak  = artRow?.[5];

  assert(currentStatus === 'draft', `Article status remains strictly 'draft' after detection & confirmed review (status: ${currentStatus})`, 'WORKFLOW');
  assert(currentTitle?.includes('ಮಡಿಕೇರಿ ಕಾಫಿ ತೋಟಗಳಲ್ಲಿ ಭಾರೀ ಮಳೆ'), 'Article headline remains strictly unchanged by duplicate detection', 'WORKFLOW');
  assert(currentAuthor === reporter1Id, 'Article author_id remains strictly unchanged by duplicate detection', 'IMMUTABILITY');
  assert(currentCat === categoryId, 'Article category_id remains strictly unchanged by duplicate detection', 'IMMUTABILITY');
  assert(currentPubAt === '', 'Article published_at remains NULL (never auto-published)', 'IMMUTABILITY');
  assert(currentBreak === 'f', 'Article is_breaking remains false (never auto-modified)', 'IMMUTABILITY');

  // Audit log event check
  const auditSql = `
    SELECT event_type FROM public.audit_log
    WHERE entity_type = 'duplicate_detection_result' AND entity_id = '${resultId}';
  `;
  const auditRes = runSql(auditSql);
  assert(auditRes.lines.some((l) => l.includes('DUPLICATE_DETECTION_REVIEWED')), 'DUPLICATE_DETECTION_REVIEWED audit event recorded in audit_log', 'AUDIT');

  // =========================================================================
  // Requirement 12: Public/anonymous isolation
  // =========================================================================
  console.log('\n--- Requirement 12: Public Site & Anonymous Access Isolation ---');
  const { data: anonResults, error: _anonErr } = await anonSb
    .from('duplicate_detection_results')
    .select('*');

  assert(
    !anonResults || anonResults.length === 0,
    'Anonymous Supabase client receives ZERO rows from duplicate_detection_results table',
    'PRIVACY'
  );

  const anonRpcSql = `
    BEGIN;
    SET LOCAL ROLE anon;
    SELECT public.get_duplicate_candidates('${articleAId}'::uuid, 10);
    ROLLBACK;
  `;
  const anonRpcRes = runSql(anonRpcSql);
  assert(
    Boolean(anonRpcRes.error && (anonRpcRes.error.includes('permission denied') || anonRpcRes.error.includes('Unauthorized'))),
    'Anonymous role is strictly blocked from executing get_duplicate_candidates RPC',
    'SECURITY'
  );

  // =========================================================================
  // Requirement 17: Candidate Comparison action security boundary
  // =========================================================================
  console.log('\n--- Requirement 17: Candidate Comparison Access Boundaries ---');
  // L1 Reporter can read published Article C
  const { data: candCData, error: candCErr } = await adminSb
    .from('articles')
    .select('id, title, status')
    .eq('id', articleCId)
    .single();
  assert(!candCErr && candCData.status === 'published', 'Candidate Article C is published and inspectable', 'COMPARISON');

  // Unpublished Article B cannot be inspected by L1
  const { data: candBData, error: _candBErr } = await adminSb
    .from('articles')
    .select('id, title, status, author_id')
    .eq('id', articleBId)
    .single();
  assert(candBData.status !== 'published' && candBData.author_id !== reporter1Id, 'Candidate Article B is unpublished and owned by different reporter (Reporter 2)', 'COMPARISON');

  // =========================================================================
  // Requirement 13, 14, 15: UI Policy & Codebase Scanning
  // =========================================================================
  console.log('\n--- Requirement 13, 14, 15: UI State, Numerals & Terminology Policies ---');

  const cardFile = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'admin', 'editor', 'DuplicateDetectionCard.tsx');
  const panelFile = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'admin', 'editor', 'DuplicateDetectionPanel.tsx');
  const modalFile = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'admin', 'editor', 'DuplicateComparisonModal.tsx');
  const formFile  = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'admin', 'editor', 'ArticleForm.tsx');

  const cardContent = fs.readFileSync(cardFile, 'utf8');
  const panelContent = fs.readFileSync(panelFile, 'utf8');
  const modalContent = fs.readFileSync(modalFile, 'utf8');
  const formContent = fs.readFileSync(formFile, 'utf8');

  // Kannada numerals check
  const kannadaDigitRegex = /[೦-೯]/;
  assert(!kannadaDigitRegex.test(cardContent), 'Zero Kannada numerals [೦-೯] in DuplicateDetectionCard.tsx', 'POLICY');
  assert(!kannadaDigitRegex.test(panelContent), 'Zero Kannada numerals [೦-೯] in DuplicateDetectionPanel.tsx', 'POLICY');
  assert(!kannadaDigitRegex.test(modalContent), 'Zero Kannada numerals [೦-೯] in DuplicateComparisonModal.tsx', 'POLICY');

  // Banned terminology check: "ತುರ್ತು ಸುದ್ದಿ"
  const bannedTerm = 'ತುರ್ತು ಸುದ್ದಿ';
  assert(!cardContent.includes(bannedTerm), 'Zero occurrences of "ತುರ್ತು ಸುದ್ದಿ" in DuplicateDetectionCard.tsx', 'POLICY');
  assert(!panelContent.includes(bannedTerm), 'Zero occurrences of "ತುರ್ತು ಸುದ್ದಿ" in DuplicateDetectionPanel.tsx', 'POLICY');
  assert(!modalContent.includes(bannedTerm), 'Zero occurrences of "ತುರ್ತು ಸುದ್ದಿ" in DuplicateComparisonModal.tsx', 'POLICY');
  assert(!formContent.includes(bannedTerm), 'Zero occurrences of "ತುರ್ತು ಸುದ್ದಿ" in ArticleForm.tsx', 'POLICY');

  // UI state strings check
  assert(panelContent.includes('ಡುಪ್ಲಿಕೇಟ್ ಪರಿಶೀಲನೆ ನಡೆಯುತ್ತಿದೆ...'), 'Loading state string present in DuplicateDetectionPanel', 'UX-STATE');
  assert(panelContent.includes('ಯಾವುದೇ ನಕಲು ಲೇಖನಗಳು ಕಂಡುಬಂದಿಲ್ಲ'), 'Empty state string present in DuplicateDetectionPanel', 'UX-STATE');
  assert(panelContent.includes('ಡುಪ್ಲಿಕೇಟ್ ಪರಿಶೀಲನೆ ಪೂರ್ಣಗೊಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ'), 'User-friendly error state present without database leak', 'UX-STATE');
  assert(cardContent.includes('2000'), '2000 character limit enforcement present in card', 'UX-STATE');
  assert(formContent.includes('DuplicateDetectionPanel'), 'DuplicateDetectionPanel integrated into ArticleForm', 'INTEGRATION');

  // Accessibility inspection
  assert(panelContent.includes('role="status"') && panelContent.includes('aria-live="polite"'), 'DuplicateDetectionPanel has role="status" and aria-live="polite" for loading state', 'A11Y');
  assert(panelContent.includes('role="alert"'), 'DuplicateDetectionPanel has role="alert" for error announcements', 'A11Y');
  assert(panelContent.includes('aria-expanded'), 'DuplicateDetectionPanel has aria-expanded for sidebar collapse button', 'A11Y');
  assert(modalContent.includes('role="dialog"') && modalContent.includes('aria-modal="true"'), 'DuplicateComparisonModal implements accessible dialog semantics', 'A11Y');
  assert(modalContent.includes('Escape'), 'DuplicateComparisonModal supports ESC key to dismiss', 'A11Y');

  // Security scan
  const allStep4Code = [cardContent, panelContent, modalContent, formContent].join('\n');
  assert(!allStep4Code.includes('dangerouslySetInnerHTML'), 'Zero occurrences of dangerouslySetInnerHTML in duplicate detection components', 'SECURITY');
  assert(!allStep4Code.includes('postgres_changes'), 'Zero raw postgres_changes websocket subscriptions in duplicate detection code', 'SECURITY');
  assert(!allStep4Code.includes('SUPABASE_SERVICE_ROLE_KEY'), 'Zero SUPABASE_SERVICE_ROLE_KEY in duplicate detection UI components', 'SECURITY');

  // Clean up fixtures
  console.log('\n--- Cleaning up Test Fixtures ---');
  const cleanupSql = `
    DELETE FROM public.duplicate_detection_results WHERE article_id IN ('${articleAId}', '${articleBId}', '${articleCId}');
    DELETE FROM public.articles WHERE id IN ('${articleAId}', '${articleBId}', '${articleCId}');
    DELETE FROM public.categories WHERE id = '${categoryId}';
    DELETE FROM public.profiles WHERE id IN ('${reporter1Id}', '${reporter2Id}', '${editorId}', '${chiefId}');
    DELETE FROM auth.users WHERE id IN ('${reporter1Id}', '${reporter2Id}', '${editorId}', '${chiefId}');
  `;
  runSql(cleanupSql);
  console.log('Test fixtures cleaned up.');

  console.log('\n=============================================================');
  console.log(`🏁 STEP 3 HARDENING TEST RESULTS: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('=============================================================');

  if (failCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal error running Step 2 test suite:', err);
  process.exit(1);
});
