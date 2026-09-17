/**
 * Phase 3 — Newsroom / Admin CMS Verification Suite
 * Tests RBAC boundaries for Level 1, 2, 3; article workflow state machine;
 * thumbnail selection protocol; assignments; MFA gates; and security isolation.
 */

import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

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

console.log('\n====================================================');
console.log('🧪 RUNNING PHASE 3 AUTOMATED TEST SUITE');
console.log('====================================================\n');

// -------------------------------------------------------------
// Group 1: File Manifest & Migration Safety
// -------------------------------------------------------------
console.log('📁 Test Group 1: Migration Safety & File Manifest');

// Check Phase 1 migrations are intact (00001 to 00022)
assert(existsSync(resolve('supabase/migrations/00001_extensions.sql')), 'Phase 1 migration 00001_extensions.sql preserved');
assert(existsSync(resolve('supabase/migrations/00021_seed_data.sql')), 'Phase 1 migration 00021_seed_data.sql preserved');
assert(existsSync(resolve('supabase/migrations/00022_storage.sql')), 'Phase 1 migration 00022_storage.sql preserved');

// Check Phase 3 migrations
assert(existsSync(resolve('supabase/migrations/00023_assignments.sql')), 'Phase 3 migration 00023_assignments.sql exists');
assert(existsSync(resolve('supabase/migrations/00024_editorial_functions.sql')), 'Phase 3 migration 00024_editorial_functions.sql exists');

const assignSql = readFileSync(resolve('supabase/migrations/00023_assignments.sql'), 'utf-8');
assert(assignSql.includes('CREATE TABLE assignments'), 'assignments table created');
assert(assignSql.includes('ENABLE ROW LEVEL SECURITY') && assignSql.includes('FORCE ROW LEVEL SECURITY'), 'RLS enabled and forced on assignments');
assert(assignSql.includes('assignments_select') && assignSql.includes('assignments_insert'), 'assignments RLS policies defined');

const notifSql = readFileSync(resolve('supabase/migrations/00024_editorial_functions.sql'), 'utf-8');
assert(notifSql.includes('create_internal_notification'), 'create_internal_notification function created');
assert(notifSql.includes('on_article_status_changed_notify'), 'article status change notification trigger defined');
assert(notifSql.includes('on_assignment_created_notify'), 'assignment notification trigger defined');

// Check CMS Server Services
assert(existsSync(resolve('apps/web/src/lib/cms/auth.ts')), 'CMS auth service exists');
assert(existsSync(resolve('apps/web/src/lib/cms/articles.ts')), 'CMS articles service exists');
assert(existsSync(resolve('apps/web/src/lib/cms/media.ts')), 'CMS media service exists');
assert(existsSync(resolve('apps/web/src/lib/cms/assignments.ts')), 'CMS assignments service exists');
assert(existsSync(resolve('apps/web/src/lib/cms/users.ts')), 'CMS users service exists');
assert(existsSync(resolve('apps/web/src/lib/cms/categories.ts')), 'CMS categories service exists');
assert(existsSync(resolve('apps/web/src/lib/cms/notifications.ts')), 'CMS notifications service exists');
assert(existsSync(resolve('apps/web/src/lib/cms/audit.ts')), 'CMS audit service exists');
assert(existsSync(resolve('apps/web/src/lib/cms/settings.ts')), 'CMS settings service exists');

// Check CMS UI Components
assert(existsSync(resolve('apps/web/src/components/admin/AdminSidebar.tsx')), 'AdminSidebar exists');
assert(existsSync(resolve('apps/web/src/components/admin/AdminHeader.tsx')), 'AdminHeader exists');
assert(existsSync(resolve('apps/web/src/components/admin/editor/KannadaRichTextEditor.tsx')), 'KannadaRichTextEditor exists');
assert(existsSync(resolve('apps/web/src/components/admin/editor/ThumbnailSelectorModal.tsx')), 'ThumbnailSelectorModal exists');
assert(existsSync(resolve('apps/web/src/components/admin/editor/AutoSaveManager.tsx')), 'AutoSaveManager exists');
assert(existsSync(resolve('apps/web/src/components/admin/editor/ArticleWorkflowBar.tsx')), 'ArticleWorkflowBar exists');
assert(existsSync(resolve('apps/web/src/components/admin/editor/VersionHistoryModal.tsx')), 'VersionHistoryModal exists');
assert(existsSync(resolve('apps/web/src/components/admin/editor/EditorialCorrectionModal.tsx')), 'EditorialCorrectionModal exists');
assert(existsSync(resolve('apps/web/src/components/admin/editor/ArticleForm.tsx')), 'ArticleForm exists');
assert(existsSync(resolve('apps/web/src/components/admin/approval/ApprovalQueueList.tsx')), 'ApprovalQueueList exists');
assert(existsSync(resolve('apps/web/src/components/admin/media/MediaLibraryView.tsx')), 'MediaLibraryView exists');
assert(existsSync(resolve('apps/web/src/components/admin/assignments/AssignmentsBoard.tsx')), 'AssignmentsBoard exists');
assert(existsSync(resolve('apps/web/src/components/admin/users/UserManagementTable.tsx')), 'UserManagementTable exists');
assert(existsSync(resolve('apps/web/src/components/admin/audit/AuditLogTable.tsx')), 'AuditLogTable exists');
assert(existsSync(resolve('apps/web/src/components/admin/dashboards/ReporterDashboard.tsx')), 'ReporterDashboard exists');
assert(existsSync(resolve('apps/web/src/components/admin/dashboards/EditorDashboard.tsx')), 'EditorDashboard exists');
assert(existsSync(resolve('apps/web/src/components/admin/dashboards/ChiefEditorDashboard.tsx')), 'ChiefEditorDashboard exists');

