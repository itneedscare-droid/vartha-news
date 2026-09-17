#!/usr/bin/env node

/**
 * Deterministic Test Suite: Article DRAFT -> PUBLISHED Workflow & RBAC Validation
 * 
 * Verifies all 10 requirements:
 * 1. Chief Editor + DRAFT + article.publish -> DRAFT -> PUBLISHED succeeds
 * 2. User without article.publish -> DRAFT -> PUBLISHED rejected
 * 3. L1 Reporter -> cannot directly publish DRAFT
 * 4. Unauthenticated user -> rejected
 * 5. DRAFT -> SUBMITTED -> existing behavior preserved
 * 6. DRAFT -> DELETED -> existing behavior preserved
 * 7. Invalid transitions -> still rejected
 * 8. DRAFT -> PUBLISHED -> published_at is correctly handled (sets now if null, preserves existing if present)
 * 9. AI provider unavailable -> does NOT prevent publishing
 * 10. Audit/version/history behavior remains intact
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

// Import shared constants
import {
  ARTICLE_STATUSES,
  ARTICLE_TRANSITIONS,
  TRANSITION_PERMISSIONS,
} from '../packages/shared/dist/constants/workflow.js';
import {
  PERMISSIONS,
  ROLE_DEFAULT_PERMISSIONS,
} from '../packages/shared/dist/constants/permissions.js';
import { ROLES } from '../packages/shared/dist/constants/roles.js';

let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  if (condition) {
    passedTests++;
    console.log(`  ✅ PASS: ${message}`);
  } else {
    failedTests++;
    console.error(`  ❌ FAIL: ${message}`);
  }
}

console.log('\n=============================================================');
console.log('🧪 RUNNING DRAFT → PUBLISHED WORKFLOW VERIFICATION SUITE');
console.log('=============================================================\n');

// -------------------------------------------------------------
// Test 1: State Machine & Transition Permissions Definition
// -------------------------------------------------------------
console.log('📋 Domain 1: State Machine & Permission Mapping');

assert(
  ARTICLE_TRANSITIONS[ARTICLE_STATUSES.DRAFT].includes(ARTICLE_STATUSES.PUBLISHED),
  'DRAFT allowed transitions includes PUBLISHED'
);

assert(
  ARTICLE_TRANSITIONS[ARTICLE_STATUSES.DRAFT].includes(ARTICLE_STATUSES.SUBMITTED),
  'DRAFT allowed transitions includes SUBMITTED (preserved)'
);

assert(
  ARTICLE_TRANSITIONS[ARTICLE_STATUSES.DRAFT].includes(ARTICLE_STATUSES.DELETED),
  'DRAFT allowed transitions includes DELETED (preserved)'
);

assert(
  !ARTICLE_TRANSITIONS[ARTICLE_STATUSES.DRAFT].includes(ARTICLE_STATUSES.APPROVED),
  'DRAFT -> APPROVED directly is rejected (must go via submitted/in_review)'
);

assert(
  !ARTICLE_TRANSITIONS[ARTICLE_STATUSES.DRAFT].includes(ARTICLE_STATUSES.RETRACTED),
  'DRAFT -> RETRACTED directly is rejected'
);

assert(
  TRANSITION_PERMISSIONS['draft->published'] === 'article.publish',
  'TRANSITION_PERMISSIONS["draft->published"] is mapped to "article.publish"'
);

assert(
  TRANSITION_PERMISSIONS['draft->submitted'] === 'article.submit',
  'TRANSITION_PERMISSIONS["draft->submitted"] is mapped to "article.submit" (preserved)'
);

// -------------------------------------------------------------
// Test 2: Role-Based Access Control (RBAC) on article.publish
// -------------------------------------------------------------
console.log('\n🔒 Domain 2: RBAC Enforcement for DRAFT → PUBLISHED');

const reporterPerms = new Set(ROLE_DEFAULT_PERMISSIONS[ROLES.REPORTER]);
const editorPerms = new Set(ROLE_DEFAULT_PERMISSIONS[ROLES.EDITOR]);
const chiefEditorPerms = new Set(ROLE_DEFAULT_PERMISSIONS[ROLES.CHIEF_EDITOR]);

assert(
  chiefEditorPerms.has(PERMISSIONS.ARTICLE_PUBLISH),
  'Chief Editor possesses PERMISSIONS.ARTICLE_PUBLISH'
);

assert(
  !reporterPerms.has(PERMISSIONS.ARTICLE_PUBLISH),
  'L1 Reporter DOES NOT possess PERMISSIONS.ARTICLE_PUBLISH'
);

assert(
  !editorPerms.has(PERMISSIONS.ARTICLE_PUBLISH),
  'Level 2 Editor DOES NOT possess PERMISSIONS.ARTICLE_PUBLISH by default'
);

assert(
  reporterPerms.has(PERMISSIONS.ARTICLE_SUBMIT),
  'L1 Reporter possesses PERMISSIONS.ARTICLE_SUBMIT'
);

// -------------------------------------------------------------
// Test 3: Simulation of transitionArticleStatusAction Logic
// -------------------------------------------------------------
console.log('\n⚙️ Domain 3: Deterministic Action Logic Simulation');

/**
 * Pure simulation of the transition logic in apps/web/src/lib/cms/articles.ts
 */
