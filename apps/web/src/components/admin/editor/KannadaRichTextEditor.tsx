'use client';

import React, { useState, useEffect, useRef } from 'react';
import { uploadMediaItem } from '@/lib/cms/media';

interface TiptapNode {
  type: string;
  attrs?: Record<string, any>;
  content?: TiptapNode[];
  text?: string;
  marks?: Array<{ type: string; attrs?: Record<string, any> }>;
}

interface TiptapDoc {
  type: 'doc';
  content: TiptapNode[];
}

interface KannadaRichTextEditorProps {
  initialContent?: unknown;
  initialPlainText?: string;
  onChange: (doc: TiptapDoc, plainText: string) => void;
  placeholder?: string;
  locale?: string;
}

/**
 * Converts formatted HTML/DOM blocks from contentEditable into structured Tiptap JSON.
 */
function domToTiptapDoc(container: HTMLElement): { doc: TiptapDoc; plainText: string } {
  const contentNodes: TiptapNode[] = [];
  let plainTextAcc = '';

  for (let i = 0; i < container.childNodes.length; i++) {
    const node = container.childNodes[i];

    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent || '';
      if (text.trim()) {
        contentNodes.push({
          type: 'paragraph',
          content: [{ type: 'text', text }],
        });
        plainTextAcc += text + '\n\n';
      }
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      const tag = el.tagName.toLowerCase();

      if (tag === 'h2') {
        contentNodes.push({
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: el.textContent || '' }],
        });
        plainTextAcc += (el.textContent || '') + '\n\n';
      } else if (tag === 'h3') {
        contentNodes.push({
          type: 'heading',
          attrs: { level: 3 },
          content: [{ type: 'text', text: el.textContent || '' }],
        });
        plainTextAcc += (el.textContent || '') + '\n\n';
      } else if (tag === 'blockquote') {
        contentNodes.push({
          type: 'blockquote',
          content: [{
            type: 'paragraph',
            content: [{ type: 'text', text: el.textContent || '' }],
          }],
        });
        plainTextAcc += (el.textContent || '') + '\n\n';
      } else if (tag === 'ul') {
        const items: TiptapNode[] = [];
        el.querySelectorAll('li').forEach((li) => {
          items.push({
            type: 'listItem',
            content: [{
              type: 'paragraph',
              content: [{ type: 'text', text: li.textContent || '' }],
            }],
          });
          plainTextAcc += `• ${li.textContent}\n`;
        });
        contentNodes.push({ type: 'bulletList', content: items });
        plainTextAcc += '\n';
      } else if (tag === 'ol') {
        const items: TiptapNode[] = [];
        let idx = 1;
        el.querySelectorAll('li').forEach((li) => {
          items.push({
            type: 'listItem',
            content: [{
              type: 'paragraph',
              content: [{ type: 'text', text: li.textContent || '' }],
            }],
          });
          plainTextAcc += `${idx++}. ${li.textContent}\n`;
        });
        contentNodes.push({ type: 'orderedList', content: items });
        plainTextAcc += '\n';
      } else if (tag === 'hr') {
        contentNodes.push({ type: 'horizontalRule' });
      } else if (tag === 'figure' || tag === 'img') {
        const img = tag === 'img' ? (el as HTMLImageElement) : el.querySelector('img');
        if (img && img.src) {
          const caption = el.querySelector('figcaption')?.textContent || img.title || '';
          contentNodes.push({
            type: 'image',
            attrs: {
              src: img.src,
              alt: img.alt || '',
              title: caption,
            },
          });
        }
      } else {
        // Paragraph / div fallback
        const hasImg = el.querySelector('img');
        if (!hasImg) {
          const text = el.textContent || '';
          if (text.trim()) {
            contentNodes.push({
              type: 'paragraph',
              content: [{ type: 'text', text }],
            });
            plainTextAcc += text + '\n\n';
          }
        } else {
          // Element contains an image, possibly with text before and/or after
          const childList = Array.from(el.childNodes);
          let currentText = '';
          for (const c of childList) {
            if (c.nodeType === Node.TEXT_NODE) {
              currentText += c.textContent || '';
            } else if (c.nodeType === Node.ELEMENT_NODE) {
              const cel = c as HTMLElement;
              const ctag = cel.tagName.toLowerCase();
              if (ctag === 'img') {
                const img = cel as HTMLImageElement;
                if (currentText.trim()) {
                  contentNodes.push({
                    type: 'paragraph',
                    content: [{ type: 'text', text: currentText.trim() }],
                  });
                  plainTextAcc += currentText.trim() + '\n\n';
                  currentText = '';
                }
                if (img.src) {
                  contentNodes.push({
                    type: 'image',
                    attrs: { src: img.src, alt: img.alt || '', title: img.title || '' },
                  });
                }
              } else if (ctag === 'figure') {
                const img = cel.querySelector('img');
                if (currentText.trim()) {
                  contentNodes.push({
                    type: 'paragraph',
                    content: [{ type: 'text', text: currentText.trim() }],
                  });
                  plainTextAcc += currentText.trim() + '\n\n';
                  currentText = '';
                }
                if (img && img.src) {
                  contentNodes.push({
                    type: 'image',
                    attrs: {
                      src: img.src,
                      alt: img.alt || '',
                      title: cel.querySelector('figcaption')?.textContent || img.title || '',
                    },
                  });
                }
              } else {
                currentText += cel.textContent || '';
              }
            }
          }
          if (currentText.trim()) {
            contentNodes.push({
              type: 'paragraph',
              content: [{ type: 'text', text: currentText.trim() }],
            });
            plainTextAcc += currentText.trim() + '\n\n';
          }
        }
      }
    }
  }

  // Ensure at least one paragraph if empty
  if (contentNodes.length === 0) {
    contentNodes.push({
      type: 'paragraph',
      content: [{ type: 'text', text: '' }],
    });
  }

  return {
    doc: { type: 'doc', content: contentNodes },
    plainText: plainTextAcc.trim(),
  };
}

