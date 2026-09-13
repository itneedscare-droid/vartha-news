import React from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';
import { getPublicLiveStoryBySlug, getPublicLiveStoryUpdates } from '@/lib/public-data';
import { getBranding } from '@/lib/branding/config';
import { formatDate } from '@vartha/shared';
import { SocialShareButtons } from '@/components/public/SocialShareButtons';
import { PublicLiveTimeline } from '@/components/public/live/PublicLiveTimeline';
import { LiveStoryJsonLd } from '@/components/public/live/LiveStoryJsonLd';

interface LiveStoryPageProps {
  params: Promise<{ locale: string; slug: string }>;
}

export async function generateMetadata({ params }: LiveStoryPageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const [story, branding] = await Promise.all([
    getPublicLiveStoryBySlug(slug),
    getBranding(),
  ]);

  if (!story) {
    return {
      title: locale === 'kn' ? 'ಲೈವ್ ಸ್ಟೋರಿ ಲಭ್ಯವಿಲ್ಲ | ವಾರ್ತಾ' : 'Live Story Not Found | Vartha',
    };
  }

  const isKn = locale !== 'en';
  const siteName = isKn ? branding.site_name_kn || 'ವಾರ್ತಾ' : branding.site_name_en || 'Vartha';
  const pageTitle = `${story.title_kn} | ${isKn ? 'ಲೈವ್ ಕವರೇಜ್' : 'Live Coverage'} | ${siteName}`;
  const pageDescription = story.description_kn || story.title_kn;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const canonicalUrl = `${siteUrl}${locale === 'en' ? `/en/live/${slug}` : `/live/${slug}`}`;

  return {
    title: pageTitle,
    description: pageDescription,
    alternates: {
      canonical: canonicalUrl,
      languages: {
        kn: `${siteUrl}/live/${slug}`,
        en: `${siteUrl}/en/live/${slug}`,
      },
    },
    openGraph: {
      title: story.title_kn,
      description: pageDescription,
      url: canonicalUrl,
      siteName,
      locale: isKn ? 'kn_IN' : 'en_US',
      type: 'article',
      publishedTime: story.published_at || story.created_at,
      images: story.thumbnail_url ? [{ url: story.thumbnail_url }] : [],
    },
    twitter: {
      card: 'summary_large_image',
      title: story.title_kn,
      description: pageDescription,
      images: story.thumbnail_url ? [story.thumbnail_url] : [],
    },
  };
}