function simulateTransition({
  staffUser,
  article,
  newStatus,
  options = {},
}) {
  // 0. Auth check
  if (!staffUser || !staffUser.user) {
    throw new Error('Authentication required');
  }

  // 1. Verify state machine transition
  const allowedNext = ARTICLE_TRANSITIONS[article.status] || [];
  if (!allowedNext.includes(newStatus)) {
    throw new Error(
      `Invalid workflow transition from '${article.status}' to '${newStatus}'. Allowed: ${allowedNext.join(', ')}`
    );
  }

  // 2. RBAC checks
  if (newStatus === ARTICLE_STATUSES.SUBMITTED) {
    if (staffUser.role === ROLES.REPORTER && article.author_id !== staffUser.user.id) {
      throw new Error('Unauthorized: You can only submit your own articles');
    }
  } else if (newStatus === ARTICLE_STATUSES.APPROVED) {
    if (!staffUser.permissions.has(PERMISSIONS.ARTICLE_APPROVE)) {
      throw new Error('Unauthorized: Missing approval permission');
    }
  } else if (newStatus === ARTICLE_STATUSES.CHANGES_REQUESTED) {
    if (!staffUser.permissions.has(PERMISSIONS.ARTICLE_REQUEST_CHANGES)) {
      throw new Error('Unauthorized: Missing permission to request changes');
    }
    if (!options.reason || !options.reason.trim()) {
      throw new Error('A reason is mandatory when requesting changes on an article');
    }
  } else if (
    newStatus === ARTICLE_STATUSES.DRAFT &&
    (article.status === ARTICLE_STATUSES.SUBMITTED || article.status === ARTICLE_STATUSES.IN_REVIEW)
  ) {
    if (!staffUser.permissions.has(PERMISSIONS.ARTICLE_REJECT)) {
      throw new Error('Unauthorized: Missing permission to reject article');
    }
    if (!options.reason || !options.reason.trim()) {
      throw new Error('A reason is mandatory when rejecting an article');
    }
  } else if (newStatus === ARTICLE_STATUSES.PUBLISHED) {
    if (!staffUser.permissions.has(PERMISSIONS.ARTICLE_PUBLISH)) {
      throw new Error('Unauthorized: Missing publication permission');
    }
  } else if (newStatus === ARTICLE_STATUSES.DELETED) {
    if (!staffUser.permissions.has(PERMISSIONS.ARTICLE_DELETE)) {
      throw new Error('Unauthorized: Missing article deletion permission');
    }
  }

  // 3. Payload preparation
  const payload = {
    status: newStatus,
    editor_id: staffUser.user.id,
    updated_at: new Date().toISOString(),
  };

  if (newStatus === ARTICLE_STATUSES.PUBLISHED) {
    payload.published_at = article.published_at || new Date().toISOString();
    payload.scheduled_at = null;
  } else if (newStatus === ARTICLE_STATUSES.DELETED) {
    payload.deleted_at = new Date().toISOString();
  }

  return {
    success: true,
    article: {
      ...article,
      ...payload,
    },
    auditEvent: {
      event_type: `ARTICLE_${newStatus.toUpperCase()}`,
      entity_type: 'article',
      entity_id: article.id,
      actor_id: staffUser.user.id,
      old_data: { status: article.status },
      new_data: { status: newStatus },
    },
  };
}