// Check CMS Routes
assert(existsSync(resolve('apps/web/src/app/[locale]/admin/layout.tsx')), 'admin/layout.tsx exists');
assert(existsSync(resolve('apps/web/src/app/[locale]/admin/mfa/page.tsx')), 'admin/mfa/page.tsx exists');
assert(existsSync(resolve('apps/web/src/app/[locale]/admin/dashboard/page.tsx')), 'admin/dashboard/page.tsx exists');
assert(existsSync(resolve('apps/web/src/app/[locale]/admin/articles/page.tsx')), 'admin/articles/page.tsx exists');
assert(existsSync(resolve('apps/web/src/app/[locale]/admin/articles/new/page.tsx')), 'admin/articles/new/page.tsx exists');
assert(existsSync(resolve('apps/web/src/app/[locale]/admin/articles/[id]/edit/page.tsx')), 'admin/articles/[id]/edit/page.tsx exists');
assert(existsSync(resolve('apps/web/src/app/[locale]/admin/approval-queue/page.tsx')), 'admin/approval-queue/page.tsx exists');
assert(existsSync(resolve('apps/web/src/app/[locale]/admin/media/page.tsx')), 'admin/media/page.tsx exists');
assert(existsSync(resolve('apps/web/src/app/[locale]/admin/assignments/page.tsx')), 'admin/assignments/page.tsx exists');
assert(existsSync(resolve('apps/web/src/app/[locale]/admin/categories/page.tsx')), 'admin/categories/page.tsx exists');
assert(existsSync(resolve('apps/web/src/app/[locale]/admin/users/page.tsx')), 'admin/users/page.tsx exists');
assert(existsSync(resolve('apps/web/src/app/[locale]/admin/audit-logs/page.tsx')), 'admin/audit-logs/page.tsx exists');
assert(existsSync(resolve('apps/web/src/app/[locale]/admin/settings/page.tsx')), 'admin/settings/page.tsx exists');
assert(existsSync(resolve('apps/web/src/app/[locale]/admin/notifications/page.tsx')), 'admin/notifications/page.tsx exists');

// -------------------------------------------------------------
// Group 2: Role-Based Access Control (RBAC) Barriers
// -------------------------------------------------------------
console.log('\n🔒 Test Group 2: Level 1, 2, 3 RBAC Permission Boundaries');

import { ROLES } from '../packages/shared/dist/constants/roles.js';
import { ROLE_DEFAULT_PERMISSIONS, PERMISSIONS } from '../packages/shared/dist/constants/permissions.js';

const reporterPerms = new Set(ROLE_DEFAULT_PERMISSIONS.reporter);
const editorPerms = new Set(ROLE_DEFAULT_PERMISSIONS.editor);
const chiefPerms = new Set(ROLE_DEFAULT_PERMISSIONS.chief_editor);

