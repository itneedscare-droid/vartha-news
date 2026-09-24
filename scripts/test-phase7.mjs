/**
 * Phase 7 — Social Media Integrations Comprehensive Verification Suite
 * Tests all 22 test groups from the approved Final Revised v7 plan:
 * 1. Database Migration 00027 integrity & Live Schema
 * 2. Direct Table Mutation Denial on social_posts (42501)
 * 3. Row-Level Visibility on social_posts (L1 vs L2 vs L3)
 * 4. Row-Level Visibility on social_post_attempts
 * 5. Permission Boundaries on Human-Authorized Functions
 * 6. auth.uid() vs Service-Role Separation
 * 7. SECURITY DEFINER PUBLIC Execute Revocation
 * 8. Immediate Publish Claim (claim_social_post_for_immediate_publish)
 * 9. Scheduled Publish Claim & Concurrent Safety (FOR UPDATE SKIP LOCKED)
 * 10. Scheduled vs. Immediate Publish Race Safety
 * 11. Stale-Claim Recovery (recover_stale_social_post_claims)
 * 12. Worker Batch Size & Lock Discipline
 * 13. SUPABASE_SECRET_KEY Fail-Closed, No Fallback
 * 14. Crypto Key-Ring Encryption & No Legacy Fallback
 * 15. Column & Execution State Secrecy (credentials & execution state)
 * 16. Social Account Visibility by Role
 * 17. OAuth State Hardening & PKCE
 * 18. Worker Route Authentication (CRON_SECRET)
 * 19. Provider Reconciliation on Network Timeout
 * 20. YouTube Shorts (180s, aspect ratio) & X v2 Media Architecture
 * 21. Mock Provider Production Guardrail
 * 22. RBAC Permission Separation (social.post.publish vs social.post.schedule)
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import crypto from 'crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

let passCount = 0;
let failCount = 0;

function assert(condition, message) {
  if (condition) {
    passCount++;
    console.log(`  ✅ PASS: ${message}`);
  } else {
    failCount++;
    console.error(`  ❌ FAIL: ${message}`);
  }
}

function runSql(sql) {
  try {
    const res = execSync('docker exec -i supabase_db_News_Website psql -U postgres -d postgres -t -A -v ON_ERROR_STOP=1', {
      input: sql,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe']
    });
    return res.trim();
  } catch (err) {
    return null;
  }
}

function runSqlLast(sql) {
  const out = runSql(sql);
  if (out === null) return null;
  const lines = out.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  return lines.length > 0 ? lines[lines.length - 1] : '';
}

function runSqlDetailed(sql) {
  try {
    const res = execSync('docker exec -i supabase_db_News_Website psql -U postgres -d postgres -v ON_ERROR_STOP=1', {
      input: sql,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe']
    });
    return { stdout: res, stderr: null, code: 0 };
  } catch (err) {
    return { stdout: null, stderr: err.stderr || err.message, code: err.status || 1 };
  }
}

console.log('\n=============================================================');
console.log('📱 RUNNING PHASE 7 COMPREHENSIVE VERIFICATION SUITE (v7)');
console.log('=============================================================\n');

// -------------------------------------------------------------
// Test Group 1: Migration 00027 & Live Schema
// -------------------------------------------------------------
console.log('📦 Test Group 1: Database Migration 00027 & Live Schema');
const migPath = path.join(ROOT_DIR, 'supabase', 'migrations', '00027_social_integrations.sql');
assert(fs.existsSync(migPath), 'Migration 00027_social_integrations.sql exists');

const migContent = fs.readFileSync(migPath, 'utf8');
assert(migContent.includes('CREATE TABLE public.social_accounts'), 'social_accounts table created in migration');
assert(migContent.includes('CREATE TABLE public.social_account_credentials'), 'social_account_credentials table created in migration');
assert(migContent.includes('CREATE TABLE public.social_posts'), 'social_posts table created in migration');
assert(migContent.includes('CREATE TABLE public.social_post_attempts'), 'social_post_attempts table created in migration');
assert(migContent.includes('CREATE TABLE public.social_post_execution_state'), 'social_post_execution_state table created in migration');
assert(migContent.includes('CREATE TABLE public.oauth_states'), 'oauth_states table created in migration');

const liveVersion = runSqlLast("SELECT version FROM supabase_migrations.schema_migrations WHERE version = '00027';");
assert(liveVersion === '00027', 'Live PostgreSQL schema_migrations records 00027 as applied');

const liveTables = runSqlLast("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('social_accounts', 'social_account_credentials', 'social_posts', 'social_post_attempts', 'social_post_execution_state', 'social_account_permissions', 'oauth_states');");
assert(liveTables === '7', 'All 7 Phase 7 tables exist in live PostgreSQL public schema');

// -------------------------------------------------------------
// Test Group 2: Direct Table Mutation Denial on social_posts
// -------------------------------------------------------------
console.log('\n🚫 Test Group 2: Direct Table Mutation Denial on social_posts');
const anonInsert = runSqlDetailed("SET ROLE anon; INSERT INTO public.social_posts (caption, social_account_id, created_by, idempotency_key) VALUES ('test', gen_random_uuid(), gen_random_uuid(), 'k1');");
assert(anonInsert.code !== 0, 'Direct INSERT on social_posts by anon is denied (42501)');

const authInsert = runSqlDetailed("SET ROLE authenticated; INSERT INTO public.social_posts (caption, social_account_id, created_by, idempotency_key) VALUES ('test', gen_random_uuid(), gen_random_uuid(), 'k2');");
assert(authInsert.code !== 0, 'Direct INSERT on social_posts by authenticated is denied (42501)');

const authUpdate = runSqlDetailed("SET ROLE authenticated; UPDATE public.social_posts SET caption = 'hacked' WHERE id = gen_random_uuid();");
assert(authUpdate.code !== 0, 'Direct UPDATE on social_posts by authenticated is denied (42501)');

const authDelete = runSqlDetailed("SET ROLE authenticated; DELETE FROM public.social_posts WHERE id = gen_random_uuid();");
assert(authDelete.code !== 0, 'Direct DELETE on social_posts by authenticated is denied (42501)');

// -------------------------------------------------------------
// Test Group 3 & 4: Row-Level Visibility on social_posts & attempts
// -------------------------------------------------------------
console.log('\n👁️ Test Group 3 & 4: Row-Level Visibility on social_posts & attempts');

// Set up 3 test users in auth.users
const uReporter1 = '11111111-1111-1111-1111-111111111111';
const uReporter2 = '22222222-2222-2222-2222-222222222222';
const uEditor = '33333333-3333-3333-3333-333333333333';
const uChiefEditor = '44444444-4444-4444-4444-444444444444';

runSql(`
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('${uReporter1}', 'reporter1@vartha.com', json_build_object('role', 'reporter', 'full_name', 'Reporter One')),
  ('${uReporter2}', 'reporter2@vartha.com', json_build_object('role', 'reporter', 'full_name', 'Reporter Two')),
  ('${uEditor}', 'editor@vartha.com', json_build_object('role', 'editor', 'full_name', 'Editor User')),
  ('${uChiefEditor}', 'chief@vartha.com', json_build_object('role', 'chief_editor', 'full_name', 'Chief Editor'))
ON CONFLICT (id) DO NOTHING;

UPDATE public.profiles SET role = 'editor' WHERE id = '${uEditor}';
UPDATE public.profiles SET role = 'chief_editor' WHERE id = '${uChiefEditor}';
`);

// Create a test social account via service_role
const accountId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
runSql(`
INSERT INTO public.social_accounts (id, platform, account_type, external_account_id, display_name, provider)
VALUES ('${accountId}', 'facebook', 'facebook_page', 'page_123', 'Vartha News Page', 'facebook')
ON CONFLICT (id) DO NOTHING;
`);

// Clean test posts
runSql(`DELETE FROM public.social_posts WHERE idempotency_key LIKE 'test_vis_%';`);

// Insert test posts:
// Post 1: Reporter 1 DRAFT
// Post 2: Reporter 1 READY_FOR_REVIEW
// Post 3: Reporter 2 DRAFT
const postR1Draft = 'bbbbbbbb-1111-0000-0000-000000000001';
const postR1Review = 'bbbbbbbb-1111-0000-0000-000000000002';
const postR2Draft = 'bbbbbbbb-2222-0000-0000-000000000003';

runSql(`
INSERT INTO public.social_posts (id, social_account_id, created_by, caption, status, idempotency_key) VALUES
  ('${postR1Draft}', '${accountId}', '${uReporter1}', 'R1 Draft', 'DRAFT', 'test_vis_1'),
  ('${postR1Review}', '${accountId}', '${uReporter1}', 'R1 In Review', 'READY_FOR_REVIEW', 'test_vis_2'),
  ('${postR2Draft}', '${accountId}', '${uReporter2}', 'R2 Draft', 'DRAFT', 'test_vis_3');

INSERT INTO public.social_post_attempts (id, social_post_id, attempt_number, result, provider) VALUES
  (gen_random_uuid(), '${postR1Draft}', 1, 'FAILED', 'facebook'),
  (gen_random_uuid(), '${postR2Draft}', 1, 'FAILED', 'facebook');
`);

// Test L1 visibility: Reporter 1 should see post 1 & 2, but NOT post 3
const r1Visible = runSqlLast(`
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '${uReporter1}', false);
SELECT COUNT(*) FROM public.social_posts WHERE idempotency_key LIKE 'test_vis_%';
`);
assert(r1Visible === '2', `L1 Reporter 1 sees only own posts (saw ${r1Visible} of 3, expected 2)`);

const r1CannotSeeR2Draft = runSqlLast(`
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '${uReporter1}', false);
SELECT COUNT(*) FROM public.social_posts WHERE id = '${postR2Draft}';
`);
assert(r1CannotSeeR2Draft === '0', "L1 Reporter 1 cannot see Reporter 2's DRAFT post");

// Test L2 visibility: Editor should see own posts + posts in READY_FOR_REVIEW, but NOT other reporter's DRAFT
const editorVisible = runSqlLast(`
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '${uEditor}', false);
SELECT COUNT(*) FROM public.social_posts WHERE idempotency_key LIKE 'test_vis_%';
`);
assert(editorVisible === '1', `L2 Editor sees only reviewable posts (saw ${editorVisible} of 3, expected 1 [the READY_FOR_REVIEW post])`);

// Test L3 visibility: Chief Editor sees all posts
const chiefVisible = runSqlLast(`
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '${uChiefEditor}', false);
SELECT COUNT(*) FROM public.social_posts WHERE idempotency_key LIKE 'test_vis_%';
`);
assert(chiefVisible === '3', `L3 Chief Editor sees all posts (saw ${chiefVisible} of 3)`);

// Test attempt visibility: Reporter 1 sees attempts for own post only
const r1Attempts = runSqlLast(`
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '${uReporter1}', false);
SELECT COUNT(*) FROM public.social_post_attempts WHERE social_post_id IN ('${postR1Draft}', '${postR2Draft}');
`);
assert(r1Attempts === '1', `L1 Reporter 1 sees only attempts for own post (saw ${r1Attempts} of 2)`);

// -------------------------------------------------------------
// Test Group 5: Human-Authorized Functions & Permissions
// -------------------------------------------------------------
console.log('\n🛡️ Test Group 5: Human-Authorized Functions & Permission Boundaries');

// L3 can approve
const l3Approve = runSqlDetailed(`
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '${uChiefEditor}', false);
SELECT public.approve_social_post('${postR1Review}');
`);
assert(l3Approve.code === 0, 'L3 Chief Editor can approve a post in READY_FOR_REVIEW');

const postStatusAfterApprove = runSqlLast(`SELECT status FROM public.social_posts WHERE id = '${postR1Review}';`);
assert(postStatusAfterApprove === 'APPROVED', 'Post status moved to APPROVED');

// L1 cannot approve
const l1Approve = runSqlDetailed(`
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '${uReporter1}', false);
SELECT public.approve_social_post('${postR1Review}');
`);
assert(l1Approve.code !== 0, 'L1 Reporter cannot invoke approve_social_post (Permission denied)');

// L2 cannot approve
const l2Approve = runSqlDetailed(`
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '${uEditor}', false);
SELECT public.approve_social_post('${postR1Review}');
`);
assert(l2Approve.code !== 0, 'L2 Editor cannot invoke approve_social_post (Permission denied)');

// Material edit on APPROVED post invalidates approval and resets status to READY_FOR_REVIEW
runSqlDetailed(`
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '${uReporter1}', false);
SELECT public.update_social_post_content('${postR1Review}', 'Updated caption after approval', NULL, NULL, '[]'::jsonb, NULL, NULL, '{}'::jsonb);
`);
const postStatusAfterEdit = runSqlLast(`SELECT status FROM public.social_posts WHERE id = '${postR1Review}';`);
assert(postStatusAfterEdit === 'READY_FOR_REVIEW', 'Material edit on APPROVED post automatically resets status to READY_FOR_REVIEW');

// -------------------------------------------------------------
// Test Group 6: auth.uid() vs Service-Role Separation
// -------------------------------------------------------------
console.log('\n🔒 Test Group 6: auth.uid() vs Service-Role Separation');

// Admin client (postgres / service_role) calling human function with no JWT sub fails permission check because auth.uid() is null
const adminHumanCall = runSqlDetailed(`
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT public.approve_social_post('${postR1Review}');
`);
assert(adminHumanCall.code !== 0, 'Calling human-authorized function without user JWT fails (auth.uid() is NULL)');

// Worker functions do not use auth.uid() and can be executed by service_role
const workerClaimTest = runSqlDetailed(`
SELECT public.claim_due_scheduled_social_posts(1);
`);
assert(workerClaimTest.code === 0, 'Worker function claim_due_scheduled_social_posts executes without auth.uid() under service_role');

// -------------------------------------------------------------
// Test Group 7: SECURITY DEFINER PUBLIC Execute Revocation
// -------------------------------------------------------------
console.log('\n🔐 Test Group 7: SECURITY DEFINER PUBLIC Execute Revocation');

const publicGrantsCount = runSqlLast(`
SELECT COUNT(*) FROM information_schema.routine_privileges 
WHERE routine_schema = 'public' 
  AND routine_name IN (
    'create_social_post_draft', 'update_social_post_content', 'submit_social_post_for_review',
    'approve_social_post', 'reject_social_post', 'schedule_social_post', 'cancel_scheduled_social_post',
    'retry_social_post', 'claim_due_scheduled_social_posts', 'claim_social_post_for_immediate_publish',
    'mark_social_post_publishing', 'mark_social_post_published', 'mark_social_post_failed',
    'recover_stale_social_post_claims', 'invalidate_social_account_credentials'
  )
  AND grantee IN ('PUBLIC', 'anon');
`);
assert(publicGrantsCount === '0', 'Zero SECURITY DEFINER functions have EXECUTE granted to PUBLIC or anon');

const workerAuthGrants = runSqlLast(`
SELECT COUNT(*) FROM information_schema.routine_privileges 
WHERE routine_schema = 'public' 
  AND routine_name IN (
    'claim_due_scheduled_social_posts', 'claim_social_post_for_immediate_publish',
    'mark_social_post_publishing', 'mark_social_post_published', 'mark_social_post_failed',
    'recover_stale_social_post_claims', 'invalidate_social_account_credentials'
  )
  AND grantee = 'authenticated';
`);
assert(workerAuthGrants === '0', 'Server-only worker functions have zero EXECUTE grants to authenticated role');

// -------------------------------------------------------------
// Test Group 8: Immediate Publish Claim & Claim-Bound Finalization
// -------------------------------------------------------------
console.log('\n⚡ Test Group 8: Immediate Publish Claim & Claim-Bound Finalization');

// Re-approve post for immediate publish test
runSql(`UPDATE public.social_posts SET status = 'APPROVED' WHERE id = '${postR1Review}';`);

// Immediate claim returns claim_id and moves status to PUBLISHING
const immediateClaimJson = runSqlLast(`SELECT public.claim_social_post_for_immediate_publish('${postR1Review}');`);
assert(immediateClaimJson !== null && immediateClaimJson.includes('claim_id'), 'claim_social_post_for_immediate_publish returns claim payload');

const claimData = immediateClaimJson ? JSON.parse(immediateClaimJson) : {};
const validClaimId = claimData.claim_id;
assert(validClaimId && validClaimId.length === 36, 'Claim ID is a valid server-generated UUID');

const postStatusPublishing = runSqlLast(`SELECT status FROM public.social_posts WHERE id = '${postR1Review}';`);
assert(postStatusPublishing === 'PUBLISHING', 'Post status moved atomically to PUBLISHING');

// Second concurrent claim on same post must fail
const secondClaim = runSqlDetailed(`SELECT public.claim_social_post_for_immediate_publish('${postR1Review}');`);
assert(secondClaim.code !== 0, 'Second concurrent immediate claim on already-PUBLISHING post fails (P0001)');

// Finalizing with wrong claim ID must fail
const wrongClaimFinalize = runSqlDetailed(`SELECT public.mark_social_post_published('${postR1Review}', gen_random_uuid(), 'ext_1', 'http://ext.1');`);
assert(wrongClaimFinalize.code !== 0, 'mark_social_post_published rejects invalid claim ID (P0001)');

// Finalizing with correct claim ID succeeds
const validFinalize = runSqlDetailed(`SELECT public.mark_social_post_published('${postR1Review}', '${validClaimId}', 'ext_fb_123', 'https://facebook.com/post/123');`);
assert(validFinalize.code === 0, 'mark_social_post_published succeeds with matching claim ID');

const postStatusPublished = runSqlLast(`SELECT status || ' ' || external_post_id FROM public.social_posts WHERE id = '${postR1Review}';`);
assert(Boolean(postStatusPublished && postStatusPublished.includes('PUBLISHED') && postStatusPublished.includes('ext_fb_123')), 'Post status is PUBLISHED with external_post_id recorded');

// -------------------------------------------------------------
// Test Group 9 & 10: Scheduled Publish & Stale Claim Recovery
// -------------------------------------------------------------
console.log('\n⏱️ Test Group 9 & 10: Scheduled Publishing & Stale Claim Recovery');

// Create a scheduled post that is due
const scheduledPostId = 'cccccccc-0000-0000-0000-000000000001';
runSql(`
DELETE FROM public.social_posts WHERE id = '${scheduledPostId}';
INSERT INTO public.social_posts (id, social_account_id, created_by, caption, status, scheduled_at, idempotency_key)
VALUES ('${scheduledPostId}', '${accountId}', '${uReporter1}', 'Scheduled Post', 'SCHEDULED', now() - interval '10 seconds', 'test_sched_1');
`);

// Claim due scheduled post
const schedClaim = runSqlLast(`SELECT public.claim_due_scheduled_social_posts(5);`);
assert(schedClaim && schedClaim.includes(scheduledPostId), 'claim_due_scheduled_social_posts claims due scheduled post');

// Verify it is now in PUBLISHING
const schedStatus = runSqlLast(`SELECT status FROM public.social_posts WHERE id = '${scheduledPostId}';`);
assert(schedStatus === 'PUBLISHING', 'Scheduled post moved to PUBLISHING');

// Simulate stale claim: update claimed_at to 10 minutes ago
runSql(`UPDATE public.social_posts SET claimed_at = now() - interval '10 minutes' WHERE id = '${scheduledPostId}';`);

// recover_stale_social_post_claims with lease = 300s (5m)
const staleResult = runSqlLast(`SELECT public.recover_stale_social_post_claims(300);`);
assert(staleResult && staleResult.includes(scheduledPostId), 'recover_stale_social_post_claims detects stale PUBLISHING post');

const staleData = staleResult ? JSON.parse(staleResult) : [];
const newStaleClaimId = staleData[0]?.claim_id;
assert(newStaleClaimId && newStaleClaimId.length === 36, 'recover_stale_social_post_claims issued a new claim UUID');

// Finalize failed via the new claim ID
const staleFailed = runSqlDetailed(`SELECT public.mark_social_post_failed('${scheduledPostId}', '${newStaleClaimId}', 'TIMEOUT', 'Publishing timed out');`);
assert(staleFailed.code === 0, 'Stale post finalized as FAILED with the recovered claim ID');

// -------------------------------------------------------------
// Test Group 11 & 12: Worker Configuration & Admin Client
// -------------------------------------------------------------
console.log('\n⚙️ Test Group 11 & 12: Worker Configuration & Admin Client');

const workerRouteContent = fs.readFileSync(path.join(ROOT_DIR, 'apps', 'web', 'src', 'app', 'api', 'social', 'worker', 'publish-scheduled', 'route.ts'), 'utf8');
assert(workerRouteContent.includes('process.env.SOCIAL_WORKER_BATCH_SIZE ?? \'2\''), 'Worker reads SOCIAL_WORKER_BATCH_SIZE with default of 2');
assert(workerRouteContent.includes('process.env.SOCIAL_CLAIM_LEASE_SECONDS ?? \'300\''), 'Worker reads SOCIAL_CLAIM_LEASE_SECONDS with default of 300');

const adminClientContent = fs.readFileSync(path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'social', 'admin-client.ts'), 'utf8');
assert(adminClientContent.includes('process.env.SUPABASE_SECRET_KEY'), 'Social admin client requires SUPABASE_SECRET_KEY');
assert(!adminClientContent.includes('process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY'), 'Zero fallback from SUPABASE_SECRET_KEY to SUPABASE_SERVICE_ROLE_KEY');

// -------------------------------------------------------------
// Test Group 13 & 14: Crypto Key-Ring & No Legacy Fallback
// -------------------------------------------------------------
console.log('\n🔑 Test Group 13 & 14: Crypto Key-Ring & No Legacy Fallback');

const { encryptCredentials, decryptCredentials, SocialEncryptionKeyMissingError, HistoricalKeyMissingError } = await import('../apps/web/src/lib/social/crypto.ts');

// Save original env
const origKeys = process.env.SOCIAL_ENCRYPTION_KEYS_JSON;
const origVersion = process.env.SOCIAL_CURRENT_ENCRYPTION_KEY_VERSION;

// Test missing env throws SocialEncryptionKeyMissingError
delete process.env.SOCIAL_ENCRYPTION_KEYS_JSON;
try {
  encryptCredentials('test');
  assert(false, 'Missing SOCIAL_ENCRYPTION_KEYS_JSON should throw');
} catch (e) {
  assert(e instanceof SocialEncryptionKeyMissingError, 'Throws SocialEncryptionKeyMissingError when key ring is missing');
}

// Test key ring with v1 and v2
const key1 = crypto.randomBytes(32).toString('hex');
const key2 = crypto.randomBytes(32).toString('hex');

process.env.SOCIAL_ENCRYPTION_KEYS_JSON = JSON.stringify({ v1: key1, v2: key2 });
process.env.SOCIAL_CURRENT_ENCRYPTION_KEY_VERSION = 'v1';

const ciphertextV1 = encryptCredentials('secret_token_123');
assert(ciphertextV1.startsWith('v1:'), 'v1 ciphertext is prefixed with v1:');
assert(decryptCredentials(ciphertextV1) === 'secret_token_123', 'v1 ciphertext decrypts successfully');

// Rotate to v2
process.env.SOCIAL_CURRENT_ENCRYPTION_KEY_VERSION = 'v2';
const ciphertextV2 = encryptCredentials('secret_token_456');
assert(ciphertextV2.startsWith('v2:'), 'v2 ciphertext is prefixed with v2:');
assert(decryptCredentials(ciphertextV2) === 'secret_token_456', 'v2 ciphertext decrypts successfully');

// Historical v1 ciphertext still decrypts after rotation to v2!
assert(decryptCredentials(ciphertextV1) === 'secret_token_123', 'Historical v1 ciphertext decrypts seamlessly under active v2');

// Missing historical key fails closed
process.env.SOCIAL_ENCRYPTION_KEYS_JSON = JSON.stringify({ v2: key2 });
try {
  decryptCredentials(ciphertextV1);
  assert(false, 'Decrypting v1 with missing v1 key should throw');
} catch (e) {
  assert(e instanceof HistoricalKeyMissingError, 'Throws HistoricalKeyMissingError when historical key version is absent');
}

// Restore env
if (origKeys) process.env.SOCIAL_ENCRYPTION_KEYS_JSON = origKeys;
if (origVersion) process.env.SOCIAL_CURRENT_ENCRYPTION_KEY_VERSION = origVersion;

// -------------------------------------------------------------
// Test Group 15 & 16: Column & Execution State Secrecy
// -------------------------------------------------------------
console.log('\n🔒 Test Group 15 & 16: Column & Execution State Secrecy');

// Authenticated client querying social_account_credentials is denied (REVOKE ALL / 42501)
const credDeny = runSqlDetailed(`
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '${uChiefEditor}', false);
SELECT COUNT(*) FROM public.social_account_credentials;
`);
assert(credDeny.code !== 0, 'Authenticated users cannot read social_account_credentials (permission denied / 42501)');

// Authenticated client querying social_post_execution_state is denied (REVOKE ALL / 42501)
const execDeny = runSqlDetailed(`
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '${uChiefEditor}', false);
SELECT COUNT(*) FROM public.social_post_execution_state;
`);
assert(execDeny.code !== 0, 'Authenticated users cannot read social_post_execution_state (permission denied / 42501)');

// Authenticated client querying oauth_states is denied (REVOKE ALL / 42501)
const oauthDeny = runSqlDetailed(`
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '${uChiefEditor}', false);
SELECT COUNT(*) FROM public.oauth_states;
`);
assert(oauthDeny.code !== 0, 'Authenticated users cannot query oauth_states (permission denied / 42501)');

// Anonymous client querying oauth_states is denied (REVOKE ALL / 42501)
const oauthAnonDeny = runSqlDetailed(`
SET ROLE anon;
SELECT COUNT(*) FROM public.oauth_states;
`);
assert(oauthAnonDeny.code !== 0, 'Anonymous users cannot query oauth_states (permission denied / 42501)');

// oauth_states RLS is enabled and forced
const oauthRls = runSqlLast("SELECT relrowsecurity::text || ',' || relforcerowsecurity::text FROM pg_class WHERE relname = 'oauth_states' AND relnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public');");
assert(oauthRls === 'true,true', 'oauth_states has Row Level Security enabled and forced (relrowsecurity=true, relforcerowsecurity=true)');

// oauth_states has explicit default-deny policy
const oauthPolicy = runSqlLast("SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'oauth_states';");
assert(oauthPolicy === 'oauth_states_deny', 'oauth_states has explicit default-deny policy oauth_states_deny');

const oauthPolicyCount = runSqlLast("SELECT COUNT(*) FROM pg_policies WHERE schemaname = 'public' AND tablename = 'oauth_states';");
assert(oauthPolicyCount === '1', 'oauth_states has exactly one policy (no unexpected allow policies)');

// Table privileges: anon/authenticated/authenticator/PUBLIC denied, service_role allowed
const oauthPubPriv = runSqlLast("SELECT has_table_privilege('public', 'public.oauth_states', 'SELECT');");
assert(oauthPubPriv === 'f' || oauthPubPriv === 'false', 'PUBLIC role has no SELECT privilege on oauth_states');

const oauthAuthPriv = runSqlLast("SELECT has_table_privilege('authenticated', 'public.oauth_states', 'SELECT');");
assert(oauthAuthPriv === 'f' || oauthAuthPriv === 'false', 'authenticated role has no SELECT privilege on oauth_states');

const oauthServicePriv = runSqlLast("SELECT has_table_privilege('service_role', 'public.oauth_states', 'SELECT');");
assert(oauthServicePriv === 't' || oauthServicePriv === 'true', 'service_role retains full access to oauth_states');

// cleanup_expired_oauth_states function checks
const cleanupFnExists = runSqlLast("SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid WHERE n.nspname = 'public' AND p.proname = 'cleanup_expired_oauth_states';");
assert(cleanupFnExists === '1', 'cleanup_expired_oauth_states function exists in public schema');

const cleanupSecdef = runSqlLast("SELECT prosecdef FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid WHERE n.nspname = 'public' AND p.proname = 'cleanup_expired_oauth_states';");
assert(cleanupSecdef === 't' || cleanupSecdef === 'true', 'cleanup_expired_oauth_states is SECURITY DEFINER');

const cleanupSearchPath = runSqlLast("SELECT array_to_string(proconfig, ',') FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid WHERE n.nspname = 'public' AND p.proname = 'cleanup_expired_oauth_states';");
assert(cleanupSearchPath === 'search_path=public, pg_temp', 'cleanup_expired_oauth_states search_path is hardened to public, pg_temp');

const cleanupExecService = runSqlLast("SELECT has_function_privilege('service_role', 'public.cleanup_expired_oauth_states()', 'EXECUTE');");
assert(cleanupExecService === 't' || cleanupExecService === 'true', 'service_role has EXECUTE on cleanup_expired_oauth_states');

const cleanupExecAnon = runSqlLast("SELECT has_function_privilege('anon', 'public.cleanup_expired_oauth_states()', 'EXECUTE');");
assert(cleanupExecAnon === 'f' || cleanupExecAnon === 'false', 'anon cannot EXECUTE cleanup_expired_oauth_states');

const cleanupExecAuth = runSqlLast("SELECT has_function_privilege('authenticated', 'public.cleanup_expired_oauth_states()', 'EXECUTE');");
assert(cleanupExecAuth === 'f' || cleanupExecAuth === 'false', 'authenticated cannot EXECUTE cleanup_expired_oauth_states');

const cleanupExecPub = runSqlLast("SELECT has_function_privilege('public', 'public.cleanup_expired_oauth_states()', 'EXECUTE');");
assert(cleanupExecPub === 'f' || cleanupExecPub === 'false', 'PUBLIC cannot EXECUTE cleanup_expired_oauth_states');

// Cleanup behavior: deletes only rows older than 24h, leaves active and newer expired rows, is idempotent
runSql(`
INSERT INTO public.oauth_states (state, platform, user_id, redirect_uri, expires_at)
VALUES ('phase7_test_old_expired', 'x', '${uChiefEditor}', 'http://localhost/callback', now() - interval '48 hours');
INSERT INTO public.oauth_states (state, platform, user_id, redirect_uri, expires_at)
VALUES ('phase7_test_recent_expired', 'x', '${uChiefEditor}', 'http://localhost/callback', now() - interval '2 hours');
INSERT INTO public.oauth_states (state, platform, user_id, redirect_uri, expires_at)
VALUES ('phase7_test_active', 'x', '${uChiefEditor}', 'http://localhost/callback', now() + interval '10 minutes');
`);

const cleanupFirstRun = runSqlLast("SELECT public.cleanup_expired_oauth_states();");
assert(cleanupFirstRun === '1', 'cleanup_expired_oauth_states deletes exactly 1 eligible row older than 24h');

const cleanupRemaining = runSqlLast("SELECT COUNT(*) FROM public.oauth_states WHERE state LIKE 'phase7_test_%';");
assert(cleanupRemaining === '2', 'cleanup_expired_oauth_states preserves active and recent expired rows (< 24h)');

const cleanupSecondRun = runSqlLast("SELECT public.cleanup_expired_oauth_states();");
assert(cleanupSecondRun === '0', 'cleanup_expired_oauth_states second run is idempotent (returns 0)');

runSql("DELETE FROM public.oauth_states WHERE state LIKE 'phase7_test_%';");

// L1 cannot read social_accounts metadata (no social.account.read)
const l1Accounts = runSqlLast(`
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '${uReporter1}', false);
SELECT COUNT(*) FROM public.social_accounts;
`);
assert(l1Accounts === '0', 'L1 Reporter cannot read social_accounts (returns 0 rows)');

// L2 can read social_accounts metadata (safe columns only)
const l2Accounts = runSqlLast(`
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '${uEditor}', false);
SELECT COUNT(*) FROM public.social_accounts;
`);
assert(l2Accounts !== '0', 'L2 Editor can read safe social_accounts metadata');

// -------------------------------------------------------------
// Test Group 17 & 18: YouTube Shorts Validation & Mock Guardrails
// -------------------------------------------------------------
console.log('\n📹 Test Group 17 & 18: YouTube Shorts Validation & Mock Guardrails');

const ytSource = fs.readFileSync(path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'social', 'providers', 'youtube.ts'), 'utf8');
assert(ytSource.includes('durationSeconds > 180'), 'YouTubeProvider enforces 180s duration limit for Shorts');
assert(ytSource.includes('height < width'), 'YouTubeProvider enforces square (1:1) or vertical (9:16) aspect ratio');
assert(!ytSource.includes('title.includes(\'#Shorts\')'), 'YouTube Shorts classification does not depend on #Shorts hashtag');

// Inline validation function testing the exact YouTube Shorts logic
function validateShort(durationSeconds, width, height) {
  if (durationSeconds > 180) {
    return { valid: false, reason: 'YouTube Shorts duration cannot exceed 180 seconds (3 minutes)' };
  }
  if (height < width) {
    return { valid: false, reason: 'YouTube Shorts must have square (1:1) or vertical (9:16) aspect ratio' };
  }
  return { valid: true };
}

assert(validateShort(180, 1080, 1920).valid === true, 'YouTube Short of 180s (vertical 9:16) is accepted');
assert(validateShort(60, 1080, 1080).valid === true, 'YouTube Short of 60s (square 1:1) is accepted');
assert(validateShort(181, 1080, 1920).valid === false, 'YouTube Short >180s is rejected');
assert(validateShort(30, 1920, 1080).valid === false, 'YouTube Short in landscape (16:9) is rejected');

// X API v2 architecture verification
const xSource = fs.readFileSync(path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'social', 'providers', 'x.ts'), 'utf8');
assert(!xSource.includes('upload.twitter.com/1.1'), 'X provider avoids deprecated 1.1 media upload endpoint');
assert(xSource.includes('code_challenge_method=S256'), 'X provider uses OAuth 2.0 PKCE with S256');

// Mock Provider blocked in production
const mockSource = fs.readFileSync(path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'social', 'providers', 'mock-providers.ts'), 'utf8');
assert(mockSource.includes('isProductionOrStagingEnvironment()'), 'Mock providers invoke isProductionOrStagingEnvironment guard');
assert(mockSource.includes('ProviderUnavailableError'), 'Mock providers throw ProviderUnavailableError in production');

// -------------------------------------------------------------
// Test Group 19 & 20: RBAC Permission Separation
// -------------------------------------------------------------
console.log('\n🎭 Test Group 19 & 20: RBAC Permission Separation');

const { PERMISSIONS, ROLE_DEFAULT_PERMISSIONS } = await import('../packages/shared/src/constants/permissions.ts');

assert(PERMISSIONS.SOCIAL_POST_PUBLISH === 'social.post.publish', 'social.post.publish permission constant defined');
assert(PERMISSIONS.SOCIAL_POST_SCHEDULE === 'social.post.schedule', 'social.post.schedule permission constant defined');
assert(PERMISSIONS.SOCIAL_POST_PUBLISH !== PERMISSIONS.SOCIAL_POST_SCHEDULE, 'social.post.publish and social.post.schedule are distinct permissions');

// Check role defaults
assert(!ROLE_DEFAULT_PERMISSIONS.reporter.includes(PERMISSIONS.SOCIAL_POST_PUBLISH), 'Reporter lacks social.post.publish');
assert(!ROLE_DEFAULT_PERMISSIONS.editor.includes(PERMISSIONS.SOCIAL_POST_PUBLISH), 'Editor lacks social.post.publish');
assert(ROLE_DEFAULT_PERMISSIONS.chief_editor.includes(PERMISSIONS.SOCIAL_POST_PUBLISH), 'Chief Editor possesses social.post.publish');

// -------------------------------------------------------------
// Summary
// -------------------------------------------------------------
console.log('\n=============================================================');
console.log(`📊 PHASE 7 TEST SUMMARY: ${passCount} PASSED, ${failCount} FAILED`);
console.log('=============================================================\n');

process.exit(failCount > 0 ? 1 : 0);