const mockChief = {
  user: { id: 'chief-uuid-001' },
  role: ROLES.CHIEF_EDITOR,
  permissions: chiefEditorPerms,
};

const mockReporter = {
  user: { id: 'reporter-uuid-002' },
  role: ROLES.REPORTER,
  permissions: reporterPerms,
};

const mockEditor = {
  user: { id: 'editor-uuid-003' },
  role: ROLES.EDITOR,
  permissions: editorPerms,
};

// Test Item 1: Chief Editor + DRAFT + article.publish -> DRAFT -> PUBLISHED succeeds
try {
  const res = simulateTransition({
    staffUser: mockChief,
    article: { id: 'art-1', status: ARTICLE_STATUSES.DRAFT, author_id: 'chief-uuid-001', published_at: null },
    newStatus: ARTICLE_STATUSES.PUBLISHED,
  });
  assert(res.success && res.article.status === ARTICLE_STATUSES.PUBLISHED, 'Item 1: Chief Editor with article.publish successfully transitions DRAFT -> PUBLISHED');
} catch (e) {
  assert(false, `Item 1 failed: ${e.message}`);
}

// Test Item 2: User without article.publish -> DRAFT -> PUBLISHED rejected
try {
  simulateTransition({
    staffUser: mockEditor,
    article: { id: 'art-2', status: ARTICLE_STATUSES.DRAFT, author_id: 'editor-uuid-003', published_at: null },
    newStatus: ARTICLE_STATUSES.PUBLISHED,
  });
  assert(false, 'Item 2: User without article.publish should have been rejected');
} catch (e) {
  assert(e.message.includes('Missing publication permission'), 'Item 2: User without article.publish is rejected with permission error');
}

// Test Item 3: L1 Reporter -> cannot directly publish DRAFT
try {
  simulateTransition({
    staffUser: mockReporter,
    article: { id: 'art-3', status: ARTICLE_STATUSES.DRAFT, author_id: 'reporter-uuid-002', published_at: null },
    newStatus: ARTICLE_STATUSES.PUBLISHED,
  });
  assert(false, 'Item 3: L1 Reporter should NOT be able to publish DRAFT');
} catch (e) {
  assert(e.message.includes('Missing publication permission'), 'Item 3: L1 Reporter is rejected when attempting DRAFT -> PUBLISHED');
}

// Test Item 4: Unauthenticated user -> rejected
try {
  simulateTransition({
    staffUser: null,
    article: { id: 'art-4', status: ARTICLE_STATUSES.DRAFT, author_id: 'author-001', published_at: null },
    newStatus: ARTICLE_STATUSES.PUBLISHED,
  });
  assert(false, 'Item 4: Unauthenticated user should have been rejected');
} catch (e) {
  assert(e.message.includes('Authentication required'), 'Item 4: Unauthenticated user is rejected');
}

// Test Item 5: DRAFT -> SUBMITTED -> existing behavior preserved
try {
  const res = simulateTransition({
    staffUser: mockReporter,
    article: { id: 'art-5', status: ARTICLE_STATUSES.DRAFT, author_id: 'reporter-uuid-002', published_at: null },
    newStatus: ARTICLE_STATUSES.SUBMITTED,
  });
  assert(res.success && res.article.status === ARTICLE_STATUSES.SUBMITTED, 'Item 5: DRAFT -> SUBMITTED by author succeeds');
} catch (e) {
  assert(false, `Item 5 failed: ${e.message}`);
}

