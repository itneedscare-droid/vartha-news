import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { getBranding } from '@/lib/branding/config';
import {
  getPublicArticles,
  getPublicActiveAd,
  getPublicActivePoll,
  getPublicActiveLiveStories,
} from '@/lib/public-data';
import { ArticleCard } from '@/components/public/ArticleCard';
import { HeroFeaturedRotator } from '@/components/public/HeroFeaturedRotator';
import { AdSlot } from '@/components/public/AdSlot';
import { WeatherWidget } from '@/components/public/WeatherWidget';
import { MultimediaDesk } from '@/components/public/MultimediaDesk';
import { CitizenJournalismCTA } from '@/components/public/CitizenJournalismCTA';
import { PublicPollCard } from '@/components/public/polls/PublicPollCard';
import { ActiveLiveCoverageCard } from '@/components/public/live/ActiveLiveCoverageCard';

interface HomePageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: HomePageProps): Promise<Metadata> {
  const { locale } = await params;
  const branding = await getBranding();
  const isKn = locale === 'kn';

  const siteName = isKn ? branding.site_name_kn || 'ವಾರ್ತಾ' : branding.site_name_en || 'Vartha';
  const tagline = isKn ? branding.site_tagline_kn || 'ಕೊಡಗಿನ ಧ್ವನಿ' : branding.site_tagline_en || 'The Voice of Kodagu';
  const title = `${siteName} | ${isKn ? 'Vartha' : 'ವಾರ್ತಾ'}`;
  const description = `${tagline} - ${isKn ? 'The Voice of Kodagu' : 'ಕೊಡಗಿನ ಧ್ವನಿ'}`;

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://vartha-kappa.vercel.app';
  const canonicalUrl = locale === 'en' ? `${siteUrl}/en` : `${siteUrl}/`;

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
      languages: {
        kn: `${siteUrl}/`,
        en: `${siteUrl}/en`,
      },
    },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName,
      locale: isKn ? 'kn_IN' : 'en_US',
      type: 'website',
    },
  };
}

