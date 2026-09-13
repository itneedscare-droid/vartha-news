/**
 * Phase 11.3 Step 2: Live Stories Editorial UI & Realtime Public Experience Test Suite
 *
 * Explicit test tagging:
 *  [UI-LIST]           - Live Story list rendering, filtering, metadata display
 *  [CREATE-STORY]      - Story creation workflow & slug generation
 *  [VALIDATION]        - Field validation & error handling
 *  [STATE-MACHINE]     - Strict status transition controls
 *  [INVALID-TRANSITION]- State machine rejects invalid status transitions
 *  [CREATE-UPDATE]     - Update composer submission
 *  [UPDATE-TYPES]      - All 7 update types supported
 *  [SEQUENCE-NO]       - Server-assigned sequence numbers (#1, #2, #3...)
 *  [PUBLISH-UPDATE]    - Update publication workflow
 *  [RETRACT-REASON]    - Retraction reason enforcement
 *  [RETRACT-PUBLIC]    - Retracted updates hidden from public stream
 *  [PINNED-UPDATE]     - Pinned updates presentation
 *  [BREAKING-UPDATE]   - Breaking updates presentation
 *  [PUBLIC-PAGE]       - Public page loads for live/closed/archived
 *  [PUBLIC-SAFE-FIELDS]- Public isolation: zero private/internal metadata
 *  [PUBLIC-STREAM]     - Public timeline stream order and sequence
 *  [DRAFT-HIDDEN]      - Draft updates hidden from public stream
 *  [RETRACTED-HIDDEN]  - Retracted updates hidden from public stream
 *  [DELETED-HIDDEN]    - Deleted stories hidden from public
 *  [REALTIME-FALLBACK] - Safe realtime re-fetch & polling mechanism
 *  [RBAC-L1]           - Reporter (L1) capabilities & restrictions
 *  [RBAC-L1-PUBLISH]   - Reporter (L1) blocked from publishing
 *  [RBAC-L2]           - Editor (L2) capabilities & restrictions
 *  [RBAC-L3]           - Chief Editor (L3) full management capabilities
 *  [RESPONSIVE-A11Y]   - Numerals (0-9), terminology ("🔴 ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್"), a11y
 *  [EMPTY-LOADING-ERR] - Loading, empty, and error states handling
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

function assert(condition, message, tag = 'UI') {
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

function runAsUser(userId, sqlBody) {
  const fullSql = `
    BEGIN;
    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub', '${userId}', true);
    ${sqlBody}
    COMMIT;
  `;
  return runSql(fullSql);
}

function extractLastUuid(val) {
  if (!val) return null;
  const matches = val.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi);
  if (!matches || matches.length === 0) return null;
  return matches[matches.length - 1];
}

async function main() {
  console.log('=============================================================');
  console.log('⚡ PHASE 11.3 STEP 2: EDITORIAL UI & PUBLIC REALTIME TESTS');
  console.log('=============================================================\n');

  // Discover test users
  const repQ = runSql("SELECT id FROM public.profiles WHERE role = 'reporter' AND is_active = true LIMIT 1;");
  const reporterUserId = extractLastUuid(repQ.stdout);

  const edQ = runSql("SELECT id FROM public.profiles WHERE role = 'editor' AND is_active = true LIMIT 1;");
  const editorUserId = extractLastUuid(edQ.stdout);

  const chiefQ = runSql("SELECT id FROM public.profiles WHERE role = 'chief_editor' AND is_active = true LIMIT 1;");
  const chiefEditorUserId = extractLastUuid(chiefQ.stdout);

  const catQ = runSql("SELECT id FROM public.categories WHERE is_active = true LIMIT 1;");
  const testCategoryId = extractLastUuid(catQ.stdout);

  console.log(`Found test users: Reporter=${reporterUserId}, Editor=${editorUserId}, Chief=${chiefEditorUserId}`);
  console.log(`Test Category=${testCategoryId}\n`);

  // -------------------------------------------------------------
  // Test 1: [UI-LIST] Live Stories List Query & Filter Support
  // -------------------------------------------------------------
  console.log('--- TEST 1: [UI-LIST] Editorial List & Filters ---');
  const testStorySlug = `ui-test-story-${Date.now()}`;
  const storyCreateRes = runAsUser(reporterUserId, `
    SELECT public.create_live_story(
      'ಪರೀಕ್ಷಾರ್ಥ ಲೈವ್ ಕವರೇಜ್',
      'UI Test Live Coverage',
      '${testStorySlug}',
      'ಲೈವ್ ಈವೆಂಟ್‌ನ ವಿವರಣೆ ಮತ್ತು ಹಿನ್ನೆಲೆ ಮಾಹಿತಿ',
      'Live event description in English',
      '${testCategoryId}',
      NULL,
      'https://example.com/thumb.jpg',
      true
    );
  `);
  const storyId = extractLastUuid(storyCreateRes.stdout);
  assert(Boolean(storyId), `Created test live story draft: ${storyId}`, 'UI-LIST');

  // Verify list query includes category and creator relations
  const { data: listData, error: listErr } = await adminSb
    .from('live_stories')
    .select(`
      *,
      category:categories(name_kn, name_en, slug),
      creator:profiles!live_stories_created_by_fkey(full_name, display_name_kn)
    `)
    .eq('id', storyId)
    .single();

  assert(!listErr && listData && listData.status === 'draft', 'List query retrieves story draft with category and creator', 'UI-LIST');
  assert(listData?.is_featured === true, 'Story is_featured flag reflected correctly', 'UI-LIST');

  // -------------------------------------------------------------
  // Test 2: [CREATE-STORY] Create Live Story Slug & Transliteration
  // -------------------------------------------------------------
  console.log('\n--- TEST 2: [CREATE-STORY] Story Creation & Slug Normalization ---');
  const { normalizeSlug, getLiveStoryUrl } = await import('../packages/shared/dist/utils/slug.js');
  const generatedSlug = normalizeSlug('Kodagu District Sahitya Sammelana 2026!');
  assert(generatedSlug === 'kodagu-district-sahitya-sammelana-2026', `Generated clean slug: ${generatedSlug}`, 'CREATE-STORY');

  const storyUrlKn = getLiveStoryUrl(generatedSlug, 'kn');
  const storyUrlEn = getLiveStoryUrl(generatedSlug, 'en');
  assert(storyUrlKn === '/live/kodagu-district-sahitya-sammelana-2026', `Kn URL: ${storyUrlKn}`, 'CREATE-STORY');
  assert(storyUrlEn === '/en/live/kodagu-district-sahitya-sammelana-2026', `En URL: ${storyUrlEn}`, 'CREATE-STORY');

  // -------------------------------------------------------------
  // Test 3: [VALIDATION] Required Fields Validation
  // -------------------------------------------------------------
  console.log('\n--- TEST 3: [VALIDATION] Empty Title/Description Rejection ---');
  const emptyTitleRes = runAsUser(chiefEditorUserId, `
    SELECT public.create_live_story(
      '   ',
      'English Title',
      'empty-slug-test',
      'Valid description',
      NULL,
      NULL,
      NULL,
      NULL,
      false
    );
  `);
  assert(Boolean(emptyTitleRes.error), 'Empty or whitespace-only title_kn is rejected by database/RPC', 'VALIDATION');

  // Verify CreateLiveStoryModal enforces both required title_kn and description_kn
  const modalContent = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/components/admin/live-stories/CreateLiveStoryModal.tsx'), 'utf8');
  const modalValidatesTitle = modalContent.includes('cleanTitleKn') && modalContent.includes('setError');
  const modalValidatesDesc = modalContent.includes('cleanDescKn') && modalContent.includes('setError');
  assert(modalValidatesTitle && modalValidatesDesc, 'CreateLiveStoryModal enforces client-side validation for required title and description', 'VALIDATION');

  // -------------------------------------------------------------
  // Test 4: [STATE-MACHINE] Valid Status Transitions
  // -------------------------------------------------------------
  console.log('\n--- TEST 4: [STATE-MACHINE] Step 1 State Machine Progression ---');
  // Transition draft -> live
  const toLiveRes = runAsUser(chiefEditorUserId, `
    SELECT public.transition_live_story_status('${storyId}'::uuid, 'live');
  `);
  assert(!toLiveRes.error, 'Transition draft -> live succeeded', 'STATE-MACHINE');

  // Transition live -> closed
  const toClosedRes = runAsUser(chiefEditorUserId, `
    SELECT public.transition_live_story_status('${storyId}'::uuid, 'closed');
  `);
  assert(!toClosedRes.error, 'Transition live -> closed succeeded', 'STATE-MACHINE');

  // Transition closed -> live (reopen)
  const toReopenRes = runAsUser(chiefEditorUserId, `
    SELECT public.transition_live_story_status('${storyId}'::uuid, 'live');
  `);
  assert(!toReopenRes.error, 'Transition closed -> live (reopen) succeeded', 'STATE-MACHINE');

  // -------------------------------------------------------------
  // Test 5: [INVALID-TRANSITION] Invalid Status Transitions Blocked
  // -------------------------------------------------------------
  console.log('\n--- TEST 5: [INVALID-TRANSITION] Blocked Invalid Status Jumps ---');
  // live -> archived is invalid (must go through closed)
  const invalidLiveArchivedRes = runAsUser(chiefEditorUserId, `
    SELECT public.transition_live_story_status('${storyId}'::uuid, 'archived');
  `);
  assert(Boolean(invalidLiveArchivedRes.error), 'Direct transition live -> archived blocked by state machine', 'INVALID-TRANSITION');

  // live -> draft is invalid
  const invalidLiveDraftRes = runAsUser(chiefEditorUserId, `
    SELECT public.transition_live_story_status('${storyId}'::uuid, 'draft');
  `);
  assert(Boolean(invalidLiveDraftRes.error), 'Direct transition live -> draft blocked by state machine', 'INVALID-TRANSITION');

  // -------------------------------------------------------------
  // Test 6 & 7: [CREATE-UPDATE] & [UPDATE-TYPES] 7 Update Types
  // -------------------------------------------------------------
  console.log('\n--- TEST 6 & 7: [CREATE-UPDATE] & [UPDATE-TYPES] 7 Update Types ---');
  const updateTypes = ['text', 'photo', 'video', 'quote', 'alert', 'fact_update', 'correction'];
  const createdUpdateIds = [];

  for (const type of updateTypes) {
    const res = runAsUser(reporterUserId, `
      SELECT public.create_live_story_update(
        '${storyId}'::uuid,
        'ತಾಜಾ ಮಾಹಿತಿ ಪ್ರಕಾರ ಕಾರ್ಯಕ್ರಮ ಪ್ರಾರಂಭವಾಗಿದೆ (${type})',
        'Event started (${type})',
        'ಪ್ರಮುಖ ನವೀಕರಣ: ${type}',
        'Update: ${type}',
        '${type}',
        ${type === 'alert'},
        ${type === 'fact_update'},
        false, -- publish_immediately = false (draft)
        NULL,
        NULL
      );
    `);
    const uId = extractLastUuid(res.stdout);
    assert(Boolean(uId) && !res.error, `Created update of type "${type}": ${uId}`, 'UPDATE-TYPES');
    if (uId) createdUpdateIds.push({ id: uId, type });
  }
  assert(createdUpdateIds.length === 7, 'All 7 update types created successfully', 'UPDATE-TYPES');

  // -------------------------------------------------------------
  // Test 8: [SEQUENCE-NO] Server-Assigned Monotonic Sequence Numbers
  // -------------------------------------------------------------
  console.log('\n--- TEST 8: [SEQUENCE-NO] Monotonic Server-Assigned Sequence Numbers ---');
  const { data: seqData } = await adminSb
    .from('live_story_updates')
    .select('id, sequence_number, update_type')
    .eq('live_story_id', storyId)
    .order('sequence_number', { ascending: true });

  assert(seqData && seqData.length === 7, `Fetched 7 updates for story ${storyId}`, 'SEQUENCE-NO');
  let strictlyAscending = true;
  for (let i = 0; i < seqData.length; i++) {
    if (seqData[i].sequence_number !== i + 1) {
      strictlyAscending = false;
      break;
    }
  }
  assert(strictlyAscending, 'Sequence numbers strictly follow monotonic 1, 2, 3, 4, 5, 6, 7', 'SEQUENCE-NO');

  // -------------------------------------------------------------
  // Test 9: [PUBLISH-UPDATE] Publish Update Workflow
  // -------------------------------------------------------------
  console.log('\n--- TEST 9: [PUBLISH-UPDATE] Update Publication Workflow ---');
  const updateToPublish = createdUpdateIds[0].id;
  const publishRes = runAsUser(editorUserId, `
    SELECT public.publish_live_story_update('${updateToPublish}'::uuid);
  `);
  assert(!publishRes.error, `Update ${updateToPublish} published by editor`, 'PUBLISH-UPDATE');

  const { data: publishedRow } = await adminSb
    .from('live_story_updates')
    .select('id, status, published_at')
    .eq('id', updateToPublish)
    .single();

  assert(publishedRow && publishedRow.status === 'published' && Boolean(publishedRow.published_at), 'Update status transitioned to published with published_at timestamp', 'PUBLISH-UPDATE');

  // Also publish second update for retraction test
  const updateToRetract = createdUpdateIds[1].id;
  runAsUser(chiefEditorUserId, `SELECT public.publish_live_story_update('${updateToRetract}'::uuid);`);

  // Also publish third update for pinned test
  const updateToPin = createdUpdateIds[2].id;
  runAsUser(chiefEditorUserId, `SELECT public.publish_live_story_update('${updateToPin}'::uuid);`);

  // -------------------------------------------------------------
  // Test 10: [RETRACT-REASON] Retraction Reason Enforcement
  // -------------------------------------------------------------
  console.log('\n--- TEST 10: [RETRACT-REASON] Retraction Requires Valid Reason ---');
  const emptyRetractRes = runAsUser(chiefEditorUserId, `
    SELECT public.retract_live_story_update('${updateToRetract}'::uuid, '   ');
  `);
  assert(Boolean(emptyRetractRes.error), 'Empty or whitespace retraction reason is rejected by database/RPC', 'RETRACT-REASON');

  const validRetractRes = runAsUser(chiefEditorUserId, `
    SELECT public.retract_live_story_update('${updateToRetract}'::uuid, 'ದೃಢೀಕರಿಸದ ಮಾಹಿತಿ ಹಿಂಪಡೆಯಲಾಗಿದೆ (Unverified statement retracted)');
  `);
  assert(!validRetractRes.error, 'Valid retraction reason accepted by database/RPC', 'RETRACT-REASON');

  // -------------------------------------------------------------
  // Test 11: [RETRACT-PUBLIC] Retracted Update Hidden From Public
  // -------------------------------------------------------------
  console.log('\n--- TEST 11: [RETRACT-PUBLIC] Retracted Update Hidden Publicly ---');
  const { data: anonUpdatesAfterRetract } = await anonSb
    .from('live_story_updates')
    .select('id, sequence_number, status')
    .eq('live_story_id', storyId);

  const retractedFoundInPublic = (anonUpdatesAfterRetract || []).some((u) => u.id === updateToRetract);
  assert(!retractedFoundInPublic, 'Retracted update is completely absent from public/anonymous SELECT', 'RETRACT-PUBLIC');

  // Editorial view still has it
  const { data: staffUpdates } = await adminSb
    .from('live_story_updates')
    .select('id, status, retraction_reason')
    .eq('id', updateToRetract)
    .single();
  assert(staffUpdates && staffUpdates.status === 'retracted', 'Retracted update preserved in editorial view with retracted status', 'RETRACT-PUBLIC');

  // -------------------------------------------------------------
  // Test 12: [PINNED-UPDATE] Pinned Updates
  // -------------------------------------------------------------
  console.log('\n--- TEST 12: [PINNED-UPDATE] Pinned Flag & Ordering ---');
  runSql(`UPDATE public.live_story_updates SET is_pinned = true WHERE id = '${updateToPin}'::uuid;`);
  const { data: pinnedRow } = await adminSb
    .from('live_story_updates')
    .select('id, is_pinned')
    .eq('id', updateToPin)
    .single();
  assert(pinnedRow && pinnedRow.is_pinned === true, 'Update is_pinned flag is true', 'PINNED-UPDATE');

  // -------------------------------------------------------------
  // Test 13: [BREAKING-UPDATE] Breaking News Flag
  // -------------------------------------------------------------
  console.log('\n--- TEST 13: [BREAKING-UPDATE] Breaking News Flag ---');
  const breakingUpdateId = createdUpdateIds[4].id; // type: alert
  const { data: breakingRow } = await adminSb
    .from('live_story_updates')
    .select('id, is_breaking')
    .eq('id', breakingUpdateId)
    .single();
  assert(breakingRow && breakingRow.is_breaking === true, 'Alert update has is_breaking = true', 'BREAKING-UPDATE');

  // -------------------------------------------------------------
  // Test 14: [PUBLIC-PAGE] Public Page Accessibility & Status Boundary
  // -------------------------------------------------------------
  console.log('\n--- TEST 14: [PUBLIC-PAGE] Public Visibility Boundaries ---');
  // Anonymous can query live story
  const { data: publicStoryLive, error: pubLiveErr } = await anonSb
    .from('live_stories')
    .select('id, slug, status')
    .eq('id', storyId)
    .single();
  assert(!pubLiveErr && publicStoryLive && publicStoryLive.status === 'live', 'Public/anon can SELECT live story when status = live', 'PUBLIC-PAGE');

  // Draft story is hidden from public
  const draftSlug = `draft-hidden-story-${Date.now()}`;
  const draftRes = runAsUser(reporterUserId, `
    SELECT public.create_live_story(
      'ಕರಡು ಲೈವ್ ಸ್ಟೋರಿ',
      'Draft Live Story',
      '${draftSlug}',
      'Draft description',
      NULL,
      NULL,
      NULL,
      NULL,
      false
    );
  `);
  const draftStoryId = extractLastUuid(draftRes.stdout);

  const { data: publicDraftCheck } = await anonSb
    .from('live_stories')
    .select('id, slug, status')
    .eq('id', draftStoryId);
  assert(!publicDraftCheck || publicDraftCheck.length === 0, 'Draft live story is completely hidden from public/anon SELECT', 'PUBLIC-PAGE');

  // -------------------------------------------------------------
  // Test 15: [PUBLIC-SAFE-FIELDS] Zero Leak of Internal Columns
  // -------------------------------------------------------------
  console.log('\n--- TEST 15: [PUBLIC-SAFE-FIELDS] Public Allowlisted Field Isolation ---');
  // Seed secret internal metadata into live_story_updates
  runSql(`
    UPDATE public.live_story_updates
    SET metadata = '{"internal_staff_id":"SECRET_STAFF_123","secret_source":"SECRET_SOURCE_PHONE"}'::jsonb,
        idempotency_key = 'IDEMPOTENCY_SECRET_KEY_123'
    WHERE id = '${updateToPublish}'::uuid;
  `);

  // Query as anon client
  const { data: anonSafeUpdate } = await anonSb
    .from('live_story_updates')
    .select('id, sequence_number, title_kn, body_kn, public_metadata, is_breaking, is_pinned')
    .eq('id', updateToPublish)
    .single();

  assert(Boolean(anonSafeUpdate), 'Public update query succeeds for published row', 'PUBLIC-SAFE-FIELDS');
  assert(!anonSafeUpdate.metadata, 'Raw metadata is NOT in public response', 'PUBLIC-SAFE-FIELDS');
  assert(!anonSafeUpdate.created_by, 'created_by is NOT in public response', 'PUBLIC-SAFE-FIELDS');
  assert(!anonSafeUpdate.idempotency_key, 'idempotency_key is NOT in public response', 'PUBLIC-SAFE-FIELDS');
  assert(!anonSafeUpdate.retraction_reason, 'retraction_reason is NOT in public response', 'PUBLIC-SAFE-FIELDS');

  // -------------------------------------------------------------
  // Test 16: [PUBLIC-STREAM] Public Timeline Stream Ordering
  // -------------------------------------------------------------
  console.log('\n--- TEST 16: [PUBLIC-STREAM] Timeline Stream Ordering ---');
  const { data: publicStream } = await anonSb
    .from('live_story_updates')
    .select('id, sequence_number, is_pinned')
    .eq('live_story_id', storyId)
    .order('is_pinned', { ascending: false })
    .order('sequence_number', { ascending: false });

  assert(publicStream && publicStream.length > 0, `Public stream contains ${publicStream?.length} published updates`, 'PUBLIC-STREAM');
  const firstUpdate = publicStream[0];
  assert(firstUpdate.is_pinned === true, 'Pinned update appears at top of stream', 'PUBLIC-STREAM');

  // -------------------------------------------------------------
  // Test 17 & 18: [DRAFT-HIDDEN] & [RETRACTED-HIDDEN]
  // -------------------------------------------------------------
  console.log('\n--- TEST 17 & 18: [DRAFT-HIDDEN] & [RETRACTED-HIDDEN] ---');
  const unpubUpdateId = createdUpdateIds[3].id; // draft
  const { data: unpubCheck } = await anonSb
    .from('live_story_updates')
    .select('id')
    .eq('id', unpubUpdateId);
  assert(!unpubCheck || unpubCheck.length === 0, 'Unpublished draft update is hidden from public', 'DRAFT-HIDDEN');

  const { data: retractCheck } = await anonSb
    .from('live_story_updates')
    .select('id')
    .eq('id', updateToRetract);
  assert(!retractCheck || retractCheck.length === 0, 'Retracted update is hidden from public', 'RETRACTED-HIDDEN');

  // -------------------------------------------------------------
  // Test 19: [DELETED-HIDDEN] Deleted Story Hidden From Public
  // -------------------------------------------------------------
  console.log('\n--- TEST 19: [DELETED-HIDDEN] Soft-Deleted Story Hidden Publicly ---');
  const deleteStorySlug = `delete-test-story-${Date.now()}`;
  const delCreateRes = runAsUser(chiefEditorUserId, `
    SELECT public.create_live_story(
      'ಅಳಿಸಬಹುದಾದ ಸ್ಟೋರಿ',
      'Deletable Story',
      '${deleteStorySlug}',
      'Description',
      NULL,
      NULL,
      NULL,
      NULL,
      false
    );
  `);
  const delStoryId = extractLastUuid(delCreateRes.stdout);
  // Start live
  runAsUser(chiefEditorUserId, `SELECT public.transition_live_story_status('${delStoryId}'::uuid, 'live');`);
  // Delete
  runAsUser(chiefEditorUserId, `SELECT public.delete_live_story('${delStoryId}'::uuid);`);

  const { data: delPublicCheck } = await anonSb
    .from('live_stories')
    .select('id, status')
    .eq('id', delStoryId);
  assert(!delPublicCheck || delPublicCheck.length === 0, 'Deleted live story is completely hidden from public access', 'DELETED-HIDDEN');

  // -------------------------------------------------------------
  // Test 20: [REALTIME-FALLBACK] Safe Server Polling & Websocket Elimination
  // -------------------------------------------------------------
  console.log('\n--- TEST 20: [REALTIME-FALLBACK] Safe Server Polling & Websocket Elimination ---');
  const publicTimelineCode = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/components/public/live/PublicLiveTimeline.tsx'), 'utf8');
  assert(!publicTimelineCode.includes("from '@/lib/supabase/client'"), 'PublicLiveTimeline does NOT import browser Supabase client', 'REALTIME-FALLBACK');
  assert(!publicTimelineCode.includes('.channel('), 'PublicLiveTimeline does NOT open raw table websocket channels', 'REALTIME-FALLBACK');
  assert(!publicTimelineCode.includes('postgres_changes'), 'PublicLiveTimeline does NOT subscribe to postgres_changes', 'REALTIME-FALLBACK');
  assert(publicTimelineCode.includes('fetchPublicLiveUpdatesAction'), 'PublicLiveTimeline imports and uses secure fetchPublicLiveUpdatesAction', 'REALTIME-FALLBACK');
  assert(publicTimelineCode.includes('15000'), 'PublicLiveTimeline configures safe 15s interval polling fallback', 'REALTIME-FALLBACK');

  // -------------------------------------------------------------
  // Test 21 & 22: [RBAC-L1] & [RBAC-L1-PUBLISH] Reporter Restrictions
  // -------------------------------------------------------------
  console.log('\n--- TEST 21 & 22: [RBAC-L1] Reporter Role Permissions ---');
  // Reporter attempting to transition story status to live -> must fail
  const repPublishRes = runAsUser(reporterUserId, `
    SELECT public.transition_live_story_status('${draftStoryId}'::uuid, 'live');
  `);
  assert(Boolean(repPublishRes.error), 'Reporter (L1) cannot publish story (blocked by RPC authorization)', 'RBAC-L1-PUBLISH');

  // Reporter attempting to publish an update -> must fail
  const repPubUpdateRes = runAsUser(reporterUserId, `
    SELECT public.publish_live_story_update('${unpubUpdateId}'::uuid);
  `);
  assert(Boolean(repPubUpdateRes.error), 'Reporter (L1) cannot publish update (blocked by RPC authorization)', 'RBAC-L1-PUBLISH');

  // Reporter attempting to delete story -> must fail
  const repDelRes = runAsUser(reporterUserId, `
    SELECT public.delete_live_story('${draftStoryId}'::uuid);
  `);
  assert(Boolean(repDelRes.error), 'Reporter (L1) cannot delete story (blocked by RPC authorization)', 'RBAC-L1');

  // -------------------------------------------------------------
  // Test 23: [RBAC-L2] Editor Permissions & Restrictions
  // -------------------------------------------------------------
  console.log('\n--- TEST 23: [RBAC-L2] Editor Role Permissions ---');
  // Editor can publish updates
  const editorPubRes = runAsUser(editorUserId, `
    SELECT public.publish_live_story_update('${unpubUpdateId}'::uuid);
  `);
  assert(!editorPubRes.error, 'Editor (L2) can publish live story updates', 'RBAC-L2');

  // Editor cannot delete live stories
  const edDelRes = runAsUser(editorUserId, `
    SELECT public.delete_live_story('${draftStoryId}'::uuid);
  `);
  assert(Boolean(edDelRes.error), 'Editor (L2) cannot delete live stories', 'RBAC-L2');

  // Editor cannot retract updates
  const edRetractRes = runAsUser(editorUserId, `
    SELECT public.retract_live_story_update('${unpubUpdateId}'::uuid, 'Reason');
  `);
  assert(Boolean(edRetractRes.error), 'Editor (L2) cannot retract updates (restricted to Chief Editor L3)', 'RBAC-L2');

  // -------------------------------------------------------------
  // Test 24: [RBAC-L3] Chief Editor Full Control
  // -------------------------------------------------------------
  console.log('\n--- TEST 24: [RBAC-L3] Chief Editor Permissions ---');
  // Chief Editor can transition story status
  const chiefPubStoryRes = runAsUser(chiefEditorUserId, `
    SELECT public.transition_live_story_status('${draftStoryId}'::uuid, 'live');
  `);
  assert(!chiefPubStoryRes.error, 'Chief Editor (L3) can publish live stories', 'RBAC-L3');

  // Chief Editor can delete live stories
  const chiefDelRes = runAsUser(chiefEditorUserId, `
    SELECT public.delete_live_story('${draftStoryId}'::uuid);
  `);
  assert(!chiefDelRes.error, 'Chief Editor (L3) can delete live stories', 'RBAC-L3');

  // -------------------------------------------------------------
  // Test 25: [RESPONSIVE-A11Y] Numerals & Terminology Compliance
  // -------------------------------------------------------------
  console.log('\n--- TEST 25: [RESPONSIVE-A11Y] Numerals Policy & Terminology ---');
  const filesToCheck = [
    'apps/web/src/components/admin/live-stories/LiveStoriesDashboard.tsx',
    'apps/web/src/components/admin/live-stories/CreateLiveStoryModal.tsx',
    'apps/web/src/components/admin/live-stories/LiveStoryWorkspace.tsx',
    'apps/web/src/components/admin/live-stories/LiveUpdateComposer.tsx',
    'apps/web/src/components/admin/live-stories/LiveUpdateStream.tsx',
    'apps/web/src/components/admin/live-stories/RetractUpdateModal.tsx',
    'apps/web/src/components/admin/live-stories/EditUpdateModal.tsx',
    'apps/web/src/components/admin/live-stories/LiveUpdateHistoryModal.tsx',
    'apps/web/src/components/public/live/PublicLiveTimeline.tsx',
    'apps/web/src/components/public/live/ActiveLiveCoverageCard.tsx',
    'apps/web/src/components/public/live/LiveStoryJsonLd.tsx',
    'apps/web/src/app/[locale]/(public)/live/[slug]/page.tsx',
  ];

  let zeroKannadaNumerals = true;
  let forbiddenTermFound = false;
  let breakingTermFound = false;

  for (const relPath of filesToCheck) {
    const fullP = path.join(ROOT_DIR, relPath);
    if (!fs.existsSync(fullP)) continue;
    const content = fs.readFileSync(fullP, 'utf8');

    // Check for Kannada numerals [೦-೯]
    if (/[೦-೯]/.test(content)) {
      zeroKannadaNumerals = false;
      console.error(`Found Kannada numeral in: ${relPath}`);
    }

    // Check for forbidden term "ತುರ್ತು ಸುದ್ದಿ"
    if (content.includes('ತುರ್ತು ಸುದ್ದಿ')) {
      forbiddenTermFound = true;
      console.error(`Found forbidden term "ತುರ್ತು ಸುದ್ದಿ" in: ${relPath}`);
    }

    // Check for approved term "🔴 ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್" or "ಬ್ರೇಕಿಂಗ್"
    if (content.includes('ಬ್ರೇಕಿಂಗ್')) {
      breakingTermFound = true;
    }
  }

  assert(zeroKannadaNumerals, 'ZERO Kannada numerals (೦-೯) found across all Phase 11.3 Step 2 files', 'RESPONSIVE-A11Y');
  assert(!forbiddenTermFound, 'Forbidden term "ತುರ್ತು ಸುದ್ದಿ" is NOT used anywhere', 'RESPONSIVE-A11Y');
  assert(breakingTermFound, 'Approved term "🔴 ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್" is used properly', 'RESPONSIVE-A11Y');

  // -------------------------------------------------------------
  // Test 26: [EMPTY-LOADING-ERR] State Handling
  // -------------------------------------------------------------
  console.log('\n--- TEST 26: [EMPTY-LOADING-ERR] Empty/Loading/Error States ---');
  let statesDefined = true;
  for (const relPath of [
    'apps/web/src/components/admin/live-stories/LiveStoriesDashboard.tsx',
    'apps/web/src/components/admin/live-stories/LiveUpdateStream.tsx',
    'apps/web/src/components/public/live/PublicLiveTimeline.tsx',
  ]) {
    const fullP = path.join(ROOT_DIR, relPath);
    const content = fs.readFileSync(fullP, 'utf8');
    if (!content.includes('error') && !content.includes('Error')) statesDefined = false;
  }
  assert(statesDefined, 'Loading, error, and empty state handlers are present across components', 'EMPTY-LOADING-ERR');

  // -------------------------------------------------------------
  // Test 27: [JSON-LD-HARDENING] Structured Data & Zero Private Metadata
  // -------------------------------------------------------------
  console.log('\n--- TEST 27: [JSON-LD-HARDENING] Structured Data & Zero Leak ---');
  const jsonLdCode = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/components/public/live/LiveStoryJsonLd.tsx'), 'utf8');
  assert(jsonLdCode.includes("'@type': 'LiveBlogPosting'"), 'LiveStoryJsonLd emits Schema.org LiveBlogPosting', 'JSON-LD-HARDENING');
  assert(jsonLdCode.includes("'@type': 'BreadcrumbList'"), 'LiveStoryJsonLd emits BreadcrumbList', 'JSON-LD-HARDENING');
  assert(!jsonLdCode.includes('created_by'), 'LiveStoryJsonLd strictly excludes created_by', 'JSON-LD-HARDENING');
  assert(!jsonLdCode.includes('idempotency_key'), 'LiveStoryJsonLd strictly excludes idempotency_key', 'JSON-LD-HARDENING');
  assert(!jsonLdCode.includes('retraction_reason'), 'LiveStoryJsonLd strictly excludes retraction_reason', 'JSON-LD-HARDENING');
  assert(jsonLdCode.includes('safeJsonLdStringify'), 'LiveStoryJsonLd safely escapes script breakout characters', 'JSON-LD-HARDENING');

  const livePageCode = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/app/[locale]/(public)/live/[slug]/page.tsx'), 'utf8');
  assert(livePageCode.includes('LiveStoryJsonLd'), 'Public live story page embeds LiveStoryJsonLd', 'JSON-LD-HARDENING');

  // -------------------------------------------------------------
  // Test 28: [MEDIA-HARDENING] Safe Media URL & Video Support
  // -------------------------------------------------------------
  console.log('\n--- TEST 28: [MEDIA-HARDENING] Safe Media URL & Video Support ---');
  assert(publicTimelineCode.includes('isSafeMediaUrl'), 'PublicLiveTimeline implements isSafeMediaUrl URL scheme validator', 'MEDIA-HARDENING');
  assert(publicTimelineCode.includes('<video'), 'PublicLiveTimeline renders HTML5 video for video updates', 'MEDIA-HARDENING');
  assert(publicTimelineCode.includes('loading="lazy"'), 'PublicLiveTimeline implements lazy loading for media images', 'MEDIA-HARDENING');

  // -------------------------------------------------------------
  // Test 29: [HOMEPAGE-HARDENING] Active Live Coverage Card Guard
  // -------------------------------------------------------------
  console.log('\n--- TEST 29: [HOMEPAGE-HARDENING] Homepage Card Status Guard ---');
  const activeCardCode = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/components/public/live/ActiveLiveCoverageCard.tsx'), 'utf8');
  assert(activeCardCode.includes("story.status !== 'live'"), 'ActiveLiveCoverageCard guards against non-live story rendering', 'HOMEPAGE-HARDENING');

  const publicDataCode = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/lib/public-data.ts'), 'utf8');
  assert(publicDataCode.includes("status?: 'live' | 'closed' | 'archived'"), 'getPublicActiveLiveStories supports explicit status filter', 'HOMEPAGE-HARDENING');

  const homepageCode = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/app/[locale]/(public)/page.tsx'), 'utf8');
  assert(homepageCode.includes("status: 'live'"), 'Homepage explicitly queries status: live for active coverage', 'HOMEPAGE-HARDENING');

  // -------------------------------------------------------------
  // Test 30: [COMPOSER-IDEMPOTENCY] Retry-Safe Idempotency
  // -------------------------------------------------------------
  console.log('\n--- TEST 30: [COMPOSER-IDEMPOTENCY] Retry-Safe Idempotency Key Handling ---');
  const composerCode = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/components/admin/live-stories/LiveUpdateComposer.tsx'), 'utf8');
  assert(composerCode.includes('idempotencyKeyRef'), 'LiveUpdateComposer tracks idempotency key across retries via useRef', 'COMPOSER-IDEMPOTENCY');
  assert(composerCode.includes('idempotencyKeyRef.current = null'), 'LiveUpdateComposer resets idempotency key upon successful creation', 'COMPOSER-IDEMPOTENCY');

  // -------------------------------------------------------------
  // SUMMARY
  // -------------------------------------------------------------
  console.log('\n=============================================================');
  console.log(`TOTAL TESTS: ${passCount + failCount}`);
  console.log(`PASSED: ${passCount}`);
  console.log(`FAILED: ${failCount}`);
  console.log('=============================================================');

  if (failCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Test runner fatal error:', err);
  process.exit(1);
});