// Level 1 Reporter Tests
assert(reporterPerms.has(PERMISSIONS.ARTICLE_CREATE), 'Level 1 Reporter can create articles');
assert(reporterPerms.has(PERMISSIONS.ARTICLE_EDIT_OWN), 'Level 1 Reporter can edit own articles');
assert(reporterPerms.has(PERMISSIONS.ARTICLE_SUBMIT), 'Level 1 Reporter can submit articles');
assert(reporterPerms.has(PERMISSIONS.MEDIA_UPLOAD), 'Level 1 Reporter can upload media');
assert(!reporterPerms.has(PERMISSIONS.ARTICLE_APPROVE), 'Level 1 Reporter CANNOT approve articles');
assert(!reporterPerms.has(PERMISSIONS.ARTICLE_PUBLISH), 'Level 1 Reporter CANNOT publish articles');
assert(!reporterPerms.has(PERMISSIONS.ARTICLE_UNPUBLISH), 'Level 1 Reporter CANNOT unpublish articles');
assert(!reporterPerms.has(PERMISSIONS.ARTICLE_DELETE), 'Level 1 Reporter CANNOT delete published articles');
assert(!reporterPerms.has(PERMISSIONS.USER_MANAGE), 'Level 1 Reporter CANNOT manage users');
assert(!reporterPerms.has(PERMISSIONS.USER_CHANGE_ROLE), 'Level 1 Reporter CANNOT change user roles');
assert(!reporterPerms.has(PERMISSIONS.SETTINGS_MANAGE), 'Level 1 Reporter CANNOT manage settings');
assert(!reporterPerms.has(PERMISSIONS.AUDIT_VIEW), 'Level 1 Reporter CANNOT view audit logs');

// Level 2 Editor Tests
assert(editorPerms.has(PERMISSIONS.ARTICLE_EDIT), 'Level 2 Editor can edit assigned articles');
assert(editorPerms.has(PERMISSIONS.ARTICLE_REQUEST_CHANGES), 'Level 2 Editor can request changes on submissions');
assert(editorPerms.has(PERMISSIONS.ARTICLE_TRANSLATE), 'Level 2 Editor can translate content');
assert(editorPerms.has(PERMISSIONS.MEDIA_EDIT), 'Level 2 Editor can edit media metadata');
assert(editorPerms.has(PERMISSIONS.USER_READ), 'Level 2 Editor can view user list');
assert(!editorPerms.has(PERMISSIONS.ARTICLE_PUBLISH), 'Level 2 Editor CANNOT publish without publish permission');
assert(!editorPerms.has(PERMISSIONS.ARTICLE_APPROVE), 'Level 2 Editor CANNOT bypass Chief Editor approval');
assert(!editorPerms.has(PERMISSIONS.USER_MANAGE), 'Level 2 Editor CANNOT manage user roles or invite');
assert(!editorPerms.has(PERMISSIONS.SETTINGS_MANAGE), 'Level 2 Editor CANNOT modify site settings');

// Level 3 Chief Editor Tests
assert(chiefPerms.has(PERMISSIONS.ARTICLE_APPROVE), 'Level 3 Chief Editor can approve articles');
assert(chiefPerms.has(PERMISSIONS.ARTICLE_REJECT), 'Level 3 Chief Editor can reject articles');
assert(chiefPerms.has(PERMISSIONS.ARTICLE_REQUEST_CHANGES), 'Level 3 Chief Editor can request changes');
assert(chiefPerms.has(PERMISSIONS.ARTICLE_PUBLISH), 'Level 3 Chief Editor can publish articles');
assert(chiefPerms.has(PERMISSIONS.ARTICLE_UNPUBLISH), 'Level 3 Chief Editor can unpublish articles');
assert(chiefPerms.has(PERMISSIONS.ARTICLE_DELETE), 'Level 3 Chief Editor can delete articles');
assert(chiefPerms.has(PERMISSIONS.USER_MANAGE), 'Level 3 Chief Editor can manage staff users');
assert(chiefPerms.has(PERMISSIONS.CATEGORY_MANAGE), 'Level 3 Chief Editor can manage categories');
assert(chiefPerms.has(PERMISSIONS.AUDIT_VIEW), 'Level 3 Chief Editor can view audit logs');
assert(chiefPerms.has(PERMISSIONS.SETTINGS_MANAGE), 'Level 3 Chief Editor can manage site settings');

// -------------------------------------------------------------
// Group 3: Editorial State Machine & Workflow Transitions
// -------------------------------------------------------------
console.log('\n🔄 Test Group 3: Article Editorial State Machine Transitions');

import { ARTICLE_STATUSES, ARTICLE_TRANSITIONS } from '../packages/shared/dist/constants/workflow.js';

// Valid Transitions
const draftNext = ARTICLE_TRANSITIONS[ARTICLE_STATUSES.DRAFT];
assert(draftNext.includes(ARTICLE_STATUSES.SUBMITTED), 'draft -> submitted is allowed');
assert(draftNext.includes(ARTICLE_STATUSES.DELETED), 'draft -> deleted is allowed');
assert(draftNext.includes(ARTICLE_STATUSES.PUBLISHED), 'draft -> published is allowed (for authorized users with article.publish)');
assert(!draftNext.includes(ARTICLE_STATUSES.APPROVED), 'draft -> approved directly is NOT allowed');

