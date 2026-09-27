'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';

export interface BreakingNewsItem {
  id: string;
  title: string;
  slug: string;
}

export interface BreakingNewsTickerProps {
  items: BreakingNewsItem[];
  locale?: string;
  rotationIntervalMs?: number;
}

export function BreakingNewsTicker({
  items,
  locale = 'kn',
  rotationIntervalMs = 6000,
}: BreakingNewsTickerProps) {
  // 1. Hide if 0 breaking articles exist
  if (!items || items.length === 0) {
    return null;
  }

  const isKn = locale === 'kn';
  const badgeText = isKn ? 'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್' : 'BREAKING NEWS';

  // 2. Static if 1 breaking article exists (no timer, no carousel overhead)
  if (items.length === 1) {
    const singleItem = items[0];
    return (
      <aside
        aria-label={isKn ? 'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್' : 'Breaking News'}
        className="bg-[#a1000c] text-white shadow-xs border-b border-[#80000a]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-center justify-between text-xs sm:text-sm">
          <div className="flex items-center gap-3 overflow-hidden min-w-0">
            <span
              aria-label={isKn ? '🔴 ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್' : '🔴 BREAKING NEWS'}
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-xs bg-white text-[#a1000c] font-bold text-[10px] sm:text-xs uppercase tracking-wider shrink-0 shadow-xs"
            >
              <span className="w-2 h-2 rounded-full bg-[#dc2626] animate-pulse motion-reduce:animate-none" aria-hidden="true" />
              <span>{badgeText}</span>
            </span>
            <Link
              href={locale === 'en' ? `/en/news/${singleItem.slug}` : `/news/${singleItem.slug}`}
              className="font-serif-kn font-medium hover:underline truncate text-white"
            >
              {singleItem.title}
            </Link>
          </div>
        </div>
      </aside>
    );
  }

  // 3. Carousel rotation when 2+ breaking articles exist
  return (
    <RotatingBreakingNewsTicker
      items={items}
      locale={locale}
      rotationIntervalMs={rotationIntervalMs}
      badgeText={badgeText}
      isKn={isKn}
    />
  );
}

interface RotatingBreakingNewsTickerProps {
  items: BreakingNewsItem[];
  locale: string;
  rotationIntervalMs: number;
  badgeText: string;
  isKn: boolean;
}

function RotatingBreakingNewsTicker({
  items,
  locale,
  rotationIntervalMs,
  badgeText,
  isKn,
}: RotatingBreakingNewsTickerProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  // Deterministic next / prev handlers
  const handleNext = useCallback(() => {
    setCurrentIndex((prev) => (prev + 1) % items.length);
  }, [items.length]);

  const handlePrev = useCallback(() => {
    setCurrentIndex((prev) => (prev - 1 + items.length) % items.length);
  }, [items.length]);

  // Timed automatic rotation (client-side only, no server polling)
  useEffect(() => {
    if (isPaused) return;

    const timer = setInterval(() => {
      handleNext();
    }, rotationIntervalMs);

    return () => clearInterval(timer);
  }, [isPaused, rotationIntervalMs, handleNext]);

  const currentItem = items[currentIndex];

  return (
    <aside
      aria-label={isKn ? 'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್ ರೊಟೇಶನ್' : 'Breaking News Rotation'}
      aria-roledescription="carousel"
      data-testid="breaking-news-ticker"
      className="bg-[#a1000c] text-white shadow-xs border-b border-[#80000a] select-none"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-center justify-between text-xs sm:text-sm gap-3">
        <div className="flex items-center gap-3 overflow-hidden min-w-0 flex-1">
          {/* Breaking Badge */}
          <span
            aria-label={isKn ? '🔴 ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್' : '🔴 BREAKING NEWS'}
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-xs bg-white text-[#a1000c] font-bold text-[10px] sm:text-xs uppercase tracking-wider shrink-0 shadow-xs"
          >
            <span className="w-2 h-2 rounded-full bg-[#dc2626] animate-pulse motion-reduce:animate-none" aria-hidden="true" />
            <span>{badgeText}</span>
          </span>

          {/* Current Rotating Headline */}
          <div
            key={currentItem.id}
            aria-live="polite"
            className="truncate flex-1 min-w-0 transition-opacity duration-300 ease-in-out"
          >
            <Link
              href={locale === 'en' ? `/en/news/${currentItem.slug}` : `/news/${currentItem.slug}`}
              className="font-serif-kn font-medium hover:underline truncate text-white block"
              data-testid="breaking-news-active-item"
            >
              {currentItem.title}
            </Link>
          </div>
        </div>

        {/* Carousel Controls & Pagination Counter */}
        <div className="flex items-center gap-2 shrink-0 text-white/90">
          {/* Pause indicator pill */}
          {isPaused && (
            <span
              className="hidden lg:inline-flex items-center text-[10px] text-white/70 uppercase tracking-widest font-mono mr-1"
              title={isKn ? 'ವಿರಾಮಗೊಳಿಸಲಾಗಿದೆ' : 'Paused on hover'}
            >
              ⏸ {isKn ? 'ವಿರಾಮ' : 'PAUSED'}
            </span>
          )}

          {/* Strict Western Numerals Index Counter */}
          <span
            data-testid="breaking-counter"
            className="text-[11px] font-mono font-bold text-white/80 tabular-nums px-1.5 py-0.5 bg-black/20 rounded-xs"
          >
            {currentIndex + 1} / {items.length}
          </span>

          {/* Manual Previous Button */}
          <button
            type="button"
            data-testid="breaking-prev-btn"
            onClick={handlePrev}
            className="p-1 hover:bg-black/20 rounded-xs text-white/90 hover:text-white transition-colors"
            aria-label={isKn ? 'ಹಿಂದಿನ ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ' : 'Previous Breaking News'}
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 19l-7-7 7-7" />
            </svg>
          </button>

          {/* Manual Next Button */}
          <button
            type="button"
            data-testid="breaking-next-btn"
            onClick={handleNext}
            className="p-1 hover:bg-black/20 rounded-xs text-white/90 hover:text-white transition-colors"
            aria-label={isKn ? 'ಮುಂದಿನ ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ' : 'Next Breaking News'}
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>
    </aside>
  );
}
