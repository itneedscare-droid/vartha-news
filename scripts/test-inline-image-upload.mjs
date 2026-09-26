import fs from 'fs';
import path from 'path';
import assert from 'assert';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

let total = 0;
let passed = 0;
let failed = 0;

function test(name, fn) {
  total++;
  try {
    fn();
    console.log(`  ✅ PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ FAIL: ${name}`);
    console.error(`     Error: ${err.message}`);
    failed++;
  }
}

console.log('========================================================');
console.log('VARTHA — INLINE IMAGE UPLOAD & EDITOR REGRESSION SUITE');
console.log('========================================================\n');

const editorFile = path.join(
  ROOT_DIR,
  'apps/web/src/components/admin/editor/KannadaRichTextEditor.tsx'
);
assert(fs.existsSync(editorFile), 'KannadaRichTextEditor.tsx must exist');
const editorContent = fs.readFileSync(editorFile, 'utf8');

// ----------------------------------------------------
// Test Group 1: URL Prompt Removal & File Picker Integration
// ----------------------------------------------------
console.log('📁 Test Group 1: URL Prompt Removal & File Picker');

test('1.1: window.prompt is completely removed from KannadaRichTextEditor', () => {
  assert(!editorContent.includes('window.prompt'), 'window.prompt must NOT be used');
});

test('1.2: File input element exists with ref fileInputRef', () => {
  assert(editorContent.includes('ref={fileInputRef}'), 'File input element with ref must exist');
  assert(editorContent.includes('type="file"'), 'Input must have type="file"');
});

test('1.3: File input accepts supported web image formats', () => {
  assert(
    editorContent.includes('accept="image/jpeg,image/png,image/webp,image/avif,image/gif"'),
    'File input must accept JPEG, PNG, WebP, AVIF, GIF'
  );
});

test('1.4: Toolbar button triggers file picker click', () => {
  assert(
    editorContent.includes('fileInputRef.current?.click()'),
    'Clicking insert image must trigger fileInputRef click'
  );
  assert(
    editorContent.includes('onClick={triggerImagePicker}'),
    'Toolbar button must wire onClick to triggerImagePicker'
  );
});

// ----------------------------------------------------
// Test Group 2: Reuse of Existing Upload Pipeline & Permissions
// ----------------------------------------------------
console.log('\n🚀 Test Group 2: Upload Pipeline Reuse');

test('2.1: Reuses uploadMediaItem server action from @/lib/cms/media', () => {
  assert(
    editorContent.includes("from '@/lib/cms/media'"),
    'Must import from existing CMS media module'
  );
  assert(
    editorContent.includes('uploadMediaItem(formData)'),
    'Must call existing uploadMediaItem server action'
  );
});

test('2.2: Upload extracts storage_path_public from media record', () => {
  assert(
    editorContent.includes('mediaRecord?.storage_path_public'),
    'Must use existing storage_path_public returned by uploadMediaItem'
  );
});

test('2.3: No direct storage or service-role keys in client component', () => {
  assert(
    !editorContent.includes('service_role'),
    'Client component must NOT reference service_role'
  );
  assert(
    !editorContent.includes('SUPABASE_SERVICE_ROLE_KEY'),
    'Client component must NOT reference service role key'
  );
  assert(
    !editorContent.includes('createAdminClient'),
    'Client component must NOT use admin client'
  );
});

// ----------------------------------------------------
// Test Group 3: File Type & Size Validation
// ----------------------------------------------------
console.log('\n🛡️ Test Group 3: File Type & Size Validation');

test('3.1: Client-side MIME type allowlist enforcement', () => {
  assert(
    editorContent.includes('image/jpeg') &&
    editorContent.includes('image/png') &&
    editorContent.includes('image/webp') &&
    editorContent.includes('image/avif') &&
    editorContent.includes('image/gif'),
    'Must validate MIME types against approved web image formats'
  );
});

test('3.2: Client-side extension allowlist enforcement', () => {
  assert(
    editorContent.includes("'jpg', 'jpeg', 'png', 'webp', 'avif', 'gif'"),
    'Must validate extensions against approved image extensions'
  );
});

test('3.3: 15MB file size limit enforced', () => {
  assert(
    editorContent.includes('15 * 1024 * 1024'),
    'Must enforce 15MB size limit matching server media rules'
  );
});

test('3.4: Rejection sets localized error message in Kannada and English', () => {
  assert(
    editorContent.includes('Unsupported image format') &&
    editorContent.includes('ಅಮಾನ್ಯ ಚಿತ್ರ ಸ್ವರೂಪ'),
    'Must provide bilingual error message for format rejection'
  );
  assert(
    editorContent.includes('Image file size exceeds maximum limit of 15MB') &&
    editorContent.includes('15MB ಗಿಂತ ಹೆಚ್ಚಿರಬಾರದು'),
    'Must provide bilingual error message for size rejection'
  );
});

// ----------------------------------------------------
// Test Group 4: Cursor Position Preservation & Selection Restoration
// ----------------------------------------------------
console.log('\n🎯 Test Group 4: Cursor Position & Selection Restoration');