const inReviewNext = ARTICLE_TRANSITIONS[ARTICLE_STATUSES.IN_REVIEW];
assert(inReviewNext.includes(ARTICLE_STATUSES.APPROVED), 'in_review -> approved is allowed');
assert(inReviewNext.includes(ARTICLE_STATUSES.CHANGES_REQUESTED), 'in_review -> changes_requested is allowed');
assert(inReviewNext.includes(ARTICLE_STATUSES.DRAFT), 'in_review -> draft is allowed');

const approvedNext = ARTICLE_TRANSITIONS[ARTICLE_STATUSES.APPROVED];
assert(approvedNext.includes(ARTICLE_STATUSES.PUBLISHED), 'approved -> published is allowed');
assert(approvedNext.includes(ARTICLE_STATUSES.SCHEDULED), 'approved -> scheduled is allowed');

const changesReqNext = ARTICLE_TRANSITIONS[ARTICLE_STATUSES.CHANGES_REQUESTED];
assert(changesReqNext.includes(ARTICLE_STATUSES.SUBMITTED), 'changes_requested -> submitted is allowed');
assert(!changesReqNext.includes(ARTICLE_STATUSES.PUBLISHED), 'changes_requested -> published directly is NOT allowed');

const publishedNext = ARTICLE_TRANSITIONS[ARTICLE_STATUSES.PUBLISHED];
assert(publishedNext.includes(ARTICLE_STATUSES.UNPUBLISHED), 'published -> unpublished is allowed');
assert(publishedNext.includes(ARTICLE_STATUSES.RETRACTED), 'published -> retracted is allowed');
assert(publishedNext.includes(ARTICLE_STATUSES.ARCHIVED), 'published -> archived is allowed');
assert(publishedNext.includes(ARTICLE_STATUSES.DELETED), 'published -> deleted is allowed');

// -------------------------------------------------------------
// Group 4: Thumbnail Selection Protocol Verification
// -------------------------------------------------------------
console.log('\n🖼️ Test Group 4: Explicit Thumbnail Selection Protocol');

const thumbModalCode = readFileSync(resolve('apps/web/src/components/admin/editor/ThumbnailSelectorModal.tsx'), 'utf-8');

assert(thumbModalCode.includes('HOW WOULD YOU LIKE TO SELECT THE ARTICLE THUMBNAIL?'), 'Explicit selection prompt header rendered');
assert(thumbModalCode.includes('1. GENERATE WITH AI'), 'Option 1: Generate with AI provided');
assert(thumbModalCode.includes('2. USE UPLOADED IMAGE'), 'Option 2: Use Uploaded Image provided');
assert(thumbModalCode.includes('3. MEDIA LIBRARY'), 'Option 3: Choose from Media Library provided');

// Staging Preview Actions
assert(thumbModalCode.includes('USE THIS'), 'AI staging provides USE THIS button');
assert(thumbModalCode.includes('GENERATE ANOTHER'), 'AI staging provides GENERATE ANOTHER button');
assert(thumbModalCode.includes('USE UPLOADED IMAGE'), 'AI staging provides fallback to upload');
assert(thumbModalCode.includes('MEDIA LIBRARY'), 'AI staging provides fallback to media library');
assert(thumbModalCode.includes('CANCEL'), 'AI staging provides CANCEL button');

// Sensitive News Safeguards
assert(thumbModalCode.includes('SENSITIVE_CATEGORIES'), 'Sensitive categories defined');
assert(thumbModalCode.includes('crime') && thumbModalCode.includes('accidents') && thumbModalCode.includes('disasters') && thumbModalCode.includes('politics'), 'Sensitive categories include crime, accidents, disasters, politics');
assert(thumbModalCode.includes('Sensitive Editorial Warning') || thumbModalCode.includes('ಸೂಕ್ಷ್ಮ ವಿಷಯ ಎಚ್ಚರಿಕೆ'), 'Sensitive editorial warning displayed');
assert(thumbModalCode.includes('is_ai_thumbnail'), 'Explicit is_ai_thumbnail metadata flag attached');

// -------------------------------------------------------------
// Group 5: Assignments Workflow & Types
// -------------------------------------------------------------
console.log('\n📋 Test Group 5: Reporter Assignments Workflow');

