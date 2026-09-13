/**
 * Phase 11.3 Step 1: Live Stories / Event Coverage Foundation Test Suite
 *
 * Test Tagging:
 *  [DB]         - PostgreSQL schema, constraints, unique indexes & table privileges
 *  [RBAC]       - Permissions registry, role inheritance (L1, L2, L3) & least-privilege
 *  [LIFECYCLE]  - Live story status state machine & transition rules
 *  [CONCURRENCY]- Monotonic gapless sequence assignment, row locking & idempotency
 *  [VERSIONING] - Live story update editing, immutable version snapshots & retractions
 *  [RLS]        - Row-Level Security evaluation and public isolation across roles
 *  [AUDIT]      - Audit log emission and metadata sanitization
 *  [ANALYTICS]  - Controlled analytics ingestion, public vs editorial whitelist
 *  [STATIC]     - Code analysis, numeral policy (0-9) & terminology compliance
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

function extractLastUuid(val) {
  if (!val) return null;
  const matches = val.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi);
  if (!matches || matches.length === 0) return null;
  return matches[matches.length - 1];
}

function extractQueryResult(stdout) {
  if (!stdout) return '';
  const lines = stdout.split('\n')
    .map(l => l.trim())
    .filter(l => Boolean(l) && l !== 'BEGIN' && l !== 'COMMIT' && l !== 'ROLLBACK');
  
  if (lines.length >= 2) {
    return lines[lines.length - 1];
  }
  return lines[0] || '';
}

async function main() {
  console.log('=============================================================');
  console.log('⚡ PHASE 11.3 STEP 1: LIVE STORIES FOUNDATION TEST SUITE');
  console.log('=============================================================\n');

  let reporterUserId = null;
  let editorUserId = null;
  let chiefEditorUserId = null;
  let testCategoryId = null;
  let testArticleId = null;

  try {
    // -------------------------------------------------------------
    // SETUP: Discover staff users and fixtures
    // -------------------------------------------------------------
    const repQ = runSql("SELECT id FROM public.profiles WHERE role = 'reporter' AND is_active = true LIMIT 1;");
    reporterUserId = extractLastUuid(repQ.stdout);

    const edQ = runSql("SELECT id FROM public.profiles WHERE role = 'editor' AND is_active = true LIMIT 1;");
    editorUserId = extractLastUuid(edQ.stdout);

    const chiefQ = runSql("SELECT id FROM public.profiles WHERE role = 'chief_editor' AND is_active = true LIMIT 1;");
    chiefEditorUserId = extractLastUuid(chiefQ.stdout);

    const catQ = runSql("SELECT id FROM public.categories WHERE is_active = true LIMIT 1;");
    testCategoryId = extractLastUuid(catQ.stdout);

    const artQ = runSql("SELECT id FROM public.articles WHERE status = 'published' AND deleted_at IS NULL LIMIT 1;");
    testArticleId = extractLastUuid(artQ.stdout);

    assert(Boolean(reporterUserId), `Discovered active Reporter (L1): ${reporterUserId}`, 'DB');
    assert(Boolean(editorUserId), `Discovered active Editor (L2): ${editorUserId}`, 'DB');
    assert(Boolean(chiefEditorUserId), `Discovered active Chief Editor (L3): ${chiefEditorUserId}`, 'DB');
    assert(Boolean(testCategoryId), `Discovered active Category: ${testCategoryId}`, 'DB');

    // Clean up test data from prior runs if any
    runSql("DELETE FROM public.live_stories WHERE slug LIKE 'kodagu-floods%' OR slug LIKE 'private-draft%' OR slug LIKE 'test-live%';");

    // =============================================================
    // SECTION 1: DATABASE SCHEMA, CONSTRAINTS & PRIVILEGES [DB]
    // =============================================================
    console.log('\n--- Section 1: Database Schema, Constraints & Table Privileges [DB] ---');

    // 1.1 Tables Exist
    const tablesQ = runSql(`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name IN ('live_stories', 'live_story_updates', 'live_story_update_versions')
      ORDER BY table_name;
    `);
    const existingTables = tablesQ.stdout.split('\n').map(t => t.trim()).filter(Boolean);
    assert(existingTables.includes('live_stories'), 'Table public.live_stories exists', 'DB');
    assert(existingTables.includes('live_story_updates'), 'Table public.live_story_updates exists', 'DB');
    assert(existingTables.includes('live_story_update_versions'), 'Table public.live_story_update_versions exists', 'DB');

    // 1.2 Unique Constraints
    const uqSeqQ = runSql(`
      SELECT conname FROM pg_constraint
      WHERE conrelid = 'public.live_story_updates'::regclass AND contype = 'u';
    `);
    assert(uqSeqQ.stdout.includes('uq_live_story_updates_seq'), 'Unique constraint uq_live_story_updates_seq exists', 'DB');

    const uqVerQ = runSql(`
      SELECT conname FROM pg_constraint
      WHERE conrelid = 'public.live_story_update_versions'::regclass AND contype = 'u';
    `);
    assert(uqVerQ.stdout.includes('uq_live_story_update_versions'), 'Unique constraint uq_live_story_update_versions exists', 'DB');

    // 1.3 Check Constraints (Status & Update Types)
    const chkStoryQ = runSql(`
      SELECT pg_get_constraintdef(oid) FROM pg_constraint
      WHERE conrelid = 'public.live_stories'::regclass AND contype = 'c' AND conname LIKE '%status%';
    `);
    assert(chkStoryQ.stdout.includes('draft') && chkStoryQ.stdout.includes('live') && chkStoryQ.stdout.includes('closed'), 'Live stories status CHECK constraint covers required states', 'DB');

    const chkUpdateQ = runSql(`
      SELECT pg_get_constraintdef(oid) FROM pg_constraint
      WHERE conrelid = 'public.live_story_updates'::regclass AND contype = 'c' AND conname LIKE '%update_type%';
    `);
    assert(chkUpdateQ.stdout.includes('text') && chkUpdateQ.stdout.includes('photo') && chkUpdateQ.stdout.includes('alert') && chkUpdateQ.stdout.includes('correction'), 'Live story updates type CHECK constraint covers required types', 'DB');

    // 1.4 Indexes Exist
    const idxQ = runSql(`
      SELECT indexname FROM pg_indexes
      WHERE schemaname = 'public' AND tablename IN ('live_stories', 'live_story_updates', 'live_story_update_versions');
    `);
    assert(idxQ.stdout.includes('idx_live_stories_slug'), 'Index idx_live_stories_slug exists', 'DB');
    assert(idxQ.stdout.includes('idx_live_stories_status'), 'Index idx_live_stories_status exists', 'DB');
    assert(idxQ.stdout.includes('idx_live_story_updates_story_seq'), 'Index idx_live_story_updates_story_seq exists', 'DB');
    assert(idxQ.stdout.includes('idx_live_story_updates_public'), 'Index idx_live_story_updates_public exists', 'DB');
    assert(idxQ.stdout.includes('idx_live_story_update_versions_lookup'), 'Index idx_live_story_update_versions_lookup exists', 'DB');

    // 1.5 RLS Enabled & Forced
    const rlsQ = runSql(`
      SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class
      WHERE relnamespace = 'public'::regnamespace AND relname IN ('live_stories', 'live_story_updates', 'live_story_update_versions');
    `);
    assert(rlsQ.stdout.includes('live_stories|t|t'), 'RLS enabled and FORCED on live_stories', 'DB');
    assert(rlsQ.stdout.includes('live_story_updates|t|t'), 'RLS enabled and FORCED on live_story_updates', 'DB');
    assert(rlsQ.stdout.includes('live_story_update_versions|t|t'), 'RLS enabled and FORCED on live_story_update_versions', 'DB');

    // 1.6 Application Table Privileges (Anti-tampering)
    const privInsert = runSql(`
      SELECT count(*) FROM information_schema.table_privileges
      WHERE table_name IN ('live_stories', 'live_story_updates', 'live_story_update_versions')
        AND grantee IN ('PUBLIC', 'anon', 'authenticated')
        AND privilege_type IN ('INSERT', 'UPDATE', 'DELETE');
    `);
    assert(privInsert.stdout.trim() === '0', 'Direct INSERT/UPDATE/DELETE privileges strictly revoked from PUBLIC, anon, and authenticated', 'DB');

    // 1.7 Selective Anon Column Grants
    const anonStoryCols = runSql(`
      SELECT count(*) FROM information_schema.column_privileges
      WHERE table_name = 'live_stories' AND grantee = 'anon' AND privilege_type = 'SELECT';
    `);
    assert(parseInt(anonStoryCols.stdout.trim(), 10) > 0, 'Selective SELECT column grant exists for anon on live_stories', 'DB');

    const anonVerCols = runSql(`
      SELECT count(*) FROM information_schema.table_privileges
      WHERE table_name = 'live_story_update_versions' AND grantee = 'anon';
    `);
    assert(anonVerCols.stdout.trim() === '0', 'Zero privileges granted to anon on live_story_update_versions (strictly private)', 'DB');

    // 1.8 Routine Privileges: Verify PUBLIC and anon have ZERO EXECUTE privileges on editorial RPCs
    const unsafeRoutines = runSql(`
      SELECT count(*) FROM information_schema.routine_privileges
      WHERE routine_schema = 'public'
        AND grantee IN ('PUBLIC', 'anon')
        AND routine_name IN (
          'create_live_story',
          'update_live_story',
          'transition_live_story_status',
          'create_live_story_update',
          'update_live_story_update',
          'publish_live_story_update',
          'retract_live_story_update',
          'delete_live_story'
        );
    `);
    assert(unsafeRoutines.stdout.trim() === '0', 'Zero EXECUTE privileges on editorial RPCs for PUBLIC and anon', 'DB');

    // =============================================================
    // SECTION 2: PERMISSIONS REGISTRY & ROLE INHERITANCE [RBAC]
    // =============================================================
    console.log('\n--- Section 2: Permissions Registry & Role Inheritance [RBAC] ---');

    const permCountQ = runSql(`
      SELECT count(*) FROM public.permissions WHERE category = 'live_stories';
    `);
    assert(parseInt(permCountQ.stdout.trim(), 10) === 10, 'All 10 granular Live Story permissions registered', 'RBAC');

    // L1 Reporter Permissions
    const l1Perms = runSql(`
      SELECT permission_code FROM public.role_permissions WHERE role = 'reporter' AND permission_code LIKE 'live_story.%' ORDER BY permission_code;
    `);
    assert(l1Perms.stdout.includes('live_story.view'), 'Reporter has live_story.view', 'RBAC');
    assert(l1Perms.stdout.includes('live_story.create'), 'Reporter has live_story.create', 'RBAC');
    assert(l1Perms.stdout.includes('live_story.update_create'), 'Reporter has live_story.update_create', 'RBAC');
    assert(!l1Perms.stdout.includes('live_story.publish'), 'Reporter lacks live_story.publish (Least Privilege)', 'RBAC');
    assert(!l1Perms.stdout.includes('live_story.update_publish'), 'Reporter lacks live_story.update_publish (Least Privilege)', 'RBAC');

    // L2 Editor Permissions
    const l2Perms = runSql(`
      SELECT permission_code FROM public.role_permissions WHERE role = 'editor' AND permission_code LIKE 'live_story.%' ORDER BY permission_code;
    `);
    assert(l2Perms.stdout.includes('live_story.edit'), 'Editor has live_story.edit', 'RBAC');
    assert(l2Perms.stdout.includes('live_story.update_edit'), 'Editor has live_story.update_edit', 'RBAC');
    assert(l2Perms.stdout.includes('live_story.update_publish'), 'Editor has live_story.update_publish', 'RBAC');
    assert(!l2Perms.stdout.includes('live_story.delete'), 'Editor lacks live_story.delete (Least Privilege)', 'RBAC');

    // L3 Chief Editor Permissions
    const l3Count = runSql(`
      SELECT count(*) FROM public.role_permissions WHERE role = 'chief_editor' AND permission_code LIKE 'live_story.%';
    `);
    assert(parseInt(l3Count.stdout.trim(), 10) === 10, 'Chief Editor has all 10 live story permissions', 'RBAC');

    // =============================================================
    // SECTION 3: LIVE STORY LIFECYCLE STATE MACHINE [LIFECYCLE]
    // =============================================================
    console.log('\n--- Section 3: Live Story Lifecycle State Machine [LIFECYCLE] ---');

    let storyId = null;

    // 3.1 Anonymous cannot create live story (strictly blocked by revoked routine privileges and authorization guards)
    const anonCreateRes = runSql(`
      BEGIN;
      SET LOCAL ROLE anon;
      SELECT public.create_live_story('ಅನಧಿಕೃತ ಕಥೆ');
      ROLLBACK;
    `);
    assert(
      anonCreateRes.error && (anonCreateRes.error.includes('permission denied') || anonCreateRes.error.includes('Unauthorized')),
      'Anonymous caller blocked from creating live story',
      'LIFECYCLE'
    );

    // 3.2 L1 Reporter can create draft story
    const testSlug = 'kodagu-floods-live-' + Date.now();
    const repCreateRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
      SELECT public.create_live_story(
        'ಕೊಡಗು ಪ್ರವಾಹ ಲೈವ್ ವರದಿ 2026',
        'Kodagu Floods Live Coverage 2026',
        '${testSlug}',
        'ಕೊಡಗಿನಲ್ಲಿ ಪ್ರವಾಹ ಪರಿಸ್ಥಿತಿಯ ಕ್ಷಣ ಕ್ಷಣದ ಮಾಹಿತಿ.',
        'Minute by minute flood coverage in Kodagu.',
        '${testCategoryId}',
        ${testArticleId ? `'${testArticleId}'` : 'NULL'},
        'https://example.com/live.jpg',
        true
      );
      COMMIT;
    `);
    storyId = extractLastUuid(repCreateRes.stdout);
    assert(Boolean(storyId), `L1 Reporter successfully created live story draft: ${storyId}`, 'LIFECYCLE');

    // Verify initial status is 'draft'
    const initStatus = runSql(`SELECT status, is_featured FROM public.live_stories WHERE id = '${storyId}';`);
    assert(initStatus.stdout.trim() === 'draft|t', 'Initial live story status is "draft" with is_featured=true', 'LIFECYCLE');

    // 3.3 L1 Reporter cannot publish story (transition to 'live')
    const l1PublishRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
      SELECT public.transition_live_story_status('${storyId}', 'live');
      ROLLBACK;
    `);
    assert(l1PublishRes.error && l1PublishRes.error.includes('Forbidden'), 'L1 Reporter blocked from publishing live story (requires live_story.publish)', 'LIFECYCLE');

    // 3.4 L2 Editor can update live story metadata
    const l2UpdateRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${editorUserId}', true);
      SELECT public.update_live_story(
        '${storyId}',
        'ಕೊಡಗು ಪ್ರವಾಹ ಲೈವ್ ಅಪ್ಡೇಟ್ಸ್ 2026',
        'Kodagu Floods Live Updates 2026'
      );
      COMMIT;
    `);
    assert(!l2UpdateRes.error, 'L2 Editor can update live story metadata', 'LIFECYCLE');

    // 3.5 State Machine Transition Matrix Validation
    // Test: draft -> closed (must be rejected)
    const draftToClosed = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      SELECT public.transition_live_story_status('${storyId}', 'closed');
      ROLLBACK;
    `);
    assert(draftToClosed.error && draftToClosed.error.includes('cannot transition live story from draft to closed'), 'State machine rejects invalid transition: draft -> closed', 'LIFECYCLE');

    // Test: draft -> archived (must be rejected)
    const draftToArchived = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      SELECT public.transition_live_story_status('${storyId}', 'archived');
      ROLLBACK;
    `);
    assert(draftToArchived.error && draftToArchived.error.includes('cannot transition live story from draft to archived'), 'State machine rejects invalid transition: draft -> archived', 'LIFECYCLE');

    // Test: arbitrary status 'paused' (must be rejected)
    const arbitraryStatus = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      SELECT public.transition_live_story_status('${storyId}', 'paused');
      ROLLBACK;
    `);
    assert(arbitraryStatus.error && arbitraryStatus.error.includes('Invalid status transition'), 'State machine rejects arbitrary undocumented status "paused"', 'LIFECYCLE');

    // Test: draft -> scheduled (valid)
    const draftToSched = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      SELECT public.transition_live_story_status('${storyId}', 'scheduled');
      COMMIT;
    `);
    assert(!draftToSched.error, 'State machine allows valid transition: draft -> scheduled', 'LIFECYCLE');

    // Test: scheduled -> live (valid)
    const schedToLive = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      SELECT public.transition_live_story_status('${storyId}', 'live');
      COMMIT;
    `);
    assert(!schedToLive.error, 'State machine allows valid transition: scheduled -> live', 'LIFECYCLE');

    const liveVerify = runSql(`SELECT status, published_at IS NOT NULL FROM public.live_stories WHERE id = '${storyId}';`);
    assert(liveVerify.stdout.trim() === 'live|t', 'Live story status is now "live" and published_at is set', 'LIFECYCLE');

    // Test: live -> closed (valid)
    const closeRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      SELECT public.transition_live_story_status('${storyId}', 'closed');
      COMMIT;
    `);
    assert(!closeRes.error, 'Story transitioned from "live" to "closed"', 'LIFECYCLE');
    const closeVerify = runSql(`SELECT status, closed_at IS NOT NULL FROM public.live_stories WHERE id = '${storyId}';`);
    assert(closeVerify.stdout.trim() === 'closed|t', 'Story status is "closed" and closed_at is set', 'LIFECYCLE');

    // Test: closed -> scheduled (must be rejected)
    const closedToSched = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      SELECT public.transition_live_story_status('${storyId}', 'scheduled');
      ROLLBACK;
    `);
    assert(closedToSched.error && closedToSched.error.includes('cannot transition live story from closed to scheduled'), 'State machine rejects invalid reverse transition: closed -> scheduled', 'LIFECYCLE');

    // Test: closed -> live (valid: breaking news re-open)
    const closedToLive = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      SELECT public.transition_live_story_status('${storyId}', 'live');
      COMMIT;
    `);
    assert(!closedToLive.error, 'State machine allows re-opening closed story: closed -> live', 'LIFECYCLE');

    // =============================================================
    // SECTION 4: CONCURRENCY, SEQUENCE & IDEMPOTENCY [CONCURRENCY]
    // =============================================================
    console.log('\n--- Section 4: Concurrency, Sequence & Idempotency [CONCURRENCY] ---');

    let update1Id = null;
    let update2Id = null;
    let update3Id = null;

    // 4.1 L1 Reporter creates draft update (sequence 1)
    const repUpd1 = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
      SELECT public.create_live_story_update(
        '${storyId}',
        'ಮಡಿಕೇರಿಯಲ್ಲಿ ಭಾರೀ ಮಳೆ ಮುಂದುವರಿದಿದೆ. ನದಿ ನೀರಿನ ಮಟ್ಟ ಏರಿಕೆಯಾಗಿದೆ.',
        'Heavy rain continues in Madikeri. River water level rising.',
        'ಮಡಿಕೇರಿ ವರದಿ',
        'Madikeri Report',
        'text',
        false,
        false,
        false
      );
      COMMIT;
    `);
    update1Id = extractLastUuid(repUpd1.stdout);
    assert(Boolean(update1Id), `L1 Reporter created draft update: ${update1Id}`, 'CONCURRENCY');

    const seq1Check = runSql(`SELECT sequence_number, status FROM public.live_story_updates WHERE id = '${update1Id}';`);
    assert(seq1Check.stdout.trim() === '1|draft', 'First update has sequence_number=1 and status="draft"', 'CONCURRENCY');

    // 4.2 L1 cannot publish immediately (requires live_story.update_publish)
    const l1PubUpd = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
      SELECT public.create_live_story_update(
        '${storyId}',
        'ತುರ್ತು ಅಪ್ಡೇಟ್',
        NULL,
        NULL,
        NULL,
        'alert',
        true,
        false,
        true
      );
      ROLLBACK;
    `);
    assert(l1PubUpd.error && l1PubUpd.error.includes('Forbidden'), 'L1 Reporter blocked from immediate publish of updates', 'CONCURRENCY');

    // 4.3 L2 Editor creates published update (sequence 2)
    const edUpd2 = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${editorUserId}', true);
      SELECT public.create_live_story_update(
        '${storyId}',
        'ಕಾವೇರಿ ನದಿ ತೀರದಲ್ಲಿ ಹೈ ಅಲರ್ಟ್ ಘೋಷಿಸಲಾಗಿದೆ.',
        'High alert declared along Cauvery river banks.',
        '🔴 ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್',
        'Breaking News',
        'alert',
        true,
        true,
        true
      );
      COMMIT;
    `);
    update2Id = extractLastUuid(edUpd2.stdout);
    assert(Boolean(update2Id), `L2 Editor created published update: ${update2Id}`, 'CONCURRENCY');

    const seq2Check = runSql(`SELECT sequence_number, status, is_breaking, is_pinned FROM public.live_story_updates WHERE id = '${update2Id}';`);
    assert(seq2Check.stdout.trim() === '2|published|t|t', 'Second update has sequence_number=2, status="published", is_breaking=true, is_pinned=true', 'CONCURRENCY');

    // 4.4 Idempotency Test
    const idempotencyKey = 'idem-update-test-42';
    const idem1Res = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${editorUserId}', true);
      SELECT public.create_live_story_update(
        '${storyId}',
        'ಭಾಗಮಂಡಲದಲ್ಲಿ ರಸ್ತೆ ಸಂಚಾರ ಸ್ಥಗಿತಗೊಂಡಿದೆ.',
        'Road traffic suspended in Bhagamandala.',
        'ಭಾಗಮಂಡಲ ವರದಿ',
        NULL,
        'fact_update',
        false,
        false,
        true,
        NULL,
        '${idempotencyKey}'
      );
      COMMIT;
    `);
    update3Id = extractLastUuid(idem1Res.stdout);

    // Call second time with exact same idempotency key
    const idem2Res = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${editorUserId}', true);
      SELECT public.create_live_story_update(
        '${storyId}',
        'ಭಾಗಮಂಡಲದಲ್ಲಿ ರಸ್ತೆ ಸಂಚಾರ ಸ್ಥಗಿತಗೊಂಡಿದೆ.',
        'Road traffic suspended in Bhagamandala.',
        'ಭಾಗಮಂಡಲ ವರದಿ',
        NULL,
        'fact_update',
        false,
        false,
        true,
        NULL,
        '${idempotencyKey}'
      );
      COMMIT;
    `);
    const duplicateId = extractLastUuid(idem2Res.stdout);
    assert(update3Id === duplicateId, `Idempotency verified: duplicate submission returned identical update ID (${update3Id})`, 'CONCURRENCY');

    const idemCount = runSql(`
      SELECT count(*) FROM public.live_story_updates
      WHERE live_story_id = '${storyId}' AND (idempotency_key = '${idempotencyKey}' OR metadata->>'idempotency_key' = '${idempotencyKey}');
    `);
    assert(extractQueryResult(idemCount.stdout) === '1', 'Exactly 1 update record exists for idempotency key', 'CONCURRENCY');

    // 4.5 Gapless Sequential Assignment Verification
    const seqList = runSql(`
      SELECT sequence_number FROM public.live_story_updates
      WHERE live_story_id = '${storyId}'
      ORDER BY sequence_number ASC;
    `);
    const sequences = seqList.stdout.split('\n').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n));
    assert(
      sequences.length === 3 && sequences[0] === 1 && sequences[1] === 2 && sequences[2] === 3,
      `Monotonic gapless sequence verified: [${sequences.join(', ')}]`,
      'CONCURRENCY'
    );

    // =============================================================
    // SECTION 5: UPDATE EDITING, VERSIONS & RETRACTION [VERSIONING]
    // =============================================================
    console.log('\n--- Section 5: Update Editing, Versions & Retraction [VERSIONING] ---');

    // 5.1 Edit draft update (update 1) -> No version snapshot created
    runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
      SELECT public.update_live_story_update(
        '${update1Id}',
        'ಮಡಿಕೇರಿಯಲ್ಲಿ ಮಳೆಯ ತೀವ್ರತೆ ಸ್ವಲ್ಪ ತಗ್ಗಿದೆ.'
      );
      COMMIT;
    `);
    const draftVerCount = runSql(`SELECT count(*) FROM public.live_story_update_versions WHERE update_id = '${update1Id}';`);
    assert(draftVerCount.stdout.trim() === '0', 'Editing unpublished draft update produces NO version snapshot', 'VERSIONING');

    // 5.2 Edit published update (update 2) -> Automatically captures version 1 snapshot
    const edEditRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${editorUserId}', true);
      SELECT public.update_live_story_update(
        '${update2Id}',
        'ಕಾವೇರಿ ನದಿ ತೀರದಲ್ಲಿ ರೆಡ್ ಅಲರ್ಟ್ ಘೋಷಿಸಲಾಗಿದೆ. ಜಿಲ್ಲಾಡಳಿತ ಮುನ್ನೆಚ್ಚರಿಕೆ ವಹಿಸಿದೆ.',
        'Red alert declared along Cauvery river banks. District administration on alert.',
        '🔴 ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್ — ಪರಿಷ್ಕೃತ',
        'Breaking News - Updated',
        'alert',
        true,
        true,
        NULL,
        'ಜಿಲ್ಲಾಡಳಿತದಿಂದ ಅಧಿಕೃತ ರೆಡ್ ಅಲರ್ಟ್ ಪ್ರಕಟಣೆ'
      );
      COMMIT;
    `);
    assert(!edEditRes.error, 'L2 Editor successfully edited published update', 'VERSIONING');

    const pubVerCount = runSql(`SELECT count(*), version_number, change_reason FROM public.live_story_update_versions WHERE update_id = '${update2Id}' GROUP BY version_number, change_reason;`);
    assert(pubVerCount.stdout.includes('1|ಜಿಲ್ಲಾಡಳಿತದಿಂದ ಅಧಿಕೃತ ರೆಡ್ ಅಲರ್ಟ್ ಪ್ರಕಟಣೆ'), 'Editing published update captured version 1 snapshot with change reason', 'VERSIONING');

    // 5.3 Edit published update again -> Captures version 2 snapshot
    runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      SELECT public.update_live_story_update(
        '${update2Id}',
        'ಕಾವೇರಿ ನದಿ ತೀರದಲ್ಲಿ ರೆಡ್ ಅಲರ್ಟ್ ಜಾರಿಯಲ್ಲಿದೆ.',
        NULL,
        NULL,
        NULL,
        NULL,
        NULL,
        NULL,
        NULL,
        'ಸಂಕ್ಷಿಪ್ತ ವಿವರಣೆ'
      );
      COMMIT;
    `);
    const pubVer2Count = runSql(`SELECT count(*) FROM public.live_story_update_versions WHERE update_id = '${update2Id}';`);
    assert(pubVer2Count.stdout.trim() === '2', 'Second edit captured version 2 snapshot in version history', 'VERSIONING');

    // 5.4 Retraction: L1 cannot retract
    const l1RetractRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
      SELECT public.retract_live_story_update('${update3Id}', 'ತಪ್ಪಾದ ಮಾಹಿತಿ');
      ROLLBACK;
    `);
    assert(l1RetractRes.error && l1RetractRes.error.includes('Forbidden'), 'L1 Reporter blocked from retracting update (requires live_story.retract)', 'VERSIONING');

    // 5.5 Retraction: L3 Chief Editor can retract
    const retractionReason = 'ದೃಢೀಕರಿಸದ ಮಾಹಿತಿ — ರಸ್ತೆ ಸಂಚಾರ ಸಹಜವಾಗಿದೆ ಎಂದು ಸ್ಪಷ್ಟನೆ';
    const l3RetractRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      SELECT public.retract_live_story_update('${update3Id}', '${retractionReason}');
      COMMIT;
    `);
    assert(!l3RetractRes.error, 'L3 Chief Editor successfully retracted update 3', 'VERSIONING');

    const retractVerify = runSql(`SELECT status, retraction_reason FROM public.live_story_updates WHERE id = '${update3Id}';`);
    assert(retractVerify.stdout.trim() === `retracted|${retractionReason}`, 'Update status is "retracted" with recorded retraction reason', 'VERSIONING');

    // 5.6 Retracted update cannot be edited or republished
    const editRetractedRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      SELECT public.update_live_story_update('${update3Id}', 'ಮತ್ತೆ ತಿದ್ದುಪಡಿ');
      ROLLBACK;
    `);
    assert(editRetractedRes.error && editRetractedRes.error.includes('Cannot edit a retracted'), 'Editing retracted update is strictly rejected', 'VERSIONING');

    const pubRetractedRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      SELECT public.publish_live_story_update('${update3Id}');
      ROLLBACK;
    `);
    assert(pubRetractedRes.error && pubRetractedRes.error.includes('Cannot publish a retracted'), 'Publishing retracted update is strictly rejected', 'VERSIONING');

    // =============================================================
    // SECTION 6: ROW LEVEL SECURITY & PUBLIC DATA ISOLATION [RLS]
    // =============================================================
    console.log('\n--- Section 6: Row Level Security & Public Data Isolation [RLS] ---');

    // 6.1 Anon SELECT on live_stories: only live/closed/archived stories visible
    const anonStoriesQ = runSql(`
      BEGIN;
      SET LOCAL ROLE anon;
      SELECT id, status FROM public.live_stories WHERE id = '${storyId}';
      ROLLBACK;
    `);
    assert(anonStoriesQ.stdout.includes(storyId), 'Anonymous user can view active "live" story', 'RLS');

    // Create a temporary draft story to verify anon cannot see it
    const draftStoryQ = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
      SELECT public.create_live_story('ಖಾಸಗಿ ಕರಡು ಕಥೆ', 'Private Draft Story', 'private-draft-story-test');
      COMMIT;
    `);
    const draftStoryId = extractLastUuid(draftStoryQ.stdout);

    const anonDraftStoryRes = runSql(`
      BEGIN;
      SET LOCAL ROLE anon;
      SELECT count(*) FROM public.live_stories WHERE id = '${draftStoryId}';
      ROLLBACK;
    `);
    assert(extractQueryResult(anonDraftStoryRes.stdout) === '0', 'Anonymous user CANNOT view draft live stories (returns 0 rows)', 'RLS');

    // 6.2 Anon SELECT on live_story_updates: only published updates of live stories visible
    const anonUpdatesQ = runSql(`
      BEGIN;
      SET LOCAL ROLE anon;
      SELECT id, sequence_number, status FROM public.live_story_updates WHERE live_story_id = '${storyId}';
      ROLLBACK;
    `);
    const anonUpdatesOut = anonUpdatesQ.stdout;
    assert(anonUpdatesOut.includes(update2Id), 'Anonymous user can view published update (update 2)', 'RLS');
    assert(!anonUpdatesOut.includes(update1Id), 'Anonymous user CANNOT view draft update (update 1)', 'RLS');
    assert(!anonUpdatesOut.includes(update3Id), 'Anonymous user CANNOT view retracted update (update 3)', 'RLS');

    // 6.3 Anon SELECT on live_story_update_versions: strictly blocked / 0 rows
    const anonVerRes = runSql(`
      BEGIN;
      SET LOCAL ROLE anon;
      SELECT count(*) FROM public.live_story_update_versions;
      ROLLBACK;
    `);
    assert(anonVerRes.error || extractQueryResult(anonVerRes.stdout) === '0', 'Anonymous user strictly denied access to update version history', 'RLS');

    // 6.4 Staff SELECT on live_stories and updates: can see drafts
    const staffDraftQ = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
      SELECT count(*) FROM public.live_stories WHERE id = '${draftStoryId}';
      ROLLBACK;
    `);
    assert(extractQueryResult(staffDraftQ.stdout) === '1', 'Authenticated staff with live_story.view can view draft stories', 'RLS');

    const staffUpdatesQ = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
      SELECT count(*) FROM public.live_story_updates WHERE live_story_id = '${storyId}';
      ROLLBACK;
    `);
    assert(parseInt(extractQueryResult(staffUpdatesQ.stdout), 10) === 3, 'Authenticated staff can view all 3 updates (draft, published, retracted)', 'RLS');

    // 6.5 Public Metadata Isolation & Anti-Leakage Audit
    // Seed an update with sensitive metadata: internal_note, staff_user_id, private_token, source_phone, public_label
    const sensitiveUpdateQ = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${editorUserId}', true);
      SELECT public.create_live_story_update(
        '${storyId}',
        'ಸಾರ್ವಜನಿಕ ಮೆಟಾಡೇಟಾ ಭದ್ರತಾ ಪರೀಕ್ಷೆ',
        'Public metadata security test',
        'ಮೆಟಾಡೇಟಾ ಪರೀಕ್ಷೆ',
        'Metadata Test',
        'text',
        false,
        false,
        true
      );
      COMMIT;
    `);
    const sensitiveUpdateId = extractLastUuid(sensitiveUpdateQ.stdout);

    runSql(`
      UPDATE public.live_story_updates
      SET metadata = '{
        "internal_note": "SECRET_INTERNAL",
        "staff_user_id": "SECRET_USER_ID",
        "private_token": "SECRET_TOKEN",
        "source_phone": "SECRET_PHONE",
        "public_label": "SAFE"
      }'::jsonb
      WHERE id = '${sensitiveUpdateId}';
    `);

    // Anon attempts to SELECT raw metadata -> MUST FAIL with permission denied
    const anonRawMetaQ = runSql(`
      BEGIN;
      SET LOCAL ROLE anon;
      SELECT metadata FROM public.live_story_updates WHERE id = '${sensitiveUpdateId}';
      ROLLBACK;
    `);
    assert(anonRawMetaQ.error && anonRawMetaQ.error.includes('permission denied'), 'Anonymous query for raw metadata is DENIED at SQL privilege level', 'RLS');

    // Anon SELECT public_metadata -> MUST SUCCEED with allowlisted keys ONLY
    const anonPublicMetaQ = runSql(`
      BEGIN;
      SET LOCAL ROLE anon;
      SELECT public_metadata FROM public.live_story_updates WHERE id = '${sensitiveUpdateId}';
      ROLLBACK;
    `);
    const anonPublicMetaStr = extractQueryResult(anonPublicMetaQ.stdout);
    assert(!anonPublicMetaQ.error && anonPublicMetaStr.includes('"public_label": "SAFE"'), 'Anonymous query returns allowlisted public_metadata', 'RLS');
    assert(
      !anonPublicMetaStr.includes('SECRET_INTERNAL') &&
      !anonPublicMetaStr.includes('SECRET_USER_ID') &&
      !anonPublicMetaStr.includes('SECRET_TOKEN') &&
      !anonPublicMetaStr.includes('SECRET_PHONE'),
      'Public response strictly excludes internal notes, tokens, phone numbers and staff IDs',
      'RLS'
    );

    // 6.6 Update Versions Immutability: Direct UPDATE & DELETE Denied
    const directVerUpdate = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      UPDATE public.live_story_update_versions SET change_reason = 'HACKED' WHERE update_id = '${update2Id}';
      ROLLBACK;
    `);
    assert(directVerUpdate.error || directVerUpdate.stdout.includes('UPDATE 0'), 'Direct UPDATE on live_story_update_versions is denied (0 rows affected / blocked)', 'RLS');

    const directVerDelete = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      DELETE FROM public.live_story_update_versions WHERE update_id = '${update2Id}';
      ROLLBACK;
    `);
    assert(directVerDelete.error || directVerDelete.stdout.includes('DELETE 0'), 'Direct DELETE on live_story_update_versions is denied (0 rows affected / blocked)', 'RLS');

    // Clean up sensitive test update
    runSql(`DELETE FROM public.live_story_updates WHERE id = '${sensitiveUpdateId}';`);

    // Clean up temporary draft story
    runSql(`DELETE FROM public.live_stories WHERE id = '${draftStoryId}';`);

    // =============================================================
    // SECTION 7: AUDIT LOGGING & ANALYTICS INTEGRATION [AUDIT]
    // =============================================================
    console.log('\n--- Section 7: Audit Logging & Analytics Integration [AUDIT] ---');

    // 7.1 Verify Audit Log Events
    const auditEventsQ = runSql(`
      SELECT DISTINCT event_type FROM public.audit_log
      WHERE (entity_id = '${storyId}' OR entity_id IN ('${update1Id}', '${update2Id}', '${update3Id}'))
      ORDER BY event_type;
    `);
    const loggedEvents = auditEventsQ.stdout.split('\n').map(e => e.trim()).filter(Boolean);
    assert(loggedEvents.includes('LIVE_STORY_CREATED'), 'Audit log contains LIVE_STORY_CREATED', 'AUDIT');
    assert(loggedEvents.includes('LIVE_STORY_UPDATED'), 'Audit log contains LIVE_STORY_UPDATED', 'AUDIT');
    assert(loggedEvents.includes('LIVE_STORY_PUBLISHED'), 'Audit log contains LIVE_STORY_PUBLISHED', 'AUDIT');
    assert(loggedEvents.includes('LIVE_STORY_UPDATE_CREATED'), 'Audit log contains LIVE_STORY_UPDATE_CREATED', 'AUDIT');
    assert(loggedEvents.includes('LIVE_STORY_UPDATE_PUBLISHED'), 'Audit log contains LIVE_STORY_UPDATE_PUBLISHED', 'AUDIT');
    assert(loggedEvents.includes('LIVE_STORY_UPDATE_UPDATED'), 'Audit log contains LIVE_STORY_UPDATE_UPDATED', 'AUDIT');
    assert(loggedEvents.includes('LIVE_STORY_UPDATE_RETRACTED'), 'Audit log contains LIVE_STORY_UPDATE_RETRACTED', 'AUDIT');

    // 7.2 Analytics Ingestion: Public Event
    const pubAnalyticsRes = runSql(`
      BEGIN;
      SET LOCAL ROLE anon;
      SELECT public.record_analytics_event(
        'live_story_view',
        'live_story',
        '${storyId}',
        'sess-test-live-101',
        'kn',
        '{"screen": "live_timeline"}'::jsonb,
        'web'
      );
      COMMIT;
    `);
    assert(!pubAnalyticsRes.error && pubAnalyticsRes.stdout.includes('true'), 'Public analytics event "live_story_view" recorded successfully by anon', 'ANALYTICS');

    // 7.3 Analytics Ingestion: Editorial Event without Permission (Blocked)
    const blockedAnalyticsRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${reporterUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.record_analytics_event(
        'live_story_published',
        'live_story',
        '${storyId}',
        NULL,
        'kn',
        '{}'::jsonb,
        'web'
      );
      ROLLBACK;
    `);
    assert(blockedAnalyticsRes.error && blockedAnalyticsRes.error.includes('Forbidden'), 'L1 Reporter blocked from recording editorial analytics event "live_story_published"', 'ANALYTICS');

    // 7.4 Analytics Ingestion: Editorial Event with Permission (Allowed)
    const allowedAnalyticsRes = runSql(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${chiefEditorUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT public.record_analytics_event(
        'live_story_published',
        'live_story',
        '${storyId}',
        NULL,
        'kn',
        '{}'::jsonb,
        'web'
      );
      COMMIT;
    `);
    assert(!allowedAnalyticsRes.error && allowedAnalyticsRes.stdout.includes('true'), 'L3 Chief Editor successfully recorded editorial analytics event "live_story_published"', 'ANALYTICS');

    // 7.5 Analytics Ingestion: Semantic Mismatch Rejection
    const mismatchAnalyticsRes = runSql(`
      BEGIN;
      SET LOCAL ROLE anon;
      SELECT public.record_analytics_event(
        'live_story_view',
        'article',
        '${storyId}',
        'sess-mismatch-1',
        'kn',
        '{}'::jsonb,
        'web'
      );
      ROLLBACK;
    `);
    assert(mismatchAnalyticsRes.error && mismatchAnalyticsRes.error.includes('Mismatched entity type'), 'Analytics ingestion enforces semantic matching between event name and entity type', 'ANALYTICS');

    // Clean up test live story and updates
    runSql(`DELETE FROM public.live_stories WHERE id = '${storyId}';`);

    // =============================================================
    // SECTION 8: STATIC RULES, NUMERAL POLICY & TERMINOLOGY [STATIC]
    // =============================================================
    console.log('\n--- Section 8: Static Rules, Numeral Policy & Terminology [STATIC] ---');

    // 8.1 Western Numeral Compliance: Check 00033 migration has zero Kannada digits (೦-೯)
    const migPath = path.join(ROOT_DIR, 'supabase', 'migrations', '00033_phase11_live_stories.sql');
    const migContent = fs.readFileSync(migPath, 'utf8');
    const kannadaDigitRegex = /[೦-೯]/;
    assert(!kannadaDigitRegex.test(migContent), 'Migration 00033 contains ZERO Kannada numerals (0-9 Western numerals strictly enforced)', 'STATIC');

    // 8.2 Breaking Terminology: Check forbidden term "ತುರ್ತು ಸುದ್ದಿ" is absent from codebase
    const forbiddenTerm = 'ತುರ್ತು ಸುದ್ದಿ';
    assert(!migContent.includes(forbiddenTerm), `Migration does not use deprecated term "${forbiddenTerm}"`, 'STATIC');

    // 8.3 TypeScript Exports Check
    const sharedIdx = fs.readFileSync(path.join(ROOT_DIR, 'packages', 'shared', 'src', 'index.ts'), 'utf8');
    assert(sharedIdx.includes('enums'), 'Shared index exports enums', 'STATIC');
    assert(sharedIdx.includes('permissions'), 'Shared index exports permissions', 'STATIC');
    assert(sharedIdx.includes('slug'), 'Shared index exports slug utilities', 'STATIC');

    console.log('\n=============================================================');
    console.log(`🏁 PHASE 11.3 STEP 1 TEST RESULTS: ${passCount} PASSED, ${failCount} FAILED`);
    console.log('=============================================================\n');

    if (failCount > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error('Fatal error during test execution:', err);
    process.exit(1);
  }
}

main();