function escapeHtml(str: unknown): string {
  if (!str || typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafeEditorImageSrc(src: unknown): boolean {
  if (!src || typeof src !== 'string') return false;
  const lower = src.trim().toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:') ||
    lower.startsWith('about:')
  ) {
    return false;
  }
  return true;
}

/**
 * Converts existing TiptapDoc to initial HTML for contentEditable.
 */
function tiptapDocToHtml(content: unknown, fallbackText?: string): string {
  if (content && typeof content === 'object' && (content as any).type === 'doc') {
    const doc = content as TiptapDoc;
    if (doc.content && doc.content.length > 0) {
      return doc.content
        .map((node) => {
          if (node.type === 'heading') {
            const rawLevel = Number(node.attrs?.level) || 2;
            const level = Math.min(Math.max(rawLevel, 1), 6);
            const text = node.content?.map((c) => c.text).join('') || '';
            return `<h${level}>${escapeHtml(text)}</h${level}>`;
          }
          if (node.type === 'blockquote') {
            const text = node.content?.[0]?.content?.map((c) => c.text).join('') || '';
            return `<blockquote>${escapeHtml(text)}</blockquote>`;
          }
          if (node.type === 'bulletList') {
            const items = (node.content || [])
              .map((li) => `<li>${escapeHtml(li.content?.[0]?.content?.map((c) => c.text).join('') || '')}</li>`)
              .join('');
            return `<ul>${items}</ul>`;
          }
          if (node.type === 'orderedList') {
            const items = (node.content || [])
              .map((li) => `<li>${escapeHtml(li.content?.[0]?.content?.map((c) => c.text).join('') || '')}</li>`)
              .join('');
            return `<ol>${items}</ol>`;
          }
          if (node.type === 'image') {
            if (!isSafeEditorImageSrc(node.attrs?.src)) {
              return '';
            }
            return `<figure><img src="${escapeHtml(node.attrs?.src)}" alt="${escapeHtml(node.attrs?.alt || '')}" /><figcaption>${escapeHtml(node.attrs?.title || '')}</figcaption></figure>`;
          }
          const pText = node.content?.map((c) => c.text).join('') || '';
          return `<p>${escapeHtml(pText)}</p>`;
        })
        .join('');
    }
  }

  if (fallbackText) {
    return fallbackText
      .split(/\n\n+/)
      .filter(Boolean)
      .map((p) => `<p>${escapeHtml(p)}</p>`)
      .join('');
  }

  return '<p><br></p>';
}

export function KannadaRichTextEditor({
  initialContent,
  initialPlainText,
  onChange,
  placeholder = 'ಲೇಖನದ ವಿವರವಾದ ಸುದ್ದಿಯನ್ನು ಇಲ್ಲಿ ಬರೆಯಿರಿ...',
  locale = 'kn',
}: KannadaRichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const [wordCount, setWordCount] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.innerHTML = tiptapDocToHtml(initialContent, initialPlainText);
      const text = editorRef.current.textContent || '';
      const words = text.trim() ? text.trim().split(/\s+/).length : 0;
      setWordCount(words);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleInput() {
    if (!editorRef.current) return;
    const { doc, plainText } = domToTiptapDoc(editorRef.current);
    const words = plainText.trim() ? plainText.trim().split(/\s+/).length : 0;
    setWordCount(words);
    onChange(doc, plainText);
  }

  function saveSelection() {
    if (typeof window === 'undefined') return;
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      if (editorRef.current && editorRef.current.contains(range.commonAncestorContainer)) {
        savedRangeRef.current = range.cloneRange();
      }
    }
  }

  function executeCommand(command: string, value: string | undefined = undefined) {
    document.execCommand(command, false, value);
    handleInput();
  }

  function insertCustomBlock(tag: 'h2' | 'h3' | 'blockquote' | 'p') {
    document.execCommand('formatBlock', false, tag);
    handleInput();
  }

  function triggerImagePicker() {
    saveSelection();
    setUploadError(null);
    fileInputRef.current?.click();
  }

  function insertImageAtCursor(imageUrl: string, altText = '') {
    const editor = editorRef.current;
    if (!editor) return;

    editor.focus();

    let range = savedRangeRef.current;

    // If selection was lost or never inside editor, point to end of editor
    if (!range || !editor.contains(range.commonAncestorContainer)) {
      range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
    }

    const figure = document.createElement('figure');
    figure.className = 'my-4';
    const img = document.createElement('img');
    img.src = imageUrl;
    img.alt = altText || '';
    img.className = 'rounded-lg max-h-[400px] w-auto shadow-sm';
    figure.appendChild(img);

    const figcaption = document.createElement('figcaption');
    figcaption.className = 'text-xs text-gray-500 italic mt-1 text-center';
    figure.appendChild(figcaption);

    // Find the top-level block within editor containing the range
    let block: Node | null = range.startContainer;
    while (block && block.parentNode !== editor) {
      block = block.parentNode;
    }

    if (block && editor.contains(block)) {
      const isBlockEmpty =
        (!block.textContent || block.textContent.trim() === '') &&
        !(block as HTMLElement).querySelector?.('img');

      if (isBlockEmpty) {
        // Replace empty block with figure and a trailing editable paragraph
        editor.replaceChild(figure, block);
        const nextP = document.createElement('p');
        nextP.innerHTML = '<br>';
        editor.insertBefore(nextP, figure.nextSibling);

        const newRange = document.createRange();
        newRange.setStart(nextP, 0);
        newRange.collapse(true);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(newRange);
        savedRangeRef.current = newRange;
      } else {
        // Block has content: split at cursor position
        range.deleteContents();

        const afterRange = document.createRange();
        afterRange.setStart(range.endContainer, range.endOffset);
        afterRange.setEndAfter(block.lastChild || block);
        const afterContent = afterRange.extractContents();

        editor.insertBefore(figure, block.nextSibling);

        const tag = (block as HTMLElement).tagName?.toLowerCase() || 'p';
        const afterBlock = document.createElement(tag);
        afterBlock.appendChild(afterContent);
        if (!afterBlock.textContent?.trim() && !afterBlock.querySelector('img')) {
          afterBlock.innerHTML = '<br>';
        }
        editor.insertBefore(afterBlock, figure.nextSibling);

        const newRange = document.createRange();
        newRange.setStart(afterBlock, 0);
        newRange.collapse(true);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(newRange);
        savedRangeRef.current = newRange;
      }
    } else {
      // Range is directly on the editor container root
      range.deleteContents();
      range.insertNode(figure);

      const nextP = document.createElement('p');
      nextP.innerHTML = '<br>';
      editor.insertBefore(nextP, figure.nextSibling);

      const newRange = document.createRange();
      newRange.setStart(nextP, 0);
      newRange.collapse(true);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(newRange);
      savedRangeRef.current = newRange;
    }

    handleInput();
  }

  async function handleImageFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow selecting same file again if retrying
    if (!file) return;

    // 1. Validate file format
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'];
    const allowedExts = ['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif'];
    const fileExt = (file.name.split('.').pop() || '').toLowerCase();
    const fileMime = (file.type || '').toLowerCase();

    if (!allowedTypes.includes(fileMime) || !allowedExts.includes(fileExt)) {
      setUploadError(
        locale === 'kn'
          ? 'ಅಮಾನ್ಯ ಚಿತ್ರ ಸ್ವರೂಪ. ಕೇವಲ JPEG, PNG, WebP, AVIF, GIF ಬೆಂಬಲಿತವಾಗಿದೆ.'
          : 'Unsupported image format. Allowed: JPEG, PNG, WebP, AVIF, GIF.'
      );
      return;
    }

    // 2. Validate file size (15MB max)
    const maxSize = 15 * 1024 * 1024;
    if (file.size > maxSize) {
      setUploadError(
        locale === 'kn'
          ? 'ಚಿತ್ರದ ಗಾತ್ರ 15MB ಗಿಂತ ಹೆಚ್ಚಿರಬಾರದು.'
          : 'Image file size exceeds maximum limit of 15MB.'
      );
      return;
    }

    setIsUploading(true);
    setUploadError(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('alt_text_kn', file.name.replace(/\.[^/.]+$/, ''));
      formData.append('caption_kn', '');

      const mediaRecord = await uploadMediaItem(formData);
      const publicUrl = mediaRecord?.storage_path_public;

      if (!publicUrl) {
        throw new Error(
          locale === 'kn'
            ? 'ಚಿತ್ರದ URL ಪಡೆಯಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.'
            : 'Failed to retrieve uploaded image URL.'
        );
      }

      insertImageAtCursor(publicUrl, file.name.replace(/\.[^/.]+$/, ''));
    } catch (err: any) {
      const errMsg = String(err?.message || '');
      const isServerActionLimit =
        errMsg.includes('Server Components render') ||
        errMsg.includes('Body exceeded') ||
        errMsg.includes('digest') ||
        errMsg.includes('413') ||
        errMsg.includes('too large') ||
        err?.statusCode === 413;

      if (isServerActionLimit) {
        setUploadError(
          locale === 'kn'
            ? 'ಚಿತ್ರ ಅಪ್ಲೋಡ್ ವಿಫಲವಾಗಿದೆ. ಚಿತ್ರದ ಗಾತ್ರ ತುಂಬಾ ದೊಡ್ಡದಾಗಿದೆ ಅಥವಾ ಸರ್ವರ್ ದೋಷ ಉಂಟಾಗಿದೆ.'
            : 'Image upload failed. The file is too large or a server error occurred.'
        );
      } else {
        setUploadError(
          errMsg ||
            (locale === 'kn' ? 'ಚಿತ್ರ ಅಪ್‌ಲೋಡ್ ವಿಫಲವಾಗಿದೆ.' : 'Image upload failed.')
        );
      }
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <div className="border border-gray-300 rounded-xl overflow-hidden bg-white shadow-xs focus-within:ring-2 focus-within:ring-primary-500/20 focus:border-primary-500 transition-all">
      {/* Upload error banner */}
      {uploadError && (
        <div className="bg-red-50 border-b border-red-200 px-4 py-2 text-xs text-red-700 flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <span>⚠️</span>
            <span>{uploadError}</span>
          </span>
          <button
            type="button"
            onClick={() => setUploadError(null)}
            className="text-red-500 hover:text-red-700 font-bold ml-2 text-sm leading-none"
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}

      {/* Formatting Toolbar */}
      <div className="bg-gray-50 border-b border-gray-200 px-3 py-2 flex flex-wrap items-center gap-1.5 text-xs text-gray-700 select-none">
        {/* Headings */}
        <button
          type="button"
          onClick={() => insertCustomBlock('h2')}
          className="px-2.5 py-1 rounded-md hover:bg-gray-200 font-bold text-gray-800 transition-colors"
          title="Heading 2"
        >
          H2
        </button>
        <button
          type="button"
          onClick={() => insertCustomBlock('h3')}
          className="px-2.5 py-1 rounded-md hover:bg-gray-200 font-bold text-gray-800 transition-colors"
          title="Heading 3"
        >
          H3
        </button>
        <button
          type="button"
          onClick={() => insertCustomBlock('p')}
          className="px-2.5 py-1 rounded-md hover:bg-gray-200 font-medium text-gray-700 transition-colors"
          title="Paragraph"
        >
          P
        </button>

        <span className="w-px h-5 bg-gray-300 mx-1" />

        {/* Text styling */}
        <button
          type="button"
          onClick={() => executeCommand('bold')}
          className="px-2.5 py-1 rounded-md hover:bg-gray-200 font-black text-gray-900 transition-colors"
          title="Bold (Ctrl+B)"
        >
          B
        </button>
        <button
          type="button"
          onClick={() => executeCommand('italic')}
          className="px-2.5 py-1 rounded-md hover:bg-gray-200 italic font-serif text-gray-900 transition-colors"
          title="Italic (Ctrl+I)"
        >
          I
        </button>
        <button
          type="button"
          onClick={() => executeCommand('strikeThrough')}
          className="px-2.5 py-1 rounded-md hover:bg-gray-200 line-through text-gray-700 transition-colors"
          title="Strikethrough"
        >
          S
        </button>

        <span className="w-px h-5 bg-gray-300 mx-1" />

        {/* Lists & Quotes */}
        <button
          type="button"
          onClick={() => executeCommand('insertUnorderedList')}
          className="px-2.5 py-1 rounded-md hover:bg-gray-200 text-gray-700 transition-colors flex items-center gap-1"
          title="Bullet List"
        >
          <span>•</span>
          <span>ಪಟ್ಟಿ</span>
        </button>
        <button
          type="button"
          onClick={() => executeCommand('insertOrderedList')}
          className="px-2.5 py-1 rounded-md hover:bg-gray-200 text-gray-700 transition-colors flex items-center gap-1"
          title="Numbered List"
        >
          <span>1.</span>
          <span>ಸಂಖ್ಯೆ</span>
        </button>
        <button
          type="button"
          onClick={() => insertCustomBlock('blockquote')}
          className="px-2.5 py-1 rounded-md hover:bg-gray-200 italic text-gray-700 transition-colors"
          title="Quote"
        >
          &ldquo; ಉಲ್ಲೇಖ
        </button>

        <span className="w-px h-5 bg-gray-300 mx-1" />

        {/* Media Embed */}
        <button
          type="button"
          disabled={isUploading}
          onMouseDown={(e) => {
            e.preventDefault();
            saveSelection();
          }}
          onClick={triggerImagePicker}
          className={`px-2.5 py-1 rounded-md text-gray-700 transition-colors flex items-center gap-1 ${
            isUploading ? 'opacity-60 cursor-not-allowed bg-gray-100' : 'hover:bg-gray-200'
          }`}
          title="Insert Image"
          aria-label="Insert Image"
        >
          {isUploading ? (
            <>
              <svg className="w-3.5 h-3.5 animate-spin text-primary-600" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
              <span>{locale === 'kn' ? 'ಅಪ್‌ಲೋಡ್ ಆಗುತ್ತಿದೆ...' : 'Uploading...'}</span>
            </>
          ) : (
            <>
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              <span>ಚಿತ್ರ ಸೇರಿಸಿ</span>
            </>
          )}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
          onChange={handleImageFileSelect}
          className="hidden"
          aria-hidden="true"
        />

        {/* Word count display */}
        <div className="ml-auto text-xs text-gray-400 font-mono">
          {wordCount} {locale === 'kn' ? 'ಪದಗಳು' : 'words'}
        </div>
      </div>

      {/* Editor Content Area */}
      <div
        ref={editorRef}
        contentEditable
        onInput={handleInput}
        onKeyUp={saveSelection}
        onMouseUp={saveSelection}
        onTouchEnd={saveSelection}
        onSelect={saveSelection}
        onBlur={saveSelection}
        data-placeholder={placeholder}
        className="min-h-[380px] p-6 text-gray-900 text-lg leading-relaxed focus:outline-hidden font-sans font-normal [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:my-4 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:my-3 [&_p]:mb-4 [&_blockquote]:border-l-4 [&_blockquote]:border-primary-500 [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:my-4 [&_blockquote]:bg-gray-50 [&_blockquote]:py-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-4 [&_img]:rounded-lg [&_img]:my-4 [&_img]:max-h-[400px]"
      />
    </div>
  );
}