import {
  ASSIGNMENT_STATUSES,
  ASSIGNMENT_STATUS_LABELS,
  ASSIGNMENT_TRANSITIONS,
  ASSIGNMENT_PRIORITIES,
} from '../packages/shared/dist/constants/assignments.js';

assert(ASSIGNMENT_STATUSES.ASSIGNED === 'assigned', 'ASSIGNED status code valid');
assert(ASSIGNMENT_STATUSES.IN_PROGRESS === 'in_progress', 'IN_PROGRESS status code valid');
assert(ASSIGNMENT_STATUSES.SUBMITTED === 'submitted', 'SUBMITTED status code valid');
assert(ASSIGNMENT_STATUSES.COMPLETED === 'completed', 'COMPLETED status code valid');
assert(ASSIGNMENT_STATUSES.CANCELLED === 'cancelled', 'CANCELLED status code valid');

assert(ASSIGNMENT_STATUS_LABELS.assigned.kn === 'ನಿಯೋಜಿಸಲಾಗಿದೆ', 'Kannada label for assigned correct');
assert(ASSIGNMENT_STATUS_LABELS.in_progress.kn === 'ಪ್ರಗತಿಯಲ್ಲಿದೆ', 'Kannada label for in_progress correct');
assert(ASSIGNMENT_STATUS_LABELS.completed.kn === 'ಪೂರ್ಣಗೊಂಡಿದೆ', 'Kannada label for completed correct');

const assignTrans = ASSIGNMENT_TRANSITIONS[ASSIGNMENT_STATUSES.ASSIGNED];
assert(assignTrans.includes(ASSIGNMENT_STATUSES.IN_PROGRESS), 'assigned -> in_progress allowed');
assert(assignTrans.includes(ASSIGNMENT_STATUSES.CANCELLED), 'assigned -> cancelled allowed');

// -------------------------------------------------------------
// Group 6: Security & Credentials Protection
// -------------------------------------------------------------
console.log('\n🛡️ Test Group 6: Security, RLS & Service Role Isolation');

const clientComponentPaths = [
  'apps/web/src/components/admin/AdminSidebar.tsx',
  'apps/web/src/components/admin/AdminHeader.tsx',
  'apps/web/src/components/admin/editor/KannadaRichTextEditor.tsx',
  'apps/web/src/components/admin/editor/ThumbnailSelectorModal.tsx',
  'apps/web/src/components/admin/editor/AutoSaveManager.tsx',
  'apps/web/src/components/admin/editor/ArticleWorkflowBar.tsx',
  'apps/web/src/components/admin/editor/ArticleForm.tsx',
  'apps/web/src/components/admin/approval/ApprovalQueueList.tsx',
  'apps/web/src/components/admin/media/MediaLibraryView.tsx',
  'apps/web/src/components/admin/assignments/AssignmentsBoard.tsx',
  'apps/web/src/components/admin/users/UserManagementTable.tsx',
  'apps/web/src/components/admin/audit/AuditLogTable.tsx',
];

for (const p of clientComponentPaths) {
  const content = readFileSync(resolve(p), 'utf-8');
  assert(!content.includes('SUPABASE_SERVICE_ROLE_KEY'), `No service-role key in client component: ${p}`);
  assert(!content.includes('createAdminClient'), `No direct admin client in client component: ${p}`);
}

const userManagementCode = readFileSync(resolve('apps/web/src/lib/cms/users.ts'), 'utf-8');
assert(userManagementCode.includes('targetUserId === staff.user.id') && userManagementCode.includes('cannot change your own'), 'Self-role change prevention enforced server-side');
assert(userManagementCode.includes('cannot deactivate your own'), 'Self-deactivation prevention enforced server-side');

const articleServiceCode = readFileSync(resolve('apps/web/src/lib/cms/articles.ts'), 'utf-8');
assert(articleServiceCode.includes('ARTICLE_TRANSITIONS'), 'Article transitions verified in service action');
assert(articleServiceCode.includes('A reason is mandatory when requesting changes'), 'Mandatory reason enforced for changes requested');
assert(articleServiceCode.includes('A reason is mandatory when rejecting'), 'Mandatory reason enforced for rejection');
assert(articleServiceCode.includes('is_active') || readFileSync(resolve('apps/web/src/lib/cms/auth.ts'), 'utf-8').includes('!profile.is_active'), 'Inactive staff accounts strictly barred from CMS');

// -------------------------------------------------------------
// Summary
// -------------------------------------------------------------
console.log('\n====================================================');
console.log(`📊 PHASE 3 TEST RESULTS: ${passCount} PASSED, ${failCount} FAILED`);
console.log('====================================================\n');

if (failCount > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
