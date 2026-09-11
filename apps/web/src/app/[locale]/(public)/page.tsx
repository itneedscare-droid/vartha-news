import React from 'react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import {
  getPublicArticles,
  getPublicActiveAd,
  getPublicYouTubeLive,
} from '@/lib/public-data';
import { ArticleCard } from '@/components/public/ArticleCard';
import { AdSlot } from '@/components/public/AdSlot';
import { YouTubeLiveBanner } from '@/components/public/YouTubeLiveBanner';

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations('common');

  // Parallel server-side fetch of public news sections
  const [
    featuredArticles,
    latestArticles,
    kodaguArticles,
    karnatakaArticles,
    photoArticles,
    videoArticles,
    headerAd,
    sidebarAd,
    liveConfig,
  ] = await Promise.all([
    getPublicArticles({ isFeatured: true, limit: 1 }),
    getPublicArticles({ limit: 6 }),
    getPublicArticles({ categorySlug: 'kodagu', limit: 4 }),
    getPublicArticles({ categorySlug: 'karnataka', limit: 4 }),
    getPublicArticles({ categorySlug: 'photo-news', limit: 3 }),
    getPublicArticles({ categorySlug: 'video-news', limit: 3 }),
    getPublicActiveAd('header_banner'),
    getPublicActiveAd('sidebar_top'),
    getPublicYouTubeLive(),
  ]);

  const heroArticle = featuredArticles[0] || latestArticles[0];
  const secondaryStories = heroArticle
    ? latestArticles.filter((a) => a.id !== heroArticle.id).slice(0, 3)
    : [];
  const trendingStories = latestArticles.slice(3, 8);

  const hasAnyArticles = Boolean(heroArticle || latestArticles.length > 0);

  return (
    <div className="space-y-10">
      {/* 1. Header Banner Ad (if active) */}
      {headerAd && (
        <AdSlot placement="header_banner" ad={headerAd} locale={locale} />
      )}

      {/* 2. YouTube Live Banner (if active) */}
      {liveConfig && (
        <YouTubeLiveBanner config={liveConfig} locale={locale} embedPlayer />
      )}

      {!hasAnyArticles ? (
        /* Clean, professional empty state when newsroom has no published articles yet */
        <div className="text-center py-20 bg-white rounded-2xl border border-gray-100 p-8 shadow-xs">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary-50 text-primary-600 mb-4">
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">
            {locale === 'kn' ? 'ವಾರ್ತಾ — ಕೊಡಗಿನ ಧ್ವನಿ' : 'Vartha — The Voice of Kodagu'}
          </h2>
          <p className="text-gray-500 max-w-md mx-auto text-base leading-relaxed mb-6">
            {locale === 'kn'
              ? 'ಇತ್ತೀಚಿನ ಸುದ್ದಿಗಳು ಶೀಘ್ರದಲ್ಲೇ ಪ್ರಕಟವಾಗಲಿವೆ. ಸಂಪಾದಕೀಯ ವಿಭಾಗದಿಂದ ಪರಿಶೀಲಿಸಿದ ಅಧಿಕೃತ ವರದಿಗಳು ಇಲ್ಲಿ ಪ್ರಕಟಗೊಳ್ಳುತ್ತವೆ.'
              : 'Latest news will be published shortly. Verified editorial reports will appear here.'}
          </p>
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gray-100 text-gray-600 text-xs font-semibold">
            <span>{locale === 'kn' ? 'ಲೈವ್ ಸುದ್ದಿ ವ್ಯವಸ್ಥೆ ಸಿದ್ಧವಾಗಿದೆ' : 'Live News System Ready'}</span>
          </div>
        </div>
      ) : (
        <>
          {/* 3. Hero & Secondary Stories Section */}
          <section aria-label={t('top_stories')}>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Main Hero Story */}
              {heroArticle && (
                <div className="lg:col-span-8">
                  <ArticleCard article={heroArticle} variant="hero" locale={locale} />
                </div>
              )}

              {/* Secondary Lead Stories Column */}
              <div className="lg:col-span-4 flex flex-col justify-between space-y-4">
                <div className="flex items-center justify-between pb-2 border-b-2 border-primary-500">
                  <h3 className="text-base font-bold text-gray-900 uppercase tracking-wide">
                    {t('top_stories')}
                  </h3>
                  <span className="text-xs font-medium text-primary-600">
                    {t('latest_news')}
                  </span>
                </div>

                <div className="space-y-4 flex-1">
                  {secondaryStories.map((article) => (
                    <ArticleCard
                      key={article.id}
                      article={article}
                      variant="horizontal"
                      locale={locale}
                    />
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* 4. Kodagu Regional Focus Section ("ಕೊಡಗು ವಿಶೇಷ") */}
          <section className="bg-white rounded-2xl p-6 sm:p-8 border border-gray-100 shadow-sm">
            <div className="flex items-center justify-between pb-4 mb-6 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <span className="w-2.5 h-6 bg-accent-500 rounded-sm inline-block" />
                <h2 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">
                  {t('kodagu_special')}
                </h2>
              </div>
              <Link
                href={locale === 'en' ? '/en/category/kodagu' : '/category/kodagu'}
                className="text-xs sm:text-sm font-semibold text-primary-600 hover:text-primary-800 flex items-center gap-1"
              >
                <span>{t('view_all')}</span>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                </svg>
              </Link>
            </div>

            {/* Taluk Quick Tabs */}
            <div className="flex items-center gap-2 overflow-x-auto pb-4 mb-6 scrollbar-none text-xs">
              {[
                { slug: 'madikeri', label: locale === 'kn' ? 'ಮಡಿಕೇರಿ' : 'Madikeri' },
                { slug: 'virajpet', label: locale === 'kn' ? 'ವಿರಾಜಪೇಟೆ' : 'Virajpet' },
                { slug: 'somwarpet', label: locale === 'kn' ? 'ಸೋಮವಾರಪೇಟೆ' : 'Somwarpet' },
                { slug: 'kushalnagar', label: locale === 'kn' ? 'ಕುಶಾಲನಗರ' : 'Kushalnagar' },
                { slug: 'ponnampet', label: locale === 'kn' ? 'ಪೊನ್ನಂಪೇಟೆ' : 'Ponnampet' },
              ].map((taluk) => (
                <Link
                  key={taluk.slug}
                  href={locale === 'en' ? `/en/category/${taluk.slug}` : `/category/${taluk.slug}`}
                  className="px-3 py-1 rounded-full bg-gray-100 hover:bg-primary-50 hover:text-primary-700 font-medium text-gray-700 transition-colors whitespace-nowrap"
                >
                  {taluk.label}
                </Link>
              ))}
            </div>

            {/* Kodagu Stories Grid */}
            {kodaguArticles.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {kodaguArticles.map((article) => (
                  <ArticleCard key={article.id} article={article} variant="grid" locale={locale} />
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-500 italic py-4">
                {locale === 'kn'
                  ? 'ಕೊಡಗು ವಿಭಾಗದ ವಿಶೇಷ ವರದಿಗಳು ಶೀಘ್ರದಲ್ಲೇ ಬರಲಿವೆ.'
                  : 'Kodagu special reports will appear here.'}
              </p>
            )}
          </section>

          {/* 5. Two-Column News Beats Section (Karnataka News + Sidebar) */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left Column: Karnataka & General News (8 cols) */}
            <div className="lg:col-span-8 space-y-8">
              <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm">
                <div className="flex items-center justify-between pb-3 mb-5 border-b border-gray-100">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2 h-5 bg-primary-600 rounded-xs inline-block" />
                    <h3 className="text-xl font-bold text-gray-900">
                      {t('karnataka_news')}
                    </h3>
                  </div>
                  <Link
                    href={locale === 'en' ? '/en/category/karnataka' : '/category/karnataka'}
                    className="text-xs font-semibold text-primary-600 hover:underline"
                  >
                    {t('view_all')}
                  </Link>
                </div>

                {karnatakaArticles.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    {karnatakaArticles.map((article) => (
                      <ArticleCard
                        key={article.id}
                        article={article}
                        variant="lead"
                        locale={locale}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-gray-500 italic py-2">
                    {locale === 'kn' ? 'ವರದಿಗಳು ಲಭ್ಯವಿಲ್ಲ' : 'No articles available'}
                  </p>
                )}
              </div>
            </div>

            {/* Right Column: Sidebar (Trending & Ads) (4 cols) */}
            <div className="lg:col-span-4 space-y-6">
              {sidebarAd && (
                <AdSlot placement="sidebar_top" ad={sidebarAd} locale={locale} />
              )}

              {/* Trending Stories */}
              <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm">
                <div className="flex items-center gap-2 pb-3 mb-4 border-b border-gray-100">
                  <span className="w-2 h-5 bg-accent-500 rounded-xs inline-block" />
                  <h3 className="text-lg font-bold text-gray-900">
                    {t('trending')}
                  </h3>
                </div>

                <div className="space-y-1">
                  {trendingStories.map((article, idx) => (
                    <div key={article.id} className="flex items-start gap-3 py-2 border-b border-gray-50 last:border-0">
                      <span className="text-lg font-black text-primary-400 w-5 flex-shrink-0">
                        {idx + 1}
                      </span>
                      <ArticleCard
                        article={article}
                        variant="compact"
                        locale={locale}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* 6. Multimedia Section: Photo News & Video News */}
          {(photoArticles.length > 0 || videoArticles.length > 0) && (
            <section className="bg-gray-900 text-white rounded-2xl p-6 sm:p-8 shadow-md">
              <div className="flex items-center gap-2.5 mb-6">
                <span className="w-2 h-6 bg-accent-500 rounded-xs inline-block" />
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                  ಚಿತ್ರ & ವೀಡಿಯೊ ಸುದ್ದಿ / Multimedia
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {[...photoArticles, ...videoArticles].slice(0, 3).map((article) => (
                  <ArticleCard key={article.id} article={article} variant="grid" locale={locale} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
