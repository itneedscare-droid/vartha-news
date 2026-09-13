/**
 * Phase 10 Step 1: Database Foundation, RBAC, RLS & Security Suite
 * (Polls & Citizen News Tips - Comprehensive Hardening Pass)
 *
 * Explicit test tagging:
 *  [DB]      - Direct PostgreSQL query/constraint/trigger assertion
 *  [API]     - Live Supabase Client / RPC / RLS network call assertion
 *  [STORAGE] - Supabase Storage bucket / RLS objects assertion
 *  [STATIC]  - Schema definition / fixed search_path inspection
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

process.removeAllListeners('warning');

// Load environment variables from apps/web/.env.local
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

function assert(condition, message, category = 'DB') {
  if (condition) {
    passCount++;
    console.log(`  ✅ [${category}] PASS: ${message}`);
  } else {
    failCount++;
    console.error(`  ❌ [${category}] FAIL: ${message}`);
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

function runSqlLastLine(sql) {
  const res = runSql(sql);
  if (res.error) return { stdout: '', error: res.error };
  const lines = res.stdout.split('\n').map(l => l.trim()).filter(Boolean);
  return { stdout: lines[lines.length - 1] || '', error: null, fullStdout: res.stdout };
}

function runSqlAsUser(userId, query) {
  const sql = `
    BEGIN;
    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub', '${userId}', true);
    SELECT set_config('request.jwt.claim.role', 'authenticated', true);
    SELECT ${query};
    ROLLBACK;
  `;
  const res = runSql(sql);
  if (res.error) return { value: null, error: res.error };
  const rawLines = res.stdout.split('\n').map(l => l.trim());
  // Structure in psql -t -A:
  // [0]: 'BEGIN', [1]: 'SET', [2]: userId, [3]: 'authenticated', [4]: <result>, [5]: 'ROLLBACK'
  const value = rawLines.length >= 5 ? rawLines[4] : '';
  return { value, error: null, rawLines };
}

async function main() {
  console.log('=============================================================');
  console.log('🗳️  PHASE 10 STEP 1: DATABASE FOUNDATION, RBAC, RLS & SECURITY');
  console.log('=============================================================\n');

  // Track created IDs for strict cleanup
  const createdPollIds = [];
  const createdOptionIds = [];
  const createdTipIds = [];

  try {
    // -------------------------------------------------------------
    // Section 1: Schema Structure, Constraints & Sequences
    // -------------------------------------------------------------
    console.log('📦 Section 1: Schema Extensions, Constraints & Sequences');

    const seqCheck = runSql("SELECT count(*) FROM pg_sequences WHERE schemaname = 'public' AND sequencename = 'tip_reference_seq';");
    assert(seqCheck.stdout === '1', '1.1 Sequence tip_reference_seq exists in public schema', 'DB');

    const pollCols = runSql(`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'polls'
      AND column_name IN ('description_kn', 'description_en', 'is_active', 'show_results_before_vote', 'show_results_after_vote', 'updated_by', 'updated_at', 'deleted_at');
    `);
    const pollColList = pollCols.stdout.split('\n').filter(Boolean);
    assert(pollColList.length === 8, `1.2 Polls table contains all 8 Phase 10 extension columns (found ${pollColList.length}/8)`, 'STATIC');

    const pollStatusConstraint = runSql("SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'polls_status_check';");
    assert(
      pollStatusConstraint.stdout.includes('active') && pollStatusConstraint.stdout.includes('scheduled') && pollStatusConstraint.stdout.includes('deleted'),
      '1.3 polls_status_check constraint includes active, scheduled, and deleted states',
      'DB'
    );

    const optionCols = runSql(`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'poll_options'
      AND column_name IN ('label_kn', 'label_en', 'is_active', 'created_at', 'updated_at', 'deleted_at');
    `);
    const optColList = optionCols.stdout.split('\n').filter(Boolean);
    assert(optColList.length === 6, `1.4 Poll options table contains all 6 Phase 10 extension columns (found ${optColList.length}/6)`, 'STATIC');

    const voteIndexToken = runSql("SELECT indexname FROM pg_indexes WHERE tablename = 'poll_votes' AND indexname = 'uq_poll_votes_token';");
    assert(voteIndexToken.stdout === 'uq_poll_votes_token', '1.5 Unique partial index uq_poll_votes_token enforces one vote per poll per voter', 'DB');

    const tipCols = runSql(`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'tips'
      AND column_name IN ('reference_code', 'headline_kn', 'headline_en', 'description_kn', 'description_en', 'location_text', 'is_anonymous', 'consent_given', 'consent_at', 'source', 'submitted_at', 'updated_at', 'deleted_at');
    `);
    const tipColList = tipCols.stdout.split('\n').filter(Boolean);
    assert(tipColList.length === 13, `1.6 Tips table contains all 13 Phase 10 extension columns (found ${tipColList.length}/13)`, 'STATIC');

    const tipUniqueRef = runSql("SELECT conname FROM pg_constraint WHERE conname = 'uq_tips_reference_code';");
    assert(tipUniqueRef.stdout === 'uq_tips_reference_code', '1.7 Unique constraint uq_tips_reference_code protects reference codes from duplication', 'DB');

    // -------------------------------------------------------------
    // Section 2: Direct Public Access Denial on Raw Tables
    // -------------------------------------------------------------
    console.log('\n📦 Section 2: Direct Public Access Denial on Raw Tables');

    // Anonymous direct SELECT on poll_votes
    const { data: anonVotesSelect, error: anonVotesErr } = await anonSb.from('poll_votes').select('*');
    assert(!anonVotesSelect || anonVotesSelect.length === 0 || anonVotesErr, '2.1 Anonymous public client cannot read raw ballots from poll_votes (RLS blocked)', 'API');

    // Anonymous direct INSERT on poll_votes
    const { data: anonDirectInsert, error: anonInsertErr } = await anonSb
      .from('poll_votes')
      .insert({
        poll_id: '00000000-0000-0000-0000-000000000001',
        option_id: '00000000-0000-0000-0000-000000000002',
        voter_token_hash: 'malicious_direct_injection_attempt_12345'
      })
      .select();
    assert(anonInsertErr !== null || !anonDirectInsert || anonDirectInsert.length === 0, '2.2 Anonymous public client cannot directly insert arbitrary rows into poll_votes (RLS blocked)', 'API');

    // Anonymous direct SELECT on tips
    const { data: anonTipsSelect, error: anonTipsErr } = await anonSb.from('tips').select('*');
    assert(!anonTipsSelect || anonTipsSelect.length === 0 || anonTipsErr, '2.3 Anonymous public client cannot directly read citizen tips (RLS blocked)', 'API');

    // Anonymous direct INSERT on tips
    const { data: anonDirectTipInsert, error: anonTipInsertErr } = await anonSb
      .from('tips')
      .insert({
        headline_kn: 'ನೇರ ಸಲ್ಲಿಕೆ',
        description_kn: 'ನೇರ ಸಲ್ಲಿಕೆ ಯತ್ನ',
        status: 'submitted',
        consent_given: true,
      })
      .select();
    assert(anonTipInsertErr !== null || !anonDirectTipInsert || anonDirectTipInsert.length === 0, '2.4 Anonymous public client cannot directly INSERT into tips table (RLS blocked)', 'API');

    // -------------------------------------------------------------
    // Section 3: Public Poll Discovery & Schedule-Window Visibility
    // -------------------------------------------------------------
    console.log('\n📦 Section 3: Public Poll Discovery & Schedule-Window Visibility');

    const pActiveId    = '10000000-0000-0000-0000-000000000001';
    const pDraftId     = '10000000-0000-0000-0000-000000000002';
    const pScheduledId = '10000000-0000-0000-0000-000000000003';
    const pExpiredId   = '10000000-0000-0000-0000-000000000004';
    const pDeletedId   = '10000000-0000-0000-0000-000000000005';
    const pNoBeforeVoteId = '10000000-0000-0000-0000-000000000006';
    const pClosedNoAfterId = '10000000-0000-0000-0000-000000000007';

    createdPollIds.push(pActiveId, pDraftId, pScheduledId, pExpiredId, pDeletedId, pNoBeforeVoteId, pClosedNoAfterId);

    // Seed test polls with explicit booleans
    await adminSb.from('polls').upsert([
      {
        id: pActiveId,
        question_kn: 'ಕೊಡಗಿನಲ್ಲಿ ಪ್ರವಾಸೋದ್ಯಮ ನಿಯಂತ್ರಣ ಅಗತ್ಯವೇ?',
        question_en: 'Is tourism regulation necessary in Kodagu?',
        status: 'active',
        is_active: true,
        starts_at: new Date(Date.now() - 3600000).toISOString(),
        ends_at: new Date(Date.now() + 3600000).toISOString(),
        show_results_before_vote: true,
        show_results_after_vote: true,
        total_votes: 0,
        deleted_at: null,
      },
      {
        id: pDraftId,
        question_kn: 'ಕರಡು ಸಮೀಕ್ಷೆ (Draft Poll)',
        status: 'draft',
        is_active: false,
        show_results_before_vote: false,
        show_results_after_vote: true,
        total_votes: 0,
        deleted_at: null,
      },
      {
        id: pScheduledId,
        question_kn: 'ಭವಿಷ್ಯದ ಸಮೀಕ್ಷೆ (Scheduled Poll)',
        status: 'scheduled',
        is_active: true,
        starts_at: new Date(Date.now() + 86400000).toISOString(), // tomorrow
        ends_at: new Date(Date.now() + 172800000).toISOString(),
        show_results_before_vote: false,
        show_results_after_vote: true,
        total_votes: 0,
        deleted_at: null,
      },
      {
        id: pExpiredId,
        question_kn: 'ಮುಗಿದ ಸಮೀಕ್ಷೆ (Expired Poll)',
        status: 'closed',
        is_active: true,
        starts_at: new Date(Date.now() - 172800000).toISOString(),
        ends_at: new Date(Date.now() - 86400000).toISOString(), // yesterday
        show_results_before_vote: false,
        show_results_after_vote: true,
        total_votes: 0,
        deleted_at: null,
      },
      {
        id: pDeletedId,
        question_kn: 'ಅಳಿಸಲಾದ ಸಮೀಕ್ಷೆ (Deleted Poll)',
        status: 'active',
        is_active: true,
        show_results_before_vote: false,
        show_results_after_vote: true,
        total_votes: 0,
        deleted_at: new Date().toISOString(),
      },
      {
        id: pNoBeforeVoteId,
        question_kn: 'ಖಾಸಗಿ ಫಲಿತಾಂಶ ಸಮೀಕ್ಷೆ (No Results Before Vote)',
        question_en: 'Private results before vote poll',
        status: 'active',
        is_active: true,
        starts_at: new Date(Date.now() - 3600000).toISOString(),
        ends_at: new Date(Date.now() + 3600000).toISOString(),
        show_results_before_vote: false,
        show_results_after_vote: true,
        total_votes: 0,
        deleted_at: null,
      },
      {
        id: pClosedNoAfterId,
        question_kn: 'ಮುಕ್ತಾಯಗೊಂಡ ಖಾಸಗಿ ಸಮೀಕ್ಷೆ (Closed No Results After Vote)',
        status: 'closed',
        is_active: true,
        starts_at: new Date(Date.now() - 172800000).toISOString(),
        ends_at: new Date(Date.now() - 86400000).toISOString(),
        show_results_before_vote: false,
        show_results_after_vote: false,
        total_votes: 0,
        deleted_at: null,
      },
    ]);

    // Query polls via anonymous client
    const { data: publicPolls } = await anonSb
      .from('polls')
      .select('id, question_kn, status, is_active')
      .in('id', [pActiveId, pDraftId, pScheduledId, pExpiredId, pDeletedId]);

    const returnedIds = (publicPolls || []).map(p => p.id);
    assert(returnedIds.includes(pActiveId), '3.1 Active poll within time window is visible to public', 'API');
    assert(!returnedIds.includes(pDraftId), '3.2 Draft poll is hidden from public view under RLS', 'API');
    assert(!returnedIds.includes(pScheduledId), '3.3 Scheduled future poll is hidden from public view under RLS', 'API');
    assert(!returnedIds.includes(pExpiredId), '3.4 Closed/expired poll is hidden from public view under RLS', 'API');
    assert(!returnedIds.includes(pDeletedId), '3.5 Soft-deleted poll is hidden from public view under RLS', 'API');

    // -------------------------------------------------------------
    // Section 4: Secure Atomic Voting RPC & State Guards
    // -------------------------------------------------------------
    console.log('\n📦 Section 4: Secure Atomic Voting RPC & State Guards');

    const optA1 = '20000000-0000-0000-0000-000000000001';
    const optA2 = '20000000-0000-0000-0000-000000000002';
    const optInactive = '20000000-0000-0000-0000-000000000003';
    const optP6_1 = '20000000-0000-0000-0000-000000000006';

    createdOptionIds.push(optA1, optA2, optInactive, optP6_1);

    await adminSb.from('poll_options').upsert([
      {
        id: optA1,
        poll_id: pActiveId,
        label_kn: 'ಹೌದು (Yes)',
        label_en: 'Yes',
        sort_order: 1,
        vote_count: 0,
        is_active: true,
        deleted_at: null,
      },
      {
        id: optA2,
        poll_id: pActiveId,
        label_kn: 'ಇಲ್ಲ (No)',
        label_en: 'No',
        sort_order: 2,
        vote_count: 0,
        is_active: true,
        deleted_at: null,
      },
      {
        id: optInactive,
        poll_id: pActiveId,
        label_kn: 'ಅಮಾನ್ಯ ಆಯ್ಕೆ (Inactive Option)',
        label_en: 'Inactive Option',
        sort_order: 3,
        vote_count: 0,
        is_active: false,
        deleted_at: null,
      },
      {
        id: optP6_1,
        poll_id: pNoBeforeVoteId,
        label_kn: 'ಆಯ್ಕೆ ೧ (Option 1)',
        label_en: 'Option 1',
        sort_order: 1,
        vote_count: 0,
        is_active: true,
        deleted_at: null,
      }
    ]);

    // 4.1 Valid anonymous vote
    const voterToken1 = 'voter_token_sha256_hash_value_test_00001';
    const { data: vote1Res, error: vote1Err } = await anonSb.rpc('submit_poll_vote', {
      p_poll_id: pActiveId,
      p_option_id: optA1,
      p_voter_token_hash: voterToken1,
    });
    assert(!vote1Err && vote1Res?.success === true, '4.1 Legitimate anonymous vote accepted via secure RPC', 'API');

    // 4.2 Atomic counters increment
    const { data: optAfterVote } = await adminSb.from('poll_options').select('vote_count').eq('id', optA1).single();
    const { data: pollAfterVote } = await adminSb.from('polls').select('total_votes').eq('id', pActiveId).single();
    assert(optAfterVote?.vote_count === 1, '4.2 poll_options.vote_count incremented atomically to 1', 'DB');
    assert(pollAfterVote?.total_votes === 1, '4.3 polls.total_votes incremented atomically to 1', 'DB');

    // 4.4 Duplicate vote rejection
    const { error: dupErr } = await anonSb.rpc('submit_poll_vote', {
      p_poll_id: pActiveId,
      p_option_id: optA2,
      p_voter_token_hash: voterToken1,
    });
    assert(
      dupErr !== null && dupErr.message.includes('already cast a ballot'),
      '4.4 Duplicate vote attempt with identical token hash is strictly rejected',
      'API'
    );

    // 4.5 Concurrent race condition test
    const raceToken = 'race_condition_voter_token_hash_00002';
    const [raceRes1, raceRes2] = await Promise.all([
      anonSb.rpc('submit_poll_vote', { p_poll_id: pActiveId, p_option_id: optA1, p_voter_token_hash: raceToken }),
      anonSb.rpc('submit_poll_vote', { p_poll_id: pActiveId, p_option_id: optA2, p_voter_token_hash: raceToken }),
    ]);
    const raceSuccesses = [raceRes1, raceRes2].filter(r => !r.error && r.data?.success === true).length;
    const raceFailures = [raceRes1, raceRes2].filter(r => r.error !== null).length;
    assert(
      raceSuccesses === 1 && raceFailures === 1,
      '4.5 Concurrent race condition handled safely at database index level (1 success, 1 failure)',
      'API'
    );

    // 4.6 Cross-poll option injection prevention
    const pBId  = '10000000-0000-0000-0000-000000000009';
    const optB1 = '20000000-0000-0000-0000-000000000009';
    createdPollIds.push(pBId);
    createdOptionIds.push(optB1);

    await adminSb.from('polls').upsert({
      id: pBId,
      question_kn: 'ಸಮೀಕ್ಷೆ ಬಿ (Poll B)',
      status: 'active',
      is_active: true,
      show_results_before_vote: true,
      show_results_after_vote: true,
      total_votes: 0,
      deleted_at: null,
    });
    await adminSb.from('poll_options').upsert({
      id: optB1,
      poll_id: pBId,
      label_kn: 'ಆಯ್ಕೆ ಬಿ ೧ (Option B1)',
      sort_order: 1,
      vote_count: 0,
      is_active: true,
      deleted_at: null,
    });

    const { error: crossPollErr } = await anonSb.rpc('submit_poll_vote', {
      p_poll_id: pBId,
      p_option_id: optA1,
      p_voter_token_hash: 'cross_poll_attacker_token_00003',
    });
    assert(
      crossPollErr !== null && crossPollErr.message.includes('Option does not belong to the referenced poll'),
      '4.6 Cross-poll attack (Option A1 submitted against Poll B) is strictly rejected',
      'API'
    );

    // 4.7 Inactive option vote rejection
    const { error: inactOptErr } = await anonSb.rpc('submit_poll_vote', {
      p_poll_id: pActiveId,
      p_option_id: optInactive,
      p_voter_token_hash: 'inactive_option_voter_00005',
    });
    assert(
      inactOptErr !== null && inactOptErr.message.includes('Option is not active for voting'),
      '4.7 Voting for inactive option is strictly rejected',
      'API'
    );

    // 4.8 Future scheduled poll vote rejection
    const { error: futurePollErr } = await anonSb.rpc('submit_poll_vote', {
      p_poll_id: pScheduledId,
      p_option_id: optA1,
      p_voter_token_hash: 'future_poll_voter_00006',
    });
    assert(
      futurePollErr !== null,
      '4.8 Voting for future scheduled poll is strictly rejected',
      'API'
    );

    // 4.9 Expired / closed poll vote rejection
    const { error: expiredPollErr } = await anonSb.rpc('submit_poll_vote', {
      p_poll_id: pExpiredId,
      p_option_id: optA1,
      p_voter_token_hash: 'expired_poll_voter_00007',
    });
    assert(
      expiredPollErr !== null,
      '4.9 Voting for expired/closed poll is strictly rejected',
      'API'
    );

    // 4.10 Soft-deleted poll vote rejection
    const { error: deletedPollErr } = await anonSb.rpc('submit_poll_vote', {
      p_poll_id: pDeletedId,
      p_option_id: optA1,
      p_voter_token_hash: 'deleted_poll_voter_00008',
    });
    assert(
      deletedPollErr !== null,
      '4.10 Voting for soft-deleted poll is strictly rejected',
      'API'
    );

    // 4.11 Short / malformed token hash rejection (< 16 chars)
    const { error: shortTokenErr } = await anonSb.rpc('submit_poll_vote', {
      p_poll_id: pActiveId,
      p_option_id: optA1,
      p_voter_token_hash: 'too_short',
    });
    assert(
      shortTokenErr !== null && shortTokenErr.message.includes('valid privacy-preserving voter token hash is required'),
      '4.11 Malformed or short voter token hash (< 16 chars) is strictly rejected',
      'API'
    );

    // 4.12 Authenticated duplicate voting enforcement
    const uStaff = '44444444-4444-4444-4444-444444444444';
    const authDupSql = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${uStaff}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      -- Cast initial ballot under authenticated session
      SELECT public.submit_poll_vote('${pActiveId}', '${optA1}', 'authenticated_staff_token_hash_001');
      -- Attempt duplicate ballot under same authenticated session with different token
      SELECT public.submit_poll_vote('${pActiveId}', '${optA2}', 'authenticated_staff_token_hash_002');
      ROLLBACK;
    `);
    assert(
      authDupSql.error && authDupSql.error.includes('already cast a ballot'),
      '4.12 Authenticated user duplicate voting is strictly rejected at database level',
      'DB'
    );

    // -------------------------------------------------------------
    // Section 5: get_poll_results Authorization & Visibility
    // -------------------------------------------------------------
    console.log('\n📦 Section 5: get_poll_results Authorization & Visibility Suite');

    // 5.1 Anonymous draft poll results request (must return null)
    const { data: draftRes } = await anonSb.rpc('get_poll_results', { p_poll_id: pDraftId });
    assert(draftRes === null, '5.1 Anonymous request for draft poll results returns NULL', 'API');

    // 5.2 Anonymous scheduled poll results request (must return null)
    const { data: schedRes } = await anonSb.rpc('get_poll_results', { p_poll_id: pScheduledId });
    assert(schedRes === null, '5.2 Anonymous request for scheduled future poll results returns NULL', 'API');

    // 5.3 Anonymous deleted poll results request (must return null)
    const { data: delRes } = await anonSb.rpc('get_poll_results', { p_poll_id: pDeletedId });
    assert(delRes === null, '5.3 Anonymous request for soft-deleted poll results returns NULL', 'API');

    // 5.4 Active poll with show_results_before_vote=false before voting (results_hidden = true)
    const { data: hiddenBeforeRes } = await anonSb.rpc('get_poll_results', { p_poll_id: pNoBeforeVoteId });
    assert(
      hiddenBeforeRes?.results_hidden === true && hiddenBeforeRes?.options === undefined,
      '5.4 Active poll with show_results_before_vote=false hides results before voting (0 options exposed)',
      'API'
    );

    // 5.5 Active poll with show_results_before_vote=false after casting a ballot
    const voterTokenP6 = 'voter_token_for_p6_results_test_00010';
    await anonSb.rpc('submit_poll_vote', {
      p_poll_id: pNoBeforeVoteId,
      p_option_id: optP6_1,
      p_voter_token_hash: voterTokenP6,
    });
    const { data: revealedAfterVoteRes } = await anonSb.rpc('get_poll_results', {
      p_poll_id: pNoBeforeVoteId,
      p_voter_token_hash: voterTokenP6,
    });
    assert(
      revealedAfterVoteRes?.results_hidden === false && Array.isArray(revealedAfterVoteRes?.options),
      '5.5 Active poll with show_results_before_vote=false reveals results after legitimate vote',
      'API'
    );

    // 5.6 Active poll with show_results_before_vote=true (results visible immediately)
    const { data: openResultsRes } = await anonSb.rpc('get_poll_results', { p_poll_id: pActiveId });
    assert(
      openResultsRes?.results_hidden === false && Array.isArray(openResultsRes?.options),
      '5.6 Active poll with show_results_before_vote=true reveals results to public without prior vote',
      'API'
    );

    // 5.7 Closed poll with show_results_after_vote=true (visible to public)
    const { data: closedPublicRes } = await anonSb.rpc('get_poll_results', { p_poll_id: pExpiredId });
    assert(
      closedPublicRes?.results_hidden === false && Array.isArray(closedPublicRes?.options),
      '5.7 Concluded poll with show_results_after_vote=true is visible to public',
      'API'
    );

    // 5.8 Closed poll with show_results_after_vote=false (hidden from public)
    const { data: closedPrivateRes } = await anonSb.rpc('get_poll_results', { p_poll_id: pClosedNoAfterId });
    assert(
      closedPrivateRes?.results_hidden === true && closedPrivateRes?.options === undefined,
      '5.8 Concluded poll with show_results_after_vote=false remains private (results_hidden = true)',
      'API'
    );

    // 5.9 Unauthorized staff (L1 reporter) calling get_poll_results on draft poll receives NULL
    const uReporter = '11111111-1111-1111-1111-111111111111';
    const l1DraftPollRes = runSqlAsUser(uReporter, `public.get_poll_results('${pDraftId}')`);
    assert(
      !l1DraftPollRes.value || l1DraftPollRes.value === 'null',
      '5.9 Unauthorized staff (L1 Reporter) calling get_poll_results on draft poll receives NULL',
      'DB'
    );

    // 5.10 Authorized staff (L3 Chief Editor) calling get_poll_results on draft poll receives full results
    const l3DraftPollRes = runSqlAsUser(uStaff, `(public.get_poll_results('${pDraftId}')) ->> 'poll_id'`);
    assert(
      l3DraftPollRes.value === pDraftId,
      '5.10 Authorized staff (L3 Chief Editor with poll.manage) can inspect draft poll results',
      'DB'
    );

    // 5.11 Zero voter telemetry exposed in results
    assert(
      openResultsRes?.options.every(o => o.voter_token_hash === undefined && o.voter_user_id === undefined && o.ip === undefined),
      '5.11 get_poll_results strictly excludes voter_token_hash, user IDs, and telemetry',
      'DB'
    );

    // 5.12 Division-by-zero protection (0 votes -> 0.0%)
    const { data: zeroVotesRes } = await anonSb.rpc('get_poll_results', { p_poll_id: pBId });
    assert(
      zeroVotesRes?.options?.[0]?.percentage === 0,
      '5.12 Division-by-zero protection returns 0.0% for polls with 0 votes without crashing',
      'API'
    );

    // -------------------------------------------------------------
    // Section 6: Citizen Tips Security Suite
    // -------------------------------------------------------------
    console.log('\n📦 Section 6: Citizen Tips Security Suite');

    // 6.1 Valid citizen tip with consent
    const { data: tipConsentRes, error: tipConsentErr } = await anonSb.rpc('submit_citizen_tip', {
      p_headline_kn: 'ಮಡಿಕೇರಿ ರಸ್ತೆ ದುರಸ್ತಿ',
      p_headline_en: 'Madikeri road repair',
      p_description_kn: 'ಮಡಿಕೇರಿ ಮುಖ್ಯ ರಸ್ತೆಯಲ್ಲಿ ಕಾಮಗಾರಿ ಅರ್ಧಕ್ಕೆ ನಿಂತಿದೆ.',
      p_location_text: 'ಮಡಿಕೇರಿ ಮುಖ್ಯ ರಸ್ತೆ',
      p_submitter_name: 'ಕುಮಾರ್',
      p_submitter_phone: '9876543210',
      p_submitter_email: 'kumar@example.com',
      p_is_anonymous: false,
      p_consent_given: true,
      p_source: 'web',
    });
    assert(!tipConsentErr && tipConsentRes?.success === true, '6.1 Citizen tip with consent (consent_given=true) accepted via secure RPC', 'API');
    if (tipConsentRes?.id) createdTipIds.push(tipConsentRes.id);

    // 6.2 Reference code format & global sequence continuity
    assert(
      typeof tipConsentRes?.reference_code === 'string' && /^VRTH-\d{4}-\d{6,}$/.test(tipConsentRes.reference_code),
      `6.2 Reference code format verified: ${tipConsentRes?.reference_code} (VRTH-YYYY-NNNNNN)`,
      'DB'
    );

    // 6.3 Rejection without consent
    const { error: noConsentErr } = await anonSb.rpc('submit_citizen_tip', {
      p_description_kn: 'ಒಪ್ಪಿಗೆ ನೀಡದೆ ಸಲ್ಲಿಕೆ',
      p_consent_given: false,
    });
    assert(
      noConsentErr !== null && noConsentErr.message.includes('Consent to submission terms is required'),
      '6.3 Tip submission without consent (consent_given = false) is strictly rejected',
      'API'
    );

    // 6.4 Anonymous submission identity scrubbing
    const { data: anonTipRes } = await anonSb.rpc('submit_citizen_tip', {
      p_headline_kn: 'ಅನಾಮಧೇಯ ಸುದ್ದಿ',
      p_description_kn: 'ಅನಾಮಧೇಯ ನಾಗರಿಕ ಸುದ್ದಿ ವಿವರ',
      p_submitter_name: 'ರಹಸ್ಯ ವ್ಯಕ್ತಿ',
      p_submitter_phone: '9999999999',
      p_submitter_email: 'secret@example.com',
      p_is_anonymous: true,
      p_consent_given: true,
    });
    if (anonTipRes?.id) createdTipIds.push(anonTipRes.id);

    const anonCheck = runSql(`SELECT submitter_name, submitter_phone, submitter_email, is_anonymous FROM public.tips WHERE id = '${anonTipRes.id}';`);
    assert(
      anonCheck.stdout === '|||t',
      '6.4 Anonymous citizen identity fields (name, phone, email) strictly scrubbed to NULL on is_anonymous = true',
      'DB'
    );

    // 6.5 Protected field injection scrubbing (assigned_to, status, reviewed_at)
    const scrubCheck = runSql(`SELECT status, assigned_to, reviewed_by, reviewed_at FROM public.tips WHERE id = '${tipConsentRes.id}';`);
    assert(
      scrubCheck.stdout === 'submitted|||',
      '6.5 Triage/staff fields (assigned_to, reviewed_by, reviewed_at) are forced to NULL and status forced to submitted',
      'DB'
    );

    // 6.6 Concurrency-safe reference code generation (5 simultaneous submissions)
    const concurrentTipPromises = Array.from({ length: 5 }, (_, i) =>
      anonSb.rpc('submit_citizen_tip', {
        p_description_kn: `ಸಮಕಾಲೀನ ಸಲ್ಲಿಕೆ ಪರೀಕ್ಷೆ ${i + 1}`,
        p_consent_given: true,
      })
    );
    const concurrentTips = await Promise.all(concurrentTipPromises);
    const refCodes = concurrentTips.map(t => t.data?.reference_code).filter(Boolean);
    concurrentTips.forEach(t => { if (t.data?.id) createdTipIds.push(t.data.id); });
    const uniqueRefCodes = new Set(refCodes);
    assert(
      uniqueRefCodes.size === 5,
      '6.6 Concurrency-safe global sequence verified (5 simultaneous submissions generated 5 unique reference codes)',
      'DB'
    );

    // 6.7 Unauthorized authenticated SELECT on unassigned tip
    const unassignedReporterSql = runSqlAsUser(uReporter, `count(*) FROM public.tips WHERE id = '${tipConsentRes.id}'`);
    assert(
      unassignedReporterSql.value === '0',
      '6.7 Unauthorized staff (unassigned L1 Reporter) cannot read unassigned citizen tip under RLS',
      'DB'
    );

    // 6.8 Authorized staff SELECT (Chief Editor)
    const chiefEditorTipSql = runSqlAsUser(uStaff, `count(*) FROM public.tips WHERE id = '${tipConsentRes.id}'`);
    assert(
      chiefEditorTipSql.value === '1',
      '6.8 Authorized staff (L3 Chief Editor with tip.manage) can read citizen tips under RLS',
      'DB'
    );

    // -------------------------------------------------------------
    // Section 7: Tip Attachment Storage Security (tip-attachments)
    // -------------------------------------------------------------
    console.log('\n📦 Section 7: Tip Attachment Storage Security Suite');

    // 7.1 Bucket privacy and size limits
    const bucketCheckSql = runSql("SELECT public, file_size_limit FROM storage.buckets WHERE id = 'tip-attachments';");
    assert(bucketCheckSql.stdout.includes('f|52428800'), '7.1 Storage bucket tip-attachments is strictly private with 50 MB limit', 'DB');

    // 7.2 Bucket allowed MIME types configuration
    const mimeCheckSql = runSql("SELECT allowed_mime_types::text FROM storage.buckets WHERE id = 'tip-attachments';");
    assert(
      mimeCheckSql.stdout.includes('image/jpeg') && mimeCheckSql.stdout.includes('application/pdf'),
      '7.2 Storage bucket tip-attachments enforces whitelist of approved image/video/audio/pdf MIME types',
      'DB'
    );

    // 7.3 Anonymous listing denial
    const { data: anonListRes } = await anonSb.storage.from('tip-attachments').list();
    assert(
      !anonListRes || anonListRes.length === 0,
      '7.3 Anonymous client cannot list contents of tip-attachments bucket (0 objects returned)',
      'STORAGE'
    );

    // 7.4 Anonymous read/download denial
    const { data: anonDownloadRes, error: anonDownloadErr } = await anonSb.storage.from('tip-attachments').download('non_existent.jpg');
    assert(
      anonDownloadRes === null && anonDownloadErr !== null,
      '7.4 Anonymous client cannot download objects from tip-attachments bucket (Access Denied / Not Found)',
      'STORAGE'
    );

    // 7.5 Unauthorized MIME type upload rejection
    const { error: invalidMimeErr } = await anonSb.storage.from('tip-attachments').upload(
      `${tipConsentRes.id}/script.txt`,
      Buffer.from('unsupported text file content'),
      { contentType: 'text/plain' }
    );
    assert(
      invalidMimeErr !== null && invalidMimeErr.statusCode === '415',
      '7.5 Upload of unauthorized MIME type (text/plain) is rejected with 415 InvalidMimeType',
      'STORAGE'
    );

    // 7.6 Cross-tip UUID upload attempt (uploading under non-existent tip UUID)
    const { error: crossTipUploadErr } = await anonSb.storage.from('tip-attachments').upload(
      '00000000-0000-0000-0000-000000000001/evidence.jpg',
      Buffer.from('fake-jpeg-binary-payload'),
      { contentType: 'image/jpeg' }
    );
    assert(
      crossTipUploadErr !== null && crossTipUploadErr.statusCode === '403',
      '7.6 Cross-tip upload under arbitrary or non-existent UUID is rejected by RLS (403 Access Denied)',
      'STORAGE'
    );

    // 7.7 Legitimate citizen upload under active tip
    const legitimateAttachmentPath = `${tipConsentRes.id}/photo1.jpg`;
    const { data: legitUploadRes, error: legitUploadErr } = await anonSb.storage.from('tip-attachments').upload(
      legitimateAttachmentPath,
      Buffer.from('valid-jpeg-binary-payload'),
      { contentType: 'image/jpeg' }
    );
    assert(
      !legitUploadErr && legitUploadRes?.path === legitimateAttachmentPath,
      '7.7 Legitimate citizen attachment upload under active tip succeeds',
      'STORAGE'
    );

    // 7.8 Unauthorized staff access to attachment
    const unassignedStaffStorageSql = runSqlAsUser(uReporter, `count(*) FROM storage.objects WHERE bucket_id = 'tip-attachments' AND name = '${legitimateAttachmentPath}'`);
    assert(
      unassignedStaffStorageSql.value === '0',
      '7.8 Unassigned staff (L1 Reporter) cannot view or download attachment under RLS (0 objects accessible)',
      'STORAGE'
    );

    // 7.9 Authorized Chief Editor access to attachment
    const chiefStaffStorageSql = runSqlAsUser(uStaff, `count(*) FROM storage.objects WHERE bucket_id = 'tip-attachments' AND name = '${legitimateAttachmentPath}'`);
    assert(
      chiefStaffStorageSql.value === '1',
      '7.9 Authorized Chief Editor (tip.manage) can view citizen attachment under RLS (1 object accessible)',
      'STORAGE'
    );

    // -------------------------------------------------------------
    // Section 8: Granular RBAC Permissions (L1/L2 vs L3)
    // -------------------------------------------------------------
    console.log('\n📦 Section 8: Granular RBAC Permissions Matrix');

    const uEditor = '33333333-3333-3333-3333-333333333333';

    // L1 Reporter update on polls (must affect 0 rows)
    const l1PollRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${uReporter}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      UPDATE public.polls SET question_kn = 'L1 hack' WHERE id = '${pActiveId}';
      ROLLBACK;
    `);
    assert(l1PollRes.stdout.includes('UPDATE 0'), '8.1 L1 Reporter UPDATE on polls affects 0 rows under RLS (denied)', 'DB');

    // L2 Editor update on polls (must affect 0 rows)
    const l2PollRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${uEditor}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      UPDATE public.polls SET question_kn = 'L2 hack' WHERE id = '${pActiveId}';
      ROLLBACK;
    `);
    assert(l2PollRes.stdout.includes('UPDATE 0'), '8.2 L2 Editor UPDATE on polls affects 0 rows under RLS (denied)', 'DB');

    // L3 Chief Editor update on polls (must affect 1 row)
    const l3PollRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${uStaff}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      UPDATE public.polls SET question_kn = 'Chief Update' WHERE id = '${pActiveId}';
      ROLLBACK;
    `);
    assert(l3PollRes.stdout.includes('UPDATE 1'), '8.3 L3 Chief Editor UPDATE on polls affects 1 row under RLS (allowed)', 'DB');

    // L1 Reporter update on tips (must affect 0 rows)
    const l1TipRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${uReporter}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      UPDATE public.tips SET status = 'accepted' WHERE id = '${tipConsentRes.id}';
      ROLLBACK;
    `);
    assert(l1TipRes.stdout.includes('UPDATE 0'), '8.4 L1 Reporter UPDATE on tips affects 0 rows under RLS (denied)', 'DB');

    // L3 Chief Editor update on tips (must affect 1 row)
    const l3TipRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${uStaff}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      UPDATE public.tips SET status = 'under_review' WHERE id = '${tipConsentRes.id}';
      ROLLBACK;
    `);
    assert(l3TipRes.stdout.includes('UPDATE 1'), '8.5 L3 Chief Editor UPDATE on tips affects 1 row under RLS (allowed)', 'DB');

    // -------------------------------------------------------------
    // Section 9: Audit Logging Completeness & Non-Spoofable Context
    // -------------------------------------------------------------
    console.log('\n📦 Section 9: Audit Logging Completeness & Non-Spoofable Context');

    const tipAuditSql = runSql(`
      SELECT event_type, (actor_id IS NULL) as is_anon_actor, (created_at IS NOT NULL) as has_ts
      FROM public.audit_log
      WHERE entity_type = 'tips' AND entity_id = '${tipConsentRes.id}'
      ORDER BY created_at DESC
      LIMIT 1;
    `);
    assert(
      tipAuditSql.stdout.includes('TIP_SUBMITTED|t|t'),
      '9.1 TIP_SUBMITTED audit event recorded with anonymous citizen representation (actor_id IS NULL)',
      'DB'
    );

    // -------------------------------------------------------------
    // Section 10: Security Definer Search Path & Code Audit
    // -------------------------------------------------------------
    console.log('\n📦 Section 10: Security Definer Search Path & Code Audit');

    const funcSearchPath = runSql(`
      SELECT proname, prosecdef, proconfig
      FROM pg_proc
      WHERE proname IN ('submit_poll_vote', 'get_poll_results', 'submit_citizen_tip', 'generate_tip_reference_code', 'can_upload_tip_attachment', 'can_read_tip_attachment');
    `);
    assert(
      funcSearchPath.stdout.includes('search_path=public') &&
      funcSearchPath.stdout.includes('submit_poll_vote') &&
      funcSearchPath.stdout.includes('get_poll_results') &&
      funcSearchPath.stdout.includes('submit_citizen_tip'),
      '10.1 All Phase 10 SECURITY DEFINER functions enforce fixed SET search_path = public',
      'STATIC'
    );

  } finally {
    // Cleanup temporary test records to maintain pristine database state
    try {
      if (createdPollIds.length > 0) {
        await adminSb.from('poll_votes').delete().in('poll_id', createdPollIds);
        await adminSb.from('poll_options').delete().in('poll_id', createdPollIds);
        await adminSb.from('polls').delete().in('id', createdPollIds);
      }
      if (createdTipIds.length > 0) {
        for (const tipId of createdTipIds) {
          await adminSb.storage.from('tip-attachments').remove([`${tipId}/photo1.jpg`]);
        }
        await adminSb.from('tips').delete().in('id', createdTipIds);
      }
    } catch (cleanErr) {
      console.error('Cleanup notice:', cleanErr.message);
    }
  }

  console.log('\n=============================================================');
  console.log(`📊 PHASE 10 STEP 1 TEST RESULTS: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('=============================================================');

  if (failCount > 0) {
    process.exit(1);
  }
}

main().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
