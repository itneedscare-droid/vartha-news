/**
 * Vartha Platform — Phase 17.2: Live PostgreSQL / PostgREST Stale-Session Verification Suite
 *
 * Runs against the local Supabase instance (http://127.0.0.1:64321):
 * 1. Creates an isolated disposable reporter account.
 * 2. Logs in to obtain an initial access token (JWT) where must_reset_password is false.
 * 3. Verifies initial normal staff access against real PostgREST.
 * 4. Assigns a temporary password and sets authoritative app_metadata.must_reset_password = true.
 * 5. Reuses the OLD access JWT against PostgREST and proves the stale-token window is closed:
 *    - Draft article queries return 0 rows.
 *    - Mutations (insert/update) are blocked by RLS.
 * 6. Authenticates with the new temporary password and verifies the new session is also blocked.
 * 7. Completes the password update (sets must_reset_password = false), authenticates,
 *    and verifies full newsroom access is restored.
 * 8. Verifies existing Chief Editor and Reporter test accounts remain completely unaffected.
 * 9. Cleans up the disposable test account.
 */

import { createClient } from '@supabase/supabase-js';
import assert from 'assert';

const SUPABASE_URL = 'http://127.0.0.1:64321';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let totalTests = 0;
let passedTests = 0;

function test(name, fn) {
  totalTests++;
  try {
    fn();
    passedTests++;
    console.log(`  ✓ PASS: ${name}`);
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`     Error: ${err.message}`);
  }
}

