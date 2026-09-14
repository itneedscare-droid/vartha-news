'use client';

import React, { useState, useEffect, useRef } from 'react';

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
          contentNodes.push({
            type: 'image',
            attrs: {
              src: img.src,
              alt: img.alt || '',
              title: img.title || '',
            },
          });
        }
      } else {
        // Paragraph / div fallback
        const text = el.textContent || '';
        if (text.trim() || el.querySelector('img')) {
          const img = el.querySelector('img');
          if (img && img.src) {
            contentNodes.push({
              type: 'image',
              attrs: { src: img.src, alt: img.alt || '', title: img.title || '' },
            });
          }
          if (text.trim()) {
            contentNodes.push({
              type: 'paragraph',
              content: [{ type: 'text', text }],
            });
            plainTextAcc += text + '\n\n';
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
  const [wordCount, setWordCount] = useState(0);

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

  function executeCommand(command: string, value: string | undefined = undefined) {
    document.execCommand(command, false, value);
    handleInput();
  }

  function insertCustomBlock(tag: 'h2' | 'h3' | 'blockquote' | 'p') {
    document.execCommand('formatBlock', false, tag);
    handleInput();
  }

  function insertImageUrlPrompt() {
    const url = window.prompt(locale === 'kn' ? 'ಚಿತ್ರದ URL ನಮೂದಿಸಿ:' : 'Enter Image URL:');
    if (url && url.trim()) {
      document.execCommand('insertImage', false, url.trim());
      handleInput();
    }
  }

  return (
    <div className="border border-gray-300 rounded-xl overflow-hidden bg-white shadow-xs focus-within:ring-2 focus-within:ring-primary-500/20 focus:border-primary-500 transition-all">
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
          onClick={insertImageUrlPrompt}
          className="px-2.5 py-1 rounded-md hover:bg-gray-200 text-gray-700 transition-colors flex items-center gap-1"
          title="Insert Image"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          <span>ಚಿತ್ರ ಸೇರಿಸಿ</span>
        </button>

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
        data-placeholder={placeholder}
        className="min-h-[380px] p-6 text-gray-900 text-lg leading-relaxed focus:outline-hidden font-sans font-normal [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:my-4 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:my-3 [&_p]:mb-4 [&_blockquote]:border-l-4 [&_blockquote]:border-primary-500 [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:my-4 [&_blockquote]:bg-gray-50 [&_blockquote]:py-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-4 [&_img]:rounded-lg [&_img]:my-4 [&_img]:max-h-[400px]"
      />
    </div>
  );
}
