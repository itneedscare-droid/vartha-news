'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { ArticleCard, type ArticleCardData } from './ArticleCard';

export interface HeroFeaturedRotatorProps {
  articles: ArticleCardData[];
  fallbackArticle?: ArticleCardData | null;
  locale?: string;
  rotationIntervalMs?: number;
}

export function HeroFeaturedRotator({
  articles,
  fallbackArticle = null,
  locale = 'kn',
  rotationIntervalMs = 7000,
}: HeroFeaturedRotatorProps) {
  // Case 1: 0 featured articles -> fallback to latest article statically
  if (!articles || articles.length === 0) {
    if (!fallbackArticle) return null;
    return (
      <div data-testid="hero-static-fallback">
        <ArticleCard
          article={fallbackArticle}
          variant="hero"
          locale={locale}
          priorityImage={true}
        />
      </div>
    );
  }

  // Case 2: exactly 1 featured article -> render statically with zero carousel overhead
  if (articles.length === 1) {
    return (
      <div data-testid="hero-static-single">
        <ArticleCard
          article={articles[0]}
          variant="hero"
          locale={locale}
          priorityImage={true}
        />
      </div>
    );
  }

  // Case 3: 2+ featured articles -> client-side timed rotation carousel
  return (
    <FeaturedCarousel
      articles={articles}
      locale={locale}
      rotationIntervalMs={rotationIntervalMs}
    />
  );
}

interface FeaturedCarouselProps {
  articles: ArticleCardData[];
  locale: string;
  rotationIntervalMs: number;
}

function FeaturedCarousel({
  articles,
  locale,
  rotationIntervalMs,
}: FeaturedCarouselProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const isKn = locale === 'kn';

  // Respect user and OS-level prefers-reduced-motion preferences
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mediaQuery.matches);

    const handler = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
    };

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handler);
      return () => mediaQuery.removeEventListener('change', handler);
    } else if ('addListener' in mediaQuery) {
      (mediaQuery as any).addListener(handler);
      return () => (mediaQuery as any).removeListener(handler);
    }
  }, []);

  const handleNext = useCallback(() => {
    setCurrentIndex((prev) => (prev + 1) % articles.length);
  }, [articles.length]);

  const handlePrev = useCallback(() => {
    setCurrentIndex((prev) => (prev - 1 + articles.length) % articles.length);
  }, [articles.length]);

  // Purely client-side timer using the server-rendered articles (no server polling)
  // Automatically disabled when reduced-motion is preferred or paused by hover/focus
  useEffect(() => {
    if (isPaused || prefersReducedMotion) return;

    const timer = setInterval(() => {
      handleNext();
    }, rotationIntervalMs);

    return () => clearInterval(timer);
  }, [isPaused, prefersReducedMotion, rotationIntervalMs, handleNext]);

  const activeArticle = articles[currentIndex];

  return (
    <section
      aria-label={isKn ? 'ಪ್ರಮುಖ ವಿಶೇಷ ವರದಿಗಳು' : 'Featured Top Stories'}
      aria-roledescription="carousel"
      data-testid="hero-featured-rotator"
      className="relative group/rotator"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
    >
      {/* Featured Header Pill with Carousel Pagination */}
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#e5e2df] text-xs">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-xs bg-[#a1000c] text-white text-[10px] font-bold uppercase tracking-wider shadow-xs">
            <span>⭐</span>
            <span>{isKn ? 'ವಿಶೇಷ ವರದಿ' : 'FEATURED STORY'}</span>
          </span>
          {isPaused && (
            <span className="text-[10px] text-gray-500 font-mono hidden sm:inline">
              ⏸ {isKn ? 'ವಿರಾಮ' : 'PAUSED'}
            </span>
          )}
        </div>

        {/* Carousel Slide Indicators and Controls */}
        <div className="flex items-center gap-2 text-xs">
          {/* Slide counter */}
          <span
            data-testid="featured-counter"
            className="text-[11px] font-mono font-bold text-gray-600 tabular-nums px-1.5 py-0.5 bg-gray-100 rounded-xs border border-gray-200"
          >
            {currentIndex + 1} / {articles.length}
          </span>

          {/* Dots Indicator */}
          <div className="flex items-center gap-1 mx-1" role="tablist">
            {articles.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={idx === currentIndex}
                data-testid={`featured-dot-${idx}`}
                onClick={() => setCurrentIndex(idx)}
                className={`h-2 rounded-full transition-all duration-300 ${
                  idx === currentIndex
                    ? 'w-6 bg-[#a1000c]'
                    : 'w-2 bg-gray-300 hover:bg-gray-400'
                }`}
                aria-label={`${isKn ? 'ವರದಿ' : 'Story'} ${idx + 1}`}
              />
            ))}
          </div>

          {/* Prev button */}
          <button
            type="button"
            data-testid="featured-prev-btn"
            onClick={handlePrev}
            className="p-1.5 rounded-xs bg-white hover:bg-gray-100 text-gray-700 border border-gray-200 transition-colors shadow-xs"
            aria-label={isKn ? 'ಹಿಂದಿನ ವಿಶೇಷ ವರದಿ' : 'Previous Featured Story'}
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 19l-7-7 7-7" />
            </svg>
          </button>

          {/* Next button */}
          <button
            type="button"
            data-testid="featured-next-btn"
            onClick={handleNext}
            className="p-1.5 rounded-xs bg-white hover:bg-gray-100 text-gray-700 border border-gray-200 transition-colors shadow-xs"
            aria-label={isKn ? 'ಮುಂದಿನ ವಿಶೇಷ ವರದಿ' : 'Next Featured Story'}
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>

      {/* Active Featured Slide */}
      <div
        key={activeArticle.id}
        data-testid="hero-featured-active"
        className="transition-opacity duration-300 ease-in-out"
        aria-live="polite"
      >
        <ArticleCard
          article={activeArticle}
          variant="hero"
          locale={locale}
          priorityImage={currentIndex === 0}
        />
      </div>
    </section>
  );
}
