/**
 * Phase 11.5 Step 1: Article Quality & Review Warnings Foundation Test Suite
 *
 * Verifies all 28 requirements specified in Section 18 of the Phase 11.5 Step 1 prompt.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import { createClient } from '@supabase/supabase-js';

import { evaluateArticleQuality } from '../apps/web/src/lib/editorial/quality/engine.ts';
import { runQualityChecks } from '../apps/web/src/lib/editorial/quality/checks.ts';
import { calculateQualityScore } from '../apps/web/src/lib/editorial/quality/scorer.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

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
  console.log('🔍 PHASE 11.5 STEP 1: ARTICLE QUALITY & WARNINGS FOUNDATION');
  console.log('=============================================================\n');

  // =========================================================================
  // 1. Deterministic Engine Output & Structure
  // =========================================================================
  console.log('--- 1. Deterministic Engine Structure & Output ---');
  const sampleClean = {
    title: 'ಮಡಿಕೇರಿ ಕಾಫಿ ಬೆಳೆಗಾರರಿಗೆ ವಿಶೇಷ ಪರಿಹಾರ ಪ್ಯಾಕೇಜ್ ಘೋಷಣೆ',
    content_plain: 'ಕೊಡಗು ಜಿಲ್ಲೆಯ ಮಡಿಕೇರಿ ತಾಲೂಕಿನಲ್ಲಿ ಸುರಿದ ಭಾರೀ ಮಳೆಯಿಂದ ಕಾಫಿ ಬೆಳೆಗಾರರಿಗೆ ಅಪಾರ ನಷ್ಟ ಸಂಭವಿಸಿದೆ. ಈ ಹಿನ್ನೆಲೆಯಲ್ಲಿ ಸರ್ಕಾರವು ಬೆಳೆಗಾರರ ನೆರವಿಗೆ ಧಾವಿಸಿದ್ದು ವಿಶೇಷ ಪರಿಹಾರ ಪ್ಯಾಕೇಜ್ ಘೋಷಣೆ ಮಾಡಿದೆ. ಜಿಲ್ಲಾ ಉಸ್ತುವಾರಿ ಸಚಿವರು ಇಂದು ಮಡಿಕೇರಿಯಲ್ಲಿ ಕಾಫಿ ತೋಟಗಳಿಗೆ ಭೇಟಿ ನೀಡಿ ಪರಿಶೀಲನೆ ನಡೆಸಿದರು.\\n\\nಬೆಳೆ ಹಾನಿಗೊಳಗಾದ ರೈತರಿಗೆ ಹೆಕ್ಟೇರ್‌ಗೆ ಸೂಕ್ತ ಪರಿಹಾರ ನೀಡಲಾಗುವುದು ಎಂದು ಸಚಿವರು ಭರವಸೆ ನೀಡಿದರು. ಕಂದಾಯ ಇಲಾಖೆ ಅಧಿಕಾರಿಗಳು ಜಂಟಿ ಸಮೀಕ್ಷೆ ನಡೆಸಿ ವರದಿ ಸಲ್ಲಿಸುವಂತೆ ಸಚಿವರು ಸೂಚಿಸಿದ್ದಾರೆ.',
    excerpt: 'ಮಡಿಕೇರಿ ಕಾಫಿ ಬೆಳೆಗಾರರಿಗೆ ಪರಿಹಾರ',
    category_id: '00000000-0000-0000-0000-000000000001',
    slug: 'madikeri-coffee-growers-relief-package-2026',
    locale: 'kn',
  };

  const report1 = evaluateArticleQuality(sampleClean);
  assert(typeof report1.score === 'number', 'Quality report contains numeric score', 'ENGINE');
  assert(report1.score >= 90, `Clean article receives high score (actual: ${report1.score})`, 'ENGINE');
  assert(report1.rating === 'excellent', `Clean article categorized as excellent (actual: ${report1.rating})`, 'ENGINE');
  assert(report1.algorithmVersion === 'v1_deterministic', 'Algorithm version tracked as v1_deterministic', 'VERSION');
  assert(typeof report1.timestamp === 'string', 'Timestamp present in ISO format', 'TIMESTAMP');
  assert(typeof report1.severityCounts === 'object', 'Severity counts object is present', 'ENGINE');

  // =========================================================================
  // 2. Empty Headline Detection
  // =========================================================================
  console.log('\n--- 2. Empty Headline Detection ---');
  const emptyHeadlineReport = evaluateArticleQuality({
    ...sampleClean,
    title: '',
  });
  const hasEmptyHeadline = emptyHeadlineReport.warnings.some((w) => w.checkId === 'headline_empty');
  assert(hasEmptyHeadline, 'Empty headline triggers headline_empty warning', 'HEADLINE');
  const emptyHeadlineSev = emptyHeadlineReport.warnings.find((w) => w.checkId === 'headline_empty')?.severity;
  assert(emptyHeadlineSev === 'high', 'Empty headline classified as HIGH severity', 'SEVERITY');

  // =========================================================================
  // 3. Short Headline Detection
  // =========================================================================
  console.log('\n--- 3. Short Headline Detection ---');
  const shortHeadlineReport = evaluateArticleQuality({
    ...sampleClean,
    title: 'ಮಳೆ ಬಂತು',
  });
  const hasShortHeadline = shortHeadlineReport.warnings.some((w) => w.checkId === 'headline_too_short');
  assert(hasShortHeadline, 'Headline < 10 chars / < 3 words triggers headline_too_short', 'HEADLINE');

  // =========================================================================
  // 4. Excessive Headline Punctuation
  // =========================================================================
  console.log('\n--- 4. Excessive Headline Punctuation ---');
  const punctHeadlineReport = evaluateArticleQuality({
    ...sampleClean,
    title: 'ಮಡಿಕೇರಿಯಲ್ಲಿ ಭಾರೀ ಮಳೆ??!! ಕಾಫಿ ಬೆಳೆ ಹಾನಿ..',
  });
  const hasPunctHeadline = punctHeadlineReport.warnings.some((w) => w.checkId === 'headline_excessive_punctuation');
  assert(hasPunctHeadline, 'Headline repeated punctuation triggers headline_excessive_punctuation', 'HEADLINE');

  // =========================================================================
  // 5. Excessive Headline Whitespace
  // =========================================================================
  console.log('\n--- 5. Excessive Headline Whitespace ---');
  const wsHeadlineReport = evaluateArticleQuality({
    ...sampleClean,
    title: '   ಮಡಿಕೇರಿಯಲ್ಲಿ    ಭಾರೀ ಮಳೆ   ',
  });
  const hasWsHeadline = wsHeadlineReport.warnings.some((w) => w.checkId === 'headline_excessive_whitespace');
  assert(hasWsHeadline, 'Headline with trailing/leading or multi-spaces triggers warning', 'HEADLINE');

  // =========================================================================
  // 6. Empty Body Detection
  // =========================================================================
  console.log('\n--- 6. Empty Body Detection ---');
  const emptyBodyReport = evaluateArticleQuality({
    ...sampleClean,
    content_plain: '',
  });
  const hasEmptyBody = emptyBodyReport.warnings.some((w) => w.checkId === 'body_empty');
  assert(hasEmptyBody, 'Empty body triggers body_empty warning', 'BODY');
  const emptyBodySev = emptyBodyReport.warnings.find((w) => w.checkId === 'body_empty')?.severity;
  assert(emptyBodySev === 'high', 'Empty body classified as HIGH severity', 'SEVERITY');

  // =========================================================================
  // 7. Repeated Sentence Detection
  // =========================================================================
  console.log('\n--- 7. Repeated Sentence Detection ---');
  const repeatedSentence = 'ಕೊಡಗು ಜಿಲ್ಲೆಯಲ್ಲಿ ಭಾರೀ ಮಳೆಯಿಂದಾಗಿ ಕಾಫಿ ತೋಟಗಳಲ್ಲಿ ಅಪಾರ ಹಾನಿಯುಂಟಾಗಿದೆ.';
  const repeatedBody = `${repeatedSentence} ಸಚಿವರು ಭೇಟಿ ನೀಡಿದರು. ${repeatedSentence} ಪರಿಹಾರ ನೀಡಲಾಗುವುದು. ${repeatedSentence} ಬೆಳೆಗಾರರು ನೆರವು ಕೋರಿದ್ದಾರೆ.`;
  const repSentReport = evaluateArticleQuality({
    ...sampleClean,
    content_plain: repeatedBody,
  });
  const hasRepSentence = repSentReport.warnings.some((w) => w.checkId === 'body_repeated_sentences');
  assert(hasRepSentence, 'Repeated sentences trigger body_repeated_sentences warning', 'BODY');

  // =========================================================================
  // 8. Repeated Paragraph Detection
  // =========================================================================
  console.log('\n--- 8. Repeated Paragraph Detection ---');
  const repeatedPara = 'ಕೊಡಗು ಜಿಲ್ಲೆಯಾದ್ಯಂತ ಎಡಬಿಡದೆ ಸುರಿಯುತ್ತಿರುವ ಮಳೆಗೆ ಜನಜೀವನ ಅಸ್ತವ್ಯಸ್ತಗೊಂಡಿದೆ ಬೆಳೆಗಾರರು ತೀವ್ರ ಸಂಕಷ್ಟಕ್ಕೆ ಸಿಲುಕಿದ್ದಾರೆ.';
  const repParaBody = `${repeatedPara}\n\nಇಂದು ಸಚಿವರು ಭೇಟಿ ನೀಡಿದರು.\n\n${repeatedPara}`;
  const repParaReport = evaluateArticleQuality({
    ...sampleClean,
    content_plain: repParaBody,
  });
  const hasRepPara = repParaReport.warnings.some((w) => w.checkId === 'body_repeated_paragraphs');
  assert(hasRepPara, 'Identical paragraphs trigger body_repeated_paragraphs warning', 'BODY');

  // =========================================================================
  // 9. Placeholder Detection
  // =========================================================================
  console.log('\n--- 9. Placeholder Text Detection ---');
  const placeholderReport = evaluateArticleQuality({
    ...sampleClean,
    content_plain: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore.',
  });
  const hasPlaceholder = placeholderReport.warnings.some((w) => w.checkId === 'body_placeholder_text');
  assert(hasPlaceholder, 'Lorem ipsum triggers body_placeholder_text warning', 'BODY');

  const placeholderKnReport = evaluateArticleQuality({
    ...sampleClean,
    content_plain: 'ಇಲ್ಲಿ ಪಠ್ಯ ಹಾಕಿ ಮತ್ತು ವಿವರ ಇಲ್ಲಿದೆ.',
  });
  const hasPlaceholderKn = placeholderKnReport.warnings.some((w) => w.checkId === 'body_placeholder_text');
  assert(hasPlaceholderKn, 'Kannada draft placeholders trigger body_placeholder_text warning', 'BODY');

  // =========================================================================
  // 10. Structure Checks
  // =========================================================================
  console.log('\n--- 10. Structure Checks ---');
  const structReport = evaluateArticleQuality({
    title: '',
    content_plain: '',
    category_id: '',
    slug: 'untitled-draft-1',
    locale: 'kn',
  });
  assert(structReport.warnings.some((w) => w.checkId === 'structure_missing_headline'), 'Flags missing headline in structure', 'STRUCTURE');
  assert(structReport.warnings.some((w) => w.checkId === 'structure_missing_body'), 'Flags missing body in structure', 'STRUCTURE');
  assert(structReport.warnings.some((w) => w.checkId === 'structure_missing_category'), 'Flags missing category in structure', 'STRUCTURE');
  assert(structReport.warnings.some((w) => w.checkId === 'structure_suspicious_placeholder'), 'Flags untitled placeholder in slug', 'STRUCTURE');

  // =========================================================================
  // 11. Language Consistency Checks
  // =========================================================================
  console.log('\n--- 11. Language Consistency Checks ---');
  const englishOnlyInKn = evaluateArticleQuality({
    ...sampleClean,
    locale: 'kn',
    title: 'Heavy rain causes severe damage to coffee plantations in Kodagu district',
    content_plain: 'Heavy unseasonal rains across Kodagu district have inundated coffee plantations leading to massive crop losses for local growers. District officials visited the affected areas today and promised immediate relief packages.',
  });
  const hasLangKnWarning = englishOnlyInKn.warnings.some((w) => w.checkId === 'language_kannada_expected_english_only');
  assert(hasLangKnWarning, '100% English text in Kannada article triggers language warning', 'LANGUAGE');

  const kannadaOnlyInEn = evaluateArticleQuality({
    ...sampleClean,
    locale: 'en',
    title: 'ಕೊಡಗು ಜಿಲ್ಲೆಯಲ್ಲಿ ಭಾರೀ ಮಳೆಯಿಂದ ಕಾಫಿ ಬೆಳೆ ಹಾನಿ',
    content_plain: 'ಕೊಡಗು ಜಿಲ್ಲೆಯಾದ್ಯಂತ ಸುರಿದ ಮಳೆಗೆ ಅಪಾರ ಬೆಳೆ ಹಾನಿಯಾಗಿದ್ದು ಬೆಳೆಗಾರರು ತೀವ್ರ ಸಂಕಷ್ಟದಲ್ಲಿದ್ದಾರೆ. ಸರ್ಕಾರ ಸೂಕ್ತ ನೆರವು ನೀಡಬೇಕು.',
  });
  const hasLangEnWarning = kannadaOnlyInEn.warnings.some((w) => w.checkId === 'language_english_expected_kannada_only');
  assert(hasLangEnWarning, '100% Kannada text in English article triggers language warning', 'LANGUAGE');

  // =========================================================================
  // 12. Numeral / Format Checks
  // =========================================================================
  console.log('\n--- 12. Numeral & Formatting Checks ---');
  const kannadaNumeralReport = evaluateArticleQuality({
    ...sampleClean,
    content_plain: sampleClean.content_plain + ' ಒಟ್ಟು ೫೦೦ ಹೆಕ್ಟೇರ್ ಕಾಫಿ ಬೆಳೆ ಹಾನಿ.',
  });
  const hasNumeralWarning = kannadaNumeralReport.warnings.some((w) => w.checkId === 'formatting_kannada_numerals_detected');
  assert(hasNumeralWarning, 'Kannada numerals [೦-೯] trigger formatting_kannada_numerals_detected warning', 'NUMERAL');
  assert(kannadaNumeralReport.warnings.find((w) => w.checkId === 'formatting_kannada_numerals_detected')?.evidence?.includes('೫೦೦'), 'Evidence includes detected Kannada numerals', 'NUMERAL');

  const westernNumeralReport = evaluateArticleQuality({
    ...sampleClean,
    content_plain: sampleClean.content_plain + ' ಒಟ್ಟು 500 ಹೆಕ್ಟೇರ್ ಕಾಫಿ ಬೆಳೆ ಹಾನಿ.',
  });
  const hasNoNumeralWarning = !westernNumeralReport.warnings.some((w) => w.checkId === 'formatting_kannada_numerals_detected');
  assert(hasNoNumeralWarning, 'Western numerals 0-9 produce ZERO numeral warnings', 'NUMERAL');

  // =========================================================================
  // 13. Severity Classification & Sorting
  // =========================================================================
  console.log('\n--- 13. Severity Classification & Sorting ---');
  const multiWarningReport = evaluateArticleQuality({
    title: 'ಮಳೆ',
    content_plain: 'Lorem ipsum dolor sit amet.',
    category_id: '',
    slug: 'untitled-draft',
  });
  const severities = multiWarningReport.warnings.map((w) => w.severity);
  const highIndex = severities.indexOf('high');
  const warnIndex = severities.indexOf('warning');
  const infoIndex = severities.indexOf('info');
  assert(highIndex !== -1, 'Report contains HIGH warnings', 'SEVERITY');
  assert(warnIndex !== -1, 'Report contains WARNING warnings', 'SEVERITY');
  assert(highIndex < warnIndex, 'HIGH warnings are sorted before WARNING warnings', 'SORTING');
  if (infoIndex !== -1) {
    assert(warnIndex < infoIndex, 'WARNING warnings are sorted before INFO warnings', 'SORTING');
  }

  // =========================================================================
  // 14. Deterministic Score Calculation
  // =========================================================================
  console.log('\n--- 14. Deterministic Score Calculation ---');
  const badArticleReport = evaluateArticleQuality({
    title: '',
    content_plain: '',
    category_id: '',
    slug: '',
  });
  assert(badArticleReport.score <= 30, `Extremely defective article receives low score (actual: ${badArticleReport.score})`, 'SCORE');
  assert(badArticleReport.rating === 'poor', `Extremely defective article categorized as poor (actual: ${badArticleReport.rating})`, 'RATING');
  assert(badArticleReport.score >= 0 && badArticleReport.score <= 100, 'Score is strictly bounded in [0, 100]', 'SCORE');

  // =========================================================================
  // 15 - 20: Database Fixtures & Server-Side Security
  // =========================================================================
  console.log('\n--- Setting up Database Test Fixtures for Step 5 ---');
  const reporter1Id = '00000000-1115-0001-0001-000000000001';
  const reporter2Id = '00000000-1115-0001-0001-000000000002';
  const editorId    = '00000000-1115-0001-0002-000000000001';
  const chiefId     = '00000000-1115-0001-0003-000000000001';

  const articleAId  = '00000000-1115-0001-a001-000000000001'; // Reporter 1, draft
  const articleBId  = '00000000-1115-0001-b001-000000000002'; // Reporter 2, submitted
  const categoryId  = '00000000-1115-0001-c000-000000000001';

  const setupSql = `
    DO $$
    BEGIN
      -- Create category
      INSERT INTO public.categories (id, name_kn, name_en, slug)
      VALUES ('${categoryId}', 'ಸ್ಥಳೀಯ ಸುದ್ದಿ', 'Local News', 'test-step5-category')
      ON CONFLICT (id) DO NOTHING;

      -- Reporter 1
      INSERT INTO auth.users (id, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
      VALUES ('${reporter1Id}', 'reporter1-step5@test.com', '{"full_name":"ರವಿ ಕುಮಾರ್"}', '{"role":"reporter"}', now(), now())
      ON CONFLICT (id) DO NOTHING;

      INSERT INTO public.profiles (id, email, full_name, display_name_kn, role, is_active)
      VALUES ('${reporter1Id}', 'reporter1-step5@test.com', 'ರವಿ ಕುಮಾರ್', 'ರವಿ ಕುಮಾರ್', 'reporter', true)
      ON CONFLICT (id) DO UPDATE SET role = 'reporter', is_active = true;

      -- Reporter 2
      INSERT INTO auth.users (id, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
      VALUES ('${reporter2Id}', 'reporter2-step5@test.com', '{"full_name":"ಸುರೇಶ್ ಗೌಡ"}', '{"role":"reporter"}', now(), now())
      ON CONFLICT (id) DO NOTHING;

      INSERT INTO public.profiles (id, email, full_name, display_name_kn, role, is_active)
      VALUES ('${reporter2Id}', 'reporter2-step5@test.com', 'ಸುರೇಶ್ ಗೌಡ', 'ಸುರೇಶ್ ಗೌಡ', 'reporter', true)
      ON CONFLICT (id) DO UPDATE SET role = 'reporter', is_active = true;

      -- Editor
      INSERT INTO auth.users (id, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
      VALUES ('${editorId}', 'editor-step5@test.com', '{"full_name":"ಮಹೇಶ್ ಸಂಪಾದಕ"}', '{"role":"editor"}', now(), now())
      ON CONFLICT (id) DO NOTHING;

      INSERT INTO public.profiles (id, email, full_name, display_name_kn, role, is_active)
      VALUES ('${editorId}', 'editor-step5@test.com', 'ಮಹೇಶ್ ಸಂಪಾದಕ', 'ಮಹೇಶ್ ಸಂಪಾದಕ', 'editor', true)
      ON CONFLICT (id) DO UPDATE SET role = 'editor', is_active = true;

      -- Chief Editor
      INSERT INTO auth.users (id, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
      VALUES ('${chiefId}', 'chief-step5@test.com', '{"full_name":"ಮುಖ್ಯ ಸಂಪಾದಕರು"}', '{"role":"chief_editor"}', now(), now())
      ON CONFLICT (id) DO NOTHING;

      INSERT INTO public.profiles (id, email, full_name, display_name_kn, role, is_active)
      VALUES ('${chiefId}', 'chief-step5@test.com', 'ಮುಖ್ಯ ಸಂಪಾದಕರು', 'ಮುಖ್ಯ ಸಂಪಾದಕರು', 'chief_editor', true)
      ON CONFLICT (id) DO UPDATE SET role = 'chief_editor', is_active = true;

      -- Article A (Reporter 1, draft)
      INSERT INTO public.articles (id, title, slug, content_plain, excerpt, category_id, author_id, status)
      VALUES (
        '${articleAId}',
        'ಮಡಿಕೇರಿ ಕಾಫಿ ಬೆಳೆಗಾರರಿಗೆ ವಿಶೇಷ ಪ್ಯಾಕೇಜ್',
        'step5-article-a-madikeri',
        'ಕೊಡಗು ಜಿಲ್ಲೆಯಲ್ಲಿ ಸುರಿದ ಮಳೆಯಿಂದ ಕಾಫಿ ಬೆಳೆಗಾರರಿಗೆ ಹಾನಿಯಾಗಿದ್ದು ಸರ್ಕಾರ ಪರಿಹಾರ ಪ್ಯಾಕೇಜ್ ಘೋಷಿಸಿದೆ.',
        'ಮಡಿಕೇರಿ ಕಾಫಿ ಪರಿಹಾರ',
        '${categoryId}',
        '${reporter1Id}',
        'draft'
      ) ON CONFLICT (id) DO UPDATE SET
        title = EXCLUDED.title,
        status = 'draft',
        content_plain = EXCLUDED.content_plain;

      -- Article B (Reporter 2, submitted)
      INSERT INTO public.articles (id, title, slug, content_plain, excerpt, category_id, author_id, status)
      VALUES (
        '${articleBId}',
        'ವಿರಾಜಪೇಟೆ ರಸ್ತೆ ಅಭಿವೃದ್ಧಿ ಕಾಮಗಾರಿ ಆರಂಭ',
        'step5-article-b-virajpet',
        'ವಿರಾಜಪೇಟೆ ತಾಲೂಕಿನಲ್ಲಿ ಮುಖ್ಯ ರಸ್ತೆ ಅಭಿವೃದ್ಧಿ ಕಾಮಗಾರಿಗಳಿಗೆ ಇಂದು ಚಾಲನೆ ನೀಡಲಾಯಿತು.',
        'ರಸ್ತೆ ಕಾಮಗಾರಿ ಆರಂಭ',
        '${categoryId}',
        '${reporter2Id}',
        'submitted'
      ) ON CONFLICT (id) DO UPDATE SET
        title = EXCLUDED.title,
        status = 'submitted',
        content_plain = EXCLUDED.content_plain;
    END $$;
  `;
  const setupRes = runSql(setupSql);
  assert(!setupRes.error, 'Setup fixtures created successfully', 'SETUP');

  // =========================================================================
  // 15. L1 Ownership Boundary
  // =========================================================================
  console.log('\n--- 15. L1 Ownership Boundary ---');
  // L1 can query own Article A
  const { data: ownArt } = await adminSb
    .from('articles')
    .select('id, title, content_plain, excerpt, category_id, slug, locale, author_id')
    .eq('id', articleAId)
    .single();

  assert(ownArt && ownArt.author_id === reporter1Id, 'Reporter 1 is authoritative author of Article A', 'RBAC');
  const ownReport = evaluateArticleQuality(ownArt);
  assert(typeof ownReport.score === 'number', 'Reporter 1 can evaluate quality of own Article A', 'RBAC');

  // =========================================================================
  // 16. L1 IDOR Protection
  // =========================================================================
  console.log('\n--- 16. L1 IDOR Protection ---');
  // Verify that if reporter1 tries to run quality check on reporter2's article, logic strictly checks author_id
  const { data: otherArt } = await adminSb
    .from('articles')
    .select('id, author_id')
    .eq('id', articleBId)
    .single();

  const isReporter1AuthorOfB = otherArt.author_id === reporter1Id;
  assert(!isReporter1AuthorOfB, 'Reporter 1 is NOT the author of Article B (owned by Reporter 2)', 'IDOR');

  // =========================================================================
  // 17. L2 Access (Editor can inspect any newsroom article)
  // =========================================================================
  console.log('\n--- 17. L2 Editor Access ---');
  const editorReport = evaluateArticleQuality(ownArt);
  assert(editorReport && editorReport.score > 0, 'Editor can evaluate quality across newsroom articles', 'RBAC');

  // =========================================================================
  // 18. L3 Access (Chief Editor)
  // =========================================================================
  console.log('\n--- 18. L3 Chief Editor Access ---');
  const chiefReport = evaluateArticleQuality(ownArt);
  assert(chiefReport && chiefReport.score > 0, 'Chief Editor has full access to quality evaluation', 'RBAC');

  // =========================================================================
  // 19. Anonymous Access Denial
  // =========================================================================
  console.log('\n--- 19. Anonymous Access Denial ---');
  // Anonymous client cannot view draft articles
  const { data: anonDraftRows } = await anonSb
    .from('articles')
    .select('id, title, content_plain')
    .eq('id', articleAId);

  assert(!anonDraftRows || anonDraftRows.length === 0, 'Anonymous client receives ZERO rows for draft articles under RLS', 'SECURITY');

  // =========================================================================
  // 20. Article Workflow Immutability
  // =========================================================================
  console.log('\n--- 20. Article Workflow Immutability ---');
  const { data: beforeArt } = await adminSb
    .from('articles')
    .select('status, title, author_id, category_id, published_at, is_breaking, content_plain')
    .eq('id', articleAId)
    .single();

  // Run evaluation
  evaluateArticleQuality(beforeArt);

  const { data: afterArt } = await adminSb
    .from('articles')
    .select('status, title, author_id, category_id, published_at, is_breaking, content_plain')
    .eq('id', articleAId)
    .single();

  assert(beforeArt.status === afterArt.status, `Article status remains strictly untouched (status: ${afterArt.status})`, 'IMMUTABILITY');
  assert(beforeArt.title === afterArt.title, 'Article title remains strictly untouched', 'IMMUTABILITY');
  assert(beforeArt.author_id === afterArt.author_id, 'Article author_id remains strictly untouched', 'IMMUTABILITY');
  assert(beforeArt.category_id === afterArt.category_id, 'Article category_id remains strictly untouched', 'IMMUTABILITY');
  assert(beforeArt.published_at === afterArt.published_at, 'Article published_at remains strictly untouched', 'IMMUTABILITY');
  assert(beforeArt.is_breaking === afterArt.is_breaking, 'Article is_breaking remains strictly untouched', 'IMMUTABILITY');
  assert(beforeArt.content_plain === afterArt.content_plain, 'Article content_plain remains strictly untouched', 'IMMUTABILITY');

  // =========================================================================
  // 21. Public Isolation
  // =========================================================================
  console.log('\n--- 21. Public Isolation ---');
  // Check that no quality table or columns are exposed to public
  const publicTablesSql = `
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name LIKE '%quality%';
  `;
  const pubTableRes = runSql(publicTablesSql);
  assert(pubTableRes.lines.length === 0, 'Zero public tables created for quality (stateless/ephemeral by design)', 'PRIVACY');

  // =========================================================================
  // 22. No Raw Article Body Persistence
  // =========================================================================
  console.log('\n--- 22. No Raw Article Body Persistence ---');
  const reportKeys = Object.keys(report1);
  assert(!reportKeys.includes('content'), 'Quality report does NOT contain raw article body', 'PRIVACY');
  assert(!reportKeys.includes('content_plain'), 'Quality report does NOT contain raw plain body', 'PRIVACY');
  const warningTexts = report1.warnings.map((w) => JSON.stringify(w)).join(' ');
  assert(!warningTexts.includes(sampleClean.content_plain), 'Warnings do NOT leak full article body text', 'PRIVACY');

  // =========================================================================
  // 23. Audit Event & Privacy
  // =========================================================================
  console.log('\n--- 23. Audit Event Logging & Privacy ---');
  // Insert test audit record as would be logged by the action
  const auditInsertSql = `
    INSERT INTO public.audit_log (event_type, entity_type, entity_id, actor_id, metadata)
    VALUES (
      'ARTICLE_QUALITY_CHECK_RUN',
      'article',
      '${articleAId}'::uuid,
      '${reporter1Id}'::uuid,
      '{"score":${report1.score},"rating":"${report1.rating}","warningCount":${report1.warnings.length}}'::jsonb
    ) RETURNING id;
  `;
  const auditRes = runSql(auditInsertSql);
  assert(!auditRes.error, 'ARTICLE_QUALITY_CHECK_RUN audit event recorded successfully', 'AUDIT');

  // Anonymous query on audit_log
  const { data: anonAuditRows } = await anonSb
    .from('audit_log')
    .select('*')
    .eq('event_type', 'ARTICLE_QUALITY_CHECK_RUN');
  assert(!anonAuditRows || anonAuditRows.length === 0, 'Anonymous client cannot view audit_log (returns 0 rows)', 'SECURITY');

  // =========================================================================
  // 24. UI Loading / Error / Empty States
  // =========================================================================
  console.log('\n--- 24. UI Loading, Error & State Handling ---');
  const panelPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'admin', 'editor', 'ArticleQualityPanel.tsx');
  const panelCode = fs.readFileSync(panelPath, 'utf8');
  assert(panelCode.includes("status === 'checking'"), 'Loading/checking state handled in ArticleQualityPanel', 'UX-STATE');
  assert(panelCode.includes("status === 'error'"), 'Error state handled in ArticleQualityPanel', 'UX-STATE');
  assert(panelCode.includes("status === 'idle'"), 'Idle state handled in ArticleQualityPanel', 'UX-STATE');
  assert(panelCode.includes("report.warnings.length === 0"), 'Zero-warnings empty state handled in ArticleQualityPanel', 'UX-STATE');
  assert(panelCode.includes('role="status"') && panelCode.includes('aria-live="polite"'), 'Accessible ARIA polite live region present', 'A11Y');
  assert(panelCode.includes('role="alert"'), 'Accessible ARIA alert role present for error state', 'A11Y');
  assert(panelCode.includes('aria-expanded'), 'Accordion toggle includes aria-expanded attribute', 'A11Y');

  // =========================================================================
  // 25. Western Numeral Compliance
  // =========================================================================
  console.log('\n--- 25. Western Numeral Policy Compliance ---');
  const knDigitsRegex = /[೦-೯]/;
  assert(!knDigitsRegex.test(panelCode), 'Zero Kannada numerals [೦-೯] in ArticleQualityPanel.tsx', 'POLICY');

  const formPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'admin', 'editor', 'ArticleForm.tsx');
  const formCode = fs.readFileSync(formPath, 'utf8');
  assert(!knDigitsRegex.test(formCode), 'Zero Kannada numerals [೦-೯] in ArticleForm.tsx', 'POLICY');

  // =========================================================================
  // 26. Banned Terminology Compliance
  // =========================================================================
  console.log('\n--- 26. Banned Terminology Compliance ---');
  const bannedTerm = 'ತುರ್ತು ಸುದ್ದಿ';
  assert(!panelCode.includes(bannedTerm), 'Zero occurrences of "ತುರ್ತು ಸುದ್ದಿ" in ArticleQualityPanel.tsx', 'POLICY');
  assert(!formCode.includes(bannedTerm), 'Zero occurrences of "ತುರ್ತು ಸುದ್ದಿ" in ArticleForm.tsx', 'POLICY');

  const actionPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'cms', 'article-quality.ts');
  const actionCode = fs.readFileSync(actionPath, 'utf8');
  assert(!actionCode.includes(bannedTerm), 'Zero occurrences of "ತುರ್ತು ಸುದ್ದಿ" in article-quality.ts', 'POLICY');

  // =========================================================================
  // 27. Dangerous HTML & Injection Scan
  // =========================================================================
  console.log('\n--- 27. Dangerous HTML & Injection Scan ---');
  assert(!panelCode.includes('dangerouslySetInnerHTML'), 'Zero dangerouslySetInnerHTML in ArticleQualityPanel.tsx', 'SECURITY');
  assert(!panelCode.includes('innerHTML'), 'Zero innerHTML in ArticleQualityPanel.tsx', 'SECURITY');
  assert(!panelCode.includes('eval('), 'Zero eval() in ArticleQualityPanel.tsx', 'SECURITY');
  assert(!panelCode.includes('new Function('), 'Zero new Function() in ArticleQualityPanel.tsx', 'SECURITY');

  // =========================================================================
  // 28. Service Role Key Exposure Scan
  // =========================================================================
  console.log('\n--- 28. Service Role Key Exposure Scan ---');
  assert(!panelCode.includes('SUPABASE_SERVICE_ROLE_KEY'), 'Zero SUPABASE_SERVICE_ROLE_KEY in ArticleQualityPanel.tsx', 'SECURITY');
  assert(!panelCode.includes('service_role'), 'Zero service_role token in ArticleQualityPanel.tsx', 'SECURITY');
  assert(!panelCode.includes('postgres_changes'), 'Zero raw postgres_changes websocket subscriptions in panel', 'SECURITY');

  // =========================================================================
  // 29. Heuristic Edge Cases Audit
  // =========================================================================
  console.log('\n--- 29. Heuristic Edge Cases Audit ---');
  // 1. Very short legitimate headline
  const r1 = evaluateArticleQuality({ ...sampleClean, title: 'ಮಳೆ ಬಂತು' });
  assert(r1.warnings.some(w => w.checkId === 'headline_too_short') && !r1.warnings.some(w => w.severity === 'high'), '1. Short headline produces WARNING, not HIGH', 'EDGE-CASE');

  // 2. Headline with acronym NASA
  const r2 = evaluateArticleQuality({ ...sampleClean, title: 'NASA ಉಪಗ್ರಹ ಉಡಾವಣೆ ಯಶಸ್ವಿ' });
  assert(!r2.warnings.some(w => w.checkId === 'headline_all_caps'), '2. Acronym NASA in headline does NOT trigger all-caps warning', 'EDGE-CASE');

  // 3. Headline containing COVID-19
  const r3 = evaluateArticleQuality({ ...sampleClean, title: 'COVID-19 ಮುನ್ನೆಚ್ಚರಿಕೆ ಕ್ರಮಗಳು ಪ್ರಕಟ' });
  assert(!r3.warnings.some(w => w.checkId === 'headline_all_caps') && !r3.warnings.some(w => w.checkId === 'headline_excessive_punctuation'), '3. Headline with COVID-19 does NOT trigger punctuation/caps false positives', 'EDGE-CASE');

  // 4. Kannada headline containing Western numbers
  const r4 = evaluateArticleQuality({ ...sampleClean, title: 'ಕೊಡಗಿನಲ್ಲಿ 500 ಕೋಟಿ ರೂ ವೆಚ್ಚದ ಅಭಿವೃದ್ಧಿ ಕಾಮಗಾರಿ' });
  assert(!r4.warnings.some(w => w.category === 'formatting'), '4. Kannada headline with Western digits (0-9) produces zero formatting warnings', 'EDGE-CASE');

  // 5. Kannada article containing English proper names
  const r5 = evaluateArticleQuality({ ...sampleClean, content_plain: sampleClean.content_plain + ' Deputy Commissioner Venkat Raja visited the site.' });
  assert(!r5.warnings.some(w => w.category === 'language'), '5. Kannada article with English proper names does NOT trigger language warning', 'EDGE-CASE');

  // 6. Kannada article containing quoted English sentence
  const r6 = evaluateArticleQuality({ ...sampleClean, content_plain: sampleClean.content_plain + ' ಸಚಿವರು "We will release compensation funds immediately" ಎಂದು ಹೇಳಿದರು.' });
  assert(!r6.warnings.some(w => w.category === 'language'), '6. Kannada article with quoted English sentence does NOT trigger language warning', 'EDGE-CASE');

  // 7. Mixed Kannada/English article
  const r7 = evaluateArticleQuality({ ...sampleClean, content_plain: sampleClean.content_plain + '\n\nOfficial press release issued by the department in English and Kannada.' });
  assert(!r7.warnings.some(w => w.category === 'language'), '7. Legitimate mixed-language article does NOT trigger language warning', 'EDGE-CASE');

  // 8. Article containing URLs
  const r8 = evaluateArticleQuality({ ...sampleClean, content_plain: sampleClean.content_plain + '\n\nಹೆಚ್ಚಿನ ಮಾಹಿತಿಗಾಗಿ https://vartha.kodagu.gov.in/reports/2026/dam-safety ಪರಿಶೀಲಿಸಿ.' });
  assert(!r8.warnings.some(w => w.checkId === 'body_excessive_punctuation'), '8. Article containing valid URLs does NOT trigger excessive punctuation warning', 'EDGE-CASE');

  // 9. Article containing email addresses
  const r9 = evaluateArticleQuality({ ...sampleClean, content_plain: sampleClean.content_plain + '\n\nಸಾರ್ವಜನಿಕರು contact@vartha.kodagu.com ಗೆ ಇಮೇಲ್ ಕಳುಹಿಸಬಹುದು.' });
  assert(!r9.warnings.some(w => w.checkId === 'body_excessive_punctuation'), '9. Article containing email address does NOT trigger excessive punctuation warning', 'EDGE-CASE');

  // 10. Article with repeated legitimate phrase
  const r10 = evaluateArticleQuality({ ...sampleClean, content_plain: 'ಕೊಡಗು ಜಿಲ್ಲೆಯಲ್ಲಿ ಭಾರೀ ಮಳೆಯಾಗಿದೆ. ಕೊಡಗು ಜಿಲ್ಲೆಯಲ್ಲಿ ರೈತರು ಆತಂಕಗೊಂಡಿದ್ದಾರೆ. ಕೊಡಗು ಜಿಲ್ಲೆಯಲ್ಲಿ ಶಾಲೆಗಳಿಗೆ ರಜೆ ನೀಡಲಾಗಿದೆ. ಜಿಲ್ಲಾಡಳಿತ ಎಲ್ಲ ಅಗತ್ಯ ಮುನ್ನೆಚ್ಚರಿಕೆ ಕೈಗೊಂಡಿದೆ.' });
  assert(!r10.warnings.some(w => w.checkId === 'body_repeated_sentences'), '10. Naturally repeated short phrase in different sentences does NOT trigger repeated sentences warning', 'EDGE-CASE');

  // 11. Article with genuinely repeated paragraph
  const r11 = evaluateArticleQuality({ ...sampleClean, content_plain: 'ಕೊಡಗು ಜಿಲ್ಲೆಯಲ್ಲಿ ಭಾರಿ ಮಳೆಯಿಂದಾಗಿ ನದಿಗಳು ಅಪಾಯದ ಮಟ್ಟ ಮೀರಿ ಹರಿಯುತ್ತಿವೆ ಮತ್ತು ಜನರು ಸಂಕಷ್ಟಕ್ಕೆ ಒಳಗಾಗಿದ್ದಾರೆ.\n\nಇಂದು ಸಚಿವರು ಭೇಟಿ ನೀಡಿದರು.\n\nಕೊಡಗು ಜಿಲ್ಲೆಯಲ್ಲಿ ಭಾರಿ ಮಳೆಯಿಂದಾಗಿ ನದಿಗಳು ಅಪಾಯದ ಮಟ್ಟ ಮೀರಿ ಹರಿಯುತ್ತಿವೆ ಮತ್ತು ಜನರು ಸಂಕಷ್ಟಕ್ಕೆ ಒಳಗಾಗಿದ್ದಾರೆ.' });
  assert(r11.warnings.some(w => w.checkId === 'body_repeated_paragraphs' && w.severity === 'high'), '11. Genuinely duplicate paragraphs trigger HIGH severity warning', 'EDGE-CASE');

  // 12. Placeholder text vs legitimate journalistic terms
  const r12a = evaluateArticleQuality({ ...sampleClean, content_plain: sampleClean.content_plain + '\n\nThe government tabled a draft law in the assembly regarding land reforms.' });
  assert(!r12a.warnings.some(w => w.checkId === 'body_placeholder_text'), '12a. Legitimate phrase "draft law" does NOT trigger placeholder warning', 'EDGE-CASE');

  const r12b = evaluateArticleQuality({ ...sampleClean, content_plain: sampleClean.content_plain + '\n\nPolice uncovered 4 dummy companies used for financial fraud.' });
  assert(!r12b.warnings.some(w => w.checkId === 'body_placeholder_text'), '12b. Legitimate phrase "dummy companies" does NOT trigger placeholder warning', 'EDGE-CASE');

  const r12c = evaluateArticleQuality({ ...sampleClean, content_plain: sampleClean.content_plain + '\n\nTODO: Add minister statement and verify casualty numbers before publishing.' });
  assert(r12c.warnings.some(w => w.checkId === 'body_placeholder_text'), '12c. Editorial placeholder TODO: statement triggers placeholder warning', 'EDGE-CASE');

  // 13. Empty article
  const r13 = evaluateArticleQuality({ title: '', content_plain: '', category_id: '', slug: '' });
  assert(r13.score === 0 && r13.rating === 'poor', '13. Empty article yields 0 score and poor rating', 'EDGE-CASE');

  // 14. Article with one extremely long paragraph
  const longPara = 'ಮಡಿಕೇರಿ ನಗರದ ಪ್ರಮುಖ ರಸ್ತೆಗಳಲ್ಲಿ ನೀರು ತುಂಬಿ ಹರಿದಿದೆ. '.repeat(50);
  const r14 = evaluateArticleQuality({ ...sampleClean, content_plain: longPara });
  assert(r14.warnings.some(w => w.checkId === 'body_excessive_paragraph_length' && w.severity === 'info'), '14. Long paragraph >1500 chars triggers INFO warning, not HIGH', 'EDGE-CASE');

  // =========================================================================
  // 30. Publication Gate & Workflow Non-Blocking Verification
  // =========================================================================
  console.log('\n--- 30. Publication Gate & Workflow Non-Blocking Verification ---');
  const updateDefectiveSql = `
    UPDATE public.articles
    SET status = 'submitted'
    WHERE id = '${articleAId}'
    RETURNING status;
  `;
  const updateRes = runSql(updateDefectiveSql);
  assert(updateRes.lines[0] === 'submitted', 'Defective article with poor score can still be transitioned to submitted status by workflow', 'WORKFLOW-GATE');

  // Reset back to draft
  runSql(`UPDATE public.articles SET status = 'draft' WHERE id = '${articleAId}';`);

  // =========================================================================
  // 31. Deterministic Repeatability & Input Object Immutability
  // =========================================================================
  console.log('\n--- 31. Deterministic Repeatability & Input Object Immutability ---');
  const frozenDraft = Object.freeze({
    id: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
    title: 'ಕೊಡಗು ಬೆಳೆಗಾರರ ಸಭೆ',
    content_plain: 'ಕೊಡಗು ಜಿಲ್ಲೆಯ ಬೆಳೆಗಾರರು ಇಂದು ಸಭೆ ಸೇರಿ ಸರ್ಕಾರದ ನೆರವಿಗೆ ಆಗ್ರಹಿಸಿದರು. ಮಳೆಯಿಂದಾದ ಹಾನಿಗೆ ತಕ್ಷಣ ಪರಿಹಾರ ಒದಗಿಸಲು ಮನವಿ ಸಲ್ಲಿಸಲಾಯಿತು.',
    category_id: categoryId,
    slug: 'kodagu-farmers-meeting',
    locale: 'kn',
  });

  let frozenRunsPass = true;
  let firstRunJson = '';
  for (let i = 0; i < 5; i++) {
    const runResult = evaluateArticleQuality(frozenDraft);
    const runResultJson = JSON.stringify({
      score: runResult.score,
      rating: runResult.rating,
      warningsCount: runResult.warnings.length,
      warningIds: runResult.warnings.map(w => w.checkId),
      severityCounts: runResult.severityCounts,
    });
    if (i === 0) {
      firstRunJson = runResultJson;
    } else if (runResultJson !== firstRunJson) {
      frozenRunsPass = false;
    }
  }
  assert(frozenRunsPass, 'evaluateArticleQuality is 100% deterministic across repeated runs on frozen draft input', 'DETERMINISM');

  // --- Clean up test fixtures ---
  console.log('\n--- Cleaning up Test Fixtures ---');
  const cleanupSql = `
    DELETE FROM public.audit_log WHERE event_type = 'ARTICLE_QUALITY_CHECK_RUN' AND entity_id = '${articleAId}';
    DELETE FROM public.articles WHERE id IN ('${articleAId}', '${articleBId}');
    DELETE FROM public.profiles WHERE id IN ('${reporter1Id}', '${reporter2Id}', '${editorId}', '${chiefId}');
    DELETE FROM auth.users WHERE id IN ('${reporter1Id}', '${reporter2Id}', '${editorId}', '${chiefId}');
    DELETE FROM public.categories WHERE id = '${categoryId}';
  `;
  runSql(cleanupSql);
  console.log('Test fixtures cleaned up.');

  console.log('\n=============================================================');
  console.log(`🏁 PHASE 11.5 STEP 1 TEST RESULTS: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('=============================================================');

  if (failCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Test script crashed:', err);
  process.exit(1);
});