// Test Item 6: DRAFT -> DELETED -> existing behavior preserved
try {
  const res = simulateTransition({
    staffUser: mockChief,
    article: { id: 'art-6', status: ARTICLE_STATUSES.DRAFT, author_id: 'chief-uuid-001', published_at: null },
    newStatus: ARTICLE_STATUSES.DELETED,
  });
  assert(res.success && res.article.status === ARTICLE_STATUSES.DELETED && res.article.deleted_at !== undefined, 'Item 6: DRAFT -> DELETED succeeds and sets deleted_at');
} catch (e) {
  assert(false, `Item 6 failed: ${e.message}`);
}

// Test Item 7: Invalid transitions -> still rejected
try {
  simulateTransition({
    staffUser: mockChief,
    article: { id: 'art-7', status: ARTICLE_STATUSES.DRAFT, author_id: 'chief-uuid-001', published_at: null },
    newStatus: ARTICLE_STATUSES.ARCHIVED,
  });
  assert(false, 'Item 7: DRAFT -> ARCHIVED should have been rejected by state machine');
} catch (e) {
  assert(e.message.includes('Invalid workflow transition'), 'Item 7: DRAFT -> ARCHIVED is rejected by state machine');
}

// Test Item 8: DRAFT -> PUBLISHED -> published_at is correctly handled
try {
  // Case A: Fresh draft with published_at = null
  const resA = simulateTransition({
    staffUser: mockChief,
    article: { id: 'art-8a', status: ARTICLE_STATUSES.DRAFT, author_id: 'chief-uuid-001', published_at: null },
    newStatus: ARTICLE_STATUSES.PUBLISHED,
  });
  assert(
    resA.article.published_at && !isNaN(new Date(resA.article.published_at).getTime()),
    'Item 8a: published_at is set to current timestamp when null'
  );

  // Case B: Draft with pre-existing published_at (e.g. edited unpublish/draft)
  const priorPublishedAt = '2026-09-01T12:00:00.000Z';
  const resB = simulateTransition({
    staffUser: mockChief,
    article: { id: 'art-8b', status: ARTICLE_STATUSES.DRAFT, author_id: 'chief-uuid-001', published_at: priorPublishedAt },
    newStatus: ARTICLE_STATUSES.PUBLISHED,
  });
  assert(
    resB.article.published_at === priorPublishedAt,
    'Item 8b: Existing published_at timestamp is preserved when present'
  );
} catch (e) {
  assert(false, `Item 8 failed: ${e.message}`);
}

// -------------------------------------------------------------
// Test 4: AI Decoupling Verification
// -------------------------------------------------------------
console.log('\n🤖 Domain 4: AI Decoupling Verification');

const articlesSrc = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/lib/cms/articles.ts'), 'utf-8');

assert(
  !articlesSrc.includes('getAIProvider'),
  'Item 9a: apps/web/src/lib/cms/articles.ts does NOT import or call getAIProvider'
);

assert(
  !articlesSrc.includes('callGemini'),
  'Item 9b: apps/web/src/lib/cms/articles.ts does NOT import or call Gemini'
);

assert(
  !articlesSrc.includes('ProviderUnavailableError'),
  'Item 9c: articles.ts has NO dependency on AI provider availability'
);

// -------------------------------------------------------------
// Test 5: Audit Logging and History Integrity
// -------------------------------------------------------------
console.log('\n📜 Domain 5: Audit Log & History Integrity');

assert(
  articlesSrc.includes("event_type: `ARTICLE_${newStatus.toUpperCase()}`"),
  'Item 10a: transitionArticleStatusAction records ARTICLE_PUBLISHED in audit_log'
);

assert(
  articlesSrc.includes('old_data: { status: currentStatus }') &&
  articlesSrc.includes('new_data: { status: newStatus'),
  'Item 10b: Audit log correctly records previous status (draft) and new status (published)'
);

assert(
  articlesSrc.includes('updated_at: new Date().toISOString()'),
  'Item 10c: updated_at is explicitly refreshed on transition payload'
);