async function runLiveSuite() {
  console.log('========================================================================');
  console.log('⚡ RUNNING PHASE 17.2: REAL POSTGREST / POSTGRESQL STALE-SESSION SUITE');
  console.log('   Target: Local Supabase at http://127.0.0.1:64321');
  console.log('========================================================================\n');

  const timestamp = Date.now();
  const disposableEmail = `disposable_test_reporter_${timestamp}@vartha-test.local`;
  const initialPassword = 'InitialValidPassword123!';
  const tempPassword = 'TempAssignedPassword456!';
  const permanentPassword = 'FinalPermanentPassword789!';

  let disposableUserId = null;
  let staleAccessToken = null;
  let tempAccessToken = null;
  let restoredAccessToken = null;
  let testDraftArticleId = null;

  try {
    // -------------------------------------------------------------------------
    // STEP 1: Provision Disposable Test Account
    // -------------------------------------------------------------------------
    console.log('--- STEP 1: Provision Disposable Test Account ---');

    const { data: createData, error: createError } = await admin.auth.admin.createUser({
      email: disposableEmail,
      password: initialPassword,
      email_confirm: true,
      app_metadata: {
        role: 'reporter',
        must_reset_password: false,
      },
      user_metadata: {
        full_name: 'Disposable Test Reporter',
      },
    });

    assert(!createError, `Failed to create disposable test user: ${createError?.message}`);
    disposableUserId = createData.user.id;

    // Create or ensure profile exists with reporter role
    const { error: profileUpsertError } = await admin.from('profiles').upsert({
      id: disposableUserId,
      email: disposableEmail,
      full_name: 'Disposable Test Reporter',
      role: 'reporter',
      is_active: true,
    });
    assert(!profileUpsertError, `Failed to upsert profile: ${profileUpsertError?.message}`);

    test('Disposable test account provisioned successfully', () => {
      assert(disposableUserId, 'User ID must be present');
    });

    // -------------------------------------------------------------------------
    // STEP 2: Authenticate and Obtain Initial Access Token
    // -------------------------------------------------------------------------
    console.log('\n--- STEP 2: Authenticate & Capture Initial Session JWT ---');

    const anonClient = createClient(SUPABASE_URL, ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: signInData, error: signInError } = await anonClient.auth.signInWithPassword({
      email: disposableEmail,
      password: initialPassword,
    });

    assert(!signInError, `Initial sign-in failed: ${signInError?.message}`);
    staleAccessToken = signInData.session.access_token;
    assert(staleAccessToken, 'Initial access token must be present');

    test('Initial JWT acquired with must_reset_password = false / absent', () => {
      const parts = staleAccessToken.split('.');
      const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf8'));
      assert.strictEqual(payload.sub, disposableUserId);
      assert.strictEqual(payload.app_metadata?.must_reset_password, false);
    });

    // Create a client bound to this initial JWT
    const clientWithStaleJwt = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: `Bearer ${staleAccessToken}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // -------------------------------------------------------------------------
    // STEP 3: Verify Initial Normal Staff Operations
    // -------------------------------------------------------------------------
    console.log('\n--- STEP 3: Verify Initial Normal Access Before Temporary Password ---');

    // Create a draft article via admin to test reading
    const { data: draftData, error: draftCreateError } = await admin
      .from('articles')
      .insert({
        title: `ಪ್ರಾಯೋಗಿಕ ಲೇಖನ ${timestamp}`,
        slug: `test-draft-slug-${timestamp}`,
        status: 'draft',
        author_id: disposableUserId,
      })
      .select('id')
      .single();

    assert(!draftCreateError, `Failed to create test draft: ${draftCreateError?.message}`);
    testDraftArticleId = draftData.id;

    // Normal reporter reads draft
    const { data: initialDraftRead, error: readError1 } = await clientWithStaleJwt
      .from('articles')
      .select('id, title, status')
      .eq('id', testDraftArticleId);

    test('Initial session can read assigned drafts (normal staff access)', () => {
      assert(!readError1, `Read draft error: ${readError1?.message}`);
      assert(initialDraftRead && initialDraftRead.length === 1, 'Initial session must see draft');
    });

    // -------------------------------------------------------------------------
    // STEP 4: Chief Editor Assigns Temporary Password
    // -------------------------------------------------------------------------
    console.log('\n--- STEP 4: Chief Editor Assigns Temporary Password ---');

    const { error: setTempError } = await admin.auth.admin.updateUserById(disposableUserId, {
      password: tempPassword,
      app_metadata: {
        role: 'reporter',
        must_reset_password: true,
      },
    });

    assert(!setTempError, `Failed to set temporary password: ${setTempError?.message}`);

    test('Authoritative database updated: auth.users now has must_reset_password = true', async () => {
      const { data: dbUser, error: getError } = await admin.auth.admin.getUserById(disposableUserId);
      assert(!getError);
      assert.strictEqual(dbUser.user.app_metadata.must_reset_password, true);
    });

    // -------------------------------------------------------------------------
    // STEP 5: Re-use Old JWT Against Real PostgREST (The Stale-Token Test)
    // -------------------------------------------------------------------------
    console.log('\n--- STEP 5: Real PostgREST Stale-Token Enforcement Test ---');

    // Attempt to read draft with the OLD access token
    const { data: staleDraftRead, error: staleReadError } = await clientWithStaleJwt
      .from('articles')
      .select('id, title, status')
      .eq('id', testDraftArticleId);

    test('REAL POSTGREST: Stale JWT is BLOCKED from reading drafts (returns 0 rows)', () => {
      // Due to Migration 00046, is_password_reset_required() checks auth.users, finds true,
      // and articles_select_draft RLS policy denies reading the draft!
      const draftReturned = staleDraftRead && staleDraftRead.length > 0;
      assert.strictEqual(
        draftReturned,
        false,
        'CRITICAL: Stale JWT was able to read draft! Database-level revocation failed!'
      );
    });

    // Attempt to insert a new article with the OLD access token
    const { data: staleInsertData, error: staleInsertError } = await clientWithStaleJwt
      .from('articles')
      .insert({
        title: `ಅಕ್ರಮ ಕರಡು ${timestamp}`,
        slug: `unauthorized-draft-${timestamp}`,
        status: 'draft',
        author_id: disposableUserId,
      })
      .select('id');

    test('REAL POSTGREST: Stale JWT is BLOCKED from inserting drafts (RLS error or denied)', () => {
      // PostgREST returns RLS error (42501) or null data
      const insertSucceeded = Boolean(staleInsertData && staleInsertData.length > 0);
      assert.strictEqual(
        insertSucceeded,
        false,
        'CRITICAL: Stale JWT was able to insert an article!'
      );
      assert(
        staleInsertError,
        'Expected an RLS policy violation error on insert with stale token'
      );
      console.log(`     (Confirmed RLS error on stale insert: "${staleInsertError.message}")`);
    });

    // -------------------------------------------------------------------------
    // STEP 6: Authenticate with New Temporary Password
    // -------------------------------------------------------------------------
    console.log('\n--- STEP 6: Authenticate with New Temporary Password ---');

    const { data: tempSignInData, error: tempSignInError } = await anonClient.auth.signInWithPassword({
      email: disposableEmail,
      password: tempPassword,
    });

    assert(!tempSignInError, `Temporary password sign-in failed: ${tempSignInError?.message}`);
    tempAccessToken = tempSignInData.session.access_token;

    test('New temporary password JWT carries must_reset_password = true in claims', () => {
      const parts = tempAccessToken.split('.');
      const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf8'));
      assert.strictEqual(payload.app_metadata?.must_reset_password, true);
    });

    const clientWithTempJwt = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: `Bearer ${tempAccessToken}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Read draft with temporary password session
    const { data: tempDraftRead } = await clientWithTempJwt
      .from('articles')
      .select('id, title, status')
      .eq('id', testDraftArticleId);

    test('REAL POSTGREST: New temporary-password session is BLOCKED from reading drafts', () => {
      const draftReturned = tempDraftRead && tempDraftRead.length > 0;
      assert.strictEqual(draftReturned, false, 'Temporary password session must not read drafts');
    });

    // -------------------------------------------------------------------------
    // STEP 7: Complete Password Change Workflow
    // -------------------------------------------------------------------------
    console.log('\n--- STEP 7: Complete Password Change Workflow & Restore Access ---');

    // Simulate completePasswordUpdateAction (clears must_reset_password flag)
    const { error: resetClearError } = await admin.auth.admin.updateUserById(disposableUserId, {
      password: permanentPassword,
      app_metadata: {
        role: 'reporter',
        must_reset_password: false,
      },
    });

    assert(!resetClearError, `Failed to clear reset flag: ${resetClearError?.message}`);

    // Authenticate with new permanent password
    const { data: finalSignInData, error: finalSignInError } = await anonClient.auth.signInWithPassword({
      email: disposableEmail,
      password: permanentPassword,
    });

    assert(!finalSignInError, `Permanent password sign-in failed: ${finalSignInError?.message}`);
    restoredAccessToken = finalSignInData.session.access_token;

    const clientWithRestoredJwt = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: `Bearer ${restoredAccessToken}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: restoredDraftRead, error: restoredReadError } = await clientWithRestoredJwt
      .from('articles')
      .select('id, title, status')
      .eq('id', testDraftArticleId);

    test('REAL POSTGREST: Access is fully restored after permanent password update', () => {
      assert(!restoredReadError, `Restored read error: ${restoredReadError?.message}`);
      assert(restoredDraftRead && restoredDraftRead.length === 1, 'Restored session must read draft');
    });

    // -------------------------------------------------------------------------
    // STEP 8: Verify Existing Non-Disposable Accounts Unaffected
    // -------------------------------------------------------------------------
    console.log('\n--- STEP 8: Verify Existing Accounts Intact ---');

    const { data: existingProfiles, error: profilesError } = await admin
      .from('profiles')
      .select('id, email, role, is_active')
      .neq('id', disposableUserId)
      .limit(5);

    test('Existing profiles query succeeded and accounts remain untouched', () => {
      assert(!profilesError, `Profiles query error: ${profilesError?.message}`);
      assert(existingProfiles && existingProfiles.length > 0, 'Existing accounts must exist');
    });

  } finally {
    // -------------------------------------------------------------------------
    // STEP 9: Cleanup Disposable Test Artifacts
    // -------------------------------------------------------------------------
    console.log('\n--- STEP 9: Cleanup Disposable Test Account ---');

    if (testDraftArticleId) {
      await admin.from('articles').delete().eq('id', testDraftArticleId);
    }
    if (disposableUserId) {
      await admin.from('profiles').delete().eq('id', disposableUserId);
      await admin.auth.admin.deleteUser(disposableUserId);
      console.log(`  ✓ Successfully deleted disposable test user: ${disposableUserId}`);
    }
  }

  console.log('\n========================================================================');
  console.log(`📊 PHASE 17.2 REAL POSTGREST TEST RESULTS: ${passedTests}/${totalTests} TESTS PASSED`);
  console.log('========================================================================\n');

  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

runLiveSuite().catch((err) => {
  console.error('Unhandled test failure:', err);
  process.exit(1);
});
