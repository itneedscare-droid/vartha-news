'use client';

import React, { useState, useEffect, useRef } from 'react';
import { EditorImageModal, type InsertImageData } from './EditorImageModal';
import { EditorQuoteModal, type InsertQuoteData } from './EditorQuoteModal';
import { EditorVideoModal, type InsertVideoData } from './EditorVideoModal';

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
      } else if (tag === 'figure' && el.getAttribute('data-type') === 'quote') {
        const author = el.getAttribute('data-author') || '';
        const title = el.getAttribute('data-title') || '';
        const portraitUrl = el.getAttribute('data-portrait') || '';
        const quoteText = el.querySelector('blockquote')?.textContent || el.getAttribute('data-quote') || '';
        contentNodes.push({
          type: 'quote',
          attrs: { author, title, portraitUrl, quote: quoteText },
          content: [{
            type: 'paragraph',
            content: [{ type: 'text', text: quoteText }],
          }],
        });
        plainTextAcc += `"${quoteText}" — ${author} (${title})\n\n`;
      } else if (el.getAttribute('data-type') === 'video' || el.querySelector('iframe') || el.querySelector('video')) {
        const iframe = el.querySelector('iframe');
        const videoEl = el.querySelector('video');
        const src = el.getAttribute('data-src') || iframe?.getAttribute('src') || videoEl?.getAttribute('src') || '';
        const videoId = el.getAttribute('data-video-id') || (function() {
          if (!src) return '';
          const m = src.match(/(?:embed\/|watch\?v=|youtu\.be\/|v\/|live\/)([a-zA-Z0-9_-]{11})/);
          return m ? m[1] : '';
        })();
        const title = el.getAttribute('data-title') || iframe?.getAttribute('title') || '';
        const mediaId = el.getAttribute('data-media-id') || undefined;
        const articleId = el.getAttribute('data-article-id') || undefined;
        const mimeType = el.getAttribute('data-mime-type') || undefined;
        if (videoId || src) {
          contentNodes.push({
            type: 'video',
            attrs: { src, videoId, title, mediaId, articleId, mimeType },
          });
          plainTextAcc += `[Video: ${title || videoId || src}]\n\n`;
        }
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
          const width = el.getAttribute('data-width') || (el.className.includes('w-1/2') ? '50%' : el.className.includes('w-3/4') ? '75%' : '100%');
          const aspectRatio = el.getAttribute('data-aspect-ratio') || (img.className.includes('aspect-video') ? '16:9' : img.className.includes('aspect-[4/3]') ? '4:3' : img.className.includes('aspect-square') ? '1:1' : 'original');
          const mediaId = el.getAttribute('data-media-id') || img.getAttribute('data-media-id') || undefined;
          const articleId = el.getAttribute('data-article-id') || img.getAttribute('data-article-id') || undefined;
          const mimeType = el.getAttribute('data-mime-type') || img.getAttribute('data-mime-type') || undefined;
          contentNodes.push({
            type: 'image',
            attrs: {
              src: img.src,
              alt: img.alt || '',
              title: caption,
              width,
              aspectRatio,
              mediaId,
              articleId,
              mimeType,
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
          if (node.type === 'quote') {
            const author = escapeHtml(node.attrs?.author || '');
            const designation = escapeHtml(node.attrs?.title || '');
            const portraitUrl = escapeHtml(node.attrs?.portraitUrl || '');
            const quoteText = escapeHtml(node.attrs?.quote || node.content?.[0]?.content?.map((c) => c.text).join('') || '');
            return `<figure data-type="quote" data-author="${author}" data-title="${designation}" data-portrait="${portraitUrl}" data-quote="${quoteText}" class="my-4 p-4 bg-gray-50 border-l-4 border-primary-500 rounded-r-xl select-none" contenteditable="false"><div class="flex items-start gap-3"><div class="shrink-0">${portraitUrl ? `<img src="${portraitUrl}" alt="${author}" class="w-12 h-12 rounded-full object-cover border border-primary-500/20" />` : `<div class="w-12 h-12 rounded-full bg-gray-200 border flex items-center justify-center text-gray-500"><svg class="w-6 h-6 fill-current" viewBox="0 0 24 24"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg></div>`}</div><div class="flex-1 min-w-0"><blockquote class="text-gray-800 text-base italic leading-relaxed">&ldquo;${quoteText}&rdquo;</blockquote><figcaption class="mt-2 text-xs"><strong class="font-bold text-gray-900 block">${author}</strong><span class="text-gray-500 block">${designation}</span></figcaption></div></div></figure>`;
          }
          if (node.type === 'video') {
            const src = escapeHtml(node.attrs?.src || '');
            const videoId = escapeHtml(node.attrs?.videoId || '');
            const title = escapeHtml(node.attrs?.title || '');
            const mediaId = escapeHtml(node.attrs?.mediaId || '');
            const articleId = escapeHtml(node.attrs?.articleId || '');
            const mimeType = escapeHtml(node.attrs?.mimeType || '');
            if (videoId) {
              return `<div data-type="video" data-src="${src}" data-video-id="${videoId}" data-title="${title}" data-media-id="${mediaId}" data-article-id="${articleId}" data-mime-type="${mimeType}" class="my-4 relative w-full aspect-video rounded-xl overflow-hidden bg-black shadow-sm" contenteditable="false"><iframe src="https://www.youtube-nocookie.com/embed/${videoId}?rel=0" title="${title}" class="w-full h-full border-0 pointer-events-none" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"></iframe></div>`;
            } else if (src) {
              return `<div data-type="video" data-src="${src}" data-video-id="" data-title="${title}" data-media-id="${mediaId}" data-article-id="${articleId}" data-mime-type="${mimeType}" class="my-4 relative w-full aspect-video rounded-xl overflow-hidden bg-black shadow-sm" contenteditable="false"><video src="${src}" controls class="w-full h-full" preload="metadata"></video></div>`;
            }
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
            const width = node.attrs?.width;
            const widthClass = width === '50%' ? 'w-1/2 mx-auto' : width === '75%' ? 'w-3/4 mx-auto' : 'w-full';
            const aspect = node.attrs?.aspectRatio;
            const aspectClass = aspect === '16:9' ? 'aspect-video' : aspect === '4:3' ? 'aspect-[4/3]' : aspect === '1:1' ? 'aspect-square' : '';
            const mediaId = escapeHtml(node.attrs?.mediaId || '');
            const articleId = escapeHtml(node.attrs?.articleId || '');
            const mimeType = escapeHtml(node.attrs?.mimeType || '');
            return `<figure data-width="${escapeHtml(width || '100%')}" data-aspect-ratio="${escapeHtml(aspect || 'original')}" data-media-id="${mediaId}" data-article-id="${articleId}" data-mime-type="${mimeType}" class="my-4 text-center ${widthClass}"><img src="${escapeHtml(node.attrs?.src)}" alt="${escapeHtml(node.attrs?.alt || '')}" title="${escapeHtml(node.attrs?.title || '')}" data-media-id="${mediaId}" data-article-id="${articleId}" data-mime-type="${mimeType}" class="rounded-lg shadow-sm mx-auto ${aspectClass}" /><figcaption class="text-xs text-gray-500 italic mt-1.5 text-center">${escapeHtml(node.attrs?.title || '')}</figcaption></figure>`;
          }
          const pText = node.content?.map((c) => c.text).join('') || (node as any).text || '';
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

export interface KannadaRichTextEditorHandle {
  insertImage: (opts: InsertImageData | string, legacyAlt?: string) => void;
  insertVideo: (data: InsertVideoData) => void;
}

export const KannadaRichTextEditor = React.forwardRef<
  KannadaRichTextEditorHandle,
  KannadaRichTextEditorProps
>(function KannadaRichTextEditor(
  {
    initialContent,
    initialPlainText,
    onChange,
    placeholder = 'ಲೇಖನದ ವಿವರವಾದ ಸುದ್ದಿಯನ್ನು ಇಲ್ಲಿ ಬರೆಯಿರಿ...',
    locale = 'kn',
  },
  ref
) {
  const editorRef = useRef<HTMLDivElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const [wordCount, setWordCount] = useState(0);
  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [imageModalData, setImageModalData] = useState<InsertImageData | null>(null);
  const [editingImage, setEditingImage] = useState<HTMLElement | null>(null);
  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [videoModalOpen, setVideoModalOpen] = useState(false);

  React.useImperativeHandle(ref, () => ({
    insertImage: (opts, legacyAlt) => insertImageAtCursor(opts, legacyAlt),
    insertVideo: (data) => insertVideoAtCursor(data),
  }));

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
    setEditingImage(null);
    setImageModalData(null);
    setImageModalOpen(true);
  }

  function handleEditorClick(e: React.MouseEvent) {
    saveSelection();
    const target = e.target as HTMLElement;
    if (target.tagName.toLowerCase() === 'img') {
      const img = target as HTMLImageElement;
      const figure = img.closest('figure') || img.parentElement;
      if (figure && figure.getAttribute('data-type') === 'quote') {
        return; // Part of quote block
      }
      const figEl = (figure?.tagName.toLowerCase() === 'figure' ? figure : img) as HTMLElement;
      const caption = figEl.querySelector('figcaption')?.textContent || img.title || '';
      const width = (figEl.getAttribute('data-width') as any) || (figEl.className.includes('w-1/2') ? '50%' : figEl.className.includes('w-3/4') ? '75%' : '100%');
      const aspectRatio = (figEl.getAttribute('data-aspect-ratio') as any) || (img.className.includes('aspect-video') ? '16:9' : img.className.includes('aspect-[4/3]') ? '4:3' : img.className.includes('aspect-square') ? '1:1' : 'original');

      setEditingImage(figEl);
      setImageModalData({
        url: img.src,
        altText: img.alt || '',
        caption,
        width,
        aspectRatio,
      });
      setImageModalOpen(true);
    }
  }

  function insertQuoteAtCursor(data: InsertQuoteData) {
    const editor = editorRef.current;
    if (!editor) return;

    editor.focus();
    let range = savedRangeRef.current;
    if (!range || !editor.contains(range.commonAncestorContainer)) {
      range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
    }

    const figure = document.createElement('figure');
    figure.setAttribute('data-type', 'quote');
    figure.setAttribute('data-author', data.author);
    figure.setAttribute('data-title', data.designation);
    figure.setAttribute('data-portrait', data.portraitUrl || '');
    figure.setAttribute('data-quote', data.quote);
    figure.contentEditable = 'false';
    figure.className = 'my-4 p-4 bg-gray-50 border-l-4 border-primary-500 rounded-r-xl select-none';

    figure.innerHTML = `
      <div class="flex items-start gap-3">
        <div class="shrink-0">
          ${data.portraitUrl ? `<img src="${escapeHtml(data.portraitUrl)}" alt="${escapeHtml(data.author)}" class="w-12 h-12 rounded-full object-cover border border-primary-500/20" />` : `<div class="w-12 h-12 rounded-full bg-gray-200 border flex items-center justify-center text-gray-500"><svg class="w-6 h-6 fill-current" viewBox="0 0 24 24"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg></div>`}
        </div>
        <div class="flex-1 min-w-0">
          <blockquote class="text-gray-800 text-base italic leading-relaxed">&ldquo;${escapeHtml(data.quote)}&rdquo;</blockquote>
          ${(data.author || data.designation) ? `<figcaption class="mt-2 text-xs"><strong class="font-bold text-gray-900 block">${escapeHtml(data.author)}</strong><span class="text-gray-500 block">${escapeHtml(data.designation)}</span></figcaption>` : ''}
        </div>
      </div>
    `;

    insertNodeAtCursor(figure);
    handleInput();
  }

  function insertVideoAtCursor(data: InsertVideoData) {
    const editor = editorRef.current;
    if (!editor) return;

    editor.focus();
    let range = savedRangeRef.current;
    if (!range || !editor.contains(range.commonAncestorContainer)) {
      range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
    }

    const container = document.createElement('div');
    container.setAttribute('data-type', 'video');
    container.setAttribute('data-src', data.src);
    container.setAttribute('data-video-id', data.videoId);
    container.setAttribute('data-title', data.title || '');
    if (data.mediaId) container.setAttribute('data-media-id', data.mediaId);
    if (data.articleId) container.setAttribute('data-article-id', data.articleId);
    if (data.mimeType) container.setAttribute('data-mime-type', data.mimeType);
    container.contentEditable = 'false';
    container.className = 'my-4 relative w-full aspect-video rounded-xl overflow-hidden bg-black shadow-sm select-none';

    if (data.videoId) {
      container.innerHTML = `
        <iframe
          src="https://www.youtube-nocookie.com/embed/${escapeHtml(data.videoId)}?rel=0"
          title="${escapeHtml(data.title || 'YouTube Video')}"
          class="w-full h-full border-0 pointer-events-none"
          allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
        ></iframe>
      `;
    } else if (data.src) {
      container.innerHTML = `
        <video
          src="${escapeHtml(data.src)}"
          controls
          class="w-full h-full border-0"
          preload="metadata"
        ></video>
      `;
    }

    insertNodeAtCursor(container);
    handleInput();
  }

  function insertNodeAtCursor(element: HTMLElement) {
    const editor = editorRef.current;
    if (!editor) return;

    let range = savedRangeRef.current;
    if (!range || !editor.contains(range.commonAncestorContainer)) {
      range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
    }

    let block: Node | null = range.startContainer;
    while (block && block.parentNode !== editor) {
      block = block.parentNode;
    }

    if (block && editor.contains(block)) {
      const isBlockEmpty =
        (!block.textContent || block.textContent.trim() === '') &&
        !(block as HTMLElement).querySelector?.('img, iframe, figure');

      if (isBlockEmpty) {
        editor.replaceChild(element, block);
      } else {
        editor.insertBefore(element, block.nextSibling);
      }
    } else {
      editor.appendChild(element);
    }

    const nextP = document.createElement('p');
    nextP.innerHTML = '<br>';
    editor.insertBefore(nextP, element.nextSibling);

    const newRange = document.createRange();
    newRange.setStart(nextP, 0);
    newRange.collapse(true);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(newRange);
    savedRangeRef.current = newRange;
  }

  function insertImageAtCursor(opts: InsertImageData | string, legacyAlt = '') {
    const editor = editorRef.current;
    if (!editor) return;

    const data: InsertImageData =
      typeof opts === 'string'
        ? { url: opts, altText: legacyAlt, caption: '', aspectRatio: 'original', width: '100%' }
        : opts;

    editor.focus();

    const widthClass =
      data.width === '50%'
        ? 'w-1/2 mx-auto'
        : data.width === '75%'
        ? 'w-3/4 mx-auto'
        : 'w-full';

    const aspectClass =
      data.aspectRatio === '16:9'
        ? 'aspect-video w-full object-cover'
        : data.aspectRatio === '4:3'
        ? 'aspect-[4/3] w-full object-cover'
        : data.aspectRatio === '1:1'
        ? 'aspect-square w-auto object-cover'
        : 'w-auto max-h-[500px] object-cover';

    const figure = document.createElement('figure');
    figure.setAttribute('data-width', data.width);
    figure.setAttribute('data-aspect-ratio', data.aspectRatio);
    if (data.mediaId) figure.setAttribute('data-media-id', data.mediaId);
    if (data.articleId) figure.setAttribute('data-article-id', data.articleId);
    if (data.mimeType) figure.setAttribute('data-mime-type', data.mimeType);
    figure.className = `my-4 text-center ${widthClass}`;

    const img = document.createElement('img');
    img.src = data.url;
    img.alt = data.altText || '';
    img.title = data.caption || data.altText || '';
    if (data.mediaId) img.setAttribute('data-media-id', data.mediaId);
    if (data.articleId) img.setAttribute('data-article-id', data.articleId);
    if (data.mimeType) img.setAttribute('data-mime-type', data.mimeType);
    img.className = `rounded-lg shadow-sm mx-auto ${aspectClass}`;
    figure.appendChild(img);

    if (data.caption) {
      const figcaption = document.createElement('figcaption');
      figcaption.className = 'text-xs text-gray-500 italic mt-1.5 text-center';
      figcaption.textContent = data.caption;
      figure.appendChild(figcaption);
    }

    // If we are replacing an existing image in-place:
    if (editingImage && editor.contains(editingImage)) {
      editor.replaceChild(figure, editingImage);
      setEditingImage(null);
      setImageModalData(null);
      handleInput();
      return;
    }

    insertNodeAtCursor(figure);
    handleInput();
  }

  return (
    <div className="border border-gray-300 rounded-xl bg-white shadow-xs focus-within:ring-2 focus-within:ring-primary-500/20 focus:border-primary-500 transition-all">
      {/* Sticky Formatting Toolbar */}
      <div className="sticky top-16 z-10 bg-gray-50/95 backdrop-blur-xs border-b border-gray-200 px-3 py-2 flex flex-wrap items-center gap-1.5 text-xs text-gray-700 select-none rounded-t-xl">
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

        {/* Media Embed: Opens Media Gallery & Upload Modal */}
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            saveSelection();
          }}
          onClick={triggerImagePicker}
          className="px-2.5 py-1 rounded-md text-gray-700 hover:bg-gray-200 transition-colors flex items-center gap-1 cursor-pointer"
          title="Insert Image (Gallery or Upload)"
          aria-label="Insert Image"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          <span>ಚಿತ್ರ ಸೇರಿಸಿ</span>
        </button>

        {/* Video Embed: Opens YouTube Video Modal */}
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            saveSelection();
          }}
          onClick={() => {
            saveSelection();
            setVideoModalOpen(true);
          }}
          className="px-2.5 py-1 rounded-md text-gray-700 hover:bg-gray-200 transition-colors flex items-center gap-1 cursor-pointer"
          title="Insert Video"
          aria-label="Insert Video"
        >
          <svg className="w-3.5 h-3.5 text-red-600 fill-current" viewBox="0 0 24 24">
            <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
          </svg>
          <span>ವೀಡಿಯೋ</span>
        </button>

        {/* Quote Block: Opens Quote with Person Modal */}
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            saveSelection();
          }}
          onClick={() => {
            saveSelection();
            setQuoteModalOpen(true);
          }}
          className="px-2.5 py-1 rounded-md text-gray-700 hover:bg-gray-200 transition-colors flex items-center gap-1 cursor-pointer"
          title="Insert Quote with Person"
          aria-label="Insert Quote"
        >
          <span className="font-serif font-black text-primary-700">&ldquo;</span>
          <span>ಹೇಳಿಕೆ</span>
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
        onClick={handleEditorClick}
        onInput={handleInput}
        onKeyUp={saveSelection}
        onMouseUp={saveSelection}
        onTouchEnd={saveSelection}
        onSelect={saveSelection}
        onBlur={saveSelection}
        data-placeholder={placeholder}
        className="min-h-[380px] p-6 text-gray-900 text-lg leading-relaxed focus:outline-hidden font-sans font-normal [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:my-4 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:my-3 [&_p]:mb-4 [&_blockquote]:border-l-4 [&_blockquote]:border-primary-500 [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:my-4 [&_blockquote]:bg-gray-50 [&_blockquote]:py-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-4 [&_img]:rounded-lg [&_img]:my-4 [&_img]:max-h-[500px] [&_figure]:cursor-pointer hover:[&_figure]:ring-1 hover:[&_figure]:ring-primary-400/40 rounded-lg transition-all"
      />

      {/* Media Selection & Staging Modal */}
      <EditorImageModal
        isOpen={imageModalOpen}
        onClose={() => {
          setImageModalOpen(false);
          setEditingImage(null);
          setImageModalData(null);
        }}
        onInsert={(data) => insertImageAtCursor(data)}
        locale={locale}
        initialData={imageModalData}
      />

      {/* Quote Block Modal */}
      <EditorQuoteModal
        isOpen={quoteModalOpen}
        onClose={() => setQuoteModalOpen(false)}
        onInsert={(data) => insertQuoteAtCursor(data)}
        locale={locale}
      />

      {/* Video Embed Modal */}
      <EditorVideoModal
        isOpen={videoModalOpen}
        onClose={() => setVideoModalOpen(false)}
        onInsert={(data) => insertVideoAtCursor(data)}
        locale={locale}
      />
    </div>
  );
});

