'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

export interface HeaderCategory {
  name_kn: string;
  name_en?: string | null;
  slug: string;
}

export interface HeaderProps {
  branding: Record<string, string>;
  categories: HeaderCategory[];
  todayFormatted: string;
  liveActive?: boolean;
  locale?: string;
}

export function Header({
  branding,
  categories,
  todayFormatted,
  liveActive = false,
  locale = 'kn',
}: HeaderProps) {
  const t = useTranslations('common');
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const siteName = locale === 'kn' ? branding.site_name_kn || 'ವಾರ್ತಾ' : branding.site_name_en || 'Vartha';
  const siteTagline = locale === 'kn' ? branding.site_tagline_kn || 'ಕೊಡಗಿನ ಧ್ವನಿ' : branding.site_tagline_en || 'The Voice of Kodagu';

  // Calculate target URL for language switcher
  const getLanguageToggleUrl = () => {
    if (locale === 'kn') {
      // Switch to English
      if (pathname === '/' || pathname === '/kn') return '/en';
      return `/en${pathname}`;
    } else {
      // Switch to Kannada (default locale has no prefix)
      const knPath = pathname.replace(/^\/en/, '') || '/';
      return knPath;
    }
  };

  // Primary categories to show on the main bar
  const primaryNavSlugs = [
    'kodagu',
    'madikeri',
    'virajpet',
    'karnataka',
    'politics',
    'agriculture',
    'tourism',
    'sports',
    'photo-news',
  ];

  const primaryCategories = categories.filter((c) => primaryNavSlugs.includes(c.slug));
  const moreCategories = categories.filter((c) => !primaryNavSlugs.includes(c.slug));

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    const targetUrl = locale === 'en'
      ? `/en/search?q=${encodeURIComponent(searchQuery.trim())}`
      : `/search?q=${encodeURIComponent(searchQuery.trim())}`;
    window.location.href = targetUrl;
  };

  return (
    <header className="w-full bg-white border-b border-gray-200 sticky top-0 z-40 shadow-xs">
      {/* 1. Top Utility Bar */}
      <div className="bg-gray-900 text-gray-300 text-xs border-b border-gray-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-1.5 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <span className="font-medium text-gray-200">{todayFormatted}</span>
            <span className="hidden sm:inline-block text-gray-500">|</span>
            <span className="hidden sm:inline-flex items-center gap-1 text-gray-400">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 00-9.78 2.096A4.001 4.001 0 003 15z" />
              </svg>
              <span>{t('weather_kodagu')} 22°C</span>
            </span>
          </div>

          <div className="flex items-center gap-3">
            {/* Live TV pulse */}
            {liveActive && (
              <a
                href="#live-stream"
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-red-600/90 text-white font-bold text-[11px] uppercase tracking-wide hover:bg-red-700 transition-colors"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                {t('live_tv')}
              </a>
            )}

            {/* Language Switcher */}
            <Link
              href={getLanguageToggleUrl()}
              className="px-2.5 py-0.5 rounded font-semibold text-white bg-primary-700 hover:bg-primary-600 transition-colors flex items-center gap-1"
              title={locale === 'kn' ? 'Switch to English' : 'ಕನ್ನಡಕ್ಕೆ ಬದಲಿಸಿ'}
            >
              <span>{t('switch_language')}</span>
            </Link>
          </div>
        </div>
      </div>

      {/* 2. Main Brand Header */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
        <div className="flex items-center justify-between">
          {/* Mobile Menu Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden p-2 rounded-md text-gray-700 hover:text-gray-900 hover:bg-gray-100"
            aria-label="Toggle Navigation"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              {mobileMenuOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>

          {/* Masthead Branding */}
          <div className="text-center lg:text-left flex-1 lg:flex-none">
            <Link href={locale === 'en' ? '/en' : '/'} className="inline-block group">
              <h1 className="text-3xl sm:text-5xl font-black text-primary-500 tracking-tight leading-none group-hover:text-primary-600 transition-colors font-sans">
                {siteName}
              </h1>
              <p className="text-xs sm:text-sm font-medium text-accent-500 tracking-wider mt-1 uppercase">
                {siteTagline}
              </p>
            </Link>
          </div>

          {/* Quick Search Action */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(!searchOpen)}
              className="p-2.5 rounded-full text-gray-600 hover:text-primary-600 hover:bg-gray-100 transition-colors"
              aria-label={t('search')}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </button>
          </div>
        </div>

        {/* Collapsible Quick Search Input */}
        {searchOpen && (
          <form onSubmit={handleSearchSubmit} className="mt-3 relative">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('search_placeholder')}
              className="w-full px-4 py-2.5 pl-10 pr-20 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent bg-gray-50"
              autoFocus
            />
            <svg
              className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3 py-1 bg-primary-600 text-white rounded text-xs font-semibold hover:bg-primary-700 transition-colors"
            >
              {t('search')}
            </button>
          </form>
        )}
      </div>

      {/* 3. Category Navigation Bar (Desktop) */}
      <nav className="hidden lg:block bg-primary-500 text-white border-t border-primary-600">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <ul className="flex items-center space-x-1 py-1 text-sm font-medium overflow-x-auto scrollbar-none">
            <li>
              <Link
                href={locale === 'en' ? '/en' : '/'}
                className="px-3 py-2 rounded-md hover:bg-primary-600 transition-colors block text-white whitespace-nowrap font-bold"
              >
                {t('home')}
              </Link>
            </li>

            {primaryCategories.map((cat) => {
              const label = locale === 'kn' ? cat.name_kn : cat.name_en || cat.name_kn;
              const href = locale === 'en' ? `/en/category/${cat.slug}` : `/category/${cat.slug}`;
              return (
                <li key={cat.slug}>
                  <Link
                    href={href}
                    className="px-3 py-2 rounded-md hover:bg-primary-600 transition-colors block text-white/90 hover:text-white whitespace-nowrap"
                  >
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>

          {moreCategories.length > 0 && (
            <div className="relative group py-1">
              <button
                type="button"
                className="px-3 py-2 rounded-md hover:bg-primary-600 text-sm font-medium text-white flex items-center gap-1"
              >
                <span>{t('more_categories')}</span>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              <div className="absolute right-0 mt-1 w-52 bg-white rounded-lg shadow-xl border border-gray-100 py-2 hidden group-hover:block z-50">
                {moreCategories.map((cat) => {
                  const label = locale === 'kn' ? cat.name_kn : cat.name_en || cat.name_kn;
                  const href = locale === 'en' ? `/en/category/${cat.slug}` : `/category/${cat.slug}`;
                  return (
                    <Link
                      key={cat.slug}
                      href={href}
                      className="block px-4 py-2 text-xs font-medium text-gray-700 hover:bg-primary-50 hover:text-primary-700"
                    >
                      {label}
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </nav>

      {/* 4. Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-gray-200 bg-white shadow-lg animate-in slide-in-from-top duration-200">
          <div className="px-4 py-3 space-y-1 max-h-[70vh] overflow-y-auto">
            <Link
              href={locale === 'en' ? '/en' : '/'}
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 rounded-md text-base font-bold text-primary-700 bg-primary-50"
            >
              {t('home')}
            </Link>

            <div className="pt-2 pb-1 border-b border-gray-100">
              <span className="px-3 text-xs font-bold text-gray-400 uppercase tracking-wider">
                {t('taluks')}
              </span>
              <div className="grid grid-cols-2 gap-1 mt-1">
                {categories
                  .filter((c) => ['kodagu', 'madikeri', 'virajpet', 'somwarpet', 'kushalnagar', 'ponnampet'].includes(c.slug))
                  .map((cat) => {
                    const label = locale === 'kn' ? cat.name_kn : cat.name_en || cat.name_kn;
                    const href = locale === 'en' ? `/en/category/${cat.slug}` : `/category/${cat.slug}`;
                    return (
                      <Link
                        key={cat.slug}
                        href={href}
                        onClick={() => setMobileMenuOpen(false)}
                        className="px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 rounded"
                      >
                        {label}
                      </Link>
                    );
                  })}
              </div>
            </div>

            <div className="pt-2">
              <span className="px-3 text-xs font-bold text-gray-400 uppercase tracking-wider">
                {t('category')}
              </span>
              <div className="grid grid-cols-2 gap-1 mt-1">
                {categories
                  .filter((c) => !['kodagu', 'madikeri', 'virajpet', 'somwarpet', 'kushalnagar', 'ponnampet'].includes(c.slug))
                  .map((cat) => {
                    const label = locale === 'kn' ? cat.name_kn : cat.name_en || cat.name_kn;
                    const href = locale === 'en' ? `/en/category/${cat.slug}` : `/category/${cat.slug}`;
                    return (
                      <Link
                        key={cat.slug}
                        href={href}
                        onClick={() => setMobileMenuOpen(false)}
                        className="px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 rounded"
                      >
                        {label}
                      </Link>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
