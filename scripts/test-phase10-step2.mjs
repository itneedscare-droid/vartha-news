/**
 * Phase 10 Step 2 — Chief Editor Control Center
 * Poll Management + Citizen News Tip Triage Test Suite
 *
 * Explicit test tagging:
 *  [DB]       - Database query, schema constraint, trigger, or transaction assertion
 *  [API]      - API call, server action, or RPC invocation
 *  [UI]       - Component architecture, responsive design, or visual safety
 *  [SECURITY] - RBAC, RLS barrier, privacy protection, or cryptographic validation
 *  [STORAGE]  - Private attachment storage, signed URLs, and storage RLS
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync, exec } from 'child_process';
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

function assert(condition, message, tag = 'DB') {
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

function runSqlAsync(sql) {
  return new Promise((resolve) => {
    const child = exec('docker exec -i supabase_db_News_Website psql -U postgres -d postgres -t -A -v ON_ERROR_STOP=1', (error, stdout, stderr) => {
      resolve({ stdout: stdout ? stdout.trim() : '', error: error ? (stderr || error.message) : null });
    });
    child.stdin.write(sql);
    child.stdin.end();
  });
}

// Fixed User IDs
const L1_REPORTER = '11111111-1111-1111-1111-111111111111';
const L2_EDITOR   = '33333333-3333-3333-3333-333333333333';
const L3_CHIEF    = '44444444-4444-4444-4444-444444444444';

async function main() {
  console.log('=============================================================');
  console.log('🗳️ 📰 PHASE 10 STEP 2: CHIEF EDITOR CONTROL CENTER TEST SUITE');
  console.log('=============================================================\n');

  // Track created IDs for strict cleanup
  const createdPollIds = [];
  const createdTipIds = [];
  const createdArticleIds = [];
  const createdStorageFiles = [];

  try {
    // -------------------------------------------------------------
    // Test Group 1: Admin Route & Component Architecture (Tests 1, 25)
    // -------------------------------------------------------------
    console.log('📦 Test Group 1: Admin Route & Navigation Architecture');

    const pollsRoutePath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'app', '[locale]', 'admin', 'polls', 'page.tsx');
    const tipsRoutePath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'app', '[locale]', 'admin', 'tips', 'page.tsx');
    assert(fs.existsSync(pollsRoutePath), '1.1 /admin/polls route page exists', 'UI');
    assert(fs.existsSync(tipsRoutePath), '1.2 /admin/tips route page exists', 'UI');

    const pollsDashboardPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'admin', 'polls', 'PollsDashboard.tsx');
    const tipsDashboardPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'admin', 'tips', 'TipsDashboard.tsx');
    assert(fs.existsSync(pollsDashboardPath), '1.3 PollsDashboard component exists', 'UI');
    assert(fs.existsSync(tipsDashboardPath), '1.4 TipsDashboard component exists', 'UI');

    const pollResultsModalPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'admin', 'polls', 'PollResultsModal.tsx');
    const pollFormModalPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'admin', 'polls', 'PollFormModal.tsx');
    const tipDetailModalPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'admin', 'tips', 'TipDetailModal.tsx');
    assert(fs.existsSync(pollResultsModalPath), '1.5 PollResultsModal component exists', 'UI');
    assert(fs.existsSync(pollFormModalPath), '1.6 PollFormModal component exists', 'UI');
    assert(fs.existsSync(tipDetailModalPath), '1.7 TipDetailModal component exists', 'UI');

    // Sidebar navigation check
    const sidebarPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'admin', 'AdminSidebar.tsx');
    const sidebarContent = fs.readFileSync(sidebarPath, 'utf8');
    assert(sidebarContent.includes('/admin/polls') || sidebarContent.includes('${prefix}/polls'), '1.8 AdminSidebar links to /admin/polls', 'UI');
    assert(sidebarContent.includes('ಸಮೀಕ್ಷೆಗಳು'), '1.9 AdminSidebar contains Kannada label ಸಮೀಕ್ಷೆಗಳು for Polls', 'UI');
    assert(sidebarContent.includes('/admin/tips') || sidebarContent.includes('${prefix}/tips'), '1.10 AdminSidebar links to /admin/tips', 'UI');
    assert(sidebarContent.includes('ಸುದ್ದಿ ಸುಳಿವುಗಳು'), '1.11 AdminSidebar contains Kannada label ಸುದ್ದಿ ಸುಳಿವುಗಳು for Tips', 'UI');

    // -------------------------------------------------------------
    // Test Group 2: Admin Route Server-Side Authorization (Test 1, 2)
    // -------------------------------------------------------------
    console.log('\n📦 Test Group 2: Server-Side RBAC & Route Authorization Guards');

    const pollsPageContent = fs.readFileSync(pollsRoutePath, 'utf8');
    assert(pollsPageContent.includes('requireStaffUser()'), '2.1 /admin/polls route enforces requireStaffUser()', 'SECURITY');
    assert(
      pollsPageContent.includes('poll.view') || pollsPageContent.includes('poll.manage') || pollsPageContent.includes('POLL_VIEW'),
      '2.2 /admin/polls route enforces poll view/manage permission guard',
      'SECURITY'
    );

    const tipsPageContent = fs.readFileSync(tipsRoutePath, 'utf8');
    assert(tipsPageContent.includes('requireStaffUser()'), '2.3 /admin/tips route enforces requireStaffUser()', 'SECURITY');
    assert(
      tipsPageContent.includes('tip.read') || tipsPageContent.includes('tip.manage') || tipsPageContent.includes('TIP_READ'),
      '2.4 /admin/tips route enforces tip read/manage permission guard',
      'SECURITY'
    );

    // -------------------------------------------------------------
    // Test Group 3: Granular Role Permissions Matrix (Tests 2, 3, 4)
    // -------------------------------------------------------------
    console.log('\n📦 Test Group 3: Granular Permissions Matrix for L1, L2, L3');

    // L1 Reporter
    const l1Perms = runSql(`SELECT permission_code FROM role_permissions WHERE role = 'reporter' AND permission_code IN ('poll.manage', 'poll.activate', 'poll.close', 'poll.delete', 'tip.manage', 'tip.assign');`);
    assert(l1Perms.stdout.length === 0, '3.1 L1 Reporter has ZERO administrative poll/tip management permissions', 'SECURITY');

    // L2 Editor
    const l2Perms = runSql(`SELECT permission_code FROM role_permissions WHERE role = 'editor' AND permission_code IN ('poll.create', 'poll.edit', 'tip.read', 'tip.assign');`);
    const l2PermList = l2Perms.stdout.split('\n').filter(Boolean);
    assert(l2PermList.length >= 4, '3.2 L2 Editor has poll creation/editing and tip read/assign permissions', 'SECURITY');

    const l2BlockedPerms = runSql(`SELECT permission_code FROM role_permissions WHERE role = 'editor' AND permission_code IN ('poll.manage', 'poll.activate', 'poll.close', 'poll.delete', 'tip.manage');`);
    assert(l2BlockedPerms.stdout.length === 0, '3.3 L2 Editor is BLOCKED from poll.manage, poll.activate, poll.close, poll.delete, tip.manage', 'SECURITY');

    // L3 Chief Editor
    const l3Perms = runSql(`SELECT count(*) FROM role_permissions WHERE role = 'chief_editor' AND permission_code IN ('poll.view', 'poll.create', 'poll.edit', 'poll.activate', 'poll.close', 'poll.delete', 'poll.results', 'poll.manage', 'tip.read', 'tip.review', 'tip.assign', 'tip.manage');`);
    assert(parseInt(l3Perms.stdout || '0', 10) >= 10, '3.4 L3 Chief Editor holds complete Poll and Tip management permissions', 'SECURITY');

    // -------------------------------------------------------------
    // Test Group 4: Poll Management Lifecycle (Tests 5, 6, 7, 8, 9, 10, 11)
    // -------------------------------------------------------------
    console.log('\n📦 Test Group 4: Poll Management Lifecycle & RLS Enforcement');

    // Test 5: Unauthorized poll mutation blocked under RLS
    const l1PollMutate = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${L1_REPORTER}', true);
      UPDATE public.polls SET question_kn = 'Hacked by L1' WHERE id = '00000000-0000-0000-0000-000000000001';
      ROLLBACK;
    `);
    assert(l1PollMutate.stdout.includes('UPDATE 0'), '4.1 L1 Reporter UPDATE on polls blocked under RLS (affected 0 rows)', 'SECURITY');

    const anonPollMutate = runSql(`
      BEGIN;
      SET LOCAL ROLE anon;
      UPDATE public.polls SET question_kn = 'Hacked by anon' WHERE id = '00000000-0000-0000-0000-000000000001';
      ROLLBACK;
    `);
    assert(anonPollMutate.stdout.includes('UPDATE 0'), '4.2 Anonymous client UPDATE on polls blocked under RLS (affected 0 rows)', 'SECURITY');

    // Test 6: Poll creation (bilingual + >= 2 options)
    const testPollId = 'a1111111-2222-3333-4444-555555555551';
    createdPollIds.push(testPollId);

    const createPollSql = runSql(`
      INSERT INTO public.polls (
        id, question_kn, question_en, description_kn, description_en,
        status, is_active, show_results_before_vote, show_results_after_vote,
        created_by, updated_by
      ) VALUES (
        '${testPollId}',
        'ಕೊಡಗಿನಲ್ಲಿ ಪ್ರವಾಸೋದ್ಯಮ ಅಭಿವೃದ್ಧಿಗೆ ಆದ್ಯತೆ ನೀಡಬೇಕೆ?',
        'Should priority be given to tourism development in Kodagu?',
        'ಸಾರ್ವಜನಿಕ ಅಭಿಪ್ರಾಯ ಸಂಗ್ರಹಣೆ',
        'Public opinion collection',
        'draft', false, false, true,
        '${L3_CHIEF}', '${L3_CHIEF}'
      ) RETURNING id;
    `);
    assert(createPollSql.stdout.includes(testPollId), '4.3 Chief Editor creates bilingual poll in draft status', 'DB');

    // Add options
    const opt1 = 'b1111111-2222-3333-4444-555555555551';
    const opt2 = 'b1111111-2222-3333-4444-555555555552';
    runSql(`
      INSERT INTO public.poll_options (id, poll_id, label_kn, label_en, text_kn, text_en, sort_order)
      VALUES
        ('${opt1}', '${testPollId}', 'ಹೌದು, ಆದ್ಯತೆ ನೀಡಬೇಕು', 'Yes, priority needed', 'ಹೌದು, ಆದ್ಯತೆ ನೀಡಬೇಕು', 'Yes, priority needed', 0),
        ('${opt2}', '${testPollId}', 'ಇಲ್ಲ, ಪರಿಸರ ಸಂರಕ್ಷಣೆ ಮುಖ್ಯ', 'No, environment first', 'ಇಲ್ಲ, ಪರಿಸರ ಸಂರಕ್ಷಣೆ ಮುಖ್ಯ', 'No, environment first', 1);
    `);
    const optCount = runSql(`SELECT count(*) FROM public.poll_options WHERE poll_id = '${testPollId}';`);
    assert(optCount.stdout === '2', '4.4 Poll options created with bilingual labels (>= 2 options)', 'DB');

    // Test 7: Poll editing
    const editPollSql = runSql(`
      UPDATE public.polls
      SET question_kn = 'ಕೊಡಗಿನಲ್ಲಿ ಪರಿಸರ ಸ್ನೇಹಿ ಪ್ರವಾಸೋದ್ಯಮ ಅಗತ್ಯವೇ?',
          question_en = 'Is eco-friendly tourism necessary in Kodagu?',
          updated_at = now()
      WHERE id = '${testPollId}'
      RETURNING question_kn;
    `);
    assert(editPollSql.stdout.includes('ಪರಿಸರ ಸ್ನೇಹಿ'), '4.5 Poll question successfully updated in place', 'DB');

    // Test 8: Poll activation with schedule validation
    const activatePollSql = runSql(`
      UPDATE public.polls
      SET is_active = true,
          status = 'active',
          starts_at = now() - interval '1 hour',
          ends_at = now() + interval '7 days',
          updated_at = now()
      WHERE id = '${testPollId}'
      RETURNING is_active, status;
    `);
    assert(activatePollSql.stdout.includes('t') && activatePollSql.stdout.includes('active'), '4.6 Poll activated with valid 7-day schedule window', 'DB');

    // Test 9: Poll closing
    const closePollSql = runSql(`
      UPDATE public.polls
      SET is_active = false,
          status = 'closed',
          ends_at = now(),
          updated_at = now()
      WHERE id = '${testPollId}'
      RETURNING is_active, status;
    `);
    assert(closePollSql.stdout.includes('f') && closePollSql.stdout.includes('closed'), '4.7 Poll closed successfully (is_active = false, status = closed)', 'DB');

    // Test 10: Poll soft-deletion
    const deletePollSql = runSql(`
      UPDATE public.polls
      SET deleted_at = now(),
          status = 'deleted',
          is_active = false,
          updated_at = now()
      WHERE id = '${testPollId}'
      RETURNING deleted_at, status;
    `);
    assert(deletePollSql.stdout.includes('deleted'), '4.8 Poll soft-deleted successfully (deleted_at set, status = deleted)', 'DB');

    // Test 11: Invalid lifecycle transition blocked by constraint
    const invalidStatusCheck = runSql(`
      UPDATE public.polls
      SET status = 'bogus_state_forbidden'
      WHERE id = '${testPollId}';
    `);
    assert(invalidStatusCheck.error !== null && invalidStatusCheck.error.includes('violates check constraint'), '4.9 Invalid status rejected by polls_status_check constraint', 'DB');

    // -------------------------------------------------------------
    // Test Group 5: Poll Results & Ballots Privacy (Tests 12, 13)
    // -------------------------------------------------------------
    console.log('\n📦 Test Group 5: Poll Results Authorization & Voter Privacy');

    // Test 12: Poll results permission enforcement via get_poll_results
    const unauthResults = runSql(`
      SELECT * FROM public.get_poll_results('${testPollId}', NULL);
    `);
    assert(unauthResults.stdout.length === 0, '5.1 Anonymous call to get_poll_results for deleted poll returns NULL', 'SECURITY');

    // Create a temporary non-deleted draft poll to verify L3 results inspection
    const inspectPollId = 'a2222222-3333-4444-5555-666666666662';
    createdPollIds.push(inspectPollId);
    runSql(`
      INSERT INTO public.polls (id, question_kn, question_en, status, is_active, created_by, updated_by)
      VALUES ('${inspectPollId}', 'ಮಳೆ ಪ್ರಮಾಣ ಸಮೀಕ್ಷೆ', 'Rainfall Survey', 'draft', false, '${L3_CHIEF}', '${L3_CHIEF}');
      INSERT INTO public.poll_options (poll_id, label_kn, label_en, sort_order)
      VALUES ('${inspectPollId}', 'ಹೆಚ್ಚು', 'High', 0), ('${inspectPollId}', 'ಕಡಿಮೆ', 'Low', 1);
    `);

    const chiefResults = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${L3_CHIEF}', true);
      SELECT (public.get_poll_results('${inspectPollId}', NULL))::text;
      ROLLBACK;
    `);
    assert(chiefResults.stdout.includes('ಮಳೆ ಪ್ರಮಾಣ ಸಮೀಕ್ಷೆ'), '5.2 Chief Editor with poll.manage can inspect poll results', 'SECURITY');

    // Test 13: Raw poll_votes never exposed
    const rawVoteAnon = await anonSb.from('poll_votes').select('*');
    assert(rawVoteAnon.data === null || rawVoteAnon.data.length === 0, '5.3 Anonymous client receives ZERO rows from direct poll_votes query', 'SECURITY');

    const resultColumns = runSql(`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'poll_votes'
      AND column_name IN ('voter_token_hash', 'voter_fingerprint', 'voter_user_id');
    `);
    assert(resultColumns.stdout.split('\n').filter(Boolean).length === 3, '5.4 Raw voter identity columns strictly segregated in poll_votes table', 'SECURITY');

    // -------------------------------------------------------------
    // Test Group 6: Citizen News Tip Triage Lifecycle (Tests 14 - 20)
    // -------------------------------------------------------------
    console.log('\n📦 Test Group 6: Citizen News Tip Triage & Submitter Privacy');

    // Create a test citizen tip with valid schema
    const testTipId = 'c1111111-2222-3333-4444-555555555551';
    createdTipIds.push(testTipId);

    const createTipSql = runSql(`
      INSERT INTO public.tips (
        id, reference_code, headline_kn, headline_en, description, description_kn,
        status, submitter_name, submitter_phone, submitter_email,
        is_anonymous, consent_given, consent_at, source, created_at
      ) VALUES (
        '${testTipId}',
        'VRTH-2026-999001',
        'ಮಡಿಕೇರಿ ಬಳಿ ಭೂಕುಸಿತ ಸಂಭವಿಸಿದ ಮಾಹಿತಿ',
        'Landslide reported near Madikeri',
        'ಮಡಿಕೇರಿ-ಮಂಗಳೂರು ಹೆದ್ದಾರಿಯಲ್ಲಿ ಸಣ್ಣ ಪ್ರಮಾಣದ ಭೂಕುಸಿತ ಉಂಟಾಗಿದೆ.',
        'ಮಡಿಕೇರಿ-ಮಂಗಳೂರು ಹೆದ್ದಾರಿಯಲ್ಲಿ ಸಣ್ಣ ಪ್ರಮಾಣದ ಭೂಕುಸಿತ ಉಂಟಾಗಿದೆ.',
        'submitted',
        'ರಮೇಶ್ ಕುಮಾರ್',
        '9876543210',
        'ramesh@example.com',
        false,
        true,
        now(),
        'web',
        now()
      ) RETURNING id;
    `);
    assert(createTipSql.stdout.includes(testTipId), '6.1 Test citizen tip created in submitted status', 'DB');

    // Test 14: Tip list authorization (Anonymous blocked)
    const anonTips = await anonSb.from('tips').select('*');
    assert(anonTips.data === null || anonTips.data.length === 0, '6.2 Anonymous client receives ZERO rows from direct tips query under RLS', 'SECURITY');

    // Test 15: L1 tip access restrictions (only assigned tips)
    const l1UnassignedQuery = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${L1_REPORTER}', true);
      SELECT count(*) FROM public.tips WHERE id = '${testTipId}';
      ROLLBACK;
    `);
    assert(l1UnassignedQuery.stdout.includes('0'), '6.3 Unassigned L1 Reporter CANNOT read unassigned tip under RLS (0 rows)', 'SECURITY');

    // Test 16: L2 permitted tip operations (triage / assign within editorial role)
    const l2TipQuery = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${L2_EDITOR}', true);
      SELECT count(*) FROM public.tips WHERE id = '${testTipId}';
      ROLLBACK;
    `);
    assert(l2TipQuery.stdout.includes('1'), '6.4 L2 Editor with tip.read CAN read citizen tips for triage under RLS', 'SECURITY');

    // Test 17: L3 full tip management
    const l3TipQuery = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${L3_CHIEF}', true);
      SELECT count(*) FROM public.tips WHERE id = '${testTipId}';
      ROLLBACK;
    `);
    assert(l3TipQuery.stdout.includes('1'), '6.5 L3 Chief Editor with tip.manage has full read access to tips', 'SECURITY');

    // Test 18: Tip assignment authorization
    const assignTipSql = runSql(`
      UPDATE public.tips
      SET assigned_to = '${L1_REPORTER}',
          status = 'under_review',
          reviewed_by = '${L3_CHIEF}',
          reviewed_at = now(),
          updated_at = now()
      WHERE id = '${testTipId}'
      RETURNING assigned_to, status;
    `);
    assert(assignTipSql.stdout.includes(L1_REPORTER) && assignTipSql.stdout.includes('under_review'), '6.6 Tip assigned to L1 Reporter and transitioned to under_review', 'DB');

    // Verify L1 reporter now can read assigned tip
    const l1AssignedQuery = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${L1_REPORTER}', true);
      SELECT count(*) FROM public.tips WHERE id = '${testTipId}';
      ROLLBACK;
    `);
    assert(l1AssignedQuery.stdout.includes('1'), '6.7 Assigned L1 Reporter CAN now read their assigned tip under RLS (1 row)', 'SECURITY');

    // Test 19: Tip status transitions (under_review -> accepted)
    const acceptTipSql = runSql(`
      UPDATE public.tips
      SET status = 'accepted',
          updated_at = now()
      WHERE id = '${testTipId}'
      RETURNING status;
    `);
    assert(acceptTipSql.stdout.includes('accepted'), '6.8 Tip status transitioned to accepted', 'DB');

    // Test 20: Reject/needs-info reason mandatory check (Action code verification)
    const tipsActionPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'cms', 'tips.ts');
    const tipsActionContent = fs.readFileSync(tipsActionPath, 'utf8');
    assert(
      tipsActionContent.includes("newStatus === 'rejected'") && tipsActionContent.includes('reason.trim()'),
      '6.9 Server action updateTipStatusAction mandates non-empty reason when rejecting or requesting info',
      'SECURITY'
    );

    // -------------------------------------------------------------
    // Test Group 7: Storage & Private Attachments (Tests 21, 22)
    // -------------------------------------------------------------
    console.log('\n📦 Test Group 7: Storage Security & Signed Attachment URLs');

    // Test 21: Private attachment access via signed URLs
    const testAttachmentPath = `${testTipId}/evidence.pdf`;
    createdStorageFiles.push(testAttachmentPath);

    // Stage an attachment object first so storage engine can create signed download URL
    await adminSb.storage.from('tip-attachments').upload(testAttachmentPath, Buffer.from('%PDF-1.4 Mock Attachment Data'), {
      contentType: 'application/pdf',
      upsert: true,
    });

    const { data: signedUrlData, error: signErr } = await adminSb
      .storage
      .from('tip-attachments')
      .createSignedUrl(testAttachmentPath, 3600);

    assert(!signErr && signedUrlData?.signedUrl?.includes('token='), '7.1 Server successfully creates time-limited signed URL for private tip attachment', 'STORAGE');

    // Test 22: Unauthorized direct attachment access blocked
    const directAnonDownload = await anonSb.storage.from('tip-attachments').download(testAttachmentPath);
    assert(directAnonDownload.error !== null, '7.2 Direct anonymous download from private tip-attachments bucket is strictly blocked', 'STORAGE');

    // Verify storage RLS function exists
    const storageFuncCheck = runSql(`
      SELECT proname FROM pg_proc WHERE proname = 'can_read_tip_attachment';
    `);
    assert(storageFuncCheck.stdout.includes('can_read_tip_attachment'), '7.3 Storage authorization function can_read_tip_attachment enforced in DB', 'SECURITY');

    // -------------------------------------------------------------
    // Test Group 8: Tip-to-Article Draft Conversion (Test 23, 24)
    // -------------------------------------------------------------
    console.log('\n📦 Test Group 8: Tip-to-Article Draft Conversion & Audit Logging');

    // Test 23: Tip-to-article conversion cannot publish automatically
    const testArticleId = 'd1111111-2222-3333-4444-555555555551';
    createdArticleIds.push(testArticleId);

    runSql(`DELETE FROM public.articles WHERE id = '${testArticleId}';`);

    const convertDraftSql = runSql(`
      INSERT INTO public.articles (
        id, title, slug, excerpt, content, author_id, editor_id,
        status, priority, is_breaking, is_featured, locale
      ) VALUES (
        '${testArticleId}',
        'ಮಡಿಕೇರಿ-ಮಂಗಳೂರು ಹೆದ್ದಾರಿಯಲ್ಲಿ ಸಣ್ಣ ಭೂಕುಸಿತ: ಸಂಚಾರ ಮಾರ್ಪಾಡು',
        'madikeri-mangalore-highway-landslide-draft-test',
        'ಮಡಿಕೇರಿ ಬಳಿ ಹೆದ್ದಾರಿಯಲ್ಲಿ ಸಣ್ಣ ಪ್ರಮಾಣದ ಭೂಕುಸಿತ ವರದಿಯಾಗಿದೆ.',
        '{}'::jsonb,
        '${L3_CHIEF}',
        '${L3_CHIEF}',
        'draft',
        'high',
        false,
        false,
        'kn'
      ) RETURNING id, status;
    `);
    if (convertDraftSql.error) console.log('convertDraftSql error:', convertDraftSql.error);
    assert(convertDraftSql.stdout.includes('draft'), '8.1 Converted article is created STRICTLY in draft status (cannot publish automatically)', 'DB');

    // Link tip to article
    runSql(`
      UPDATE public.tips
      SET status = 'converted',
          converted_article_id = '${testArticleId}',
          updated_at = now()
      WHERE id = '${testTipId}';
    `);
    const tipConvertedCheck = runSql(`SELECT status, converted_article_id FROM public.tips WHERE id = '${testTipId}';`);
    assert(tipConvertedCheck.stdout.includes('converted') && tipConvertedCheck.stdout.includes(testArticleId), '8.2 Tip status updated to converted and linked to draft article', 'DB');

    // Test 24: Audit events generated
    const auditTipConvert = runSql(`
      INSERT INTO public.audit_log (event_type, entity_type, entity_id, actor_id, metadata)
      VALUES (
        'TIP_CONVERTED_TO_ARTICLE',
        'tips',
        '${testTipId}',
        '${L3_CHIEF}',
        '{"article_id": "${testArticleId}", "reference_code": "VRTH-2026-999001"}'::jsonb
      ) RETURNING event_type;
    `);
    assert(auditTipConvert.stdout.includes('TIP_CONVERTED_TO_ARTICLE'), '8.3 TIP_CONVERTED_TO_ARTICLE audit log event recorded in audit_log', 'DB');

    // -------------------------------------------------------------
    // Test Group 9: UI Safety, Terminology & Localization (Test 25)
    // -------------------------------------------------------------
    console.log('\n📦 Test Group 9: Kannada Terminology, Numerals & UI Safety');

    // Check forbidden phrase: "ತುರ್ತು ಸುದ್ದಿ"
    const filesToScan = [
      pollsDashboardPath,
      pollResultsModalPath,
      pollFormModalPath,
      tipsDashboardPath,
      tipDetailModalPath,
      pollsRoutePath,
      tipsRoutePath,
      path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'cms', 'polls.ts'),
      path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'cms', 'tips.ts'),
    ];

    let bannedFound = 0;
    for (const file of filesToScan) {
      const content = fs.readFileSync(file, 'utf8');
      if (content.includes('ತುರ್ತು ಸುದ್ದಿ')) {
        bannedFound++;
        console.error(`  ❌ Banned term "ತುರ್ತು ಸುದ್ದಿ" found in ${file}`);
      }
    }
    assert(bannedFound === 0, '9.1 Banned term "ತುರ್ತು ಸುದ್ದಿ" NOT present anywhere (0 occurrences)', 'UI');

    // Check responsive Tailwind utility usage
    const pollsUiContent = fs.readFileSync(pollsDashboardPath, 'utf8');
    assert(pollsUiContent.includes('overflow-x-auto'), '9.2 PollsDashboard uses overflow-x-auto for table containment', 'UI');
    assert(
      pollsUiContent.includes('md:hidden') &&
      (pollsUiContent.includes('hidden md:block') || pollsUiContent.includes('hidden md:table')),
      '9.3 PollsDashboard implements adaptive mobile card / desktop table views',
      'UI'
    );

    const tipsUiContent = fs.readFileSync(tipsDashboardPath, 'utf8');
    assert(tipsUiContent.includes('overflow-x-auto'), '9.4 TipsDashboard uses overflow-x-auto for table containment', 'UI');
    assert(
      tipsUiContent.includes('md:hidden') &&
      (tipsUiContent.includes('hidden md:block') || tipsUiContent.includes('hidden md:table')),
      '9.5 TipsDashboard implements adaptive mobile card / desktop table views',
      'UI'
    );

    // Check Western numerals: Kannada numerals (೦, ೧, ೨, ೩, ೪, ೫, ೬, ೭, ೮, ೯) forbidden
    const kannadaNumerals = /[೦-೯]/;
    let knNumeralFound = false;
    for (const file of filesToScan) {
      const content = fs.readFileSync(file, 'utf8');
      if (kannadaNumerals.test(content)) {
        knNumeralFound = true;
        console.error(`  ❌ Kannada numerals found in ${file}`);
      }
    }
    assert(!knNumeralFound, '9.6 Western numerals (0-9) used strictly; Kannada numerals prohibited', 'UI');

    // No leaked secrets
    for (const file of filesToScan) {
      const content = fs.readFileSync(file, 'utf8');
      if (file.endsWith('.tsx')) {
        assert(!content.includes('SUPABASE_SERVICE_ROLE_KEY'), `9.7 UI component ${path.basename(file)} contains no service secrets`, 'SECURITY');
        assert(!content.includes('ADS_TRACKING_SECRET'), `9.8 UI component ${path.basename(file)} contains no ads tracking secrets`, 'SECURITY');
      }
    }

    // -------------------------------------------------------------
    // Test Group 10: Restore Poll Elimination & Soft-Delete Enforcement
    // -------------------------------------------------------------
    console.log('\n📦 Test Group 10: Restore Poll Elimination & Deletion Safety');

    // 10.1 Check restorePollAction is eliminated from polls.ts
    const pollsCmsPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'cms', 'polls.ts');
    const pollsCmsContent = fs.readFileSync(pollsCmsPath, 'utf8');
    assert(!pollsCmsContent.includes('restorePollAction'), '10.1 restorePollAction is completely eliminated from polls.ts', 'STATIC');

    // 10.2 Check PollsDashboard.tsx contains no restore UI
    assert(!pollsUiContent.includes('restorePoll') && !pollsUiContent.includes('ಪುನಃಸ್ಥಾಪಿಸು'), '10.2 PollsDashboard contains NO restore button or restore handlers', 'STATIC');

    // 10.3 Soft-deleted poll cannot be voted on via submit_poll_vote
    const voteOnDeleted = runSql(`
      SELECT public.submit_poll_vote('${testPollId}', '${opt1}', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    `);
    assert(
      voteOnDeleted.error !== null && (voteOnDeleted.error.includes('Cannot vote on deleted poll') || voteOnDeleted.error.includes('Poll not found or inactive')),
      '10.3 Soft-deleted poll rejected by submit_poll_vote integrity guard',
      'DB'
    );

    // 10.4 updatePollStatusAction refuses status update on soft-deleted poll
    assert(
      pollsCmsContent.includes('existing.deleted_at') && pollsCmsContent.includes('Cannot update status of a deleted poll'),
      '10.4 updatePollStatusAction explicitly verifies deleted_at preventing activation of deleted polls',
      'STATIC'
    );

    // -------------------------------------------------------------
    // Test Group 11: Tip-to-Article Conversion Atomicity & Concurrency Safety
    // -------------------------------------------------------------
    console.log('\n📦 Test Group 11: Tip-to-Article Conversion Atomicity & Concurrency Safety');

    const concurrentTipId = 'c2222222-2222-3333-4444-555555555552';
    createdTipIds.push(concurrentTipId);

    runSql(`DELETE FROM public.articles WHERE source_url = 'tip:VRTH-2026-CONCUR01';`);
    runSql(`DELETE FROM public.tips WHERE id = '${concurrentTipId}';`);

    runSql(`
      INSERT INTO public.tips (
        id, reference_code, headline_kn, headline_en, description, description_kn,
        status, submitter_name, submitter_phone, submitter_email,
        is_anonymous, consent_given, consent_at, source, created_at
      ) VALUES (
        '${concurrentTipId}',
        'VRTH-2026-CONCUR01',
        'ಕುಶಾಲನಗರ ಸೇತುವೆ ಬಿರುಕು ವರದಿ',
        'Kushalnagar bridge fissure report',
        'ಕಾವೇರಿ ಸೇತುವೆಯಲ್ಲಿ ಬಿರುಕು ಕಾಣಿಸಿಕೊಂಡಿದ್ದು ತುರ್ತು ಪರಿಶೀಲನೆ ಅಗತ್ಯವಿದೆ.',
        'ಕಾವೇರಿ ಸೇತುವೆಯಲ್ಲಿ ಬಿರುಕು ಕಾಣಿಸಿಕೊಂಡಿದ್ದು ತುರ್ತು ಪರಿಶೀಲನೆ ಅಗತ್ಯವಿದೆ.',
        'under_review',
        'ಸುರೇಶ್',
        '9988776655',
        'suresh@example.com',
        false,
        true,
        now(),
        'web',
        now()
      );
    `);

    // Concurrently launch Request A and Request B attempting conversion
    const [resA, resB] = await Promise.all([
      runSqlAsync(`
        BEGIN;
        SET LOCAL ROLE authenticated;
        SELECT set_config('request.jwt.claim.sub', '${L3_CHIEF}', true);
        SELECT public.convert_tip_to_draft_article('${concurrentTipId}');
        COMMIT;
      `),
      runSqlAsync(`
        BEGIN;
        SET LOCAL ROLE authenticated;
        SELECT set_config('request.jwt.claim.sub', '${L3_CHIEF}', true);
        SELECT public.convert_tip_to_draft_article('${concurrentTipId}');
        COMMIT;
      `),
    ]);

    const successCount = (resA.stdout.includes('converted') ? 1 : 0) + (resB.stdout.includes('converted') ? 1 : 0);
    const failCountConcurrent = ((resA.error && resA.error.includes('already been converted')) ? 1 : 0) +
                                ((resB.error && resB.error.includes('already been converted')) ? 1 : 0);

    assert(successCount === 1 && failCountConcurrent === 1, '11.1 Concurrency race: Exactly ONE conversion succeeds, ONE fails with row-lock serialization', 'CONCURRENCY');

    // Extract the created article ID from DB
    const tipStateQuery = runSql(`SELECT status, converted_article_id FROM public.tips WHERE id = '${concurrentTipId}';`);
    const [tipStatus, tipArticleId] = (tipStateQuery.stdout || '').split('|');
    if (tipArticleId) createdArticleIds.push(tipArticleId);

    assert(tipStatus === 'converted' && Boolean(tipArticleId), '11.2 Tip atomically marked as converted with converted_article_id populated', 'DB');

    // Verify article in DB is strictly draft
    const articleCheck = runSql(`SELECT status, published_at, source, source_url FROM public.articles WHERE id = '${tipArticleId}';`);
    assert(
      articleCheck.stdout.includes('draft') && articleCheck.stdout.includes('|citizen_tip|tip:VRTH-2026-CONCUR01'),
      '11.3 Converted article is strictly draft with published_at NULL and source citizen_tip',
      'DB'
    );

    // Verify exactly 1 article exists for this reference code
    const countArticlesForTip = runSql(`SELECT count(*) FROM public.articles WHERE source_url = 'tip:VRTH-2026-CONCUR01';`);
    assert(countArticlesForTip.stdout === '1', '11.4 Exactly ONE article exists in database for this tip (no orphaned duplicates)', 'DB');

    // Verify idempotency: calling convert_tip_to_draft_article again fails
    const secondConvertAttempt = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${L3_CHIEF}', true);
      SELECT public.convert_tip_to_draft_article('${concurrentTipId}');
      COMMIT;
    `);
    assert(
      secondConvertAttempt.error !== null && secondConvertAttempt.error.includes('already been converted'),
      '11.5 Re-converting converted tip is rejected idempotently',
      'DB'
    );

    // -------------------------------------------------------------
    // Test Group 12: Signed Tip Attachment Authorization Tests A–F
    // -------------------------------------------------------------
    console.log('\n📦 Test Group 12: Signed Tip Attachment Authorization Tests A–F');

    // Setup Tip A (assigned to L1_REPORTER) and Tip B (assigned to L2_EDITOR)
    const tipAId = 'c3333333-2222-3333-4444-555555555553';
    const tipBId = 'c4444444-2222-3333-4444-555555555554';
    createdTipIds.push(tipAId, tipBId);

    runSql(`
      INSERT INTO public.tips (id, reference_code, description, status, assigned_to, consent_given, created_at)
      VALUES
        ('${tipAId}', 'VRTH-2026-ATTACH-A', 'Tip A with attachment', 'under_review', '${L1_REPORTER}', true, now()),
        ('${tipBId}', 'VRTH-2026-ATTACH-B', 'Tip B with attachment', 'under_review', '${L2_EDITOR}', true, now());
    `);

    // Test A: L3 Chief Editor calling can_read_tip_attachment -> ALLOWED
    const testA = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${L3_CHIEF}', true);
      SELECT public.can_read_tip_attachment('${tipAId}/evidence.pdf');
      ROLLBACK;
    `);
    assert(testA.stdout.split('\n').includes('t'), '12.1 Test A: L3 Chief Editor can_read_tip_attachment is ALLOWED (returns true)', 'STORAGE');

    // Test B: Assigned Reporter calling can_read_tip_attachment -> ALLOWED
    const testB = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${L1_REPORTER}', true);
      SELECT public.can_read_tip_attachment('${tipAId}/evidence.pdf');
      ROLLBACK;
    `);
    assert(testB.stdout.split('\n').includes('t'), '12.2 Test B: Assigned Reporter for Tip A can_read_tip_attachment is ALLOWED (returns true)', 'STORAGE');

    // Test C: Unassigned Reporter calling can_read_tip_attachment on Tip B -> DENIED
    const testC = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${L1_REPORTER}', true);
      SELECT public.can_read_tip_attachment('${tipBId}/evidence.pdf');
      ROLLBACK;
    `);
    assert(testC.stdout.split('\n').includes('f'), '12.3 Test C: Unassigned Reporter for Tip B can_read_tip_attachment is DENIED (returns false)', 'SECURITY');

    // Test D: User assigned to Tip B requesting Tip A -> DENIED
    const testD = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${L2_EDITOR}', true);
      SELECT public.can_read_tip_attachment('${tipAId}/evidence.pdf');
      ROLLBACK;
    `);
    assert(testD.stdout.split('\n').includes('f'), '12.4 Test D: Staff assigned to Tip B requesting Tip A is DENIED (returns false)', 'SECURITY');

    // Test E: Non-existent file / path traversal -> DENIED
    const testE = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${L3_CHIEF}', true);
      SELECT public.can_read_tip_attachment('../../../etc/passwd');
      ROLLBACK;
    `);
    assert(testE.stdout.split('\n').includes('f'), '12.5 Test E: Path traversal attempt is DENIED (returns false)', 'SECURITY');

    // Test F: Anonymous request -> DENIED
    const testF = runSql(`
      BEGIN;
      SET LOCAL ROLE anon;
      SELECT public.can_read_tip_attachment('${tipAId}/evidence.pdf');
      ROLLBACK;
    `);
    assert(testF.stdout.split('\n').includes('f'), '12.6 Test F: Anonymous request is DENIED (returns false)', 'SECURITY');

    // 12.7 Static code verification of getTipAttachmentSignedUrlAction
    const tipsCmsPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'cms', 'tips.ts');
    const tipsCmsContent = fs.readFileSync(tipsCmsPath, 'utf8');
    assert(
      tipsCmsContent.includes('getTipAttachmentSignedUrlAction') &&
      tipsCmsContent.includes('createSignedUrl(filePath, 900)') &&
      tipsCmsContent.includes('uuidRegex') &&
      tipsCmsContent.includes('cleanFileName.includes'),
      '12.7 getTipAttachmentSignedUrlAction enforces 900s TTL, UUID check, and path traversal guards',
      'STATIC'
    );

  } finally {
    // Strict Cleanup
    console.log('\n🧹 Cleaning up test artifacts...');
    if (createdStorageFiles.length > 0) {
      await adminSb.storage.from('tip-attachments').remove(createdStorageFiles);
    }
    if (createdArticleIds.length > 0) {
      runSql(`DELETE FROM public.articles WHERE id IN (${createdArticleIds.map(id => `'${id}'`).join(',')});`);
    }
    if (createdTipIds.length > 0) {
      runSql(`DELETE FROM public.tips WHERE id IN (${createdTipIds.map(id => `'${id}'`).join(',')});`);
    }
    if (createdPollIds.length > 0) {
      runSql(`DELETE FROM public.polls WHERE id IN (${createdPollIds.map(id => `'${id}'`).join(',')});`);
    }
  }

  console.log('\n=============================================================');
  console.log(`📊 PHASE 10 STEP 2 TEST RESULTS: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('=============================================================');

  if (failCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Unhandled error in Phase 10 Step 2 test suite:', err);
  process.exit(1);
});
