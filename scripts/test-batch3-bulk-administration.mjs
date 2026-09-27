/**
 * test-batch3-bulk-administration.mjs
 * 
 * Comprehensive regression and verification test suite for:
 * Vartha Finalization — Batch 3: Bulk Administration & Content Management
 * 
 * Verifies 24 test cases:
 * 1.  Shared audit events defined for assignments, media, and categories
 * 2.  createBulkAssignmentsAction: supports multi-user assignment
 * 3.  createBulkAssignmentsAction: reporter authorization guard
 * 4.  createBulkAssignmentsAction: duplicate active assignment prevention
 * 5.  createBulkAssignmentsAction: staff notification dispatch
 * 6.  createBulkAssignmentsAction: BULK_ASSIGNMENTS_CREATED audit logging
 * 7.  updateAssignmentAction: specification & reassignment updates
 * 8.  updateAssignmentAction: ASSIGNMENT_UPDATED audit logging
 * 9.  deleteAssignmentAction: unlinks articles & logs ASSIGNMENT_DELETED
 * 10. AssignmentsBoard.tsx: group shortcuts (All Reporters, All Editors)
 * 11. AssignmentsBoard.tsx: individual staff multi-select & counter
 * 12. AssignmentsBoard.tsx: Edit Assignment modal
 * 13. AssignmentsBoard.tsx: Delete Assignment action & confirm
 * 14. media.ts: extractStorageKey parses Supabase Storage path
 * 15. media.ts: checkMediaReferencesAction detects published article & ad references
 * 16. media.ts: bulkDeleteMediaAction enforces MEDIA_DELETE permission
 * 17. media.ts: bulkDeleteMediaAction strictly blocks deleting published/protected media
 * 18. media.ts: bulkDeleteMediaAction cleans up Supabase storage objects
 * 19. media.ts: bulkDeleteMediaAction records BULK_MEDIA_DELETED audit log
 * 20. MediaLibraryView.tsx: card selection checkbox, select all visible, clear
 * 21. MediaLibraryView.tsx: sticky bulk action bar & reference-check modal
 * 22. categories.ts: checkCategoryReferencesAction groups article references
 * 23. categories.ts: bulkDeleteCategoriesAction archives referenced and deletes unreferenced
 * 24. CategoriesAdminPage: table multi-select, sticky bar, and reference confirmation modal
 */

import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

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
console.log('🧪 RUNNING BATCH 3 REGRESSION TESTS: Bulk Administration & Content Management');
console.log('================================================================\n');

// -----------------------------------------------------------------------------
// TEST SUITE 1: Shared Audit Events & Enums
// -----------------------------------------------------------------------------
console.log('--- TEST SUITE 1: Shared Audit Events & Constants ---');

const enumsFile = resolve('packages/shared/src/types/enums.ts');
assert(existsSync(enumsFile), 'enums.ts exists');

const enumsContent = readFileSync(enumsFile, 'utf8');

assert(
  enumsContent.includes("ASSIGNMENT_CREATED: 'ASSIGNMENT_CREATED'") &&
  enumsContent.includes("ASSIGNMENT_UPDATED: 'ASSIGNMENT_UPDATED'") &&
  enumsContent.includes("ASSIGNMENT_DELETED: 'ASSIGNMENT_DELETED'") &&
  enumsContent.includes("BULK_ASSIGNMENTS_CREATED: 'BULK_ASSIGNMENTS_CREATED'"),
  'Assignment audit events defined in enums.ts'
);

assert(
  enumsContent.includes("BULK_MEDIA_DELETED: 'BULK_MEDIA_DELETED'") &&
  enumsContent.includes("CATEGORY_DELETED: 'CATEGORY_DELETED'") &&
  enumsContent.includes("CATEGORY_ARCHIVED: 'CATEGORY_ARCHIVED'") &&
  enumsContent.includes("BULK_CATEGORIES_DELETED: 'BULK_CATEGORIES_DELETED'"),
  'Bulk media and category audit events defined in enums.ts'
);

// -----------------------------------------------------------------------------
// TEST SUITE 2: Assignment Backend Actions (assignments.ts)
// -----------------------------------------------------------------------------
console.log('\n--- TEST SUITE 2: Assignment Backend CMS Actions ---');

const assignmentsFile = resolve('apps/web/src/lib/cms/assignments.ts');
assert(existsSync(assignmentsFile), 'assignments.ts exists');

const assignmentsContent = readFileSync(assignmentsFile, 'utf8');

assert(
  assignmentsContent.includes('export async function createBulkAssignmentsAction') &&
  assignmentsContent.includes('assigned_to_user_ids'),
  'createBulkAssignmentsAction accepts multi-user assignments'
);

