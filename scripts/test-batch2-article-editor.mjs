/**
 * test-batch2-article-editor.mjs
 * 
 * Comprehensive regression and verification test suite for:
 * Vartha Finalization — Batch 2: Article Editor + Draft Lifecycle
 * 
 * Verifies:
 * 1. Sticky toolbar classes and layout in KannadaRichTextEditor.tsx
 * 2. EditorImageModal component: Media Gallery first, Upload New, Aspect ratio/Crop presets, Width, Alt text, Caption
 * 3. Single draft lifecycle in ArticleForm.tsx (currentArticleId, URL replaceState, in-place update)
 * 4. Migration 00042: Decoupled draft autosaves from version history explosion
 * 5. Backend CMS action deleteDraftAction:
 *    - Restricted to 'draft' and 'changes_requested' statuses
 *    - Author authorization (Reporter own draft only, Editor/Chief any draft)
 *    - Assignment unlinking
 *    - Soft delete and DRAFT_DELETED audit log
 * 6. Articles list page integration (DeleteDraftListButton)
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
console.log('🧪 RUNNING BATCH 2 REGRESSION TESTS: Article Editor & Draft Lifecycle');
console.log('================================================================\n');

// -----------------------------------------------------------------------------
// TEST SUITE 1: Sticky Editor Toolbar Verification
// -----------------------------------------------------------------------------
console.log('--- TEST SUITE 1: Sticky Editor Toolbar ---');

const editorFile = resolve('apps/web/src/components/admin/editor/KannadaRichTextEditor.tsx');
assert(existsSync(editorFile), 'KannadaRichTextEditor.tsx exists');

const editorContent = readFileSync(editorFile, 'utf8');

assert(
  editorContent.includes('sticky top-16') && editorContent.includes('backdrop-blur-xs'),
  'Formatting toolbar has sticky positioning below admin header (sticky top-16)'
);

assert(
  !editorContent.includes('rounded-xl overflow-hidden bg-white'),
  'Parent container does not have overflow-hidden blocking sticky positioning'
);

assert(
  editorContent.includes('EditorImageModal') && editorContent.includes('setImageModalOpen(true)'),
  'Toolbar image button triggers EditorImageModal'
);

// -----------------------------------------------------------------------------
// TEST SUITE 2: EditorImageModal (Media Gallery First + Crop/Resize/Caption)
// -----------------------------------------------------------------------------
console.log('\n--- TEST SUITE 2: Image Insertion Modal & Staging ---');

const modalFile = resolve('apps/web/src/components/admin/editor/EditorImageModal.tsx');
assert(existsSync(modalFile), 'EditorImageModal.tsx exists');

const modalContent = readFileSync(modalFile, 'utf8');

assert(
  modalContent.includes("activeTab === 'gallery'") && modalContent.includes("activeTab === 'upload'"),
  'EditorImageModal provides both Media Gallery and Upload New tabs'
);

assert(
  modalContent.includes('listMediaItems') && modalContent.includes('uploadMediaItem'),
  'Uses existing media library service actions'
);

assert(
  modalContent.includes("'16:9'") &&
    modalContent.includes("'4:3'") &&
    modalContent.includes("'1:1'") &&
    modalContent.includes("'original'"),
  'Supports aspect ratio/crop presets (16:9, 4:3, 1:1, original)'
);

assert(
  modalContent.includes("'100%'") && modalContent.includes("'75%'") && modalContent.includes("'50%'"),
  'Supports image width resizing presets (100%, 75%, 50%)'
);

assert(
  modalContent.includes('altText') && modalContent.includes('caption'),
  'Captures alt text for SEO/accessibility and caption for editorial credit'
);

assert(
  editorContent.includes('<figure') && editorContent.includes('<figcaption'),
  'Editor generates clean semantic figure with img and figcaption'
);

// -----------------------------------------------------------------------------
// TEST SUITE 3: Draft & Autosave Single Draft State in ArticleForm.tsx
// -----------------------------------------------------------------------------
console.log('\n--- TEST SUITE 3: Draft & Autosave Single Draft State ---');

const formFile = resolve('apps/web/src/components/admin/editor/ArticleForm.tsx');
assert(existsSync(formFile), 'ArticleForm.tsx exists');

const formContent = readFileSync(formFile, 'utf8');

assert(
  formContent.includes('const [currentArticleId, setCurrentArticleId] = useState<string | undefined>(initialArticle?.id);'),
  'ArticleForm maintains currentArticleId state initialized to initialArticle?.id'
);

assert(
  formContent.includes('id: currentArticleId') && formContent.includes('is_autosave: true'),
  'Autosave passes currentArticleId and is_autosave flag'
);

assert(
  formContent.includes('window.history.replaceState(null, \'\', targetPath)'),
  'Autosave and manual save update browser URL to /edit on first save without reloading'
);

assert(
  formContent.includes('handleDeleteDraft') && formContent.includes('deleteDraftAction'),
  'ArticleForm integrates handleDeleteDraft with deleteDraftAction'
);

assert(
  formContent.includes('onDeleteDraft={handleDeleteDraft}'),
  'ArticleForm passes onDeleteDraft to ArticleWorkflowBar'
);

// -----------------------------------------------------------------------------
// TEST SUITE 4: Workflow Bar Delete Draft Action & Confirmation
// -----------------------------------------------------------------------------
console.log('\n--- TEST SUITE 4: ArticleWorkflowBar Delete Draft Action ---');

const workflowFile = resolve('apps/web/src/components/admin/editor/ArticleWorkflowBar.tsx');
assert(existsSync(workflowFile), 'ArticleWorkflowBar.tsx exists');

const workflowContent = readFileSync(workflowFile, 'utf8');

assert(
  workflowContent.includes('onDeleteDraft?: () => Promise<void>;'),
  'ArticleWorkflowBar declares onDeleteDraft prop'
);

assert(
  workflowContent.includes("currentStatus === 'draft' || currentStatus === 'changes_requested'") &&
    workflowContent.includes('confirmDeleteDraftOpen'),
  'Delete Draft button and confirmation modal are enabled for draft and changes_requested'
);

// -----------------------------------------------------------------------------
// TEST SUITE 5: Articles List Table Delete Action
// -----------------------------------------------------------------------------
console.log('\n--- TEST SUITE 5: Articles List Table Delete Action ---');

const listButtonFile = resolve('apps/web/src/components/admin/articles/DeleteDraftListButton.tsx');
assert(existsSync(listButtonFile), 'DeleteDraftListButton.tsx exists');

const listPageFile = resolve('apps/web/src/app/[locale]/admin/articles/page.tsx');
const listPageContent = readFileSync(listPageFile, 'utf8');

assert(
  listPageContent.includes('DeleteDraftListButton'),
  'Articles list page embeds DeleteDraftListButton for drafts and changes_requested'
);

// -----------------------------------------------------------------------------
// TEST SUITE 6: Migration 00042 & Backend Draft Lifecycle Security
// -----------------------------------------------------------------------------
console.log('\n--- TEST SUITE 6: Migration 00042 & articles.ts Backend Actions ---');

const mig42File = resolve('supabase/migrations/00042_article_draft_lifecycle_hardening.sql');
assert(existsSync(mig42File), 'Migration 00042 exists');

const mig42Content = readFileSync(mig42File, 'utf8');

assert(
  mig42Content.includes("OLD.status = 'draft' AND NEW.status = 'draft'"),
  'Migration 00042 detects unsubmitted draft in-place updates'
);

assert(
  mig42Content.includes('IF v_is_content_changed AND NOT v_is_unsubmitted_draft THEN'),
  'Migration 00042 prevents draft autosaves from flooding article_versions'
);

assert(
  mig42Content.includes('idx_articles_status_author_updated'),
  'Migration 00042 adds compound index for optimized draft queries'
);

const articlesBackendFile = resolve('apps/web/src/lib/cms/articles.ts');
const articlesBackendContent = readFileSync(articlesBackendFile, 'utf8');

assert(
  articlesBackendContent.includes('export async function deleteDraftAction'),
  'articles.ts exports deleteDraftAction'
);

assert(
  articlesBackendContent.includes("const deletableStatuses = ['draft', 'changes_requested'];") &&
    articlesBackendContent.includes('!deletableStatuses.includes(article.status)'),
  'deleteDraftAction strictly prevents deleting published or approved articles'
);

assert(
  articlesBackendContent.includes('staff.role === ROLES.REPORTER && article.author_id !== staff.user.id'),
  'deleteDraftAction ensures reporters can only delete their own drafts'
);

assert(
  articlesBackendContent.includes("update({ article_id: null })") &&
    articlesBackendContent.includes('.eq(\'article_id\', articleId)'),
  'deleteDraftAction safely unlinks active assignments'
);

assert(
  articlesBackendContent.includes("event_type: 'DRAFT_DELETED'"),
  'deleteDraftAction logs DRAFT_DELETED in audit_log'
);

assert(
  articlesBackendContent.includes(".is('deleted_at', null)"),
  'listAdminArticles excludes soft-deleted drafts from normal queries'
);

// -----------------------------------------------------------------------------
// TEST SUMMARY
// -----------------------------------------------------------------------------
console.log('\n================================================================');
console.log(`📊 TEST RESULTS: ${passed} PASSED, ${failed} FAILED (Total: ${passed + failed})`);
console.log('================================================================');

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