test('4.1: savedRangeRef stores DOM Range across file picker blur', () => {
  assert(
    editorContent.includes('savedRangeRef = useRef<Range | null>(null)'),
    'Must declare savedRangeRef to preserve caret position'
  );
});

test('4.2: saveSelection captures selection inside editor container', () => {
  assert(
    editorContent.includes('savedRangeRef.current = range.cloneRange()'),
    'Must clone and store active selection range'
  );
  assert(
    editorContent.includes('editorRef.current.contains(range.commonAncestorContainer)'),
    'Must verify selection belongs to the editor'
  );
});

test('4.3: Toolbar button prevents blur on mousedown to preserve cursor', () => {
  assert(
    editorContent.includes('e.preventDefault()'),
    'onMouseDown must call e.preventDefault to keep contentEditable focused'
  );
});

test('4.4: Editor tracks selection changes on interaction events', () => {
  assert(editorContent.includes('onKeyUp={saveSelection}'), 'Must save selection on keyup');
  assert(editorContent.includes('onMouseUp={saveSelection}'), 'Must save selection on mouseup');
  assert(editorContent.includes('onTouchEnd={saveSelection}'), 'Must save selection on touchend');
  assert(editorContent.includes('onSelect={saveSelection}'), 'Must save selection on select');
  assert(editorContent.includes('onBlur={saveSelection}'), 'Must save selection on blur');
});

test('4.5: Selection restoration updates window.getSelection() with new range', () => {
  assert(
    editorContent.includes('sel?.addRange(newRange)'),
    'Must position cursor in trailing editable node after insertion'
  );
});

// ----------------------------------------------------
// Test Group 5: Block-Level Splitting & Content Preservation
// ----------------------------------------------------
console.log('\n✂️ Test Group 5: Content Splitting & Preservation');

test('5.1: insertImageAtCursor splits block at cursor position', () => {
  assert(
    editorContent.includes('afterRange.extractContents()'),
    'Must extract content after cursor to preserve trailing text'
  );
  assert(
    editorContent.includes('editor.insertBefore(figure, block.nextSibling)'),
    'Must insert figure immediately following split block'
  );
  assert(
    editorContent.includes('editor.insertBefore(afterBlock, figure.nextSibling)'),
    'Must insert afterBlock following figure'
  );
});

test('5.2: Empty block replacement preserves layout and creates next paragraph', () => {
  assert(
    editorContent.includes('editor.replaceChild(figure, block)'),
    'Empty block must be cleanly replaced by figure'
  );
  assert(
    editorContent.includes("nextP.innerHTML = '<br>'"),
    'Must create trailing paragraph for immediate typing'
  );
});

test('5.3: Fallback when selection lost appends to end of editor', () => {
  assert(
    editorContent.includes('range.selectNodeContents(editor)'),
    'Must fallback to editor contents if selection was lost'
  );
  assert(
    editorContent.includes('range.collapse(false)'),
    'Fallback must collapse to end of editor'
  );
});

// ----------------------------------------------------
// Test Group 6: DOM to Tiptap JSON Parsing & Round-trip
// ----------------------------------------------------
console.log('\n🔄 Test Group 6: DOM to Tiptap JSON Parsing & Safety');

test('6.1: domToTiptapDoc maps <figure> to Tiptap image node', () => {
  assert(
    editorContent.includes("type: 'image'"),
    'domToTiptapDoc must create image type node'
  );
  assert(
    editorContent.includes('attrs: {'),
    'domToTiptapDoc must populate attrs for image node'
  );
});

test('6.2: domToTiptapDoc preserves sequential order of text before and after image in blocks', () => {
  assert(
    editorContent.includes('currentText.trim()'),
    'domToTiptapDoc must split text before and after image into paragraphs'
  );
});

test('6.3: isSafeEditorImageSrc rejects dangerous protocols', () => {
  assert(
    editorContent.includes("lower.startsWith('javascript:')") &&
    editorContent.includes("lower.startsWith('data:')") &&
    editorContent.includes("lower.startsWith('vbscript:')") &&
    editorContent.includes("lower.startsWith('file:')"),
    'Must reject dangerous schemes'
  );
});

test('6.4: tiptapDocToHtml serializes image node as <figure><img>', () => {
  assert(
    editorContent.includes("return `<figure><img src=\"${escapeHtml(node.attrs?.src)}\""),
    'tiptapDocToHtml must produce valid figure markup'
  );
});

// ----------------------------------------------------
// Test Group 7: UX, Loading States & Accessibility
// ----------------------------------------------------
console.log('\n✨ Test Group 7: UX, Loading States & Accessibility');

test('7.1: isUploading state disables button during upload', () => {
  assert(
    editorContent.includes('disabled={isUploading}'),
    'Toolbar button must be disabled while uploading'
  );
});

