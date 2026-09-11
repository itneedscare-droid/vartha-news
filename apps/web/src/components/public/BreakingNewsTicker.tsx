import React from 'react';
import Link from 'next/link';

export interface BreakingNewsItem {
  id: string;
  title: string;
  slug: string;
}

export interface BreakingNewsTickerProps {
  items: BreakingNewsItem[];
  locale?: string;
}

export function BreakingNewsTicker({ items, locale = 'kn' }: BreakingNewsTickerProps) {
  if (!items || items.length === 0) {
    return null;
  }

  const badgeText = locale === 'kn' ? 'ತುರ್ತು ಸುದ್ದಿ' : 'BREAKING NEWS';
  const item = items[0]; // primary breaking item

  return (
    <div className="bg-accent-500 text-white shadow-sm border-b border-accent-600">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-center justify-between text-sm">
        <div className="flex items-center gap-3 overflow-hidden">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-white text-accent-600 font-bold text-xs uppercase tracking-wide flex-shrink-0 animate-pulse">
            <span className="w-2 h-2 rounded-full bg-accent-500" />
            {badgeText}
          </span>
          <Link
            href={locale === 'en' ? `/en/news/${item.slug}` : `/news/${item.slug}`}
            className="font-medium hover:underline truncate text-white"
          >
            {item.title}
          </Link>
        </div>

        {items.length > 1 && (
          <div className="text-xs text-accent-100 flex-shrink-0 ml-4 hidden md:block">
            +{items.length - 1} {locale === 'kn' ? 'ಇನ್ನಷ್ಟು' : 'more'}
          </div>
        )}
      </div>
    </div>
  );
}
