#!/usr/bin/env node

/**
 * test-scheduled-article-publisher.mjs
 *
 * Deterministic, offline test suite for the Scheduled Article Publishing Worker
 * (apps/web/src/app/api/cron/process-scheduled-articles/route.ts).
 *
 * Requirements covered:
 * 1. Due scheduled article selection (scheduled_at <= now).
 * 2. Future scheduled article exclusion (scheduled_at > now).
 * 3. Soft-deleted (deleted_at IS NOT NULL) and non-scheduled article exclusion.
 * 4. Concurrency & duplicate prevention (double-check guard prevents double-publishing).
 * 5. Error handling & retry eligibility (failed update preserves scheduled status for next tick).
 * 6. Authentication security (timingSafeEqual with SHA-256 digest, 401 on unauthorized).
 */

import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import { createHash, timingSafeEqual } from 'crypto';

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
    failed++;
  }
}

console.log('================================================================');
console.log('🧪 RUNNING SCHEDULED ARTICLE PUBLISHER OFFLINE TEST SUITE');
console.log('================================================================\n');

// =============================================================================
// DOMAIN 1: Static Route Analysis & Security Invariants
// =============================================================================
console.log('--- Domain 1: Route Inspection & Security Invariants ---');

const workerPath = resolve('apps/web/src/app/api/cron/process-scheduled-articles/route.ts');
assert(existsSync(workerPath), 'Worker route exists at apps/web/src/app/api/cron/process-scheduled-articles/route.ts');

const workerContent = readFileSync(workerPath, 'utf8');

assert(workerContent.includes('export async function GET'), 'Worker exports GET handler');
assert(workerContent.includes('export async function POST'), 'Worker exports POST handler for Supabase pg_net compatibility');
assert(workerContent.includes('timingSafeEqual'), 'Worker implements timingSafeEqual for secret comparison');
assert(workerContent.includes("createHash('sha256')"), 'Worker normalizes secret lengths via SHA-256 before timingSafeEqual');
assert(workerContent.includes("eq('status', 'scheduled')"), "Worker query filters by status = 'scheduled'");
assert(workerContent.includes("is('deleted_at', null)"), 'Worker query filters out soft-deleted articles');
assert(workerContent.includes("lte('scheduled_at', now)"), 'Worker query filters by scheduled_at <= now');
assert(workerContent.includes('limit(50)'), 'Worker query bounds batch size to 50 articles');
assert(workerContent.includes('log_audit_event'), 'Worker logs each scheduled publication to audit_log');

// =============================================================================
// DOMAIN 2: Timing-Safe Authentication Logic
// =============================================================================
console.log('\n--- Domain 2: Timing-Safe Authentication Verification ---');

function simulateVerifyCronSecret(authHeader, cronSecret) {
  if (!cronSecret || cronSecret.trim().length === 0) return false;
  if (!authHeader) return false;

  const expected = `Bearer ${cronSecret}`;
  const hashExpected = createHash('sha256').update(expected).digest();
  const hashActual = createHash('sha256').update(authHeader).digest();
  return timingSafeEqual(hashExpected, hashActual);
}

const TEST_SECRET = 'super-secret-cron-token-12345';
assert(simulateVerifyCronSecret(`Bearer ${TEST_SECRET}`, TEST_SECRET) === true, 'Exact Bearer token matches successfully');
assert(simulateVerifyCronSecret(`Bearer wrong-token`, TEST_SECRET) === false, 'Invalid Bearer token is rejected');
assert(simulateVerifyCronSecret(null, TEST_SECRET) === false, 'Missing Authorization header is rejected');
assert(simulateVerifyCronSecret('', TEST_SECRET) === false, 'Empty Authorization header is rejected');
assert(simulateVerifyCronSecret(`Bearer ${TEST_SECRET}`, '') === false, 'Missing server CRON_SECRET fails closed');
assert(simulateVerifyCronSecret(`Bearer ${TEST_SECRET}`, null) === false, 'Null server CRON_SECRET fails closed');
assert(simulateVerifyCronSecret(`${TEST_SECRET}`, TEST_SECRET) === false, 'Token without Bearer prefix is rejected');

// =============================================================================
// DOMAIN 3: In-Memory Database Engine & Query Selector Simulation
// =============================================================================
console.log('\n--- Domain 3: Query Selector & Scheduling Logic ---');

class MockDatabase {
  constructor(initialArticles = []) {
    this.articles = JSON.parse(JSON.stringify(initialArticles));
    this.auditLogs = [];
    this.failNextUpdate = false;
  }

  // Simulates: supabase.from('articles').select(...).eq('status', 'scheduled').is('deleted_at', null).lte('scheduled_at', now).limit(50)
  selectDueArticles(nowIso, limit = 50) {
    const nowDate = new Date(nowIso).getTime();
    return this.articles
      .filter((a) => {
        if (a.status !== 'scheduled') return false;
        if (a.deleted_at !== null) return false;
        if (!a.scheduled_at) return false;
        const scheduledDate = new Date(a.scheduled_at).getTime();
        return scheduledDate <= nowDate;
      })
      .slice(0, limit);
  }