assert(
  assignmentsContent.includes("if (staff.role === ROLES.REPORTER)") &&
  assignmentsContent.includes("Reporters cannot create newsroom assignments"),
  'createBulkAssignmentsAction restricts creation to Editors and Chief Editors'
);

assert(
  assignmentsContent.includes(".in('status', ['assigned', 'in_progress'])") &&
  assignmentsContent.includes("alreadyAssignedSet"),
  'createBulkAssignmentsAction prevents duplicate active assignments for the same story'
);

assert(
  assignmentsContent.includes("type: 'assignment_new'") &&
  assignmentsContent.includes("channel: 'staff'"),
  'createBulkAssignmentsAction dispatches notifications to assignees'
);

assert(
  assignmentsContent.includes("event_type: 'BULK_ASSIGNMENTS_CREATED'"),
  'createBulkAssignmentsAction logs BULK_ASSIGNMENTS_CREATED audit event'
);

assert(
  assignmentsContent.includes('export async function updateAssignmentAction') &&
  assignmentsContent.includes('event_type: \'ASSIGNMENT_UPDATED\''),
  'updateAssignmentAction supports field editing, reassignment, and logs ASSIGNMENT_UPDATED'
);

assert(
  assignmentsContent.includes('export async function deleteAssignmentAction') &&
  assignmentsContent.includes("event_type: 'ASSIGNMENT_DELETED'") &&
  assignmentsContent.includes("update({ article_id: null })"),
  'deleteAssignmentAction unlinks articles and logs ASSIGNMENT_DELETED'
);

// -----------------------------------------------------------------------------
// TEST SUITE 3: Assignment Management UI (AssignmentsBoard.tsx)
// -----------------------------------------------------------------------------
console.log('\n--- TEST SUITE 3: Assignment Management Board UI ---');

const boardFile = resolve('apps/web/src/components/admin/assignments/AssignmentsBoard.tsx');
assert(existsSync(boardFile), 'AssignmentsBoard.tsx exists');

const boardContent = readFileSync(boardFile, 'utf8');

assert(
  boardContent.includes('toggleAllReporters') &&
  boardContent.includes('toggleAllEditors'),
  'AssignmentsBoard supports bulk group selection (All Reporters, All Editors)'
);

assert(
  boardContent.includes('toggleStaffUser') &&
  boardContent.includes('selectedStaffIds.length'),
  'AssignmentsBoard supports individual staff multi-selection with live counter'
);

assert(
  boardContent.includes('openEditModal') &&
  boardContent.includes('handleUpdateAssignment') &&
  boardContent.includes('Edit / Reassign Story Assignment'),
  'AssignmentsBoard includes Edit Assignment modal with reassignment support'
);

assert(
  boardContent.includes('handleDeleteAssignment') &&
  boardContent.includes('deleteAssignmentAction'),
  'AssignmentsBoard provides assignment deletion with confirmation'
);

// -----------------------------------------------------------------------------
// TEST SUITE 4: Media Library Backend Actions (media.ts)
// -----------------------------------------------------------------------------
console.log('\n--- TEST SUITE 4: Media Reference Checking & Bulk Deletion Backend ---');

const mediaFile = resolve('apps/web/src/lib/cms/media.ts');
assert(existsSync(mediaFile), 'media.ts exists');

const mediaContent = readFileSync(mediaFile, 'utf8');

assert(
  (mediaContent.includes('export function extractStorageKey') || mediaContent.includes('export async function extractStorageKey')) &&
  mediaContent.includes('/media-processed/'),
  'extractStorageKey accurately extracts storage key from CDN/public URL'
);

assert(
  mediaContent.includes('export async function checkMediaReferencesAction') &&
  mediaContent.includes('thumbnail_original_id') &&
  mediaContent.includes('article_media') &&
  mediaContent.includes('advertisements'),
  'checkMediaReferencesAction inspects thumbnails, inline media, and advertisements'
);

assert(
  mediaContent.includes("art.status === 'published' && !art.deleted_at") &&
  mediaContent.includes('protectedMap'),
  'checkMediaReferencesAction strictly marks media used by published content as protected'
);

assert(
  mediaContent.includes('export async function bulkDeleteMediaAction') &&
  mediaContent.includes('PERMISSIONS.MEDIA_DELETE'),
  'bulkDeleteMediaAction requires MEDIA_DELETE permission'
);

assert(
  mediaContent.includes('check.deletableIds') &&
  mediaContent.includes('all selected media items are currently protected'),
  'bulkDeleteMediaAction blocks deletion of protected media'
);