export default async function HomePage({
  params,
}: HomePageProps) {
  const { locale } = await params;
  const t = await getTranslations('common');
  const isKn = locale === 'kn';

  // Parallel server-side fetch of public news sections
  const [
    featuredArticles,
    latestArticles,
    kodaguArticles,
    karnatakaArticles,
    photoArticles,
    videoArticles,
    sidebarAd,
    homepageTopAd,
    homepageMiddleAd,
    homepageSidebarAd,
    mobileMiddleAd,
    activePoll,
    activeLiveStories,
  ] = await Promise.all([
    getPublicArticles({ isFeatured: true, limit: 5 }),
    getPublicArticles({ limit: 12 }),
    getPublicArticles({ categorySlug: 'kodagu', limit: 4 }),
    getPublicArticles({ categorySlug: 'karnataka', limit: 3 }),
    getPublicArticles({ categorySlug: 'photo-news', limit: 1 }),
    getPublicArticles({ categorySlug: 'video-news', limit: 1 }),
    getPublicActiveAd('sidebar_top'),
    getPublicActiveAd('homepage_top'),
    getPublicActiveAd('homepage_middle'),
    getPublicActiveAd('homepage_sidebar'),
    getPublicActiveAd('mobile_middle'),
    getPublicActivePoll(),
    getPublicActiveLiveStories({ status: 'live', limit: 1 }),
  ]);

  const activeLiveStory = activeLiveStories[0] || null;

  // Deduplicate rendered advertisements on homepage
  const renderedAdIds = new Set<string>();

  const isHomepageTopEligible = Boolean(homepageTopAd && !renderedAdIds.has(homepageTopAd.id));
  if (isHomepageTopEligible && homepageTopAd?.id) {
    renderedAdIds.add(homepageTopAd.id);
  }

  const isSidebarTopEligible = Boolean(sidebarAd && !renderedAdIds.has(sidebarAd.id));
  if (isSidebarTopEligible && sidebarAd?.id) {
    renderedAdIds.add(sidebarAd.id);
  }

  const isHomepageSidebarEligible = Boolean(
    homepageSidebarAd && !renderedAdIds.has(homepageSidebarAd.id)
  );
  if (isHomepageSidebarEligible && homepageSidebarAd?.id) {
    renderedAdIds.add(homepageSidebarAd.id);
  }

  const isHomepageMiddleEligible = Boolean(
    homepageMiddleAd && !renderedAdIds.has(homepageMiddleAd.id)
  );
  if (isHomepageMiddleEligible && homepageMiddleAd?.id) {
    renderedAdIds.add(homepageMiddleAd.id);
  }

  const isMobileMiddleEligible = Boolean(
    mobileMiddleAd && !renderedAdIds.has(mobileMiddleAd.id)
  );
  if (isMobileMiddleEligible && mobileMiddleAd?.id) {
    renderedAdIds.add(mobileMiddleAd.id);
  }

  const effectiveHomepageTopAd = isHomepageTopEligible ? homepageTopAd : null;
  const effectiveSidebarAd = isSidebarTopEligible ? sidebarAd : null;
  const effectiveHomepageSidebarAd = isHomepageSidebarEligible ? homepageSidebarAd : null;
  const effectiveHomepageMiddleAd = isHomepageMiddleEligible ? homepageMiddleAd : null;
  const effectiveMobileMiddleAd = isMobileMiddleEligible ? mobileMiddleAd : null;

  const featuredIds = new Set(featuredArticles.map((a) => a.id));
  const fallbackHero = featuredArticles[0] || latestArticles[0];

  const subStoryArticles = latestArticles
    .filter((a) => !featuredIds.has(a.id) && a.id !== fallbackHero?.id)
    .slice(0, 2);

  const subStories = subStoryArticles.map((story, idx) => ({
    ...story,
    borderAccentColor: idx === 0 ? '#a1000c' : '#1e3a8a',
  }));

  const trendingStories = latestArticles
    .filter((a) => !featuredIds.has(a.id) && a.id !== fallbackHero?.id && !subStoryArticles.some((s) => s.id === a.id))
    .slice(0, 4)
    .map((story, idx) => ({
      ...story,
      rank: idx + 1,
    }));

  const talukTabs = [
    { slug: 'kodagu', label: isKn ? 'ಎಲ್ಲಾ ತಾಲೂಕುಗಳು' : 'All Taluks' },
    { slug: 'madikeri', label: isKn ? 'ಮಡಿಕೇರಿ' : 'Madikeri' },
    { slug: 'virajpet', label: isKn ? 'ವಿರಾಜಪೇಟೆ' : 'Virajpet' },
    { slug: 'somwarpet', label: isKn ? 'ಸೋಮವಾರಪೇಟೆ' : 'Somwarpet' },
    { slug: 'kushalnagar', label: isKn ? 'ಕುಶಾಲನಗರ' : 'Kushalnagar' },
    { slug: 'ponnampet', label: isKn ? 'ಪೊನ್ನಂಪೇಟೆ' : 'Ponnampet' },
  ];

  const hasAnyArticles = Boolean(fallbackHero || latestArticles.length > 0 || featuredArticles.length > 0);

  return (
    <div className="space-y-10">
      {!hasAnyArticles ? (
        /* Editorial empty state */
        <div className="text-center py-20 bg-white rounded-xs border border-[#e5e2df] p-8 shadow-xs">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-[#a1000c]/10 text-[#a1000c] mb-4">
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z" />
            </svg>
          </div>
          <h2 className="font-serif-kn text-2xl font-bold text-[#1a1a1a] mb-2">
            {isKn ? 'ವಾರ್ತಾ — ಕೊಡಗಿನ ಧ್ವನಿ' : 'Vartha — The Voice of Kodagu'}
          </h2>
          <p className="font-serif-kn text-[#5c5b59] max-w-md mx-auto text-base leading-relaxed mb-6">
            {isKn
              ? 'ಇತ್ತೀಚಿನ ಸುದ್ದಿಗಳು ಶೀಘ್ರದಲ್ಲೇ ಪ್ರಕಟವಾಗಲಿವೆ. ಸಂಪಾದಕೀಯ ವಿಭಾಗದಿಂದ ಪರಿಶೀಲಿಸಿದ ಅಧಿಕೃತ ವರದಿಗಳು ಇಲ್ಲಿ ಪ್ರಕಟಗೊಳ್ಳುತ್ತವೆ.'
              : 'Latest news will be published shortly. Verified editorial reports will appear here.'}
          </p>
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xs bg-[#f5f3f1] text-[#1a1a1a] text-xs font-semibold border border-[#e5e2df]">
            <span>{isKn ? 'ಲೈವ್ ಸುದ್ದಿ ವ್ಯವಸ್ಥೆ ಸಿದ್ಧವಾಗಿದೆ' : 'Live News System Ready'}</span>
          </div>
        </div>
      ) : (
        <>
          {/* Homepage Top Banner (970x250) */}
          {effectiveHomepageTopAd && (
            <AdSlot
              placement="homepage_top"
              ad={effectiveHomepageTopAd}
              locale={locale}
              className="mb-6"
            />
          )}

          {/* Active Live Event Coverage Banner */}
          {activeLiveStory && (
            <ActiveLiveCoverageCard story={activeLiveStory} locale={locale} />
          )}

          {/* 3. Hero & Trending Rail 12-Column Grid */}
          <section aria-label={t('top_stories')} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Column (8 cols): Dominant Lead Story + 2 Sub-Stories */}
            <div className="lg:col-span-8 flex flex-col gap-4">
              <HeroFeaturedRotator
                articles={featuredArticles}
                fallbackArticle={latestArticles[0] || null}
                locale={locale}
              />

              {/* Sub-Stories Split Grid (2-columns) */}
              {subStories.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {subStories.map((story) => (
                    <ArticleCard
                      key={story.id}
                      article={story}
                      variant="lead"
                      locale={locale}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Right Column (4 cols): Trending Wire + Ad Slot + Weather */}
            <aside className="lg:col-span-4 flex flex-col gap-4">
              {/* Trending Wire Module */}
              <div className="bg-white p-4 sm:p-5 rounded-xs shadow-xs border border-[#e5e2df]">
                <div className="flex items-center justify-between pb-2 border-b-2 border-[#a1000c]">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#c81e1e] animate-pulse motion-reduce:animate-none" />
                    <h2 className="font-serif-kn text-[19px] sm:text-[20px] font-bold text-[#1a1a1a] tracking-tight">
                      {isKn ? 'ತಾಜಾ & ಟ್ರೆಂಡಿಂಗ್ ಸುದ್ದಿ' : 'Trending Wire'}
                    </h2>
                  </div>
                  <span className="text-[10px] text-[#5c5b59] font-sans font-bold tracking-widest uppercase">
                    LATEST WIRE
                  </span>
                </div>

                {/* Trending Wire Ranked List */}
                <div className="divide-y divide-[#e5e2df]">
                  {trendingStories.map((item) => (
                    <ArticleCard
                      key={item.id}
                      article={item}
                      variant="compact"
                      locale={locale}
                    />
                  ))}
                </div>

                {/* Bottom Live Updates Pill */}
                <div className="mt-3 pt-2.5 border-t border-[#e5e2df] flex items-center justify-between text-[11px]">
                  <span className="text-[#5c5b59] flex items-center gap-1.5 font-medium">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping motion-reduce:animate-none absolute inline-flex h-full w-full rounded-full bg-[#dc2626] opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-[#dc2626]" />
                    </span>
                    <span>{isKn ? 'ಲೈವ್ ನ್ಯೂಸ್‌ಫೀಡ್ ಆಟೋ-ಅಪ್‌ಡೇಟ್' : 'Live Auto-Updating Wire'}</span>
                  </span>
                  <Link
                    href={locale === 'en' ? '/en/category/kodagu' : '/category/kodagu'}
                    className="text-[#a1000c] hover:underline font-bold flex items-center gap-0.5"
                  >
                    <span>{isKn ? 'ಎಲ್ಲಾ ತಾಜಾ ಸುದ್ದಿ' : 'All Wire News'}</span>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                    </svg>
                  </Link>
                </div>
              </div>

              {/* Sidebar Ad Slot (300x250) */}
              {effectiveSidebarAd ? (
                <AdSlot placement="sidebar_top" ad={effectiveSidebarAd} locale={locale} />
              ) : (
                /* Stitch Editorial Fallback Ad Block */
                <div className="w-full bg-[#f5f3f1] rounded-xs p-4 flex flex-col items-center justify-between text-center min-h-[290px] border border-[#e5e2df] shadow-xs">
                  <div className="w-full flex items-center justify-between text-[10px] text-[#5c5b59] uppercase tracking-widest">
                    <span>{isKn ? 'ಜಾಹೀರಾತು • ADVERTISEMENT' : 'ADVERTISEMENT'}</span>
                    <svg className="w-3.5 h-3.5 text-[#5c5b59]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>

                  <div className="w-full bg-white p-4 rounded-xs my-2 flex flex-col items-center border border-[#e5e2df] shadow-xs">
                    <div className="w-12 h-12 rounded-full bg-[#94231d]/10 flex items-center justify-center text-[#94231d] mb-2">
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M18 8h1a4 4 0 010 8h-1M2 8h16v9a4 4 0 01-4 4H6a4 4 0 01-4-4V8zM6 1v3M10 1v3M14 1v3" />
                      </svg>
                    </div>
                    <span className="text-[10px] font-bold text-[#5c5b59] uppercase tracking-wider">
                      {isKn ? 'ಕೊಡಗು ಕಾಫಿ ಬೆಳೆಗಾರರ ಸಂಘ' : 'Kodagu Coffee Growers'}
                    </span>
                    <h4 className="font-serif-kn text-[16px] text-[#1a1a1a] font-bold mt-1 leading-snug">
                      {isKn ? 'ಪ್ರಾಕೃತಿಕ ಶುದ್ಧ ಕೊಡಗು ಅರೇಬಿಕಾ ಕಾಫಿ' : 'Pure Estate Arabica Coffee From Kodagu'}
                    </h4>
                    <p className="font-serif-kn text-[12px] leading-relaxed text-[#5c5b59] mt-1">
                      {isKn
                        ? 'ತೋಟಗಳಿಂದ ನೇರವಾಗಿ ನಿಮ್ಮ ಮನೆಗೆ ತಾಜಾ ಪರಿಮಳದ ಅಸಲಿ ಕಾಫಿ ಪುಡಿ ಲಭ್ಯ.'
                        : 'Fresh estate-roasted premium coffee delivered direct to your door.'}
                    </p>
                    <a
                      href="tel:08272228899"
                      className="mt-3 px-4 py-1.5 bg-[#94231d] text-white text-[11px] font-bold rounded-xs uppercase tracking-wider hover:bg-[#a1000c] active:scale-[0.98] transition-all shadow-xs"
                    >
                      {isKn ? 'ಆರ್ಡರ್ ಮಾಡಲು ಕರೆ ಮಾಡಿ' : 'Order Now'}
                    </a>
                  </div>

                  <span className="text-[10px] text-[#8c8784] font-medium">
                    {isKn ? 'ಸ್ಥಳೀಯ ರೈತರು & ಉದ್ಯಮಗಳಿಗೆ ಪ್ರೋತ್ಸಾಹ' : 'Supporting Local Growers & News'}
                  </span>
                </div>
              )}

              {/* Active Public Opinion Poll Card */}
              {activePoll && (
                <PublicPollCard poll={activePoll} locale={locale} compact={true} />
              )}

              {/* Homepage Secondary Sidebar Ad Slot (300x250) */}
              {effectiveHomepageSidebarAd && (
                <AdSlot
                  placement="homepage_sidebar"
                  ad={effectiveHomepageSidebarAd}
                  locale={locale}
                />
              )}

              {/* Kodagu Weather Widget */}
              <WeatherWidget locale={locale} />
            </aside>
          </section>

          {/* 4. Kodagu Regional Focus & Local Taluks Section */}
          <section id="kodagu-section" className="w-full pb-2 sm:pb-4" aria-label={t('kodagu_special')}>
            <div className="bg-white p-4 sm:p-6 rounded-xs shadow-xs border border-[#e5e2df]">
              {/* Section Header with Taluk Filter Tabs */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b-2 border-[#1a1a1a]">
                <div className="flex items-center gap-3">
                  <div className="w-2.5 h-7 bg-[#a1000c] rounded-xs shrink-0" />
                  <div>
                    <h2 className="font-serif-kn text-[22px] sm:text-[24px] text-[#1a1a1a] font-bold tracking-tight leading-none">
                      {isKn ? 'ಕೊಡಗು ವಿಶೇಷ ವರದಿಗಳು' : 'Kodagu Regional Focus'}
                    </h2>
                    <span className="text-[10px] sm:text-[11px] text-[#5c5b59] font-medium block mt-1 uppercase tracking-wider">
                      KODAGU DISTRICT REGIONAL FOCUS &amp; LOCAL TALUK NETWORK
                    </span>
                  </div>
                </div>

                {/* Taluk Filter Tabs */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 md:pb-0">
                  {talukTabs.map((tab) => {
                    const href = locale === 'en' ? `/en/category/${tab.slug}` : `/category/${tab.slug}`;
                    return (
                      <Link
                        key={tab.slug}
                        href={href}
                        className="px-3 py-1.5 rounded-xs text-[11px] font-bold transition-all shrink-0 bg-[#f5f3f1] hover:bg-[#ebe8e5] text-[#1a1a1a] border border-[#e5e2df]"
                      >
                        {tab.label}
                      </Link>
                    );
                  })}
                </div>
              </div>

              {/* 4-Column Local News Grid */}
              {kodaguArticles.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-6">
                  {kodaguArticles.map((article) => (
                    <ArticleCard key={article.id} article={article} variant="grid" locale={locale} />
                  ))}
                </div>
              ) : (
                <p className="text-sm font-serif-kn text-[#5c5b59] italic py-6 text-center">
                  {isKn
                    ? 'ಕೊಡಗು ವಿಭಾಗದ ವಿಶೇಷ ವರದಿಗಳು ಶೀಘ್ರದಲ್ಲೇ ಬರಲಿವೆ.'
                    : 'Kodagu special reports will appear here.'}
                </p>
              )}
            </div>
          </section>

          {/* Homepage Middle & Mobile Middle Ad Placements */}
          {effectiveHomepageMiddleAd && (
            <AdSlot
              placement="homepage_middle"
              ad={effectiveHomepageMiddleAd}
              locale={locale}
              className={effectiveMobileMiddleAd ? 'hidden sm:flex my-8' : 'my-8'}
            />
          )}
          {effectiveMobileMiddleAd && (
            <AdSlot
              placement="mobile_middle"
              ad={effectiveMobileMiddleAd}
              locale={locale}
              className="sm:hidden my-6"
            />
          )}

          {/* 5. Multimedia Desk (Dark Section) */}
          <MultimediaDesk
            videoArticle={videoArticles[0]}
            photoArticle={photoArticles[0]}
            locale={locale}
          />

          {/* 6. Karnataka & National Developments (3-Column Grid) */}
          <section id="state-national-section" className="w-full pb-2 sm:pb-4" aria-label={t('karnataka_news')}>
            <div className="bg-white p-4 sm:p-6 rounded-xs shadow-xs border border-[#e5e2df]">
              {/* Section Header */}
              <div className="flex items-center justify-between pb-4 border-b-2 border-[#a1000c] mb-6">
                <div className="flex items-center gap-3">
                  <div className="w-2.5 h-7 bg-[#a1000c] rounded-xs shrink-0" />
                  <div>
                    <h2 className="font-serif-kn text-[22px] sm:text-[24px] text-[#1a1a1a] font-bold tracking-tight leading-none">
                      {isKn ? 'ಕರ್ನಾಟಕ & ರಾಷ್ಟ್ರ' : 'Karnataka & National Developments'}
                    </h2>
                    <span className="text-[10px] sm:text-[11px] text-[#5c5b59] font-medium block mt-1 uppercase tracking-wider">
                      STATE POLICY, INFRASTRUCTURE &amp; NATIONAL DEVELOPMENTS
                    </span>
                  </div>
                </div>

                <Link
                  href={locale === 'en' ? '/en/category/karnataka' : '/category/karnataka'}
                  className="text-[11px] text-[#a1000c] hover:underline font-bold uppercase tracking-wider flex items-center gap-1"
                >
                  <span>{isKn ? 'ರಾಜ್ಯದ ಎಲ್ಲಾ ಸುದ್ದಿಗಳು' : 'All State News'}</span>
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                  </svg>
                </Link>
              </div>

              {/* 3-Column Clean Card Grid */}
              {karnatakaArticles.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
                  {karnatakaArticles.map((article) => (
                    <ArticleCard
                      key={article.id}
                      article={article}
                      variant="grid"
                      locale={locale}
                    />
                  ))}
                </div>
              ) : (
                <p className="text-sm font-serif-kn text-[#5c5b59] italic py-4 text-center">
                  {isKn ? 'ವರದಿಗಳು ಶೀಘ್ರದಲ್ಲೇ ಲಭ್ಯವಾಗಲಿವೆ' : 'Articles will appear here shortly.'}
                </p>
              )}
            </div>
          </section>

          {/* 7. Citizen Journalism Callout Section */}
          <CitizenJournalismCTA locale={locale} />
        </>
      )}
    </div>
  );
}