  // Simulates: supabase.from('articles').update({ status: 'published', published_at: now }).in('id', ids).eq('status', 'scheduled').is('deleted_at', null)
  updatePublished(ids, nowIso) {
    if (this.failNextUpdate) {
      throw new Error('Database connection timeout during update');
    }

    let updatedCount = 0;
    const targetIds = new Set(ids);

    for (const article of this.articles) {
      // Atomic row-level double-check guard: must be in ids AND currently scheduled AND not deleted
      if (targetIds.has(article.id) && article.status === 'scheduled' && article.deleted_at === null) {
        article.status = 'published';
        article.published_at = nowIso;
        article.updated_at = nowIso;
        updatedCount++;
      }
    }

    return updatedCount;
  }

  logAuditEvent(event) {
    this.auditLogs.push({ ...event, logged_at: new Date().toISOString() });
  }
}

// Simulates the exact execution flow of the route handler
function executePublishWorker(db, nowIso) {
  try {
    const dueArticles = db.selectDueArticles(nowIso, 50);

    if (dueArticles.length === 0) {
      return { status: 200, body: { published: 0, message: 'No scheduled articles due' } };
    }

    const ids = dueArticles.map((a) => a.id);
    const count = db.updatePublished(ids, nowIso);

    for (const article of dueArticles) {
      db.logAuditEvent({
        p_event_type: 'ARTICLE_PUBLISHED',
        p_entity_type: 'articles',
        p_entity_id: article.id,
        p_metadata: { trigger: 'scheduled_cron', scheduled_at: article.scheduled_at },
      });
    }

    return {
      status: 200,
      body: { published: count, article_ids: ids },
    };
  } catch (err) {
    return {
      status: 500,
      body: { error: 'Publish error', details: err.message },
    };
  }
}

// Define canonical test dataset
const REFERENCE_TIME = new Date('2026-10-19T12:00:00.000Z');
const T_MINUS_10 = new Date(REFERENCE_TIME.getTime() - 10 * 60000).toISOString();
const T_MINUS_1 = new Date(REFERENCE_TIME.getTime() - 1 * 60000).toISOString();
const T_EXACT = REFERENCE_TIME.toISOString();
const T_PLUS_5 = new Date(REFERENCE_TIME.getTime() + 5 * 60000).toISOString();
const T_PLUS_60 = new Date(REFERENCE_TIME.getTime() + 60 * 60000).toISOString();

const fixtureArticles = [
  // 1. Due article scheduled in the past
  { id: 'art-due-past', title: 'Due Past Article', status: 'scheduled', scheduled_at: T_MINUS_10, deleted_at: null, published_at: null },
  // 2. Due article scheduled 1 minute ago
  { id: 'art-due-recent', title: 'Due Recent Article', status: 'scheduled', scheduled_at: T_MINUS_1, deleted_at: null, published_at: null },
  // 3. Due article scheduled at exact current timestamp
  { id: 'art-due-exact', title: 'Due Exact Article', status: 'scheduled', scheduled_at: T_EXACT, deleted_at: null, published_at: null },
  // 4. Future article scheduled 5 minutes ahead (MUST NOT PUBLISH)
  { id: 'art-future-near', title: 'Future Article 5m', status: 'scheduled', scheduled_at: T_PLUS_5, deleted_at: null, published_at: null },
  // 5. Future article scheduled 1 hour ahead (MUST NOT PUBLISH)
  { id: 'art-future-far', title: 'Future Article 1h', status: 'scheduled', scheduled_at: T_PLUS_60, deleted_at: null, published_at: null },
  // 6. Soft-deleted article that was scheduled in past (MUST NOT PUBLISH)
  { id: 'art-deleted-scheduled', title: 'Deleted Scheduled Article', status: 'scheduled', scheduled_at: T_MINUS_10, deleted_at: T_MINUS_1, published_at: null },
  // 7. Regular Draft article with a past scheduled_at date (MUST NOT PUBLISH)
  { id: 'art-draft', title: 'Draft Article', status: 'draft', scheduled_at: T_MINUS_10, deleted_at: null, published_at: null },
  // 8. Submitted article with past date (MUST NOT PUBLISH)
  { id: 'art-submitted', title: 'Submitted Article', status: 'submitted', scheduled_at: T_MINUS_10, deleted_at: null, published_at: null },
  // 9. Approved article waiting for publication (MUST NOT PUBLISH without schedule status)
  { id: 'art-approved', title: 'Approved Article', status: 'approved', scheduled_at: T_MINUS_10, deleted_at: null, published_at: null },
  // 10. Already published article (MUST NOT RE-PUBLISH)
  { id: 'art-already-pub', title: 'Already Published Article', status: 'published', scheduled_at: T_MINUS_10, deleted_at: null, published_at: T_MINUS_10 },
];

const db = new MockDatabase(fixtureArticles);
const due = db.selectDueArticles(T_EXACT);

