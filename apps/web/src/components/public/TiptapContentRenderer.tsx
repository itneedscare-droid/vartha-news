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
  middleSlot?: React.ReactNode;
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
    case 'paragraph': {
      const pText = (node as any).text;
      return (
        <p key={key} className="mb-5 text-gray-800 text-lg leading-relaxed font-normal">
          {childNodes && childNodes.length > 0 ? childNodes : pText ? pText : <br />}
        </p>
      );
    }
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
    case 'quote':
    case 'blockquote': {
      const author = node.attrs?.author || node.attrs?.personName || '';
      const designation = node.attrs?.title || node.attrs?.designation || node.attrs?.personTitle || '';
      const portraitUrl = node.attrs?.portraitUrl || node.attrs?.portrait_url || node.attrs?.avatarUrl || null;
      const hasPersonIdentity = Boolean(author || designation || portraitUrl || node.type === 'quote');

      if (hasPersonIdentity) {
        return (
          <figure
            key={key}
            data-testid="quote-block"
            className="my-6 p-5 sm:p-6 bg-gray-50 border-l-4 border-primary-500 rounded-r-xl shadow-xs"
          >
            <div className="flex items-start gap-4">
              <div className="shrink-0" data-testid="quote-portrait-container">
                {portraitUrl && isSafePublicImageUrl(portraitUrl) ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={portraitUrl}
                    alt={author || 'Quote Speaker'}
                    data-testid="quote-portrait"
                    className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover border-2 border-primary-500/20 shadow-xs"
                    loading="lazy"
                  />
                ) : (
                  <div
                    data-testid="quote-avatar-fallback"
                    className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gray-200 border-2 border-gray-300 flex items-center justify-center text-gray-500 shadow-xs"
                    title={author || 'Speaker'}
                  >
                    <svg className="w-8 h-8 fill-current text-gray-400" viewBox="0 0 24 24">
                      <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
                    </svg>
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <blockquote className="text-gray-800 text-lg sm:text-xl font-serif italic leading-relaxed">
                  {childNodes && childNodes.length > 0 ? childNodes : (node.attrs?.quote || '')}
                </blockquote>
                {(author || designation) && (
                  <figcaption className="mt-3 text-sm">
                    {author && <strong className="font-bold text-gray-900 block font-serif-kn" data-testid="quote-author">{author}</strong>}
                    {designation && <span className="text-gray-500 text-xs sm:text-sm block" data-testid="quote-title">{designation}</span>}
                  </figcaption>
                )}
              </div>
            </div>
          </figure>
        );
      }

      return (
        <blockquote
          key={key}
          className="my-6 pl-5 border-l-4 border-primary-500 italic text-gray-700 bg-gray-50 py-3 pr-4 rounded-r"
        >
          {childNodes}
        </blockquote>
      );
    }
    case 'video': {
      const rawSrc = node.attrs?.src || node.attrs?.embedUrl || node.attrs?.url || '';
      const videoId = node.attrs?.videoId || (function() {
        if (!rawSrc) return null;
        if (/^[a-zA-Z0-9_-]{11}$/.test(rawSrc.trim())) return rawSrc.trim();
        const m = rawSrc.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|v\/|live\/))([a-zA-Z0-9_-]{11})/);
        return m ? m[1] : null;
      })();

      if (videoId && /^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
        const safeEmbedUrl = `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`;

        return (
          <div
            key={key}
            data-testid="video-block"
            className="my-6 relative w-full aspect-video rounded-xl overflow-hidden bg-black shadow-md border border-gray-200"
          >
            <iframe
              src={safeEmbedUrl}
              title={node.attrs?.title || 'YouTube Video'}
              data-testid="video-embed-iframe"
              className="absolute top-0 left-0 w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              loading="lazy"
            />
          </div>
        );
      }

      if (rawSrc && (rawSrc.startsWith('http://') || rawSrc.startsWith('https://') || rawSrc.startsWith('/'))) {
        return (
          <div
            key={key}
            data-testid="video-block"
            className="my-6 relative w-full aspect-video rounded-xl overflow-hidden bg-black shadow-md border border-gray-200"
          >
            <video
              src={rawSrc}
              controls
              data-testid="video-native-player"
              className="w-full h-full"
              preload="metadata"
            />
          </div>
        );
      }

      return null;
    }
    case 'horizontalRule':
      return <hr key={key} className="my-8 border-gray-200" />;
    case 'image':
      if (!isSafePublicImageUrl(node.attrs?.src)) {
        return null;
      }
      const width = node.attrs?.width;
      const widthClass =
        width === '50%'
          ? 'w-full sm:w-1/2 mx-auto'
          : width === '75%'
          ? 'w-full sm:w-3/4 mx-auto'
          : 'w-full';

      return (
        <figure key={key} data-testid="image-block" className={`my-6 ${widthClass}`}>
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

function getMiddleInsertionIndex(totalNodes: number, nodes?: TiptapNode[]): number {
  if (totalNodes <= 1) return totalNodes;
  let index = Math.ceil(totalNodes / 2);
  // Avoid placing the ad immediately after a heading with no body text
  if (nodes && nodes[index - 1]?.type === 'heading' && index < totalNodes) {
    index += 1;
  }
  return index;
}

export function TiptapContentRenderer({
  content,
  plainTextFallback,
  middleSlot,
}: TiptapContentRendererProps) {
  // If structured Tiptap doc
  if (content && typeof content === 'object' && (content as TiptapDoc).type === 'doc') {
    const doc = content as TiptapDoc;
    if (doc.content && doc.content.length > 0) {
      const nodes = doc.content;
      const insertIndex = middleSlot ? getMiddleInsertionIndex(nodes.length, nodes) : -1;

      return (
        <div className="article-body font-sans text-gray-800">
          {nodes.map((node, index) => (
            <React.Fragment key={`${node.type}-${index}`}>
              {renderNode(node, index)}
              {middleSlot && index === insertIndex - 1 && (
                <div className="my-6 not-prose" data-testid="article-middle-ad-wrapper">
                  {middleSlot}
                </div>
              )}
            </React.Fragment>
          ))}
        </div>
      );
    }
  }

  // Fallback to plain text paragraphs
  if (plainTextFallback) {
    const paragraphs = plainTextFallback.split(/\n\n+/).filter(Boolean);
    const insertIndex = middleSlot
      ? paragraphs.length <= 1
        ? paragraphs.length
        : Math.ceil(paragraphs.length / 2)
      : -1;

    return (
      <div className="article-body font-sans text-gray-800">
        {paragraphs.map((p, idx) => (
          <React.Fragment key={idx}>
            <p className="mb-5 text-gray-800 text-lg leading-relaxed">
              {p}
            </p>
            {middleSlot && idx === insertIndex - 1 && (
              <div className="my-6 not-prose" data-testid="article-middle-ad-wrapper">
                {middleSlot}
              </div>
            )}
          </React.Fragment>
        ))}
      </div>
    );
  }

  return null;
}
