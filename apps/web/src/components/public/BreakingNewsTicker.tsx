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

  const badgeText = locale === 'kn' ? 'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್' : 'BREAKING NEWS';
  const item = items[0]; // primary breaking item

  return (
    <div className="bg-[#a1000c] text-white shadow-xs border-b border-[#80000a]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-center justify-between text-xs sm:text-sm">
        <div className="flex items-center gap-3 overflow-hidden">
          <span
            aria-label={locale === 'kn' ? '🔴 ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್' : '🔴 BREAKING NEWS'}
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-xs bg-white text-[#a1000c] font-bold text-[10px] sm:text-xs uppercase tracking-wider flex-shrink-0 shadow-xs"
          >
            <span className="w-2 h-2 rounded-full bg-[#dc2626] animate-pulse motion-reduce:animate-none" aria-hidden="true" />
            <span>{badgeText}</span>
          </span>
          <Link
            href={locale === 'en' ? `/en/news/${item.slug}` : `/news/${item.slug}`}
            className="font-serif-kn font-medium hover:underline truncate text-white"
          >
            {item.title}
          </Link>
        </div>

        {items.length > 1 && (
          <div className="text-[11px] text-white/80 font-medium flex-shrink-0 ml-4 hidden md:block">
            +{items.length - 1} {locale === 'kn' ? 'ಇನ್ನಷ್ಟು' : 'more'}
          </div>
        )}
      </div>
    </div>
  );
}