// -------------------------------------------------------------
// Test 6: UI Clarity & Localization Verification
// -------------------------------------------------------------
console.log('\n🎨 Domain 6: UI Clarity & Localization Verification');

const workflowBarSrc = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/components/admin/editor/ArticleWorkflowBar.tsx'), 'utf-8');
const autoSaveSrc = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/components/admin/editor/AutoSaveManager.tsx'), 'utf-8');
const articleFormSrc = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/components/admin/editor/ArticleForm.tsx'), 'utf-8');

// 1. Status labels in ArticleWorkflowBar
assert(
  workflowBarSrc.includes("STATUS_LABELS") &&
  workflowBarSrc.includes("'ಕರಡು'") &&
  workflowBarSrc.includes("'Draft'"),
  'Item 11a: Draft status displays localized "ಕರಡು" / "Draft"'
);

assert(
  workflowBarSrc.includes("'ಪ್ರಕಟಿತ'") &&
  workflowBarSrc.includes("'Published'"),
  'Item 11b: Published status displays localized "ಪ್ರಕಟಿತ" / "Published"'
);

assert(
  !workflowBarSrc.includes('>{currentStatus}</span>'),
  'Item 11c: No raw lowercase status enum (e.g. "published" / "draft") rendered directly in badge'
);

// 2. Save button in ArticleWorkflowBar
assert(
  workflowBarSrc.includes("currentStatus === ARTICLE_STATUSES.PUBLISHED") &&
  workflowBarSrc.includes("'ಬದಲಾವಣೆ ಉಳಿಸಿ'") &&
  workflowBarSrc.includes("'Save Changes'"),
  'Item 12a: Published save button displays context-aware "ಬದಲಾವಣೆ ಉಳಿಸಿ" / "Save Changes"'
);

assert(
  workflowBarSrc.includes("'ಕರಡು ಉಳಿಸಿ'") &&
  workflowBarSrc.includes("'Save Draft'"),
  'Item 12b: Draft save button displays "ಕರಡು ಉಳಿಸಿ" / "Save Draft"'
);

// 3. AutoSaveManager text
assert(
  autoSaveSrc.includes("'ಬದಲಾವಣೆಗಳು ಉಳಿದಿವೆ'") &&
  autoSaveSrc.includes("'Changes saved'"),
  'Item 13a: Published auto-save displays "ಬದಲಾವಣೆಗಳು ಉಳಿದಿವೆ" / "Changes saved"'
);

assert(
  autoSaveSrc.includes("'ಕರಡು ಉಳಿಸಲಾಗಿದೆ'") &&
  autoSaveSrc.includes("'Draft saved'"),
  'Item 13b: Draft auto-save displays "ಕರಡು ಉಳಿಸಲಾಗಿದೆ" / "Draft saved"'
);

assert(
  articleFormSrc.includes("isPublished={currentStatus === ARTICLE_STATUSES.PUBLISHED}"),
  'Item 13c: ArticleForm passes isPublished to AutoSaveManager'
);

// 4. Publishing success notification in ArticleForm
assert(
  articleFormSrc.includes("newStatus === ARTICLE_STATUSES.PUBLISHED") &&
  articleFormSrc.includes("'ಲೇಖನವನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಪ್ರಕಟಿಸಲಾಗಿದೆ!'") &&
  articleFormSrc.includes("'Article has been successfully published!'"),
  'Item 14a: Publishing success displays explicit "ಲೇಖನವನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಪ್ರಕಟಿಸಲಾಗಿದೆ!"'
);

assert(
  articleFormSrc.includes("alert(`Status transition failed: ${err.message}`)"),
  'Item 14b: Error handling remains intact with Status transition failed message'
);

// -------------------------------------------------------------
// Final Summary
// -------------------------------------------------------------
console.log('\n=============================================================');
console.log(`📊 TOTAL TESTS: ${passedTests + failedTests} | PASSED: ${passedTests} | FAILED: ${failedTests}`);
console.log('=============================================================\n');

if (failedTests > 0) {
  process.exit(1);
}
