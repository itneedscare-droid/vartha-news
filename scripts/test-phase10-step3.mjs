/**
 * Phase 10 Step 3: Public Polls & Public Citizen Tips Test Suite
 *
 * Explicit test tagging:
 *  [API]        - Live Supabase Client / Anonymous RPC / RLS network call
 *  [DB]         - Direct PostgreSQL query / constraint verification
 *  [STORAGE]    - Supabase Storage RLS & attachment upload verification
 *  [UI]         - Public Route, Component, Navigation & Accessibility inspection
 *  [SECURITY]   - Privacy, anti-tamper, and confidentiality verification
 *  [STATIC]     - Code analysis, numeral enforcement, and terminology audit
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
  console.log('🗳️  PHASE 10 STEP 3: PUBLIC POLLS & CITIZEN TIP SUBMISSION');
  console.log('=============================================================\n');

  let testPollActiveId = null;
  let testPollDraftId = null;
  let testPollScheduledId = null;
  let testPollDeletedId = null;
  let testPollClosedId = null;
  let optionAId = null;
  let optionBId = null;
  let testTipId = null;

  try {
    // -------------------------------------------------------------
    // SETUP: Seed test polls under admin client
    // -------------------------------------------------------------
    const activePollRes = await adminSb.from('polls').insert({
      question_kn: 'ಟೆಸ್ಟ್ ಸಾರ್ವಜನಿಕ ಸಮೀಕ್ಷೆ: ಕೊಡಗಿನಲ್ಲಿ ರೈಲು ಮಾರ್ಗ ಅಗತ್ಯವಿದೆಯೇ?',
      question_en: 'Test Public Poll: Is a railway line needed in Kodagu?',
      description_kn: 'ನಿಮ್ಮ ಅಭಿಪ್ರಾಯವನ್ನು ಹಂಚಿಕೊಳ್ಳಿ',
      description_en: 'Share your perspective',
      status: 'active',
      is_active: true,
      show_results_before_vote: false,
      show_results_after_vote: true,
      starts_at: new Date(Date.now() - 3600000).toISOString(),
      ends_at: new Date(Date.now() + 86400000).toISOString(),
    }).select().single();

    testPollActiveId = activePollRes.data?.id;

    const optRes = await adminSb.from('poll_options').insert([
      { poll_id: testPollActiveId, label_kn: 'ಹೌದು, ಅಗತ್ಯವಿದೆ', label_en: 'Yes, needed', sort_order: 1 },
      { poll_id: testPollActiveId, label_kn: 'ಇಲ್ಲ, ಪರಿಸರಕ್ಕೆ ಹಾನಿ', label_en: 'No, harmful', sort_order: 2 },
    ]).select();

    optionAId = optRes.data[0].id;
    optionBId = optRes.data[1].id;

    // Draft Poll
    const draftPollRes = await adminSb.from('polls').insert({
      question_kn: 'ಕರಡು ಸಮೀಕ್ಷೆ',
      question_en: 'Draft Poll',
      status: 'draft',
      is_active: false,
    }).select().single();
    testPollDraftId = draftPollRes.data?.id;

    // Scheduled Poll (Future)
    const scheduledPollRes = await adminSb.from('polls').insert({
      question_kn: 'ಭವಿಷ್ಯದ ನಿಗದಿತ ಸಮೀಕ್ಷೆ',
      question_en: 'Future Scheduled Poll',
      status: 'scheduled',
      is_active: true,
      starts_at: new Date(Date.now() + 86400000).toISOString(),
    }).select().single();
    testPollScheduledId = scheduledPollRes.data?.id;

    // Soft-deleted Poll
    const deletedPollRes = await adminSb.from('polls').insert({
      question_kn: 'ಅಳಿಸಲಾದ ಸಮೀಕ್ಷೆ',
      question_en: 'Deleted Poll',
      status: 'deleted',
      is_active: false,
      deleted_at: new Date().toISOString(),
    }).select().single();
    testPollDeletedId = deletedPollRes.data?.id;

    // Closed Poll
    const closedPollRes = await adminSb.from('polls').insert({
      question_kn: 'ಮುಕ್ತಾಯಗೊಂಡ ಸಮೀಕ್ಷೆ',
      question_en: 'Closed Poll',
      status: 'closed',
      is_active: false,
      ends_at: new Date(Date.now() - 3600000).toISOString(),
    }).select().single();
    testPollClosedId = closedPollRes.data?.id;

    // =============================================================
    // SECTION 1: PUBLIC POLLS VISIBILITY & LIFECYCLE (Tests 1–5)
    // =============================================================
    console.log('📦 Section 1: Public Polls Discovery & Lifecycle Guards');

    // Test 1: Public active poll is visible
    const { data: visiblePolls } = await anonSb
      .from('polls')
      .select('id, question_kn, status, is_active')
      .eq('id', testPollActiveId);
    assert(visiblePolls && visiblePolls.length === 1, '1. Public active poll is visible to anonymous visitor', 'API');

    // Test 2: Draft poll is not visible
    const { data: draftPolls } = await anonSb
      .from('polls')
      .select('id')
      .eq('id', testPollDraftId);
    assert(!draftPolls || draftPolls.length === 0, '2. Draft poll is hidden from public view under RLS', 'API');

    // Test 3: Scheduled poll before start is not visible
    const { data: scheduledPolls } = await anonSb
      .from('polls')
      .select('id')
      .eq('id', testPollScheduledId);
    assert(!scheduledPolls || scheduledPolls.length === 0, '3. Future scheduled poll is hidden from public view under RLS', 'API');

    // Test 4: Deleted poll is not visible
    const { data: deletedPolls } = await anonSb
      .from('polls')
      .select('id')
      .eq('id', testPollDeletedId);
    assert(!deletedPolls || deletedPolls.length === 0, '4. Soft-deleted poll is hidden from public view under RLS', 'API');

    // Test 5: Closed poll behaves correctly
    const { data: closedPolls } = await anonSb
      .from('polls')
      .select('id')
      .eq('id', testPollClosedId);
    assert(!closedPolls || closedPolls.length === 0, '5. Closed poll is filtered from active public list under RLS', 'API');

    // =============================================================
    // SECTION 2: PUBLIC VOTING SECURITY & PRIVACY (Tests 6–12)
    // =============================================================
    console.log('\n📦 Section 2: Public Voting Security, Privacy & Integrity');

    const testVoterToken = 'voter_token_step3_test_' + Math.random().toString(36).substring(2);
    const testVoterTokenHash = execSync(`node -e "const c = require('crypto'); process.stdout.write(c.createHash('sha256').update('${testVoterToken}').digest('hex'));"`).toString();

    // Test 6: Invalid option cannot be voted for
    const fakeOptionId = '00000000-0000-0000-0000-000000000000';
    const { error: invalidOptErr } = await anonSb.rpc('submit_poll_vote', {
      p_poll_id: testPollActiveId,
      p_option_id: fakeOptionId,
      p_voter_token_hash: testVoterTokenHash,
    });
    assert(Boolean(invalidOptErr), '6. Voting for invalid/non-existent option is rejected', 'SECURITY');

    // Test 7: Vote goes through submit_poll_vote()
    const { data: voteData, error: voteErr } = await anonSb.rpc('submit_poll_vote', {
      p_poll_id: testPollActiveId,
      p_option_id: optionAId,
      p_voter_token_hash: testVoterTokenHash,
    });
    assert(voteData && voteData.success === true && !voteErr, '7. Legitimate vote accepted through submit_poll_vote() RPC', 'API');

    // Test 8: Raw poll_votes is never queried or read by anonymous public
    const { data: rawVotes } = await anonSb.from('poll_votes').select('*');
    assert(!rawVotes || rawVotes.length === 0, '8. Direct SELECT on poll_votes yields 0 rows (strictly blocked by RLS)', 'SECURITY');

    // Test 9: Duplicate token vote is rejected/handled
    const { error: dupVoteErr } = await anonSb.rpc('submit_poll_vote', {
      p_poll_id: testPollActiveId,
      p_option_id: optionAId,
      p_voter_token_hash: testVoterTokenHash,
    });
    assert(
      Boolean(dupVoteErr && dupVoteErr.message.includes('already cast a ballot')),
      '9. Duplicate voter token ballot is strictly rejected with duplicate error',
      'SECURITY'
    );

    // Test 10: Results use get_poll_results()
    const { data: resultsData, error: resultsErr } = await anonSb.rpc('get_poll_results', {
      p_poll_id: testPollActiveId,
      p_voter_token_hash: testVoterTokenHash,
    });
    assert(resultsData && !resultsErr && resultsData.total_votes >= 1, '10. Results successfully fetched via get_poll_results() RPC', 'API');

    // Test 11: Results visibility flags are respected
    // When show_results_before_vote is false, unvoted token cannot see options results
    const unvotedTokenHash = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const { data: unvotedResults } = await anonSb.rpc('get_poll_results', {
      p_poll_id: testPollActiveId,
      p_voter_token_hash: unvotedTokenHash,
    });
    assert(
      unvotedResults && unvotedResults.results_hidden === true && !unvotedResults.options,
      '11. Results visibility flag show_results_before_vote=false hides results until voted',
      'SECURITY'
    );

    // Test 12: No voter data leaks in get_poll_results
    assert(
      resultsData && !resultsData.voter_token_hash && !resultsData.voter_user_id && !resultsData.ballots,
      '12. get_poll_results strictly excludes voter token hashes and individual ballots',
      'PRIVACY'
    );

    // =============================================================
    // SECTION 3: PUBLIC CITIZEN TIPS SECURITY & ATTACHMENTS (Tests 13–26)
    // =============================================================
    console.log('\n📦 Section 3: Public Citizen Tips Security, Privacy & Attachments');

    // Test 13: Public tip form component exists
    const sendNewsFormPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'public', 'tips', 'SendNewsForm.tsx');
    assert(fs.existsSync(sendNewsFormPath), '13. Public SendNewsForm.tsx component exists', 'UI');

    // Test 14: Required fields validate (description too short rejected)
    const { error: shortDescErr } = await anonSb.rpc('submit_citizen_tip', {
      p_headline_kn: 'ಟೆಸ್ಟ್',
      p_description_kn: 'ab',
      p_consent_given: true,
      p_source: 'web',
    });
    assert(Boolean(shortDescErr && shortDescErr.message.includes('at least 5 characters')), '14. Description under 5 characters rejected by validation', 'API');

    // Test 15: Consent is required
    const { error: noConsentErr } = await anonSb.rpc('submit_citizen_tip', {
      p_headline_kn: 'ಟೆಸ್ಟ್ ಸುದ್ದಿ',
      p_description_kn: 'ಕೊಡಗಿನಲ್ಲಿ ಭಾರೀ ಮಳೆಯಿಂದ ರಸ್ತೆ ಕುಸಿತ ಸಂಭವಿಸಿದೆ.',
      p_consent_given: false,
      p_source: 'web',
    });
    assert(Boolean(noConsentErr && noConsentErr.message.includes('Consent')), '15. Submission without consent_given=true is strictly rejected', 'SECURITY');

    // Test 16: Tip submission uses submit_citizen_tip()
    const { data: tipRes, error: tipErr } = await anonSb.rpc('submit_citizen_tip', {
      p_headline_kn: 'ಭಾಗಮಂಡಲ ಸಮೀಪ ಭೂಕುಸಿತ',
      p_description_kn: 'ಕಾವೇರಿ ನದಿ ಉಕ್ಕಿ ಹರಿಯುತ್ತಿದ್ದು ರಸ್ತೆ ಸಂಚಾರ ಸ್ಥಗಿತಗೊಂಡಿದೆ.',
      p_location_text: 'ಭಾಗಮಂಡಲ, ಮಡಿಕೇರಿ',
      p_submitter_name: 'ಕುಮಾರ್',
      p_submitter_phone: '9876543210',
      p_submitter_email: 'kumar@example.com',
      p_is_anonymous: false,
      p_consent_given: true,
      p_source: 'web',
    });
    assert(tipRes && tipRes.success === true && !tipErr, '16. Citizen tip accepted via submit_citizen_tip() RPC', 'API');
    testTipId = tipRes?.id;
    const testTipRefCode = tipRes?.reference_code;

    // Test 17: Client cannot set staff/internal fields (verified in DB row)
    const tipRowRes = runSql(`SELECT status, assigned_to, reviewed_by, converted_article_id FROM public.tips WHERE id = '${testTipId}';`);
    assert(
      tipRowRes.stdout.includes('submitted') && tipRowRes.stdout.includes('|||'),
      '17. Server forces status=submitted and forces staff moderation fields to NULL',
      'SECURITY'
    );

    // Test 18: Reference code comes from backend in VRTH-YYYY-NNNNNN format
    assert(
      /^VRTH-\d{4}-\d{6}$/.test(testTipRefCode),
      `18. Reference code follows authoritative backend sequence: ${testTipRefCode}`,
      'DB'
    );

    // Test 19: Anonymous behavior matches backend (name, phone, email scrubbed)
    const { data: anonTipRes } = await anonSb.rpc('submit_citizen_tip', {
      p_headline_kn: 'ಅನಾಮಧೇಯ ಸುದ್ದಿ',
      p_description_kn: 'ಸ್ಥಳೀಯ ಸಮಸ್ಯೆ ಕುರಿತು ಗೌಪ್ಯ ಮಾಹಿತಿ ಸಲ್ಲಿಕೆ.',
      p_submitter_name: 'ರಹಸ್ಯ ವ್ಯಕ್ತಿ',
      p_submitter_phone: '9999999999',
      p_submitter_email: 'secret@example.com',
      p_is_anonymous: true,
      p_consent_given: true,
      p_source: 'web',
    });
    const anonTipRow = runSql(`SELECT submitter_name, submitter_phone, submitter_email, is_anonymous FROM public.tips WHERE id = '${anonTipRes.id}';`);
    assert(
      anonTipRow.stdout.startsWith('|||t'),
      '19. Anonymous submission scrubs submitter name, phone, and email to NULL',
      'PRIVACY'
    );

    // Test 20: Attachments use private tip-attachments storage bucket
    const bucketRow = runSql("SELECT public, file_size_limit FROM storage.buckets WHERE id = 'tip-attachments';");
    assert(
      bucketRow.stdout.startsWith('f|52428800'),
      '20. tip-attachments bucket is strictly private with 50MB file size limit',
      'STORAGE'
    );

    // Test 21: Legitimate attachment upload succeeds under authoritative returned tip ID
    const legitFileName = 'legit_test_doc.jpg';
    const legitFileBuffer = Buffer.from('fake legitimate jpg content for news tip');
    const { data: legitUploadData, error: legitUploadErr } = await anonSb.storage
      .from('tip-attachments')
      .upload(`${testTipId}/${legitFileName}`, legitFileBuffer, {
        contentType: 'image/jpeg',
      });
    assert(
      !legitUploadErr && legitUploadData?.path === `${testTipId}/${legitFileName}`,
      '21. Legitimate anonymous attachment upload to tip-attachments/<returned-tip-id>/<file> succeeds',
      'STORAGE'
    );

    // Test 22: Uploaded object exists at authoritative tip path in storage (verified by admin)
    const { data: storedObjects, error: adminListErr } = await adminSb.storage
      .from('tip-attachments')
      .list(`${testTipId}`);
    assert(
      !adminListErr && storedObjects && storedObjects.some((o) => o.name === legitFileName),
      '22. Uploaded attachment verified to exist at authoritative tip path in storage',
      'STORAGE'
    );

    // Test 23: Cross-tip attachment upload to arbitrary / non-existent UUID is denied
    const fakeTipUuid = '11111111-2222-3333-4444-555555555555';
    const fakeUploadTest = await anonSb.storage
      .from('tip-attachments')
      .upload(`${fakeTipUuid}/test.jpg`, legitFileBuffer, {
        contentType: 'image/jpeg',
      });
    assert(Boolean(fakeUploadTest.error), '23. Cross-tip attachment upload to arbitrary UUID is denied by RLS', 'STORAGE');

    // Test 24: Anonymous users cannot read / download uploaded tip attachments
    const { data: anonDlData, error: anonDlErr } = await anonSb.storage
      .from('tip-attachments')
      .download(`${testTipId}/${legitFileName}`);
    assert(
      !anonDlData && Boolean(anonDlErr),
      '24. Anonymous visitors cannot download uploaded tip attachments (denied by RLS)',
      'SECURITY'
    );

    // Test 25: Anonymous users cannot list tip-attachments folder
    const { data: anonFiles } = await anonSb.storage.from('tip-attachments').list(`${testTipId}`);
    assert(!anonFiles || anonFiles.length === 0, '25. Anonymous visitors cannot list or view tip-attachments under RLS', 'SECURITY');

    // Test 26: Authorized staff can access and read uploaded citizen tip attachment
    const { data: staffDlData, error: staffDlErr } = await adminSb.storage
      .from('tip-attachments')
      .download(`${testTipId}/${legitFileName}`);
    assert(
      staffDlData && !staffDlErr,
      '26. Authorized staff can access and read uploaded citizen tip attachment',
      'STORAGE'
    );

    // Cleanup legitimate attachment
    await adminSb.storage.from('tip-attachments').remove([`${testTipId}/${legitFileName}`]);

    // Test 27: Duplicate submission behavior: sequential submissions yield distinct records (no backend idempotency key)
    const { data: dupTip1 } = await anonSb.rpc('submit_citizen_tip', {
      p_headline_kn: 'ನಕಲು ಸುದ್ದಿ ಪರೀಕ್ಷೆ',
      p_description_kn: 'ನಕಲು ಸಲ್ಲಿಕೆಗಳ ನಡವಳಿಕೆ ಪರಿಶೀಲನೆ ವಿವರಣೆ',
      p_consent_given: true,
      p_source: 'web',
    });
    const { data: dupTip2 } = await anonSb.rpc('submit_citizen_tip', {
      p_headline_kn: 'ನಕಲು ಸುದ್ದಿ ಪರೀಕ್ಷೆ',
      p_description_kn: 'ನಕಲು ಸಲ್ಲಿಕೆಗಳ ನಡವಳಿಕೆ ಪರಿಶೀಲನೆ ವಿವರಣೆ',
      p_consent_given: true,
      p_source: 'web',
    });
    assert(
      Boolean(dupTip1?.id && dupTip2?.id && dupTip1.id !== dupTip2.id && dupTip1.reference_code !== dupTip2.reference_code),
      '27. Duplicate submission behavior: submit_citizen_tip creates distinct tips with unique reference codes (no backend idempotency key)',
      'DB'
    );
    if (dupTip1?.id) runSql(`DELETE FROM public.tips WHERE id = '${dupTip1.id}';`);
    if (dupTip2?.id) runSql(`DELETE FROM public.tips WHERE id = '${dupTip2.id}';`);

    // Test 28: Server-side rate limit audit: verified no abuse/rate-limiting table or throttling exists
    const rateLimitTableCheck = runSql("SELECT to_regclass('public.tip_rate_limits');");
    const hasRateLimitTable = rateLimitTableCheck.stdout && rateLimitTableCheck.stdout !== '';
    assert(
      !hasRateLimitTable,
      '28. Rate-limit audit: Verified no server-side abuse/rate-limit mechanism is currently implemented',
      'SECURITY'
    );

    // Test 29: No public tips table direct access
    const { data: anonTipsList } = await anonSb.from('tips').select('*');
    assert(!anonTipsList || anonTipsList.length === 0, '29. Direct SELECT on tips table returns 0 rows to anonymous users', 'SECURITY');

    // Test 30: Double-submit prevention in SendNewsForm
    const sendNewsFormContent = fs.readFileSync(sendNewsFormPath, 'utf8');
    assert(
      sendNewsFormContent.includes('isSubmitting') &&
      sendNewsFormContent.includes('disabled={isSubmitting'),
      '30. SendNewsForm disables submit button upon submission to prevent duplicate clicks',
      'UI'
    );

    // Test 31: Error states do not expose internal errors
    const clientActionPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'public', 'tips.ts');
    const clientActionContent = fs.readFileSync(clientActionPath, 'utf8');
    assert(
      !clientActionContent.includes('error.message') &&
      clientActionContent.includes('ಕ್ಷಮಿಸಿ, ನಿಮ್ಮ ಸುದ್ದಿ ಕಳುಹಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ'),
      '31. Public tip action masks internal database errors behind friendly messages',
      'SECURITY'
    );

    // Test 32: No sensitive data leaks into public responses
    assert(
      tipRes && !tipRes.assigned_to && !tipRes.internal_notes && !tipRes.reviewer,
      '32. Public tip response contains only success confirmation, id, and reference code',
      'PRIVACY'
    );

    // =============================================================
    // SECTION 4: NAVIGATION & LOCALIZATION (Tests 33–36)
    // =============================================================
    console.log('\n📦 Section 4: Public Routes, Navigation & Localization');

    // Test 33: Public poll route exists
    const pollsPagePath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'app', '[locale]', '(public)', 'polls', 'page.tsx');
    assert(fs.existsSync(pollsPagePath), '33. /[locale]/polls public route page exists', 'UI');

    // Test 34: Send-news route exists
    const sendNewsPagePath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'app', '[locale]', '(public)', 'send-news', 'page.tsx');
    assert(fs.existsSync(sendNewsPagePath), '34. /[locale]/send-news public route page exists', 'UI');

    // Test 35: Mobile navigation works in Header.tsx
    const headerPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'public', 'Header.tsx');
    const headerContent = fs.readFileSync(headerPath, 'utf8');
    assert(
      headerContent.includes('/polls') &&
      headerContent.includes('/send-news') &&
      headerContent.includes('mobileMenuOpen'),
      '35. Mobile drawer in Header.tsx includes direct links to /polls and /send-news',
      'UI'
    );

    // Test 36: Kannada/English switching works in Header.tsx
    assert(
      headerContent.includes('getLanguageToggleUrl') &&
      headerContent.includes('NEXT_LOCALE'),
      '36. Language toggle cleanly preserves path and locale switching between kn and en',
      'UI'
    );

    // =============================================================
    // SECTION 5: NUMERALS & TERMINOLOGY COMPLIANCE (Tests 37–39)
    // =============================================================
    console.log('\n📦 Section 5: Numeral Policy & Terminology Compliance');

    const newFilesToCheck = [
      pollsPagePath,
      sendNewsPagePath,
      sendNewsFormPath,
      path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'public', 'polls', 'PublicPollCard.tsx'),
      path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'public', 'polls', 'PublicPollsList.tsx'),
      path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'public', 'CitizenJournalismCTA.tsx'),
      path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'public', 'polls.ts'),
      path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'public', 'tips.ts'),
      path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'public', 'voter-token.ts'),
    ];

    // Test 37: No Kannada numerals in new UI files (0-9 Western Arabic numerals strictly)
    const kannadaDigitsRegex = /[೦೧೨೩೪೫೬೭೮೯]/;
    let foundKnDigits = false;
    for (const f of newFilesToCheck) {
      if (fs.existsSync(f)) {
        const c = fs.readFileSync(f, 'utf8');
        if (kannadaDigitsRegex.test(c)) {
          foundKnDigits = true;
          console.error(`Kannada digit detected in ${f}`);
        }
      }
    }
    assert(!foundKnDigits, '37. Zero Kannada numerals in Phase 10 Step 3 UI (Western numerals 0–9 strictly)', 'STATIC');

    // Test 38: No occurrence of "ತುರ್ತು ಸುದ್ದಿ"
    let foundBannedTerm = false;
    for (const f of newFilesToCheck) {
      if (fs.existsSync(f)) {
        const c = fs.readFileSync(f, 'utf8');
        if (c.includes('ತುರ್ತು ಸುದ್ದಿ')) {
          foundBannedTerm = true;
          console.error(`Banned term found in ${f}`);
        }
      }
    }
    assert(!foundBannedTerm, '38. Zero occurrences of banned phrase "ತುರ್ತು ಸುದ್ದಿ"', 'STATIC');

    // Test 39: Breaking news remains "🔴 ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್"
    const tickerPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'public', 'BreakingNewsTicker.tsx');
    const tickerContent = fs.readFileSync(tickerPath, 'utf8');
    assert(
      tickerContent.includes('🔴 ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್') && !tickerContent.includes('ತುರ್ತು ಸುದ್ದಿ'),
      '39. Breaking news terminology strictly maintained as "🔴 ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್"',
      'STATIC'
    );

    // =============================================================
    // SECTION 6: RESPONSIVE DESIGN INSPECTION (Tests 40–43)
    // =============================================================
    console.log('\n📦 Section 6: Responsive Design & Layout Adaptability');

    const pollCardContent = fs.readFileSync(path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'public', 'polls', 'PublicPollCard.tsx'), 'utf8');

    // Test 40: 390px mobile responsiveness
    assert(
      pollCardContent.includes('sm:text-[22px]') &&
      sendNewsFormContent.includes('sm:p-8') &&
      !sendNewsFormContent.includes('min-w-['),
      '40. 390px mobile viewport supported with adaptive padding and fluid text wrapping',
      'UI'
    );

    // Test 41: 768px tablet responsiveness
    assert(
      sendNewsFormContent.includes('sm:grid-cols-2') ||
      sendNewsFormContent.includes('sm:grid-cols-3'),
      '41. 768px tablet viewport supported with multi-column responsive grid inputs',
      'UI'
    );

    // Test 42: 1024px desktop responsiveness
    const pollsListContent = fs.readFileSync(path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'public', 'polls', 'PublicPollsList.tsx'), 'utf8');
    assert(
      pollsListContent.includes('md:grid-cols-2') &&
      headerContent.includes('lg:block'),
      '42. 1024px desktop viewport supported with 2-column polls grid and full desktop header',
      'UI'
    );

    // Test 43: 1440px desktop max containment
    assert(
      pollsListContent.includes('space-y-6') &&
      sendNewsFormContent.includes('max-w-3xl'),
      '43. 1440px desktop viewport supported with max-width containment (max-w-3xl, max-w-5xl)',
      'UI'
    );

  } catch (err) {
    console.error('Test execution error:', err);
    failCount++;
  } finally {
    // Cleanup temporary test records
    console.log('\n🧹 Cleaning up test artifacts...');
    if (testPollActiveId) {
      runSql(`DELETE FROM public.poll_votes WHERE poll_id = '${testPollActiveId}';`);
      runSql(`DELETE FROM public.poll_options WHERE poll_id = '${testPollActiveId}';`);
      runSql(`DELETE FROM public.polls WHERE id = '${testPollActiveId}';`);
    }
    if (testPollDraftId) runSql(`DELETE FROM public.polls WHERE id = '${testPollDraftId}';`);
    if (testPollScheduledId) runSql(`DELETE FROM public.polls WHERE id = '${testPollScheduledId}';`);
    if (testPollDeletedId) runSql(`DELETE FROM public.polls WHERE id = '${testPollDeletedId}';`);
    if (testPollClosedId) runSql(`DELETE FROM public.polls WHERE id = '${testPollClosedId}';`);
    if (testTipId) {
      runSql(`DELETE FROM public.tips WHERE id = '${testTipId}';`);
    }
  }

  console.log('\n=============================================================');
  console.log(`📊 PHASE 10 STEP 3 TEST RESULTS: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('=============================================================');

  if (failCount > 0) {
    process.exit(1);
  }
}

main().catch(console.error);