export default async function PublicLiveStoryPage({ params }: LiveStoryPageProps) {
  const { locale, slug } = await params;
  const isKn = locale !== 'en';

  const [story, branding] = await Promise.all([
    getPublicLiveStoryBySlug(slug),
    getBranding(),
  ]);

  // Strict boundary: Only live, closed, or archived live stories are visible to the public
  if (!story || !['live', 'closed', 'archived'].includes(story.status)) {
    notFound();
  }

  const updates = await getPublicLiveStoryUpdates(story.id, { limit: 150 });

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const canonicalUrl = `${siteUrl}${locale === 'en' ? `/en/live/${slug}` : `/live/${slug}`}`;

  const categoryName = story.category
    ? isKn
      ? story.category.name_kn
      : story.category.name_en || story.category.name_kn
    : null;

  const categoryUrl = story.category
    ? locale === 'en'
      ? `/en/category/${story.category.slug}`
      : `/category/${story.category.slug}`
    : null;

  const publishedDateFormatted = story.published_at || story.created_at
    ? formatDate(story.published_at || story.created_at, locale, {
        formatStyle: 'long',
        includeTime: true,
        useKannadaNumerals: false, // Strict Western numerals policy
      })
    : '';

  const isCurrentlyLive = story.status === 'live';
  const siteName = isKn ? branding.site_name_kn || 'ವಾರ್ತಾ' : branding.site_name_en || 'Vartha';

  return (
    <>
      <LiveStoryJsonLd
        url={canonicalUrl}
        title={story.title_kn}
        description={story.description_kn || story.title_kn}
        images={story.thumbnail_url ? [story.thumbnail_url] : []}
        startsAt={story.starts_at}
        endsAt={story.ends_at || story.closed_at}
        publishedAt={story.published_at || story.created_at}
        updatedAt={story.updated_at}
        publisherName={siteName}
        locale={locale}
        categoryName={categoryName}
        categoryUrl={categoryUrl}
        updates={updates}
      />
      <article className="max-w-4xl mx-auto my-4 bg-white p-5 sm:p-8 md:p-10 rounded-xs shadow-xs border border-[#e5e2df]">
      {/* 1. Category & Live Eyebrow */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-[#e5e2df]">
        <nav className="flex items-center gap-2 text-xs font-semibold text-[#5c5b59]" aria-label="Breadcrumb">
          <Link href={locale === 'en' ? '/en' : '/'} className="hover:text-[#a1000c] transition-colors">
            {isKn ? 'ಮುಖಪುಟ' : 'Home'}
          </Link>
          <span>/</span>
          <span className="text-[#a1000c] font-bold uppercase">
            {isKn ? 'ಲೈವ್ ಕವರೇಜ್' : 'Live Coverage'}
          </span>
          {categoryName && categoryUrl && (
            <>
              <span>/</span>
              <Link href={categoryUrl} className="text-[#5c5b59] hover:underline">
                {categoryName}
              </Link>
            </>
          )}
        </nav>

        <div className="flex items-center gap-2">
          {isCurrentlyLive ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xs bg-[#dc2626] text-white text-xs font-bold uppercase tracking-wider shadow-xs animate-pulse">
              <span className="w-2 h-2 rounded-full bg-white" />
              <span>{isKn ? '🔴 ಲೈವ್' : '🔴 LIVE'}</span>
            </span>
          ) : story.status === 'closed' ? (
            <span className="px-3 py-1 rounded-xs bg-amber-600 text-white text-xs font-bold uppercase tracking-wider shadow-xs">
              {isKn ? 'ಮುಕ್ತಾಯಗೊಂಡಿದೆ' : 'EVENT CONCLUDED'}
            </span>
          ) : (
            <span className="px-3 py-1 rounded-xs bg-gray-600 text-white text-xs font-bold uppercase tracking-wider shadow-xs">
              {isKn ? 'ಸಂಗ್ರಹಿತ' : 'ARCHIVED'}
            </span>
          )}

          {categoryName && (
            <span className="px-2.5 py-1 rounded-xs bg-[#a1000c] text-white text-[11px] font-bold uppercase tracking-wider">
              {categoryName}
            </span>
          )}
        </div>
      </div>

      {/* 2. Story Headline & Dek */}
      <header className="mb-6 space-y-3">
        <h1 className="font-serif-kn text-2xl sm:text-3xl md:text-4xl font-bold text-[#1a1a1a] tracking-tight leading-[1.28]">
          {story.title_kn}
        </h1>

        {story.title_en && (
          <p className="text-base sm:text-lg text-[#5c5b59] font-normal leading-relaxed">
            {story.title_en}
          </p>
        )}

        <div className="font-serif-kn text-sm sm:text-base text-[#2c2b29] leading-relaxed bg-[#fdfbf9] p-4 rounded-xs border-l-4 border-[#a1000c]">
          {story.description_kn}
        </div>

        {/* 3. Byline & Timestamps (Western Numerals Strictly Enforced) */}
        <div className="flex flex-wrap items-center justify-between gap-4 py-3 border-y border-[#e5e2df] text-xs text-[#5c5b59]">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[#1a1a1a]">ವಾರ್ತಾ ಲೈವ್ ಡೆಸ್ಕ್</span>
            <span>•</span>
            <span className="font-mono">{publishedDateFormatted}</span>
          </div>

          {/* Social Share Controls */}
          <SocialShareButtons
            url={canonicalUrl}
            title={story.title_kn}
          />
        </div>
      </header>

      {/* 4. Realtime Public Timeline */}
      <PublicLiveTimeline
        storyId={story.id}
        initialUpdates={updates}
        locale={locale}
        storyStatus={story.status}
      />
    </article>
    </>
  );
}
