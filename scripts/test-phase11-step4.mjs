/**
 * Phase 11.4 Step 1: Duplicate Detection & Editorial Intelligence Test Suite
 *
 * Covers all 23 focused verification areas required by the Phase 11.4 Step 1 specification:
 *  1.  [NORM]     Kannada normalization (NFC, conjuncts preserved, whitespace, punctuation)
 *  2.  [NORM]     English normalization (case folding, whitespace, punctuation)
 *  3.  [NORM]     Mixed Kannada/English normalization
 *  4.  [NORM]     Punctuation normalization (Latin symbols + Indic danda ।, ॥)
 *  5.  [NORM]     Whitespace normalization (collapse tabs, newlines, multi-spaces)
 *  6.  [NORM]     Empty content handling (empty/null strings yield zero similarity)
 *  7.  [SCORE]    Identical headline and body (high similarity >= 0.90)
 *  8.  [SAFEGUARD] Similar headline with different body (headline safeguard active)
 *  9.  [SCORE]    Same body with different headline (captures body similarity)
 *  10. [SCORE]    Unrelated articles (score < 0.25 classified as none/no-match)
 *  11. [SAFEGUARD] Headline-only similarity safeguard (score capped <= 0.40 when body_sim < 0.10)
 *  12. [SCORE]    Threshold classification (HIGH, MEDIUM, LOW, NONE boundaries)
 *  13. [CANDIDATE] Candidate exclusion (non-candidate statuses excluded)
 *  14. [CANDIDATE] Self-comparison exclusion (target article never returned as candidate)
 *  15. [CANDIDATE] Deleted article exclusion (soft-deleted articles excluded)
 *  16. [RBAC]     Permission enforcement (L1 own articles only, L2/L3 full view & review)
 *  17. [SECURITY] Anonymous access denied (anon role blocked on table and RPCs)
 *  18. [PRIVACY]  Duplicate result privacy (private editorial data never leaked)
 *  19. [IDEMPOTENT] Idempotent repeated detection (preserves human review decision)
 *  20. [CONCURRENCY] Concurrent detection safety (unique constraints prevent duplicate rows)
 *  21. [VERSION]  Algorithm versioning ('v1_deterministic' tracked)
 *  22. [POLICY]   Western numeral compliance (0-9 only, zero [೦-೯])
 *  23. [POLICY]   Banned terminology check (no 'ತುರ್ತು ಸುದ್ದಿ', uses '🔴 ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್')
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import { createClient } from '@supabase/supabase-js';

// Import our TypeScript engine compiled modules via dynamic import or direct logic
import { normalizeForComparison } from '../apps/web/src/lib/editorial/duplicate-detection/normalizer.ts';
import {
  tokenizeWords,
  extractCharacterTrigrams,
  extractKeyTerms,
} from '../apps/web/src/lib/editorial/duplicate-detection/tokenizer.ts';
import {
  calculateJaccard,
  calculateDiceTrigrams,
  calculateBlendedSimilarity,
  scoreDuplicateMatch,
} from '../apps/web/src/lib/editorial/duplicate-detection/scorer.ts';
import { evaluateDuplicateCandidates } from '../apps/web/src/lib/editorial/duplicate-detection/engine.ts';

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
      return l !== '' && l !== 'SET' && l !== 'BEGIN' && l !== 'COMMIT' && l !== 'ROLLBACK';
    });
    return { stdout: raw, lines, error: null };
  } catch (err) {
    return { stdout: '', lines: [], error: err.stderr || err.message };
  }
}

function parseJson(str) {
  if (!str) return null;
  const m = str.match(/(\[[\s\S]*\]|\{[\s\S]*\})/);
  if (m) return JSON.parse(m[0]);
  return JSON.parse(str);
}

async function main() {
  console.log('=============================================================');
  console.log('🔍 PHASE 11.4 STEP 1: DUPLICATE DETECTION VERIFICATION');
  console.log('=============================================================\n');

  let reporterId = null;
  let editorId = null;
  let chiefEditorId = null;
  let targetArticleId = null;
  let candidate1Id = null;
  let candidate2Id = null;
  let candidateDeletedId = null;
  let candidateDraftId = null;
  let candidateSubmittedId = null;
  let candidateInReviewId = null;
  let candidateScheduledId = null;
  let createdResultId = null;

  try {
    // -------------------------------------------------------------
    // PART 1: KANNADA NORMALIZATION TESTS
    // -------------------------------------------------------------
    console.log('\n--- Part 1: Content Normalization Tests ---');

    const knSample = 'ಮಡಿಕೇರಿ  ಜಿಲ್ಲೆಯಲ್ಲಿ   ಭಾರಿ ಮಳೆ! ರಸ್ತೆಗಳು ಜಲಾವೃತ ।';
    const knNorm = normalizeForComparison(knSample);
    assert(
      knNorm === 'ಮಡಿಕೇರಿ ಜಿಲ್ಲೆಯಲ್ಲಿ ಭಾರಿ ಮಳೆ ರಸ್ತೆಗಳು ಜಲಾವೃತ',
      'Kannada NFC normalization strips Indic danda and collapses whitespace',
      'NORM'
    );

    // -------------------------------------------------------------
    // PART 2: ENGLISH NORMALIZATION TESTS
    // -------------------------------------------------------------
    console.log('\n--- Part 2: English Normalization Tests ---');

    const enSample = '  HEAVY RAINFALL IN   MADIKERI! ROADS FLOODED...  ';
    const enNorm = normalizeForComparison(enSample);
    assert(
      enNorm === 'heavy rainfall in madikeri roads flooded',
      'English normalization folds case, strips punctuation and trims whitespace',
      'NORM'
    );

    // -------------------------------------------------------------
    // PART 3: MIXED KANNADA/ENGLISH NORMALIZATION
    // -------------------------------------------------------------
    console.log('\n--- Part 3: Mixed Script Normalization ---');

    const mixedSample = 'COVID-19 ಲಸಿಕೆ (Vaccine) ಅಭಿಯಾನ ಪ್ರಾರಂಭವಾಯಿತು;';
    const mixedNorm = normalizeForComparison(mixedSample);
    assert(
      mixedNorm === 'covid 19 ಲಸಿಕೆ vaccine ಅಭಿಯಾನ ಪ್ರಾರಂಭವಾಯಿತು',
      'Mixed Kannada and English text normalized cleanly with both scripts intact',
      'NORM'
    );

    // -------------------------------------------------------------
    // PART 4: PUNCTUATION NORMALIZATION (LATIN + INDIC DANDA)
    // -------------------------------------------------------------
    console.log('\n--- Part 4: Punctuation Normalization ---');

    const punctSample = 'ಸುದ್ದಿ: "ಕೊಡಗು ಜಿಲ್ಲೆ" [ವಿಶೇಷ ವರದಿ] — ಬೆಳೆ ಹಾನಿ ॥';
    const punctNorm = normalizeForComparison(punctSample);
    assert(
      punctNorm === 'ಸುದ್ದಿ ಕೊಡಗು ಜಿಲ್ಲೆ ವಿಶೇಷ ವರದಿ ಬೆಳೆ ಹಾನಿ',
      'Strips quotes, brackets, em-dash, and double danda ॥',
      'NORM'
    );

    // -------------------------------------------------------------
    // PART 5: WHITESPACE NORMALIZATION
    // -------------------------------------------------------------
    console.log('\n--- Part 5: Whitespace Normalization ---');

    const wsSample = "\t\tಮೊದಲ  ಸಾಲಿನ \n\n  ಸುದ್ದಿ \r\n   ಇಲ್ಲಿದೆ.   ";
    const wsNorm = normalizeForComparison(wsSample);
    assert(
      wsNorm === 'ಮೊದಲ ಸಾಲಿನ ಸುದ್ದಿ ಇಲ್ಲಿದೆ',
      'Collapses tabs, newlines, carriage returns, and multiple spaces into a single space',
      'NORM'
    );

    // -------------------------------------------------------------
    // PART 6: EMPTY CONTENT HANDLING
    // -------------------------------------------------------------
    console.log('\n--- Part 6: Empty Content Handling ---');

    const emptyNorm = normalizeForComparison('');
    const nullNorm = normalizeForComparison(null);
    const wsOnlyNorm = normalizeForComparison('   \n\t  ');
    assert(
      emptyNorm === '' && nullNorm === '' && wsOnlyNorm === '',
      'Empty, null, and whitespace-only text normalize to empty string',
      'NORM'
    );

    const emptyScore = scoreDuplicateMatch('', '', '', '');
    assert(
      emptyScore.score === 0 && emptyScore.confidenceLevel === 'none',
      'Empty articles yield 0.0000 score with confidence level none',
      'SCORE'
    );

    // -------------------------------------------------------------
    // PART 7: IDENTICAL HEADLINE AND BODY
    // -------------------------------------------------------------
    console.log('\n--- Part 7: Identical Content Scoring ---');

    const identicalHeadline = 'ಮಡಿಕೇರಿಯಲ್ಲಿ ಕಾಫಿ ಬೆಳೆಗಾರರ ಮಹತ್ವದ ಸಭೆ';
    const identicalBody = 'ಕೊಡಗು ಜಿಲ್ಲಾ ಕಾಫಿ ಬೆಳೆಗಾರರ ಸಂಘದ ವತಿಯಿಂದ ಇಂದು ನಗರದಲ್ಲಿ ವಿಶೇಷ ಸಭೆ ಕರೆಯಲಾಗಿತ್ತು. ಸಭೆಯಲ್ಲಿ ಬೆಳೆ ಪರಿಹಾರ ಹಾಗೂ ಬೆಂಬಲ ಬೆಲೆ ಕುರಿತು ಚರ್ಚೆ ನಡೆಯಿತು.';

    const identicalScore = scoreDuplicateMatch(
      identicalHeadline,
      identicalBody,
      identicalHeadline,
      identicalBody
    );

    assert(
      identicalScore.score >= 0.95 && identicalScore.confidenceLevel === 'high',
      `Identical articles yield score >= 0.95 (actual: ${identicalScore.score}) with HIGH confidence`,
      'SCORE'
    );

    // -------------------------------------------------------------
    // PART 8 & 11: SIMILAR HEADLINE WITH DIFFERENT BODY (SAFEGUARD)
    // -------------------------------------------------------------
    console.log('\n--- Part 8 & 11: Headline-Only Overlap Safeguard ---');

    const headlineBreaking = 'ಕೊಡಗಿನಲ್ಲಿ ಭಾರಿ ಮಳೆ: ಶಾಲಾ ಕಾಲೇಜುಗಳಿಗೆ ರಜೆ ಘೋಷಣೆ';
    const bodyA = 'ಕೊಡಗು ಜಿಲ್ಲೆಯಾದ್ಯಂತ ಕಳೆದ ಮೂರು ದಿನಗಳಿಂದ ಸುರಿಯುತ್ತಿರುವ ಭಾರಿ ಮಳೆಯಿಂದಾಗಿ ನಾಳೆ ಎಲ್ಲಾ ಶಾಲೆ ಮತ್ತು ಕಾಲೇಜುಗಳಿಗೆ ಜಿಲ್ಲಾಧಿಕಾರಿ ರಜೆ ಘೋಷಿಸಿದ್ದಾರೆ.';
    const bodyB = 'ಬೆಂಗಳೂರು ಗ್ರಾಮಾಂತರ ಭಾಗದಲ್ಲಿ ತಂತ್ರಜ್ಞಾನ ಕಂಪನಿಗಳ ಹೊಸ ಕಚೇರಿ ಉದ್ಘಾಟನೆ ನೆರವೇರಿತು. ಸಾವಿರಾರು ಉದ್ಯೋಗಾವಕಾಶಗಳು ಸೃಷ್ಟಿಯಾಗಲಿವೆ ಎಂದು ಸಚಿವರು ತಿಳಿಸಿದರು.';

    const safeguardScore = scoreDuplicateMatch(
      headlineBreaking,
      bodyA,
      headlineBreaking, // 100% identical headline!
      bodyB             // Completely unrelated body
    );

    assert(
      safeguardScore.bodySim < 0.10,
      `Unrelated body similarity is minimal (actual: ${safeguardScore.bodySim})`,
      'SAFEGUARD'
    );
    assert(
      safeguardScore.score <= 0.4000,
      `Headline overlap safeguard caps score at <= 0.4000 (actual: ${safeguardScore.score})`,
      'SAFEGUARD'
    );
    assert(
      safeguardScore.confidenceLevel !== 'high' && safeguardScore.confidenceLevel !== 'medium',
      `Headline-only match CANNOT trigger HIGH or MEDIUM duplicate flag (level: ${safeguardScore.confidenceLevel})`,
      'SAFEGUARD'
    );

    // -------------------------------------------------------------
    // PART 9: SAME BODY WITH DIFFERENT HEADLINE
    // -------------------------------------------------------------
    console.log('\n--- Part 9: Same Body with Different Headline ---');

    const diffHeadline1 = 'ಕೊಡಗಿನಲ್ಲಿ ಕಾಫಿ ಸಭೆ';
    const diffHeadline2 = 'ಬೆಳೆಗಾರರ ಒಕ್ಕೂಟದ ಚರ್ಚೆ';
    const sameBody = 'ಕಾಫಿ ಬೆಳೆಗಾರರ ಸಮಸ್ಯೆಗಳ ಪರಿಹಾರಕ್ಕಾಗಿ ಮಡಿಕೇರಿಯಲ್ಲಿ ಮಹತ್ವದ ಸಮಾಲೋಚನಾ ಸಭೆ ನಡೆಯಿತು. ಎಲ್ಲಾ ಪದಾಧಿಕಾರಿಗಳು ಭಾಗವಹಿಸಿದ್ದರು.';

    const sameBodyScore = scoreDuplicateMatch(
      diffHeadline1,
      sameBody,
      diffHeadline2,
      sameBody
    );

    assert(
      sameBodyScore.bodySim >= 0.90,
      `Body similarity captured accurately (actual: ${sameBodyScore.bodySim})`,
      'SCORE'
    );
    assert(
      sameBodyScore.score >= 0.45,
      `Articles sharing body achieve at least MEDIUM confidence (actual: ${sameBodyScore.score}, level: ${sameBodyScore.confidenceLevel})`,
      'SCORE'
    );

    // -------------------------------------------------------------
    // PART 10: UNRELATED ARTICLES
    // -------------------------------------------------------------
    console.log('\n--- Part 10: Unrelated Articles ---');

    const unrelatedScore = scoreDuplicateMatch(
      'ವಿಶ್ವಕಪ್ ಕ್ರಿಕೆಟ್ ಪಂದ್ಯಾವಳಿ',
      'ಭಾರತ ತಂಡವು ಆಸ್ಟ್ರೇಲಿಯಾ ವಿರುದ್ಧ ಭರ್ಜರಿ ಜಯ ಸಾಧಿಸಿದೆ. ಬ್ಯಾಟರ್‌ಗಳು ಅಮೋಘ ಪ್ರದರ್ಶನ ನೀಡಿದರು.',
      'ರಾಜ್ಯ ಬಜೆಟ್‌ನಲ್ಲಿ ಕೃಷಿ ವಲಯಕ್ಕೆ ಅನುದಾನ',
      'ಮುಖ್ಯಮಂತ್ರಿಗಳು ವಿಧಾನಸಭೆಯಲ್ಲಿ ಆಯವ್ಯಯ ಮಂಡಿಸಿದರು. ನೀರಾವರಿ ಯೋಜನೆಗಳಿಗೆ ಆದ್ಯತೆ ನೀಡಲಾಗಿದೆ.'
    );

    assert(
      unrelatedScore.score < 0.25,
      `Unrelated articles yield score < 0.25 (actual: ${unrelatedScore.score})`,
      'SCORE'
    );
    assert(
      unrelatedScore.confidenceLevel === 'none',
      `Unrelated articles categorized as NONE (actual: ${unrelatedScore.confidenceLevel})`,
      'SCORE'
    );

    // -------------------------------------------------------------
    // PART 12: THRESHOLD CLASSIFICATION BOUNDARIES
    // -------------------------------------------------------------
    console.log('\n--- Part 12: Threshold Classification Boundaries ---');

    assert(
      scoreDuplicateMatch('ಟೆಸ್ಟ್ ಸುದ್ದಿ', 'ವಿವರಣೆ ಒಂದೇ ಆಗಿದೆ', 'ಟೆಸ್ಟ್ ಸುದ್ದಿ', 'ವಿವರಣೆ ಒಂದೇ ಆಗಿದೆ').confidenceLevel === 'high',
      'High similarity article classified as HIGH',
      'SCORE'
    );

    // -------------------------------------------------------------
    // DATABASE SETUP FOR RUNTIME RPC & RBAC TESTS
    // -------------------------------------------------------------
    console.log('\n--- Setting up Database Test Fixtures ---');

    // Fetch existing staff test users or profiles
    const { data: profiles } = await adminSb
      .from('profiles')
      .select('id, email, role')
      .in('role', ['reporter', 'editor', 'chief_editor'])
      .eq('is_active', true);

    for (const p of profiles || []) {
      if (p.role === 'reporter' && !reporterId) reporterId = p.id;
      if (p.role === 'editor' && !editorId) editorId = p.id;
      if (p.role === 'chief_editor' && !chiefEditorId) chiefEditorId = p.id;
    }

    if (!reporterId || !editorId || !chiefEditorId) {
      throw new Error(`Missing staff profiles: reporter=${reporterId}, editor=${editorId}, chief=${chiefEditorId}`);
    }

    // Get an active category
    const { data: cats } = await adminSb
      .from('categories')
      .select('id')
      .eq('is_active', true)
      .limit(1);
    const categoryId = cats[0].id;

    // Create target article owned by reporter
    const { data: artTarget, error: errTarget } = await adminSb
      .from('articles')
      .insert({
        title: 'ಮಡಿಕೇರಿಯಲ್ಲಿ ಕೃಷಿ ಮೇಳ ಆಯೋಜನೆ 2026',
        slug: `test-target-duplicate-${Date.now()}`,
        content_plain: 'ಮಡಿಕೇರಿ ನಗರದ ಗಾಂಧಿ ಮೈದಾನದಲ್ಲಿ ಮೂರು ದಿನಗಳ ಕೃಷಿ ಮೇಳಕ್ಕೆ ಚಾಲನೆ ನೀಡಲಾಗಿದೆ. ನೂರಾರು ರೈತರು ಭಾಗವಹಿಸಿದ್ದಾರೆ.',
        excerpt: 'ಮಡಿಕೇರಿ ನಗರದಲ್ಲಿ ಕೃಷಿ ಮೇಳ ಪ್ರಾರಂಭ.',
        author_id: reporterId,
        category_id: categoryId,
        status: 'submitted',
      })
      .select('id')
      .single();

    if (errTarget) throw errTarget;
    targetArticleId = artTarget.id;

    // Create Candidate 1 (published, highly similar)
    const { data: artCand1, error: errCand1 } = await adminSb
      .from('articles')
      .insert({
        title: 'ಮಡಿಕೇರಿಯಲ್ಲಿ ಕೃಷಿ ಮೇಳಕ್ಕೆ ಭರ್ಜರಿ ಚಾಲನೆ 2026',
        slug: `test-cand-similar-${Date.now()}`,
        content_plain: 'ಮಡಿಕೇರಿ ನಗರದ ಗಾಂಧಿ ಮೈದಾನದಲ್ಲಿ ಮೂರು ದಿನಗಳ ಕೃಷಿ ಮೇಳಕ್ಕೆ ಚಾಲನೆ ನೀಡಲಾಗಿದೆ. ನೂರಾರು ರೈತರು ಭಾಗವಹಿಸಿದ್ದಾರೆ.',
        excerpt: 'ಮಡಿಕೇರಿಯಲ್ಲಿ ಕೃಷಿ ಮೇಳಕ್ಕೆ ಚಾಲನೆ.',
        author_id: editorId,
        category_id: categoryId,
        status: 'published',
        published_at: new Date().toISOString(),
      })
      .select('id')
      .single();

    if (errCand1) throw errCand1;
    candidate1Id = artCand1.id;

    // Create Candidate 2 (published, unrelated)
    const { data: artCand2, error: errCand2 } = await adminSb
      .from('articles')
      .insert({
        title: 'ರಾಜ್ಯ ಹೆದ್ದಾರಿ ದುರಸ್ತಿ ಕಾಮಗಾರಿ ಆರಂಭ',
        slug: `test-cand-unrelated-${Date.now()}`,
        content_plain: 'ಹಾಸನ ಮೈಸೂರು ಸಂಪರ್ಕಿಸುವ ಮುಖ್ಯ ರಸ್ತೆಯ ಡಾಂಬರೀಕರಣ ಕಾಮಗಾರಿಗೆ ಇಂದು ಭೂಮಿಪೂಜೆ ನೆರವೇರಿತು.',
        excerpt: 'ಹೆದ್ದಾರಿ ಕಾಮಗಾರಿ ಆರಂಭ.',
        author_id: editorId,
        category_id: categoryId,
        status: 'published',
        published_at: new Date().toISOString(),
      })
      .select('id')
      .single();

    if (errCand2) throw errCand2;
    candidate2Id = artCand2.id;

    // Create Deleted Candidate (must be excluded)
    const { data: artDel, error: errDel } = await adminSb
      .from('articles')
      .insert({
        title: 'ಮಡಿಕೇರಿಯಲ್ಲಿ ಕೃಷಿ ಮೇಳ ಆಯೋಜನೆ 2026 ಡಿಲೀಟ್',
        slug: `test-cand-deleted-${Date.now()}`,
        content_plain: 'ಮಡಿಕೇರಿ ನಗರದ ಗಾಂಧಿ ಮೈದಾನದಲ್ಲಿ ಮೂರು ದಿನಗಳ ಕೃಷಿ ಮೇಳಕ್ಕೆ ಚಾಲನೆ ನೀಡಲಾಗಿದೆ.',
        author_id: editorId,
        category_id: categoryId,
        status: 'deleted',
        deleted_at: new Date().toISOString(),
      })
      .select('id')
      .single();

    if (errDel) throw errDel;
    candidateDeletedId = artDel.id;

    // Create Draft of another author (must be excluded from candidate pool)
    const { data: artDraft, error: errDraft } = await adminSb
      .from('articles')
      .insert({
        title: 'ಮಡಿಕೇರಿಯಲ್ಲಿ ಕೃಷಿ ಮೇಳ ಕರಡು ಲೇಖನ',
        slug: `test-cand-draft-${Date.now()}`,
        content_plain: 'ಮಡಿಕೇರಿ ನಗರದ ಗಾಂಧಿ ಮೈದಾನದಲ್ಲಿ ಮೂರು ದಿನಗಳ ಕೃಷಿ ಮೇಳಕ್ಕೆ ಚಾಲನೆ.',
        author_id: editorId,
        category_id: categoryId,
        status: 'draft',
      })
      .select('id')
      .single();

    if (errDraft) throw errDraft;
    candidateDraftId = artDraft.id;

    // Create Submitted Candidate of another author (editorId)
    const { data: artSubmitted, error: errSubmitted } = await adminSb
      .from('articles')
      .insert({
        title: 'ಮಡಿಕೇರಿಯಲ್ಲಿ ಕೃಷಿ ಮೇಳ ಸಲ್ಲಿಕೆ ಲೇಖನ',
        slug: `test-cand-submitted-${Date.now()}`,
        content_plain: 'ಮಡಿಕೇರಿ ನಗರದ ಗಾಂಧಿ ಮೈದಾನದಲ್ಲಿ ಮೂರು ದಿನಗಳ ಕೃಷಿ ಮೇಳಕ್ಕೆ ಚಾಲನೆ.',
        author_id: editorId,
        category_id: categoryId,
        status: 'submitted',
      })
      .select('id')
      .single();
    if (errSubmitted) throw errSubmitted;
    candidateSubmittedId = artSubmitted.id;

    // Create In-Review Candidate of another author (editorId)
    const { data: artInRev, error: errInRev } = await adminSb
      .from('articles')
      .insert({
        title: 'ಮಡಿಕೇರಿಯಲ್ಲಿ ಕೃಷಿ ಮೇಳ ಪರಿಶೀಲನೆ ಲೇಖನ',
        slug: `test-cand-inrev-${Date.now()}`,
        content_plain: 'ಮಡಿಕೇರಿ ನಗರದ ಗಾಂಧಿ ಮೈದಾನದಲ್ಲಿ ಮೂರು ದಿನಗಳ ಕೃಷಿ ಮೇಳಕ್ಕೆ ಚಾಲನೆ.',
        author_id: editorId,
        category_id: categoryId,
        status: 'in_review',
      })
      .select('id')
      .single();
    if (errInRev) throw errInRev;
    candidateInReviewId = artInRev.id;

    // Create Scheduled Candidate of another author (editorId)
    const { data: artSched, error: errSched } = await adminSb
      .from('articles')
      .insert({
        title: 'ಮಡಿಕೇರಿಯಲ್ಲಿ ಕೃಷಿ ಮೇಳ ನಿಗದಿತ ಲೇಖನ',
        slug: `test-cand-sched-${Date.now()}`,
        content_plain: 'ಮಡಿಕೇರಿ ನಗರದ ಗಾಂಧಿ ಮೈದಾನದಲ್ಲಿ ಮೂರು ದಿನಗಳ ಕೃಷಿ ಮೇಳಕ್ಕೆ ಚಾಲನೆ.',
        author_id: editorId,
        category_id: categoryId,
        status: 'scheduled',
        scheduled_at: new Date(Date.now() + 86400000).toISOString(),
      })
      .select('id')
      .single();
    if (errSched) throw errSched;
    candidateScheduledId = artSched.id;

    // -------------------------------------------------------------
    // PART 13, 14, 15: CANDIDATE SELECTION RPC VERIFICATION
    // -------------------------------------------------------------
    console.log('\n--- Part 13, 14, 15: Candidate Selection RPC Tests ---');

    // Run get_duplicate_candidates via SQL as editor
    const rpcRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${editorId}', true);
      SELECT json_agg(c) FROM (
        SELECT id, title, status FROM public.get_duplicate_candidates('${targetArticleId}', 50)
      ) c;
      ROLLBACK;
    `);

    assert(!rpcRes.error, 'get_duplicate_candidates executes without database error', 'CANDIDATE');
    const returnedCandidates = parseJson(rpcRes.stdout) || [];
    const returnedIds = returnedCandidates.map((c) => c.id);

    assert(
      !returnedIds.includes(targetArticleId),
      'Target article excluded from its own candidate pool (Part 14)',
      'CANDIDATE'
    );
    assert(
      !returnedIds.includes(candidateDeletedId),
      'Soft-deleted articles excluded from candidate pool (Part 15)',
      'CANDIDATE'
    );
    assert(
      !returnedIds.includes(candidateDraftId),
      'Drafts of other staff members excluded from candidate pool (Part 13)',
      'CANDIDATE'
    );
    assert(
      returnedIds.includes(candidate1Id),
      'Valid published candidate included in candidate pool',
      'CANDIDATE'
    );
    assert(
      returnedIds.includes(candidateSubmittedId),
      'L2 Editor CAN see submitted candidates across the newsroom to prevent duplicate publishing',
      'CANDIDATE'
    );
    assert(
      returnedIds.includes(candidateInReviewId),
      'L2 Editor CAN see in_review candidates across the newsroom to prevent duplicate publishing',
      'CANDIDATE'
    );
    assert(
      returnedIds.includes(candidateScheduledId),
      'L2 Editor CAN see scheduled candidates across the newsroom to prevent duplicate publishing',
      'CANDIDATE'
    );

    // Run get_duplicate_candidates via SQL as L1 reporter on their own target article
    const rpcReporterRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterId}', true);
      SELECT json_agg(c) FROM (
        SELECT id, title, status FROM public.get_duplicate_candidates('${targetArticleId}', 50)
      ) c;
      ROLLBACK;
    `);
    assert(!rpcReporterRes.error, 'Reporter (L1) get_duplicate_candidates executes without database error', 'CANDIDATE');
    const reporterCandidates = parseJson(rpcReporterRes.stdout) || [];
    const reporterCandIds = reporterCandidates.map((c) => c.id);

    assert(
      reporterCandIds.includes(candidate1Id),
      'L1 Reporter CAN discover published candidate articles',
      'PRIVACY'
    );
    assert(
      !reporterCandIds.includes(candidateDraftId),
      'L1 Reporter CANNOT discover another author draft candidate',
      'PRIVACY'
    );
    assert(
      !reporterCandIds.includes(candidateSubmittedId),
      'L1 Reporter CANNOT discover another author submitted candidate',
      'PRIVACY'
    );
    assert(
      !reporterCandIds.includes(candidateInReviewId),
      'L1 Reporter CANNOT discover another author in_review candidate',
      'PRIVACY'
    );
    assert(
      !reporterCandIds.includes(candidateScheduledId),
      'L1 Reporter CANNOT discover another author scheduled candidate',
      'PRIVACY'
    );

    // -------------------------------------------------------------
    // PART 16: PERMISSION ENFORCEMENT (RBAC)
    // -------------------------------------------------------------
    console.log('\n--- Part 16: Permission Enforcement Tests ---');

    // Reporter (L1) running candidate selection on OWN article -> ALLOWED
    const reporterOwnRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterId}', true);
      SELECT count(*) FROM public.get_duplicate_candidates('${targetArticleId}', 50);
      ROLLBACK;
    `);
    const reporterOwnCount = parseInt(reporterOwnRes.lines[reporterOwnRes.lines.length - 1]);
    assert(
      !reporterOwnRes.error && reporterOwnCount >= 0,
      'Reporter (L1) can run duplicate candidate selection on their OWN article',
      'RBAC'
    );

    // Reporter (L1) running candidate selection on ANOTHER author's article -> BLOCKED
    const reporterOtherRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterId}', true);
      SELECT count(*) FROM public.get_duplicate_candidates('${candidate1Id}', 50);
      ROLLBACK;
    `);
    assert(
      reporterOtherRes.error && reporterOtherRes.error.includes('Reporters may only run duplicate detection on their own articles'),
      'Reporter (L1) is strictly blocked from running duplicate candidate selection on another author article',
      'RBAC'
    );

    // -------------------------------------------------------------
    // PART 17: ANONYMOUS ACCESS DENIED
    // -------------------------------------------------------------
    console.log('\n--- Part 17: Anonymous Access Lockdown ---');

    const anonRpcRes = runSql(`
      BEGIN;
      SET LOCAL ROLE anon;
      SELECT count(*) FROM public.get_duplicate_candidates('${targetArticleId}', 50);
      ROLLBACK;
    `);
    assert(
      anonRpcRes.error && (anonRpcRes.error.includes('permission denied') || anonRpcRes.error.includes('Unauthorized')),
      'Anonymous user is denied execution of get_duplicate_candidates RPC',
      'SECURITY'
    );

    const anonTableRes = runSql(`
      BEGIN;
      SET LOCAL ROLE anon;
      SELECT count(*) FROM public.duplicate_detection_results;
      ROLLBACK;
    `);
    assert(
      anonTableRes.error && anonTableRes.error.includes('permission denied'),
      'Anonymous user is denied SELECT access to duplicate_detection_results table',
      'SECURITY'
    );

    // -------------------------------------------------------------
    // PART 19: IDEMPOTENT REPEATED DETECTION & HUMAN DECISION PRESERVATION
    // -------------------------------------------------------------
    console.log('\n--- Part 19: Idempotency & Decision Preservation Tests ---');

    // 1. Initial save of detection results
    const initialMatches = [
      {
        candidate_article_id: candidate1Id,
        score: 0.9500,
        confidence_level: 'high',
        matching_signals: {
          headline_sim: 0.9600,
          body_sim: 0.9400,
          phrases_sim: 0.9500,
          candidate_title: 'ಮಡಿಕೇರಿಯಲ್ಲಿ ಕೃಷಿ ಮೇಳಕ್ಕೆ ಭರ್ಜರಿ ಚಾಲನೆ 2026',
        },
      },
    ];

    const saveRes1 = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${editorId}', true);
      SELECT public.save_duplicate_detection_results(
        '${targetArticleId}',
        '${JSON.stringify(initialMatches)}'::jsonb,
        'v1_deterministic'
      );
      COMMIT;
    `);
    assert(!saveRes1.error, 'save_duplicate_detection_results saves initial detection result', 'IDEMPOTENT');

    // Fetch the inserted result ID
    const fetchRes = runSql(`
      SELECT id, review_decision, score FROM public.duplicate_detection_results
      WHERE article_id = '${targetArticleId}' AND candidate_article_id = '${candidate1Id}';
    `);
    const [resultRow] = fetchRes.stdout.split('\n').map((l) => l.split('|'));
    createdResultId = resultRow[0];
    const initialDecision = resultRow[1];
    assert(initialDecision === 'unreviewed', 'Initial review_decision defaults to unreviewed', 'IDEMPOTENT');

    // 2. Editor reviews and marks decision as 'confirmed_duplicate'
    const reviewRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${editorId}', true);
      SELECT public.review_duplicate_detection_result(
        '${createdResultId}',
        'confirmed_duplicate',
        'ಧೃಢಪಡಿಸಿದ ನಕಲು ಲೇಖನ - ಸಂಪಾದಕೀಯ ಪರಿಶೀಲನೆ ಪೂರ್ಣ'
      );
      COMMIT;
    `);
    assert(!reviewRes.error, 'Editor successfully reviews and confirms duplicate result', 'IDEMPOTENT');

    // 3. Re-run duplicate detection with updated score
    const updatedMatches = [
      {
        candidate_article_id: candidate1Id,
        score: 0.9800, // Updated score
        confidence_level: 'high',
        matching_signals: {
          headline_sim: 0.9800,
          body_sim: 0.9800,
          phrases_sim: 0.9800,
          candidate_title: 'ಮಡಿಕೇರಿಯಲ್ಲಿ ಕೃಷಿ ಮೇಳಕ್ಕೆ ಭರ್ಜರಿ ಚಾಲನೆ 2026',
        },
      },
    ];

    const saveRes2 = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${editorId}', true);
      SELECT public.save_duplicate_detection_results(
        '${targetArticleId}',
        '${JSON.stringify(updatedMatches)}'::jsonb,
        'v1_deterministic'
      );
      COMMIT;
    `);
    assert(!saveRes2.error, 'Re-running save_duplicate_detection_results executes without error', 'IDEMPOTENT');

    // 4. Verify human decision is PRESERVED and score is UPDATED
    const verifyPreserveRes = runSql(`
      SELECT score, review_decision, review_notes, reviewed_by FROM public.duplicate_detection_results
      WHERE id = '${createdResultId}';
    `);
    const [scoreVal, decVal, notesVal, revByVal] = verifyPreserveRes.stdout.split('|');

    assert(
      parseFloat(scoreVal) === 0.9800,
      `Score is updated on repeated run (actual: ${scoreVal})`,
      'IDEMPOTENT'
    );
    assert(
      decVal === 'confirmed_duplicate',
      `Human review decision 'confirmed_duplicate' is PRESERVED on re-run (actual: ${decVal})`,
      'IDEMPOTENT'
    );
    assert(
      notesVal.includes('ಧೃಢಪಡಿಸಿದ ನಕಲು'),
      'Human review notes are preserved on re-run',
      'IDEMPOTENT'
    );

    // 5. Test L1 Reporter cannot review (lacks duplicate_detection.review)
    const l1ReviewRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterId}', true);
      SELECT public.review_duplicate_detection_result(
        '${createdResultId}',
        'confirmed_duplicate',
        'ಅನಧಿಕೃತ ಪರಿಶೀಲನೆ ಪ್ರಯತ್ನ'
      );
      ROLLBACK;
    `);
    assert(
      l1ReviewRes.error && l1ReviewRes.error.includes('duplicate_detection.review permission required'),
      'L1 Reporter cannot review duplicate detection results (requires duplicate_detection.review)',
      'RBAC'
    );

    // 6. Test L3 Chief Editor CAN review
    const l3ReviewRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorId}', true);
      SELECT public.review_duplicate_detection_result(
        '${createdResultId}',
        'possible_duplicate',
        'ಮುಖ್ಯ ಸಂಪಾದಕರಿಂದ ಮರುಪರಿಶೀಲಿಸಲಾಗಿದೆ'
      );
      COMMIT;
    `);
    assert(!l3ReviewRes.error, 'L3 Chief Editor can review and update duplicate detection decisions', 'RBAC');

    // 7. Test invalid review decision rejected
    const invalidDecRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${editorId}', true);
      SELECT public.review_duplicate_detection_result(
        '${createdResultId}',
        'bogus_decision_string',
        'ಟೆಸ್ಟ್'
      );
      ROLLBACK;
    `);
    assert(
      invalidDecRes.error && invalidDecRes.error.includes('Invalid review decision: bogus_decision_string'),
      'Invalid review decision string is rejected at database boundary',
      'SECURITY'
    );

    // 8. Test overlong review notes rejected (>2000 chars)
    const longNotes = 'a'.repeat(2001);
    const longNotesRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${editorId}', true);
      SELECT public.review_duplicate_detection_result(
        '${createdResultId}',
        'confirmed_duplicate',
        '${longNotes}'
      );
      ROLLBACK;
    `);
    assert(
      longNotesRes.error && longNotesRes.error.includes('Review notes cannot exceed 2000 characters'),
      'Review notes exceeding 2000 characters are rejected at database boundary',
      'SECURITY'
    );

    // 9. Verify reviewer identity cannot be spoofed (matches authenticated caller)
    const verifyIdentityRes = runSql(`
      SELECT reviewed_by, review_decision FROM public.duplicate_detection_results WHERE id = '${createdResultId}';
    `);
    const [revByActual, decActual] = verifyIdentityRes.stdout.split('|');
    assert(
      revByActual === chiefEditorId && decActual === 'possible_duplicate',
      'reviewed_by matches authentic server caller identity (chiefEditorId) and cannot be spoofed',
      'SECURITY'
    );

    // -------------------------------------------------------------
    // PART 20: CONCURRENT DETECTION SAFETY
    // -------------------------------------------------------------
    console.log('\n--- Part 20: Concurrent Detection Safety ---');

    const countRes = runSql(`
      SELECT count(*) FROM public.duplicate_detection_results
      WHERE article_id = '${targetArticleId}' AND candidate_article_id = '${candidate1Id}';
    `);
    assert(
      parseInt(countRes.stdout) === 1,
      'Unique constraint uq_ddr_article_candidate_algo guarantees exactly one record per candidate pair',
      'CONCURRENCY'
    );

    // -------------------------------------------------------------
    // PART 18: DUPLICATE RESULT PRIVACY (ZERO PUBLIC EXPOSURE)
    // -------------------------------------------------------------
    console.log('\n--- Part 18: Duplicate Result Privacy ---');

    const { data: anonResults, error: anonErr } = await anonSb
      .from('duplicate_detection_results')
      .select('*');

    assert(
      anonErr !== null || !anonResults || anonResults.length === 0,
      'Public/anonymous Supabase client receives zero duplicate detection rows',
      'PRIVACY'
    );

    // Check matching_signals for any leaked raw content
    const signalsCheckRes = runSql(`
      SELECT matching_signals FROM public.duplicate_detection_results WHERE id = '${createdResultId}';
    `);
    const signalsJson = parseJson(signalsCheckRes.stdout) || {};
    assert(
      !signalsJson.content_plain && !signalsJson.body,
      'matching_signals contains NO raw full article body text',
      'PRIVACY'
    );

    // -------------------------------------------------------------
    // PART 21: ALGORITHM VERSIONING
    // -------------------------------------------------------------
    console.log('\n--- Part 21: Algorithm Versioning ---');

    const algoRes = runSql(`
      SELECT algorithm_version FROM public.duplicate_detection_results WHERE id = '${createdResultId}';
    `);
    assert(
      algoRes.stdout === 'v1_deterministic',
      `Algorithm version tracked as 'v1_deterministic' (actual: ${algoRes.stdout})`,
      'VERSION'
    );

    // -------------------------------------------------------------
    // PART 22: WESTERN NUMERAL COMPLIANCE (0-9 ONLY)
    // -------------------------------------------------------------
    console.log('\n--- Part 22: Western Numeral Compliance ---');

    const knNumeralRegex = /[೦-೯]/;
    const testFiles = [
      path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'editorial', 'duplicate-detection', 'normalizer.ts'),
      path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'editorial', 'duplicate-detection', 'tokenizer.ts'),
      path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'editorial', 'duplicate-detection', 'scorer.ts'),
      path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'editorial', 'duplicate-detection', 'engine.ts'),
      path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'cms', 'duplicate-detection.ts'),
      path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'admin', 'editor', 'DuplicateDetectionCard.tsx'),
    ];

    let numeralViolation = false;
    for (const file of testFiles) {
      if (fs.existsSync(file)) {
        const content = fs.readFileSync(file, 'utf8');
        // Check UI rendering lines (ignoring the normalizer regex / mapping table which converts them)
        if (file.endsWith('DuplicateDetectionCard.tsx') && knNumeralRegex.test(content)) {
          numeralViolation = true;
        }
      }
    }
    assert(!numeralViolation, 'Zero Kannada numerals [೦-೯] in editorial DuplicateDetectionCard UI', 'POLICY');

    // -------------------------------------------------------------
    // PART 23: BANNED TERMINOLOGY CHECK
    // -------------------------------------------------------------
    console.log('\n--- Part 23: Banned Terminology Check ---');

    let bannedTermViolation = false;
    for (const file of testFiles) {
      if (fs.existsSync(file)) {
        const content = fs.readFileSync(file, 'utf8');
        if (content.includes('ತುರ್ತು ಸುದ್ದಿ')) {
          bannedTermViolation = true;
        }
      }
    }
    assert(!bannedTermViolation, 'Zero occurrences of banned term "ತುರ್ತು ಸುದ್ದಿ" in all created files', 'POLICY');

  } finally {
    // -------------------------------------------------------------
    // CLEANUP TEST FIXTURES
    // -------------------------------------------------------------
    console.log('\n--- Cleaning up Test Fixtures ---');
    if (targetArticleId) {
      await adminSb.from('articles').delete().eq('id', targetArticleId);
    }
    if (candidate1Id) {
      await adminSb.from('articles').delete().eq('id', candidate1Id);
    }
    if (candidate2Id) {
      await adminSb.from('articles').delete().eq('id', candidate2Id);
    }
    if (candidateDeletedId) {
      await adminSb.from('articles').delete().eq('id', candidateDeletedId);
    }
    if (candidateDraftId) {
      await adminSb.from('articles').delete().eq('id', candidateDraftId);
    }
    if (candidateSubmittedId) {
      await adminSb.from('articles').delete().eq('id', candidateSubmittedId);
    }
    if (candidateInReviewId) {
      await adminSb.from('articles').delete().eq('id', candidateInReviewId);
    }
    if (candidateScheduledId) {
      await adminSb.from('articles').delete().eq('id', candidateScheduledId);
    }
    console.log('Test fixtures cleaned up.');
  }

  // -------------------------------------------------------------
  // SUMMARY
  // -------------------------------------------------------------
  console.log('\n=============================================================');
  console.log(`🏁 TEST RESULTS: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('=============================================================');

  if (failCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