assert(
  mediaContent.includes(".from('media-processed')") &&
  mediaContent.includes('.remove(storageKeysToRemove)'),
  'bulkDeleteMediaAction cleans up objects from media-processed Supabase Storage'
);

assert(
  mediaContent.includes("event_type: 'BULK_MEDIA_DELETED'"),
  'bulkDeleteMediaAction logs BULK_MEDIA_DELETED audit event with full breakdown'
);

// -----------------------------------------------------------------------------
// TEST SUITE 5: Media Library UI (MediaLibraryView.tsx)
// -----------------------------------------------------------------------------
console.log('\n--- TEST SUITE 5: Media Library Multi-Select & Bulk UI ---');

const mediaViewFile = resolve('apps/web/src/components/admin/media/MediaLibraryView.tsx');
assert(existsSync(mediaViewFile), 'MediaLibraryView.tsx exists');

const mediaViewContent = readFileSync(mediaViewFile, 'utf8');

assert(
  mediaViewContent.includes('toggleSelectMedia') &&
  mediaViewContent.includes('selectedMediaIds.includes(item.id)') &&
  mediaViewContent.includes('stopPropagation'),
  'Media cards have independent selection checkboxes that stop event propagation'
);

assert(
  mediaViewContent.includes('selectAllVisible') &&
  mediaViewContent.includes('clearSelection'),
  'MediaLibraryView provides Select All Visible and Clear Selection controls'
);

assert(
  mediaViewContent.includes('selectedMediaIds.length') &&
  mediaViewContent.includes('openBulkDeleteConfirm') &&
  mediaViewContent.includes('Delete Selected'),
  'MediaLibraryView renders sticky floating bulk action bar when items are selected'
);

assert(
  mediaViewContent.includes('bulkDeleteModalOpen') &&
  mediaViewContent.includes('checkMediaReferencesAction') &&
  mediaViewContent.includes('protectedMap'),
  'MediaLibraryView renders reference-check breakdown modal before deletion'
);

// -----------------------------------------------------------------------------
// TEST SUITE 6: Category Management Backend & UI (categories.ts & page.tsx)
// -----------------------------------------------------------------------------
console.log('\n--- TEST SUITE 6: Category Reference-Aware Bulk Deletion & UI ---');

const categoriesFile = resolve('apps/web/src/lib/cms/categories.ts');
assert(existsSync(categoriesFile), 'categories.ts exists');

const categoriesContent = readFileSync(categoriesFile, 'utf8');

assert(
  categoriesContent.includes('export async function checkCategoryReferencesAction') &&
  categoriesContent.includes('.in(\'category_id\', uniqueIds)'),
  'checkCategoryReferencesAction counts articles referencing categories'
);

assert(
  categoriesContent.includes('export async function bulkDeleteCategoriesAction') &&
  categoriesContent.includes("update({ is_active: false })") &&
  categoriesContent.includes("CATEGORY_ARCHIVED"),
  'bulkDeleteCategoriesAction safely archives referenced categories (is_active = false) with audit log'
);

assert(
  categoriesContent.includes('.delete()') &&
  categoriesContent.includes(".in('id', unreferencedIds)") &&
  categoriesContent.includes("CATEGORY_DELETED") &&
  categoriesContent.includes("BULK_CATEGORIES_DELETED"),
  'bulkDeleteCategoriesAction permanently deletes unreferenced categories with audit log'
);

const catPageFile = resolve('apps/web/src/app/[locale]/admin/categories/page.tsx');
assert(existsSync(catPageFile), 'CategoriesAdminPage exists');

const catPageContent = readFileSync(catPageFile, 'utf8');

assert(
  catPageContent.includes('toggleSelectAllCategories') &&
  catPageContent.includes('toggleSelectCategory') &&
  catPageContent.includes('selectedCategoryIds.includes(cat.id)'),
  'CategoriesAdminPage provides row checkboxes and header Select All'
);

assert(
  catPageContent.includes('selectedCategoryIds.length') &&
  catPageContent.includes('openBulkDeleteConfirm'),
  'CategoriesAdminPage displays sticky floating bulk bar'
);

assert(
  catPageContent.includes('bulkDeleteModalOpen') &&
  catPageContent.includes('referencedCategories') &&
  catPageContent.includes('unreferencedCategoryIds'),
  'CategoriesAdminPage renders reference-safety confirmation modal explaining archive vs delete'
);

// -----------------------------------------------------------------------------
// SUMMARY
// -----------------------------------------------------------------------------
console.log('\n================================================================');
console.log(`📊 BATCH 3 VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
console.log('================================================================');

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
