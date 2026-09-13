import React from 'react';
import Link from 'next/link';
import type { PublicLiveStory } from '@vartha/shared';

interface ActiveLiveCoverageCardProps {
  story: PublicLiveStory;
  locale?: string;
}

export function ActiveLiveCoverageCard({
  story,
  locale = 'kn',
}: ActiveLiveCoverageCardProps) {
  // Strict guard: only live stories are permitted in active homepage coverage
  if (!story || story.status !== 'live') {
    return null;
  }

  const isKn = locale !== 'en';
  const liveUrl = locale === 'en' ? `/en/live/${story.slug}` : `/live/${story.slug}`;

  const categoryName = story.category
    ? isKn
      ? story.category.name_kn
      : story.category.name_en || story.category.name_kn
    : null;

  return (
    <aside
      aria-label={isKn ? 'ಸಕ್ರಿಯ ಲೈವ್ ಕವರೇಜ್' : 'Active Live Coverage'}
      className="bg-gradient-to-r from-[#1a1a1a] via-[#242323] to-[#1a1a1a] text-white rounded-xs p-4 sm:p-5 border-l-4 border-[#dc2626] shadow-sm my-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-xs bg-[#dc2626] text-white text-[10px] sm:text-[11px] font-bold uppercase tracking-wider shadow-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              <span>{isKn ? '🔴 ಲೈವ್ ಕವರೇಜ್' : '🔴 LIVE COVERAGE'}</span>
            </span>

            {categoryName && (
              <span className="text-[11px] text-gray-300 font-medium">
                {categoryName}
              </span>
            )}
          </div>

          <Link
            href={liveUrl}
            className="block font-serif-kn text-base sm:text-lg font-bold text-white hover:text-red-300 transition-colors leading-snug line-clamp-2"
          >
            {story.title_kn}
          </Link>

          <p className="font-serif-kn text-xs text-gray-300 line-clamp-1">
            {story.description_kn}
          </p>
        </div>

        <div className="shrink-0 flex items-center">
          <Link
            href={liveUrl}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xs bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-bold transition-colors shadow-xs"
          >
            <span>{isKn ? 'ಲೈವ್ ವೀಕ್ಷಿಸಿ' : 'View Live Story'}</span>
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        </div>
      </div>
    </aside>
  );
}