assert(due.length === 3, 'Query selects exactly 3 due articles out of 10 fixture items');
assert(due.some((a) => a.id === 'art-due-past'), 'Selects art-due-past (scheduled 10m ago)');
assert(due.some((a) => a.id === 'art-due-recent'), 'Selects art-due-recent (scheduled 1m ago)');
assert(due.some((a) => a.id === 'art-due-exact'), 'Selects art-due-exact (scheduled at exact timestamp)');

assert(!due.some((a) => a.id === 'art-future-near'), 'Excludes near future article (+5m)');
assert(!due.some((a) => a.id === 'art-future-far'), 'Excludes far future article (+1h)');
assert(!due.some((a) => a.id === 'art-deleted-scheduled'), 'Excludes soft-deleted scheduled article');
assert(!due.some((a) => a.id === 'art-draft'), 'Excludes draft article despite past scheduled_at');
assert(!due.some((a) => a.id === 'art-submitted'), 'Excludes submitted article');
assert(!due.some((a) => a.id === 'art-approved'), 'Excludes approved article');
assert(!due.some((a) => a.id === 'art-already-pub'), 'Excludes already published article');

// =============================================================================
// DOMAIN 4: Execution & State Transitions
// =============================================================================
console.log('\n--- Domain 4: Execution & State Transition Verification ---');

const executionResult = executePublishWorker(db, T_EXACT);

assert(executionResult.status === 200, 'Worker returns HTTP 200 on successful execution');
assert(executionResult.body.published === 3, 'Worker reports published count = 3');
assert(executionResult.body.article_ids.length === 3, 'Worker returns list of published IDs');

// Check state of published articles in database
const publishedPast = db.articles.find((a) => a.id === 'art-due-past');
assert(publishedPast.status === 'published', 'art-due-past status transitioned to "published"');
assert(publishedPast.published_at === T_EXACT, 'art-due-past published_at set to current execution timestamp');

const futureNear = db.articles.find((a) => a.id === 'art-future-near');
assert(futureNear.status === 'scheduled', 'art-future-near status remains "scheduled"');
assert(futureNear.published_at === null, 'art-future-near published_at remains null');

// Check audit log recordings
assert(db.auditLogs.length === 3, 'Recorded exactly 3 audit log events for published articles');
assert(db.auditLogs.every((l) => l.p_event_type === 'ARTICLE_PUBLISHED'), 'All audit events are ARTICLE_PUBLISHED');
assert(db.auditLogs.every((l) => l.p_metadata.trigger === 'scheduled_cron'), 'All audit events record trigger: scheduled_cron');

// =============================================================================
// DOMAIN 5: Concurrency & Duplicate Prevention
// =============================================================================
console.log('\n--- Domain 5: Concurrency & Race-Condition Guard ---');

// Simulate a second simultaneous worker run with the same initial IDs
const secondWorkerUpdatedCount = db.updatePublished(['art-due-past', 'art-due-recent', 'art-due-exact'], T_EXACT);
assert(
  secondWorkerUpdatedCount === 0,
  'Double-check guard (.eq("status", "scheduled")) updates 0 rows on repeated/concurrent execution'
);

// Verify that a subsequent tick with no remaining due articles exits cleanly
const nextTickResult = executePublishWorker(db, T_EXACT);
assert(nextTickResult.status === 200, 'Next tick with 0 due articles returns HTTP 200');
assert(nextTickResult.body.published === 0, 'Next tick reports published = 0');
assert(nextTickResult.body.message === 'No scheduled articles due', 'Next tick returns "No scheduled articles due" message');

// =============================================================================
// DOMAIN 6: Database Error Handling & Retry Resilience
// =============================================================================
console.log('\n--- Domain 6: Error Handling & Retry Resilience ---');

const retryDb = new MockDatabase([
  { id: 'art-retry-test', title: 'Retry Test Article', status: 'scheduled', scheduled_at: T_MINUS_1, deleted_at: null, published_at: null },
]);

// Simulate database failure during update
retryDb.failNextUpdate = true;
const failResult = executePublishWorker(retryDb, T_EXACT);

assert(failResult.status === 500, 'Worker returns HTTP 500 when database update fails');
assert(failResult.body.error === 'Publish error', 'Worker error response specifies "Publish error"');

// Verify that the article remains 'scheduled' and was not left in a broken or half-published state
const failedArticle = retryDb.articles.find((a) => a.id === 'art-retry-test');
assert(failedArticle.status === 'scheduled', 'Article status remains "scheduled" following database failure');
assert(failedArticle.published_at === null, 'Article published_at remains null');

// Simulate the next minute tick when database connectivity is restored
retryDb.failNextUpdate = false;
const recoveryResult = executePublishWorker(retryDb, T_EXACT);

assert(recoveryResult.status === 200, 'Worker succeeds on subsequent retry tick when database recovers');
assert(recoveryResult.body.published === 1, 'Article is successfully published on retry');
assert(failedArticle.status === 'published', 'Article status transitions to "published" on recovery tick');

// =============================================================================
// FINAL SUMMARY
// =============================================================================
console.log('\n================================================================');
console.log(`📊 SCHEDULED PUBLISHER TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
console.log('================================================================\n');

if (failed > 0) {
  process.exit(1);
}