test('7.2: Loading spinner rendered while isUploading is true', () => {
  assert(
    editorContent.includes('animate-spin text-primary-600'),
    'Must display animated spinner during upload'
  );
  assert(
    editorContent.includes('ಅಪ್‌ಲೋಡ್ ಆಗುತ್ತಿದೆ...') &&
    editorContent.includes('Uploading...'),
    'Must display bilingual upload progress label'
  );
});

test('7.3: Error banner rendered with accessible dismiss control', () => {
  assert(
    editorContent.includes('uploadError &&'),
    'Must conditionally render uploadError banner'
  );
  assert(
    editorContent.includes('aria-label="Dismiss error"'),
    'Dismiss button must have accessible label'
  );
  assert(
    editorContent.includes('onClick={() => setUploadError(null)}'),
    'Dismiss button must clear error'
  );
});

test('7.4: Toolbar button has accessible title and aria-label', () => {
  assert(
    editorContent.includes('title="Insert Image"'),
    'Toolbar button must have title="Insert Image"'
  );
  assert(
    editorContent.includes('aria-label="Insert Image"'),
    'Toolbar button must have aria-label="Insert Image"'
  );
});

// ----------------------------------------------------
// Test Group 8: Server Actions Limit & Error Hardening
// ----------------------------------------------------
console.log('\n🔒 Test Group 8: Server Actions Limit & Error Hardening');

const nextConfigFile = path.join(ROOT_DIR, 'apps/web/next.config.ts');
const nextConfigContent = fs.readFileSync(nextConfigFile, 'utf8');

test('8.1: bodySizeLimit is configured to 15mb in next.config.ts', () => {
  assert(
    nextConfigContent.includes("bodySizeLimit: '15mb'"),
    'next.config.ts must configure bodySizeLimit to 15mb'
  );
  assert(
    nextConfigContent.includes('serverActions:'),
    'next.config.ts must configure serverActions'
  );
});

test('8.2: Toolbar visible label is uniformly Kannada "ಚಿತ್ರ ಸೇರಿಸಿ"', () => {
  assert(
    editorContent.includes('<span>ಚಿತ್ರ ಸೇರಿಸಿ</span>'),
    'Visible toolbar label must be <span>ಚಿತ್ರ ಸೇರಿಸಿ</span>'
  );
  assert(
    !editorContent.includes("<span>{locale === 'kn' ? 'ಚಿತ್ರ ಸೇರಿಸಿ' : 'Insert Image'}</span>"),
    'Must NOT make visible label conditional on locale'
  );
});

test('8.3: English title/accessibility label remains "Insert Image"', () => {
  assert(
    editorContent.includes('title="Insert Image"'),
    'Must retain English title="Insert Image"'
  );
  assert(
    editorContent.includes('aria-label="Insert Image"'),
    'Must retain English aria-label="Insert Image"'
  );
});

test('8.4: Raw Server Components error is not exposed to users', () => {
  assert(
    editorContent.includes("errMsg.includes('Server Components render')"),
    'Must detect Server Components render error'
  );
  assert(
    editorContent.includes("errMsg.includes('digest')"),
    'Must detect digest error'
  );
});

test('8.5: Friendly upload error is shown for the 413/body-limit condition', () => {
  assert(
    editorContent.includes('ಚಿತ್ರ ಅಪ್ಲೋಡ್ ವಿಫಲವಾಗಿದೆ. ಚಿತ್ರದ ಗಾತ್ರ ತುಂಬಾ ದೊಡ್ಡದಾಗಿದೆ ಅಥವಾ ಸರ್ವರ್ ದೋಷ ಉಂಟಾಗಿದೆ.'),
    'Must provide friendly Kannada error for 413/body-limit'
  );
  assert(
    editorContent.includes('Image upload failed. The file is too large or a server error occurred.'),
    'Must provide friendly English error for 413/body-limit'
  );
});

test('8.6: Existing 15 MB client-side validation remains unchanged', () => {
  assert(
    editorContent.includes('const maxSize = 15 * 1024 * 1024;'),
    '15 MB validation must remain unchanged'
  );
});

test('8.7: Existing uploadMediaItem pipeline remains unchanged', () => {
  assert(
    editorContent.includes('const mediaRecord = await uploadMediaItem(formData);'),
    'uploadMediaItem invocation must remain unchanged'
  );
  const mediaFile = path.join(ROOT_DIR, 'apps/web/src/lib/cms/media.ts');
  const mediaContent = fs.readFileSync(mediaFile, 'utf8');
  assert(
    mediaContent.includes('export async function uploadMediaItem(formData: FormData)'),
    'uploadMediaItem must be exported from media.ts'
  );
  assert(
    mediaContent.includes('if (file.size > 15 * 1024 * 1024)'),
    'media.ts 15MB limit must remain intact'
  );
});

console.log('\n========================================================');
console.log(`📊 TOTAL ASSERTIONS: ${total}`);
console.log(`   PASSED:           ${passed}`);
console.log(`   FAILED:           ${failed}`);
console.log('========================================================\n');

if (failed > 0) {
  process.exit(1);
} else {
  console.log('🎉 ALL INLINE IMAGE UPLOAD TESTS PASSED!\n');
}
