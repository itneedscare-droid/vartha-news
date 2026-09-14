import React from 'react';
import { isSafePublicImageUrl } from '@/lib/media/safety';

interface TiptapNode {
  type: string;
  attrs?: Record<string, any>;
  content?: TiptapNode[];
  text?: string;
  marks?: Array<{ type: string; attrs?: Record<string, any> }>;
}

interface TiptapDoc {
  type: 'doc';
  content?: TiptapNode[];
}

export interface TiptapContentRendererProps {
  content: unknown;
  plainTextFallback?: string;
}

function isSafeLinkHref(href: unknown): boolean {
  if (!href || typeof href !== 'string') return false;
  const trimmed = href.trim().toLowerCase();
  if (
    trimmed.startsWith('javascript:') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('vbscript:') ||
    trimmed.startsWith('file:') ||
    trimmed.startsWith('about:')
  ) {
    return false;
  }
  return true;
}

function renderMarks(text: string, marks?: Array<{ type: string; attrs?: Record<string, any> }>): React.ReactNode {
  if (!marks || marks.length === 0) return text;

  let current: React.ReactNode = text;
  for (const mark of marks) {
    if (mark.type === 'bold') {
      current = <strong className="font-semibold text-gray-900">{current}</strong>;
    } else if (mark.type === 'italic') {
      current = <em className="italic">{current}</em>;
    } else if (mark.type === 'link' && mark.attrs?.href && isSafeLinkHref(mark.attrs.href)) {
      current = (
        <a
          href={mark.attrs.href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary-600 hover:text-primary-800 underline underline-offset-2"
        >
          {current}
        </a>
      );
    }
  }
  return current;
}

function renderNode(node: TiptapNode, index: number): React.ReactNode {
  const key = `${node.type}-${index}`;

  if (node.type === 'text') {
    return <React.Fragment key={key}>{renderMarks(node.text || '', node.marks)}</React.Fragment>;
  }

  const childNodes = node.content?.map((child, idx) => renderNode(child, idx));

  switch (node.type) {
    case 'paragraph':
      return (
        <p key={key} className="mb-5 text-gray-800 text-lg leading-relaxed font-normal">
          {childNodes && childNodes.length > 0 ? childNodes : <br />}
        </p>
      );
    case 'heading': {
      const level = node.attrs?.level || 2;
      if (level === 2) {
        return (
          <h2 key={key} className="mt-8 mb-4 text-2xl font-bold text-gray-900 tracking-tight leading-snug">
            {childNodes}
          </h2>
        );
      }
      return (
        <h3 key={key} className="mt-6 mb-3 text-xl font-semibold text-gray-900 leading-snug">
          {childNodes}
        </h3>
      );
    }
    case 'bulletList':
      return (
        <ul key={key} className="mb-5 pl-6 list-disc space-y-2 text-gray-800 text-lg leading-relaxed">
          {childNodes}
        </ul>
      );
    case 'orderedList':
      return (
        <ol key={key} className="mb-5 pl-6 list-decimal space-y-2 text-gray-800 text-lg leading-relaxed">
          {childNodes}
        </ol>
      );
    case 'listItem':
      return <li key={key}>{childNodes}</li>;
    case 'blockquote':
      return (
        <blockquote
          key={key}
          className="my-6 pl-5 border-l-4 border-primary-500 italic text-gray-700 bg-gray-50 py-3 pr-4 rounded-r"
        >
          {childNodes}
        </blockquote>
      );
    case 'horizontalRule':
      return <hr key={key} className="my-8 border-gray-200" />;
    case 'image':
      if (!isSafePublicImageUrl(node.attrs?.src)) {
        return null;
      }
      return (
        <figure key={key} className="my-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={node.attrs?.src}
            alt={node.attrs?.alt || ''}
            className="w-full h-auto rounded-lg shadow-sm max-h-[500px] object-cover"
            loading="lazy"
            decoding="async"
          />
          {node.attrs?.title && (
            <figcaption className="mt-2 text-center text-sm text-gray-500 italic">
              {node.attrs.title}
            </figcaption>
          )}
        </figure>
      );
    default:
      return <div key={key}>{childNodes}</div>;
  }
}

export function TiptapContentRenderer({ content, plainTextFallback }: TiptapContentRendererProps) {
  // If structured Tiptap doc
  if (content && typeof content === 'object' && (content as TiptapDoc).type === 'doc') {
    const doc = content as TiptapDoc;
    if (doc.content && doc.content.length > 0) {
      return (
        <div className="article-body font-sans text-gray-800">
          {doc.content.map((node, index) => renderNode(node, index))}
        </div>
      );
    }
  }

  // Fallback to plain text paragraphs
  if (plainTextFallback) {
    const paragraphs = plainTextFallback.split(/\n\n+/).filter(Boolean);
    return (
      <div className="article-body font-sans text-gray-800">
        {paragraphs.map((p, idx) => (
          <p key={idx} className="mb-5 text-gray-800 text-lg leading-relaxed">
            {p}
          </p>
        ))}
      </div>
    );
  }

  return null;
}
