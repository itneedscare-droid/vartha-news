'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { AdData } from '@/components/public/AdSlot';
import { trackAdImpression, trackAdClick } from '@/lib/ads/client-tracker';
import { isSafePublicImageUrl } from '@/lib/media/safety';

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
  headerAd?: AdData | null;
  locale?: string;
}

export function Header({
  branding,
  categories,
  todayFormatted,
  liveActive = false,
  headerAd = null,
  locale = 'kn',
}: HeaderProps) {
  const t = useTranslations('common');
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [logoFailed, setLogoFailed] = useState(false);
  const [mobileLogoFailed, setMobileLogoFailed] = useState(false);

  useEffect(() => {
    if (headerAd?.id) {
      trackAdImpression({ adId: headerAd.id, placement: 'header_banner', locale });
    }
  }, [headerAd?.id, locale]);

  const siteName = locale === 'kn' ? branding.site_name_kn || 'ವಾರ್ತಾ' : branding.site_name_en || 'Vartha';
  const siteTagline = locale === 'kn' ? branding.site_tagline_kn || 'ಕೊಡಗಿನ ಧ್ವನಿ' : branding.site_tagline_en || 'The Voice of Kodagu';

  const hasDesktopLogo = Boolean(branding.logo_url && isSafePublicImageUrl(branding.logo_url) && !logoFailed);
  const hasMobileLogo = Boolean(branding.logo_mobile_url && isSafePublicImageUrl(branding.logo_mobile_url) && !mobileLogoFailed);
  const hasAnyLogo = hasDesktopLogo || hasMobileLogo;

  const hasSafeDesktopAdImage = Boolean(headerAd?.image_url && isSafePublicImageUrl(headerAd.image_url));
  const hasSafeMobileAdImage = Boolean(headerAd?.image_mobile_url && isSafePublicImageUrl(headerAd.image_mobile_url));
  const isHeaderAdValid = Boolean(headerAd && (hasSafeDesktopAdImage || hasSafeMobileAdImage));

  // Calculate target URL for language switcher preserving path and query parameters
  const getLanguageToggleUrl = () => {
    const query = searchParams ? searchParams.toString() : '';
    const queryString = query ? `?${query}` : '';

    if (locale === 'en') {
      // Switching from English to Kannada (canonical default locale with prefix 'as-needed'):
      // /en                  -> /
      // /en/category/photo-news -> /category/photo-news
      // /en/news/example-slug -> /news/example-slug
      // /en/search?q=test    -> /search?q=test
      if (pathname === '/en' || pathname === '/en/') {
        return `/${queryString}`;
      }
      if (pathname.startsWith('/en/')) {
        return `${pathname.slice(3)}${queryString}`;
      }
      const cleanPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
      return `${cleanPath === '/' ? '/' : cleanPath}${queryString}`;
    } else {
      // Switching from Kannada to English:
      // / or /kn             -> /en
      // /category/... or /kn/category/... -> /en/category/...
      // /news/... or /kn/news/... -> /en/news/...
      // /search or /kn/search -> /en/search
      if (pathname === '/' || pathname === '/kn' || pathname === '/kn/') {
        return `/en${queryString}`;
      }
      if (pathname.startsWith('/kn/')) {
        return `/en${pathname.slice(3)}${queryString}`;
      }
      if (pathname.startsWith('/en/')) {
        return `${pathname}${queryString}`;
      }
      const cleanPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
      return `/en${cleanPath}${queryString}`;
    }
  };

  // Primary editorial categories to show on the main navigation bar
  const primaryNavSlugs = [
    'kodagu',
    'karnataka',
    'national',
    'politics',
    'agriculture',
    'sports',
    'tourism',
    'photo-news',
  ];

  const talukSlugs = ['madikeri', 'virajpet', 'somwarpet', 'kushalnagar', 'ponnampet'];

  const primaryCategories = primaryNavSlugs
    .map((slug) => categories.find((c) => c.slug === slug))
    .filter((c): c is HeaderCategory => Boolean(c));

  const moreCategories = categories.filter(
    (c) => !primaryNavSlugs.includes(c.slug) && !talukSlugs.includes(c.slug)
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    const targetUrl = locale === 'en'
      ? `/en/search?q=${encodeURIComponent(searchQuery.trim())}`
      : `/search?q=${encodeURIComponent(searchQuery.trim())}`;
    window.location.href = targetUrl;
  };

  return (
    <>
      <header className="w-full bg-white border-b border-[#e5e2df] sticky top-0 z-40 shadow-xs">
      {/* 1. Top Editorial Utility Bar */}
      <div className="bg-[#1a1a1a] text-gray-300 text-[11px] border-b border-[#2c2d30]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-1.5 flex items-center justify-between">
          <div className="flex items-center gap-3 sm:gap-4">
            <span className="font-medium text-gray-200">{todayFormatted}</span>
            <span className="hidden sm:inline-block text-gray-600">|</span>
            <span className="hidden sm:inline-flex items-center gap-1 text-gray-400">
              <svg className="w-3.5 h-3.5 text-[#dc2626]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 00-9.78 2.096A4.001 4.001 0 003 15z" />
              </svg>
              <span>{t('weather_kodagu')} 22°C</span>
            </span>
            <span className="hidden md:inline-block text-gray-600">|</span>
            <span className="hidden md:inline-block text-xs font-semibold text-gray-400">
              {locale === 'kn' ? 'ಕೊಡಗು ಆವೃತ್ತಿ' : 'Kodagu Edition'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {/* Language Switcher */}
            <Link
              href={getLanguageToggleUrl()}
              prefetch={false}
              onClick={() => {
                const targetLocale = locale === 'kn' ? 'en' : 'kn';
                document.cookie = `NEXT_LOCALE=${targetLocale}; path=/; max-age=31536000; SameSite=Lax`;
              }}
              className="px-2.5 py-0.5 rounded-xs font-bold text-xs text-white bg-primary hover:opacity-90 transition-opacity flex items-center gap-1 shadow-xs"
              title={locale === 'kn' ? 'Switch to English' : 'ಕನ್ನಡಕ್ಕೆ ಬದಲಿಸಿ'}
            >
              <span>{t('switch_language')}</span>
            </Link>
          </div>
        </div>
      </div>

      {/* 2. Main Brand Masthead */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 sm:py-5">
        <div className="flex items-center justify-between gap-4">
          {/* Mobile Menu Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden p-2 rounded-xs text-[#1a1a1a] hover:text-primary hover:bg-[#f5f3f1] transition-colors shrink-0"
            aria-label="Toggle Navigation"
            aria-expanded={mobileMenuOpen}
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
          <div className="text-center lg:text-left flex-1 lg:flex-none shrink-0">
            <Link href={locale === 'en' ? '/en' : '/'} className="inline-block group" data-testid="header-brand-link">
              {hasAnyLogo ? (
                <div className="flex items-center gap-3">
                  {/* Desktop Logo (hidden on mobile if separate mobile logo is configured) */}
                  {branding.logo_url && isSafePublicImageUrl(branding.logo_url) && !logoFailed && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={branding.logo_url}
                      alt={siteName}
                      data-testid="header-logo"
                      onError={() => setLogoFailed(true)}
                      className={`${hasMobileLogo ? 'hidden sm:block' : 'block'} h-10 sm:h-12 w-auto object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]`}
                    />
                  )}
                  {/* Mobile Logo (visible on mobile viewports) */}
                  {branding.logo_mobile_url && isSafePublicImageUrl(branding.logo_mobile_url) && !mobileLogoFailed && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={branding.logo_mobile_url}
                      alt={siteName}
                      data-testid="header-mobile-logo"
                      onError={() => setMobileLogoFailed(true)}
                      className="block sm:hidden h-8 sm:h-10 w-auto object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]"
                    />
                  )}
                  <div className="hidden sm:block">
                    <span className="font-serif-kn text-xl sm:text-2xl font-black text-primary tracking-tight leading-none group-hover:opacity-90 transition-opacity block">
                      {siteName}
                    </span>
                    {siteTagline && (
                      <span className="text-[10px] font-bold text-[#5c5b59] tracking-widest uppercase block">
                        {siteTagline}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <h1 className="font-serif-kn text-3xl sm:text-5xl font-black text-primary tracking-tight leading-none group-hover:opacity-90 transition-opacity">
                    {siteName}
                  </h1>
                  {siteTagline && (
                    <p className="text-[11px] sm:text-xs font-bold text-[#5c5b59] tracking-widest mt-1 uppercase">
                      {siteTagline}
                    </p>
                  )}
                </>
              )}
            </Link>
          </div>

          {/* Center: Desktop Header Advertisement Responsive Banner (Visual Slot) */}
          {headerAd && hasSafeDesktopAdImage && (
            <div
              data-testid="header-ad-desktop-container"
              className="hidden lg:flex items-center justify-center flex-1 mx-4 max-w-[650px] xl:max-w-[728px]"
            >
              <div className="flex flex-col items-center">
                <span className="text-[9px] uppercase font-semibold text-[#8c8985] tracking-wider mb-0.5">
                  {locale === 'kn' ? 'ಜಾಹೀರಾತು' : 'ADVERTISEMENT'}
                </span>
                {headerAd.destination_url && headerAd.destination_url.trim() ? (
                  <a
                    href={headerAd.destination_url}
                    target="_blank"
                    rel="sponsored noopener noreferrer"
                    className="block overflow-hidden rounded-xs border border-[#e5e2df] hover:opacity-95 transition-opacity"
                    title={headerAd.title}
                    data-placement="header_banner"
                    data-ad-id={headerAd.id}
                    data-testid="header-ad-link"
                    onClick={() => {
                      trackAdClick({ adId: headerAd.id, placement: 'header_banner', locale });
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={headerAd.image_url}
                      alt={headerAd.alt_text || headerAd.title}
                      width={headerAd.width || 728}
                      height={headerAd.height || 90}
                      loading="lazy"
                      decoding="async"
                      data-testid="header-ad-desktop-image"
                      className="max-h-[80px] w-auto object-contain"
                    />
                  </a>
                ) : (
                  <div
                    className="block overflow-hidden rounded-xs border border-[#e5e2df]"
                    title={headerAd.title}
                    data-placement="header_banner"
                    data-ad-id={headerAd.id}
                    data-testid="header-ad-container"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={headerAd.image_url}
                      alt={headerAd.alt_text || headerAd.title}
                      width={headerAd.width || 728}
                      height={headerAd.height || 90}
                      loading="lazy"
                      decoding="async"
                      data-testid="header-ad-desktop-image"
                      className="max-h-[80px] w-auto object-contain"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Quick Search Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(!searchOpen)}
              className="p-2.5 rounded-full text-[#5c5b59] hover:text-primary hover:bg-[#f5f3f1] transition-colors"
              aria-label={t('search')}
              aria-expanded={searchOpen}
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
              className="w-full px-4 py-2.5 pl-10 pr-20 text-sm border border-[#e5e2df] rounded-xs focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent bg-[#f5f3f1] text-[#1a1a1a]"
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
              className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3 py-1 bg-primary text-white rounded-xs text-xs font-semibold hover:opacity-90 transition-opacity shadow-xs"
            >
              {t('search')}
            </button>
          </form>
        )}
      </div>

      {/* 3. Category Navigation Bar (Desktop) */}
      <nav className="hidden lg:block bg-primary text-white border-t border-black/15 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <ul className="flex items-center space-x-1 py-0.5 text-xs sm:text-sm font-semibold overflow-x-auto no-scrollbar">
            <li>
              <Link
                href={locale === 'en' ? '/en' : '/'}
                className="px-3 py-2 rounded-xs hover:bg-black/20 transition-colors block text-white whitespace-nowrap font-bold"
              >
                {t('home')}
              </Link>
            </li>

            {primaryCategories.map((cat) => {
              const label = locale === 'kn' ? cat.name_kn : cat.name_en || cat.name_kn;
              const href = locale === 'en' ? `/en/category/${cat.slug}` : `/category/${cat.slug}`;
              const isKodagu = cat.slug === 'kodagu';
              return (
                <li key={cat.slug}>
                  <Link
                    href={href}
                    className={`px-3 py-2 rounded-xs transition-colors flex items-center whitespace-nowrap ${
                      isKodagu
                        ? 'bg-black/25 text-white font-bold'
                        : 'text-white/90 hover:text-white hover:bg-black/20'
                    }`}
                  >
                    {isKodagu && <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse motion-reduce:animate-none mr-1.5" />}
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
                className="px-3 py-1.5 rounded-xs hover:bg-black/20 text-xs font-semibold text-white flex items-center gap-1"
              >
                <span>{t('more_categories')}</span>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              <div className="absolute right-0 mt-1 w-52 bg-white rounded-xs shadow-xl border border-[#e5e2df] py-2 hidden group-hover:block z-50">
                {moreCategories.map((cat) => {
                  const label = locale === 'kn' ? cat.name_kn : cat.name_en || cat.name_kn;
                  const href = locale === 'en' ? `/en/category/${cat.slug}` : `/category/${cat.slug}`;
                  return (
                    <Link
                      key={cat.slug}
                      href={href}
                      className="block px-4 py-2 text-xs font-medium text-[#1a1a1a] hover:bg-[#f5f3f1] hover:text-primary"
                    >
                      {label}
                    </Link>
                  );
                })}
                <div className="border-t border-[#e5e2df] my-1 pt-1">
                  <Link
                    href={locale === 'en' ? '/en/polls' : '/polls'}
                    className="block px-4 py-2 text-xs font-semibold text-primary hover:bg-[#f5f3f1]"
                  >
                    📊 {locale === 'kn' ? 'ಸಮೀಕ್ಷೆಗಳು' : 'Polls'}
                  </Link>
                  <Link
                    href={locale === 'en' ? '/en/send-news' : '/send-news'}
                    className="block px-4 py-2 text-xs font-semibold text-primary hover:bg-[#f5f3f1]"
                  >
                    📰 {locale === 'kn' ? 'ನಮಗೆ ಸುದ್ದಿ ಕಳುಹಿಸಿ' : 'Send Us News'}
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      </nav>

      {/* 4. Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-[#e5e2df] bg-white shadow-xl animate-in slide-in-from-top duration-200">
          <div className="px-4 py-3 space-y-1 max-h-[75vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2">
              <Link
                href={locale === 'en' ? '/en' : '/'}
                onClick={() => setMobileMenuOpen(false)}
                className="block flex-1 px-3 py-2 rounded-xs text-base font-bold text-primary bg-[#f5f3f1]"
              >
                {t('home')}
              </Link>
              <Link
                href={getLanguageToggleUrl()}
                prefetch={false}
                onClick={() => {
                  const targetLocale = locale === 'kn' ? 'en' : 'kn';
                  document.cookie = `NEXT_LOCALE=${targetLocale}; path=/; max-age=31536000; SameSite=Lax`;
                  setMobileMenuOpen(false);
                }}
                className="px-3 py-2 rounded-xs text-sm font-bold text-white bg-primary hover:opacity-90 transition-opacity shadow-xs"
                title={locale === 'kn' ? 'Switch to English' : 'ಕನ್ನಡಕ್ಕೆ ಬದಲಿಸಿ'}
              >
                <span>{t('switch_language')}</span>
              </Link>
            </div>

            {/* Public Services: Polls & Citizen News Tips */}
            <div className="pt-2 pb-2 border-b border-[#e5e2df] grid grid-cols-2 gap-2">
              <Link
                href={locale === 'en' ? '/en/polls' : '/polls'}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xs text-xs font-bold text-primary bg-primary/10 hover:bg-primary/20 transition-colors"
              >
                <span>📊</span>
                <span>{locale === 'kn' ? 'ಸಮೀಕ್ಷೆಗಳು' : 'Polls'}</span>
              </Link>
              <Link
                href={locale === 'en' ? '/en/send-news' : '/send-news'}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xs text-xs font-bold text-primary bg-primary/10 hover:bg-primary/20 transition-colors"
              >
                <span>📰</span>
                <span>{locale === 'kn' ? 'ಸುದ್ದಿ ಕಳುಹಿಸಿ' : 'Send News'}</span>
              </Link>
            </div>

            <div className="pt-2 pb-1 border-b border-[#e5e2df]">
              <span className="px-3 text-[11px] font-bold text-primary uppercase tracking-wider">
                {t('taluks')} (ಕೊಡಗು)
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
                        className="px-3 py-1.5 text-sm font-medium text-[#1a1a1a] hover:bg-[#f5f3f1] hover:text-primary rounded-xs"
                      >
                        {label}
                      </Link>
                    );
                  })}
              </div>
            </div>

            <div className="pt-2">
              <span className="px-3 text-[11px] font-bold text-[#5c5b59] uppercase tracking-wider">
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
                        className="px-3 py-1.5 text-sm font-medium text-[#1a1a1a] hover:bg-[#f5f3f1] hover:text-primary rounded-xs"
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

    {/* Mobile Header Advertisement Banner (Directly below main header and navigation bar on mobile viewports) */}
      {headerAd && isHeaderAdValid && (
        <div
          data-testid="header-mobile-ad-banner"
          className="lg:hidden w-full bg-[#fbf9f8] border-b border-[#e5e2df] py-2.5 px-4 flex flex-col items-center justify-center text-center overflow-hidden"
        >
          <span className="text-[9px] uppercase font-semibold text-[#8c8985] tracking-wider mb-1">
            {locale === 'kn' ? 'ಜಾಹೀರಾತು' : 'ADVERTISEMENT'}
          </span>
          {headerAd.destination_url && headerAd.destination_url.trim() ? (
            <a
              href={headerAd.destination_url}
              target="_blank"
              rel="sponsored noopener noreferrer"
              className="block overflow-hidden rounded-xs border border-[#e5e2df] hover:opacity-95 transition-opacity max-w-full"
              title={headerAd.title}
              data-placement="header_banner"
              data-ad-id={headerAd.id}
              data-testid="header-ad-mobile-link"
              onClick={() => {
                trackAdClick({ adId: headerAd.id, placement: 'header_banner', locale });
              }}
            >
              <picture className="block max-w-full">
                {hasSafeMobileAdImage && (
                  <source media="(max-width: 1023px)" srcSet={headerAd.image_mobile_url!} />
                )}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={hasSafeMobileAdImage ? headerAd.image_mobile_url! : headerAd.image_url}
                  alt={headerAd.alt_text || headerAd.title}
                  width={headerAd.width || 728}
                  height={headerAd.height || 90}
                  loading="lazy"
                  decoding="async"
                  data-testid="header-ad-mobile-image"
                  className="max-h-[80px] sm:max-h-[90px] w-auto max-w-full object-contain mx-auto"
                />
              </picture>
            </a>
          ) : (
            <div
              className="block overflow-hidden rounded-xs border border-[#e5e2df] max-w-full"
              title={headerAd.title}
              data-placement="header_banner"
              data-ad-id={headerAd.id}
              data-testid="header-ad-mobile-container"
            >
              <picture className="block max-w-full">
                {hasSafeMobileAdImage && (
                  <source media="(max-width: 1023px)" srcSet={headerAd.image_mobile_url!} />
                )}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={hasSafeMobileAdImage ? headerAd.image_mobile_url! : headerAd.image_url}
                  alt={headerAd.alt_text || headerAd.title}
                  width={headerAd.width || 728}
                  height={headerAd.height || 90}
                  loading="lazy"
                  decoding="async"
                  data-testid="header-ad-mobile-image"
                  className="max-h-[80px] sm:max-h-[90px] w-auto max-w-full object-contain mx-auto"
                />
              </picture>
            </div>
          )}
        </div>
      )}
    </>
  );
}
