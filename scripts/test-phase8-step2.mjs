/**
 * Phase 8 Step 2 — Advertisement Management: Database Foundation & Security
 * Comprehensive verification suite covering all 18 required test cases (A–R).
 *
 * Tests:
 *  A. Placement seed is idempotent
 *  B. All intended placements exist
 *  C. Duplicate placement rows cannot be accidentally created
 *  D. L1 (reporter) cannot create advertisements
 *  E. L1 (reporter) cannot edit advertisements
 *  F. L2 (editor) cannot create advertisements
 *  G. L2 (editor) cannot activate/deactivate advertisements
 *  H. L3 (chief_editor) can manage advertisements
 *  I. Anonymous users cannot directly INSERT ad_impressions
 *  J. Anonymous users cannot directly INSERT ad_clicks
 *  K. Tracking tables cannot be read publicly (campaign data not exposed)
 *  L. Deleted ads are not publicly eligible
 *  M. Future scheduled ads are not publicly eligible
 *  N. Expired ads are not publicly eligible
 *  O. Inactive ads are not publicly eligible
 *  P. Active eligible ads remain publicly retrievable
 *  Q. Existing getPublicActiveAd('header_banner') remains functional
 *  R. Migration file exists and contains expected content
 *
 * Additional schema verification tests:
 *  - All new columns exist
 *  - Indexes created
 *  - Audit trigger exists
 *  - RLS policies correct
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

// Load env from apps/web/.env.local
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
  } catch {
    return null;
  }
}

function runSqlFails(sql) {
  try {
    execSync('docker exec -i supabase_db_News_Website psql -U postgres -d postgres -t -A -v ON_ERROR_STOP=1', {
      input: sql,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe']
    });
    return false;
  } catch {
    return true;
  }
}

// --------------------------------------------------------------------------
// Setup: find existing reporter/editor/chief_editor profile IDs
// --------------------------------------------------------------------------
async function getProfilesByRole() {
  const { data } = await adminSb.from('profiles').select('id, role').in('role', ['reporter','editor','chief_editor']);
  const byRole = {};
  for (const p of (data || [])) {
    if (!byRole[p.role]) byRole[p.role] = p.id;
  }
  return byRole;
}

console.log('\n=============================================================');
console.log('📢 RUNNING PHASE 8 STEP 2 VERIFICATION SUITE');
console.log('=============================================================\n');

// --------------------------------------------------------------------------
// Test Group 1: Migration file integrity
// --------------------------------------------------------------------------
console.log('📦 Test Group 1: Migration File Integrity');

const migPath = path.join(ROOT_DIR, 'supabase', 'migrations', '00028_phase8_advertisements.sql');
assert(fs.existsSync(migPath), 'Migration 00028_phase8_advertisements.sql exists');

const migContent = fs.readFileSync(migPath, 'utf8');
assert(migContent.includes('INSERT INTO ad_placements'), 'Migration seeds ad_placements');
assert(migContent.includes("ON CONFLICT (code) DO UPDATE"), 'Migration uses idempotent upsert');
assert(migContent.includes('deleted_at'), 'Migration adds deleted_at column');
assert(migContent.includes('updated_by'), 'Migration adds updated_by column');
assert(migContent.includes('advertiser_name'), 'Migration adds advertiser_name column');
assert(migContent.includes('alt_text'), 'Migration adds alt_text column');
assert(migContent.includes('DROP POLICY IF EXISTS "ad_impressions_insert"'), 'Migration removes insecure impressions INSERT policy');
assert(migContent.includes('DROP POLICY IF EXISTS "ad_clicks_insert"'), 'Migration removes insecure clicks INSERT policy');
assert(migContent.includes('audit_advertisement_changes'), 'Migration creates audit trigger function');
assert(migContent.includes('trigger_audit_advertisement_changes'), 'Migration attaches audit trigger');
assert(migContent.includes('SECURITY DEFINER'), 'Audit function uses SECURITY DEFINER');
assert(migContent.includes("SET search_path = public"), 'Audit function sets explicit search_path');

// --------------------------------------------------------------------------
// Test Group 2: Test A — Placement seed idempotency
// --------------------------------------------------------------------------
console.log('\n📦 Test Group 2 (Test A): Placement Seed Idempotency');

// Run the upsert SQL again — should not error or create duplicates
const countBefore = runSql("SELECT COUNT(*) FROM ad_placements;");
const idempotentSql = `
INSERT INTO ad_placements (code, label_kn, label_en, width, height, is_active, max_ads)
VALUES ('header_banner', 'ಹೆಡರ್', 'Header Banner', 728, 90, true, 1)
ON CONFLICT (code) DO UPDATE SET label_en = EXCLUDED.label_en;
`;
const idempotentFailed = runSqlFails(idempotentSql);
const countAfter = runSql("SELECT COUNT(*) FROM ad_placements;");
assert(!idempotentFailed, 'Idempotent upsert on existing placement does not error');
assert(countBefore === countAfter, `Placement count unchanged after re-upsert (${countBefore} rows)`);

// --------------------------------------------------------------------------
// Test Group 3: Test B — All intended placements exist
// --------------------------------------------------------------------------
console.log('\n📦 Test Group 3 (Test B): All Intended Placements Exist');

const EXPECTED_PLACEMENTS = [
  'header_banner','homepage_top','homepage_middle','homepage_sidebar',
  'sidebar_top','article_top','in_feed','article_middle','article_bottom',
  'footer','mobile_top','mobile_middle'
];
for (const code of EXPECTED_PLACEMENTS) {
  const result = runSql(`SELECT code FROM ad_placements WHERE code = '${code}';`);
  assert(result === code, `Placement '${code}' exists in ad_placements`);
}

// --------------------------------------------------------------------------
// Test Group 4: Test C — No duplicate placements possible
// --------------------------------------------------------------------------
console.log('\n📦 Test Group 4 (Test C): No Duplicate Placements');

const dupFails = runSqlFails(`
  INSERT INTO ad_placements (code, label_en, width, height) 
  VALUES ('header_banner', 'Header Banner Duplicate', 728, 90);
`);
assert(dupFails, 'Duplicate placement code INSERT correctly rejected by UNIQUE constraint');

// --------------------------------------------------------------------------
// Test Group 5: Tests D, E, F, G, H — RBAC permission checks
// --------------------------------------------------------------------------
console.log('\n📦 Test Group 5 (Tests D–H): RBAC Permission Boundaries');

// Check permissions table directly
const adPermCodes = ['ad.create','ad.edit','ad.delete','ad.activate','ad.deactivate'];

for (const perm of adPermCodes) {
  const reporterHas = runSql(`
    SELECT COUNT(*) FROM role_permissions WHERE role='reporter' AND permission_code='${perm}';
  `);
  assert(reporterHas === '0', `L1 reporter does NOT have ${perm} (Test D/E)`);

  const editorHas = runSql(`
    SELECT COUNT(*) FROM role_permissions WHERE role='editor' AND permission_code='${perm}';
  `);
  assert(editorHas === '0', `L2 editor does NOT have ${perm} (Test F/G)`);

  const chiefHas = runSql(`
    SELECT COUNT(*) FROM role_permissions WHERE role='chief_editor' AND permission_code='${perm}';
  `);
  assert(chiefHas === '1', `L3 chief_editor HAS ${perm} (Test H)`);
}

// --------------------------------------------------------------------------
// Test Group 6: Tests I & J — Anonymous cannot INSERT tracking records
// --------------------------------------------------------------------------
console.log('\n📦 Test Group 6 (Tests I & J): Anonymous Tracking INSERT Blocked');

// Verify policies are gone at DB level
const impInsertPolicy = runSql(`
  SELECT COUNT(*) FROM pg_policies 
  WHERE tablename='ad_impressions' AND policyname='ad_impressions_insert';
`);
assert(impInsertPolicy === '0', 'ad_impressions_insert policy removed from database');

const clkInsertPolicy = runSql(`
  SELECT COUNT(*) FROM pg_policies 
  WHERE tablename='ad_clicks' AND policyname='ad_clicks_insert';
`);
assert(clkInsertPolicy === '0', 'ad_clicks_insert policy removed from database');

// Attempt direct anon insert via REST API (Test I)
const fakeAdId = '00000000-0000-0000-0000-000000000001';
const impInsertRes = await anonSb.from('ad_impressions').insert({ ad_id: fakeAdId, page_url: '/test' });
assert(impInsertRes.error !== null, 'Test I: Anonymous INSERT to ad_impressions is rejected');

// Attempt direct anon insert via REST API (Test J)
const clkInsertRes = await anonSb.from('ad_clicks').insert({ ad_id: fakeAdId, page_url: '/test' });
assert(clkInsertRes.error !== null, 'Test J: Anonymous INSERT to ad_clicks is rejected');

// --------------------------------------------------------------------------
// Test Group 7: Test K — Tracking data not publicly readable
// --------------------------------------------------------------------------
console.log('\n📦 Test Group 7 (Test K): Tracking Data Not Publicly Readable');

const impSelectRes = await anonSb.from('ad_impressions').select('*').limit(1);
assert(
  impSelectRes.error !== null || (impSelectRes.data && impSelectRes.data.length === 0),
  'Test K: Anon cannot read ad_impressions data (no public SELECT policy)'
);

const clkSelectRes = await anonSb.from('ad_clicks').select('*').limit(1);
assert(
  clkSelectRes.error !== null || (clkSelectRes.data && clkSelectRes.data.length === 0),
  'Test K: Anon cannot read ad_clicks data (no public SELECT policy)'
);

// --------------------------------------------------------------------------
// Test Group 8: Tests L, M, N, O, P — Public eligibility rules
// --------------------------------------------------------------------------
console.log('\n📦 Test Group 8 (Tests L–P): Public Ad Eligibility Rules');

// Ensure header_banner placement exists
await adminSb.from('ad_placements').upsert({ 
  code: 'header_banner', label_en: 'Header Banner', width: 728, height: 90, is_active: true, max_ads: 1 
}, { onConflict: 'code' });

const now = new Date();
const past = new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString(); // 2h ago
const future = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(); // +24h
const yesterday = new Date(now.getTime() - 48 * 60 * 60 * 1000).toISOString(); // 48h ago

// Test L: Soft-deleted ad not publicly visible
const { data: delAd } = await adminSb.from('advertisements').insert({
  title: 'Test L: Deleted Ad',
  image_url: 'https://example.com/del.jpg',
  destination_url: 'https://example.com',
  placement: 'header_banner',
  is_active: true,
  deleted_at: now.toISOString(),
}).select('id').single();
const delAdVisible = await anonSb.from('advertisements').select('id').eq('id', delAd.id).maybeSingle();
assert(delAdVisible.data === null, 'Test L: Soft-deleted ad not visible to anon');

// Test M: Future scheduled ad not publicly visible
const { data: futureAd } = await adminSb.from('advertisements').insert({
  title: 'Test M: Future Scheduled Ad',
  image_url: 'https://example.com/future.jpg',
  destination_url: 'https://example.com',
  placement: 'header_banner',
  is_active: true,
  start_date: future,
}).select('id').single();
const futureAdVisible = await anonSb.from('advertisements').select('id').eq('id', futureAd.id).maybeSingle();
assert(futureAdVisible.data === null, 'Test M: Future scheduled ad not visible to anon');

// Test N: Expired ad not publicly visible
const { data: expiredAd } = await adminSb.from('advertisements').insert({
  title: 'Test N: Expired Ad',
  image_url: 'https://example.com/expired.jpg',
  destination_url: 'https://example.com',
  placement: 'header_banner',
  is_active: true,
  start_date: yesterday,
  end_date: past,
}).select('id').single();
const expiredAdVisible = await anonSb.from('advertisements').select('id').eq('id', expiredAd.id).maybeSingle();
assert(expiredAdVisible.data === null, 'Test N: Expired ad not visible to anon');

// Test O: Inactive (is_active=false) ad not publicly visible
const { data: inactiveAd } = await adminSb.from('advertisements').insert({
  title: 'Test O: Inactive Ad',
  image_url: 'https://example.com/inactive.jpg',
  destination_url: 'https://example.com',
  placement: 'header_banner',
  is_active: false,
}).select('id').single();
const inactiveAdVisible = await anonSb.from('advertisements').select('id').eq('id', inactiveAd.id).maybeSingle();
assert(inactiveAdVisible.data === null, 'Test O: Inactive ad not visible to anon');

// Test P: Active, in-date, non-deleted ad IS publicly visible
const { data: activeAd } = await adminSb.from('advertisements').insert({
  title: 'Test P: Active Eligible Ad',
  image_url: 'https://example.com/active.jpg',
  destination_url: 'https://example.com',
  placement: 'header_banner',
  is_active: true,
}).select('id').single();
const activeAdVisible = await anonSb.from('advertisements').select('id').eq('id', activeAd.id).maybeSingle();
assert(activeAdVisible.data !== null, 'Test P: Active eligible ad is visible to anon');

// --------------------------------------------------------------------------
// Test Group 9: Test Q — getPublicActiveAd('header_banner') still works
// --------------------------------------------------------------------------
console.log('\n📦 Test Group 9 (Test Q): getPublicActiveAd Backward Compatibility');

// Simulate what getPublicActiveAd does (anon client, placement filter, is_active, date range)
const nowStr = new Date().toISOString();
const { data: publicAd, error: pubErr } = await anonSb
  .from('advertisements')
  .select('id, title, image_url, destination_url')
  .eq('placement', 'header_banner')
  .eq('is_active', true)
  .or(`start_date.is.null,start_date.lte.${nowStr}`)
  .or(`end_date.is.null,end_date.gte.${nowStr}`)
  .order('priority', { ascending: false })
  .limit(1)
  .maybeSingle();

assert(pubErr === null, 'Test Q: getPublicActiveAd query does not error');
assert(
  publicAd !== null && publicAd.id === activeAd.id,
  'Test Q: getPublicActiveAd returns the active header_banner ad'
);
assert(publicAd !== null && typeof publicAd.id === 'string', 'Test Q: returned ad has id field');
assert(publicAd !== null && typeof publicAd.title === 'string', 'Test Q: returned ad has title field');
assert(publicAd !== null && typeof publicAd.image_url === 'string', 'Test Q: returned ad has image_url field');
assert(publicAd !== null && typeof publicAd.destination_url === 'string', 'Test Q: returned ad has destination_url field');

// --------------------------------------------------------------------------
// Test Group 10: Schema verification — new columns and indexes
// --------------------------------------------------------------------------
console.log('\n📦 Test Group 10: Schema Verification — New Columns & Indexes');

const newAdCols = ['deleted_at','updated_by','advertiser_name','advertiser_contact','internal_notes','alt_text','size_code'];
for (const col of newAdCols) {
  const exists = runSql(`
    SELECT COUNT(*) FROM information_schema.columns 
    WHERE table_schema='public' AND table_name='advertisements' AND column_name='${col}';
  `);
  assert(exists === '1', `advertisements.${col} column exists`);
}

const newImpCols = ['session_id','referrer','locale','device_type'];
for (const col of newImpCols) {
  const exists = runSql(`
    SELECT COUNT(*) FROM information_schema.columns 
    WHERE table_schema='public' AND table_name='ad_impressions' AND column_name='${col}';
  `);
  assert(exists === '1', `ad_impressions.${col} column exists`);
  
  const existsClk = runSql(`
    SELECT COUNT(*) FROM information_schema.columns 
    WHERE table_schema='public' AND table_name='ad_clicks' AND column_name='${col}';
  `);
  assert(existsClk === '1', `ad_clicks.${col} column exists`);
}

// Indexes
const idxDeleted = runSql(`
  SELECT COUNT(*) FROM pg_indexes 
  WHERE tablename='advertisements' AND indexname='idx_advertisements_deleted';
`);
assert(idxDeleted === '1', 'idx_advertisements_deleted index exists');

const idxEligible = runSql(`
  SELECT COUNT(*) FROM pg_indexes 
  WHERE tablename='advertisements' AND indexname='idx_advertisements_public_eligible';
`);
assert(idxEligible === '1', 'idx_advertisements_public_eligible index exists');

// --------------------------------------------------------------------------
// Test Group 11: Audit trigger existence
// --------------------------------------------------------------------------
console.log('\n📦 Test Group 11: Audit Trigger Existence');

const triggerExists = runSql(`
  SELECT COUNT(*) FROM pg_trigger 
  WHERE tgname='trigger_audit_advertisement_changes';
`);
assert(triggerExists === '1', 'trigger_audit_advertisement_changes exists');

const triggerFnExists = runSql(`
  SELECT COUNT(*) FROM pg_proc 
  WHERE proname='audit_advertisement_changes' AND pronamespace='public'::regnamespace;
`);
assert(triggerFnExists === '1', 'audit_advertisement_changes() function exists');

// --------------------------------------------------------------------------
// Test Group 12: Audit trigger fires on ad lifecycle events
// --------------------------------------------------------------------------
console.log('\n📦 Test Group 12: Audit Trigger Fires on Ad Lifecycle Events');

// Insert: AD_CREATED
const { data: auditAd } = await adminSb.from('advertisements').insert({
  title: 'Audit Test Ad',
  image_url: 'https://example.com/audit.jpg',
  destination_url: 'https://example.com',
  placement: 'footer',
  is_active: false,
}).select('id').single();

const createdAudit = runSql(`
  SELECT COUNT(*) FROM audit_log 
  WHERE event_type='AD_CREATED' AND entity_type='advertisements' AND entity_id='${auditAd.id}';
`);
assert(createdAudit === '1', 'AD_CREATED event logged in audit_log after INSERT');

// Update is_active true: AD_ACTIVATED
await adminSb.from('advertisements').update({ is_active: true }).eq('id', auditAd.id);
const activatedAudit = runSql(`
  SELECT COUNT(*) FROM audit_log 
  WHERE event_type='AD_ACTIVATED' AND entity_type='advertisements' AND entity_id='${auditAd.id}';
`);
assert(activatedAudit === '1', 'AD_ACTIVATED event logged after activating ad');

// Update is_active false: AD_DEACTIVATED
await adminSb.from('advertisements').update({ is_active: false }).eq('id', auditAd.id);
const deactivatedAudit = runSql(`
  SELECT COUNT(*) FROM audit_log 
  WHERE event_type='AD_DEACTIVATED' AND entity_type='advertisements' AND entity_id='${auditAd.id}';
`);
assert(deactivatedAudit === '1', 'AD_DEACTIVATED event logged after deactivating ad');

// Set deleted_at: AD_DELETED
await adminSb.from('advertisements').update({ deleted_at: new Date().toISOString() }).eq('id', auditAd.id);
const deletedAudit = runSql(`
  SELECT COUNT(*) FROM audit_log 
  WHERE event_type='AD_DELETED' AND entity_type='advertisements' AND entity_id='${auditAd.id}';
`);
assert(deletedAudit === '1', 'AD_DELETED event logged after soft-delete');

// Restore (deleted_at -> NULL): AD_RESTORED
await adminSb.from('advertisements').update({ deleted_at: null }).eq('id', auditAd.id);
const restoredAudit = runSql(`
  SELECT COUNT(*) FROM audit_log 
  WHERE event_type='AD_RESTORED' AND entity_type='advertisements' AND entity_id='${auditAd.id}';
`);
assert(restoredAudit === '1', 'AD_RESTORED event logged after restore');

// Schedule change: AD_SCHEDULED
await adminSb.from('advertisements').update({ start_date: new Date().toISOString() }).eq('id', auditAd.id);
const scheduledAudit = runSql(`
  SELECT COUNT(*) FROM audit_log 
  WHERE event_type='AD_SCHEDULED' AND entity_type='advertisements' AND entity_id='${auditAd.id}';
`);
assert(scheduledAudit === '1', 'AD_SCHEDULED event logged after scheduling ad');

// --------------------------------------------------------------------------
// Test Group 13: RLS policy names and structure
// --------------------------------------------------------------------------
console.log('\n📦 Test Group 13: RLS Policy Structure');

// advertisements_select_public must include deleted_at IS NULL
const pubPolicy = runSql(`
  SELECT qual FROM pg_policies 
  WHERE tablename='advertisements' AND policyname='advertisements_select_public';
`);
assert(pubPolicy !== null && pubPolicy.includes('deleted_at'), 'advertisements_select_public RLS includes deleted_at IS NULL check');

// advertisements_select_auth must cover more than just ad.create
const authPolicy = runSql(`
  SELECT qual FROM pg_policies 
  WHERE tablename='advertisements' AND policyname='advertisements_select_auth';
`);
assert(authPolicy !== null && authPolicy.includes('ad.edit'), 'advertisements_select_auth RLS covers ad.edit permission');
assert(authPolicy !== null && authPolicy.includes('ad.activate'), 'advertisements_select_auth RLS covers ad.activate permission');

// No anonymous tracking INSERT policies should exist
const anyAnonTrackingInsert = runSql(`
  SELECT COUNT(*) FROM pg_policies 
  WHERE tablename IN ('ad_impressions','ad_clicks') AND cmd='INSERT';
`);
assert(anyAnonTrackingInsert === '0', 'No INSERT policies on tracking tables (security hardened)');

// ad_placements still publicly readable
const placementSelectPolicy = runSql(`
  SELECT COUNT(*) FROM pg_policies 
  WHERE tablename='ad_placements' AND policyname='ad_placements_select';
`);
assert(placementSelectPolicy === '1', 'ad_placements_select policy still exists (public read)');

// --------------------------------------------------------------------------
// Test Group 14: Storage bucket integrity check
// --------------------------------------------------------------------------
console.log('\n📦 Test Group 14: Storage Bucket Integrity');

const adsBucket = runSql(`
  SELECT id, public, file_size_limit FROM storage.buckets WHERE id='ads';
`);
assert(adsBucket !== null && adsBucket.includes('ads'), 'ads storage bucket still exists');
assert(adsBucket !== null && adsBucket.includes('t'), 'ads storage bucket is still public');

// --------------------------------------------------------------------------
// Test Group 15: No duplicate migration file
// --------------------------------------------------------------------------
console.log('\n📦 Test Group 15: Migration Integrity');

const mig27Exists = fs.existsSync(path.join(ROOT_DIR, 'supabase', 'migrations', '00027_social_integrations.sql'));
const mig28Exists = fs.existsSync(migPath);
const mig29NotExists = !fs.existsSync(path.join(ROOT_DIR, 'supabase', 'migrations', '00029_phase8_advertisements.sql'));

assert(mig27Exists, 'Migration 00027 (previous) exists');
assert(mig28Exists, 'Migration 00028 (Phase 8 Step 2) exists');
assert(mig29NotExists, 'No spurious 00029 migration created');

// --------------------------------------------------------------------------
// Cleanup: Remove test ads
// --------------------------------------------------------------------------
if (delAd?.id)     await adminSb.from('advertisements').delete().eq('id', delAd.id);
if (futureAd?.id)  await adminSb.from('advertisements').delete().eq('id', futureAd.id);
if (expiredAd?.id) await adminSb.from('advertisements').delete().eq('id', expiredAd.id);
if (inactiveAd?.id)await adminSb.from('advertisements').delete().eq('id', inactiveAd.id);
if (activeAd?.id)  await adminSb.from('advertisements').delete().eq('id', activeAd.id);
if (auditAd?.id)   await adminSb.from('advertisements').delete().eq('id', auditAd.id);

// --------------------------------------------------------------------------
// Summary
// --------------------------------------------------------------------------
console.log('\n=============================================================');
console.log(`📊 PHASE 8 STEP 2 TEST SUMMARY: ${passCount} PASSED, ${failCount} FAILED`);
console.log('=============================================================\n');
if (failCount > 0) process.exit(1);
