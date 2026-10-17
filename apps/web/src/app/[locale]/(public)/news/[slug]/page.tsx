import React from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';
import {
  getPublicArticleBySlug,
  getPublicArticles,
  getPublicActiveAd,
  getPublicArticleCorrections,
} from '@/lib/public-data';
import { getBranding } from '@/lib/branding/config';
import { formatDate, formatTimeAgo } from '@vartha/shared';
import { TiptapContentRenderer } from '@/components/public/TiptapContentRenderer';
import { NewsArticleJsonLd } from '@/components/public/NewsArticleJsonLd';
import { SocialShareButtons } from '@/components/public/SocialShareButtons';
import { ArticleCard } from '@/components/public/ArticleCard';
import { AdSlot } from '@/components/public/AdSlot';
import { NewsImage } from '@/components/public/NewsImage';

interface ArticlePageProps {
  params: Promise<{ locale: string; slug: string }>;
}

export async function generateMetadata({ params }: ArticlePageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const [article, branding] = await Promise.all([
    getPublicArticleBySlug(slug, locale),
    getBranding(),
  ]);

  if (!article) {
    return {
      title: locale === 'kn' ? 'ಸುದ್ದಿ ಲಭ್ಯವಿಲ್ಲ | ವಾರ್ತಾ' : 'Article Not Found | Vartha',
    };
  }

  const siteName = locale === 'kn' ? branding.site_name_kn || 'ವಾರ್ತಾ' : branding.site_name_en || 'Vartha';
  const pageTitle = `${article.seo_title || article.title} | ${siteName}`;
  const pageDescription = article.seo_description || article.excerpt || article.title;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const canonicalUrl = `${siteUrl}${locale === 'en' ? `/en/news/${slug}` : `/news/${slug}`}`;

  return {
    title: pageTitle,
    description: pageDescription,
    alternates: {
      canonical: canonicalUrl,
      languages: {
        kn: `${siteUrl}/news/${slug}`,
        en: `${siteUrl}/en/news/${slug}`,
      },
    },
    openGraph: {
      title: article.title,
      description: pageDescription,
      url: canonicalUrl,
      siteName: siteName,
      locale: locale === 'kn' ? 'kn_IN' : 'en_US',
      type: 'article',
      publishedTime: article.published_at || undefined,
      authors: article.author ? [article.author.full_name] : undefined,
      images: article.thumbnail_url ? [{ url: article.thumbnail_url }] : [],
    },
    twitter: {
      card: 'summary_large_image',
      title: article.title,
      description: pageDescription,
      images: article.thumbnail_url ? [article.thumbnail_url] : [],
    },
  };
}

export default async function ArticleDetailPage({ params }: ArticlePageProps) {
  const { locale, slug } = await params;

  const [article, branding] = await Promise.all([
    getPublicArticleBySlug(slug, locale),
    getBranding(),
  ]);

  // Strict RLS & Status Boundary: if article is not published or deleted, return 404
  if (!article) {
    notFound();
  }

  const categorySlug = article.category?.slug;
  const [
    relatedArticles,
    inlineAd,
    articleTopAd,
    articleMiddleAd,
    articleBottomAd,
    publicCorrections,
  ] = await Promise.all([
    categorySlug
      ? getPublicArticles({ categorySlug, limit: 4, excludeId: article.id })
      : Promise.resolve([]),
    getPublicActiveAd('in_feed'),
    getPublicActiveAd('article_top'),
    getPublicActiveAd('article_middle'),
    getPublicActiveAd('article_bottom'),
    getPublicArticleCorrections(article.id),
  ]);

  // Deduplicate ads across slots so no advertisement is ever rendered twice on the same page
  const renderedAdIds = new Set<string>();

  const isTopAdEligible = Boolean(articleTopAd && !renderedAdIds.has(articleTopAd.id));
  if (isTopAdEligible && articleTopAd) {
    renderedAdIds.add(articleTopAd.id);
  }

  const isMiddleAdEligible = Boolean(articleMiddleAd && !renderedAdIds.has(articleMiddleAd.id));
  if (isMiddleAdEligible && articleMiddleAd) {
    renderedAdIds.add(articleMiddleAd.id);
  }

  const isInlineAdEligible = Boolean(inlineAd && !renderedAdIds.has(inlineAd.id));
  if (isInlineAdEligible && inlineAd) {
    renderedAdIds.add(inlineAd.id);
  }

  const isBottomAdEligible = Boolean(articleBottomAd && !renderedAdIds.has(articleBottomAd.id));
  if (isBottomAdEligible && articleBottomAd) {
    renderedAdIds.add(articleBottomAd.id);
  }

  const middleAdSlot = isMiddleAdEligible && articleMiddleAd ? (
    <AdSlot placement="article_middle" ad={articleMiddleAd} locale={locale} className="my-8" />
  ) : null;

  const siteName = locale === 'kn' ? branding.site_name_kn || 'ವಾರ್ತಾ' : branding.site_name_en || 'Vartha';
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const articleCanonicalUrl = `${siteUrl}${locale === 'en' ? `/en/news/${slug}` : `/news/${slug}`}`;

  const categoryName = article.category
    ? locale === 'kn'
      ? article.category.name_kn
      : article.category.name_en || article.category.name_kn
    : null;

  const categoryUrl = article.category
    ? locale === 'en'
      ? `/en/category/${article.category.slug}`
      : `/category/${article.category.slug}`
    : null;

  const authorName = article.author
    ? locale === 'kn'
      ? article.author.display_name_kn || article.author.full_name
      : article.author.display_name_en || article.author.full_name
    : 'ವಾರ್ತಾ ಬ್ಯೂರೋ';

  const publishedDateFormatted = article.published_at
    ? formatDate(article.published_at, locale, {
        formatStyle: 'long',
        includeTime: true,
        useKannadaNumerals: false,
      })
    : '';

  const timeAgo = article.published_at
    ? formatTimeAgo(article.published_at, locale, { useKannadaNumerals: false })
    : '';

  return (
    <article className="max-w-4xl mx-auto my-4 bg-white p-5 sm:p-8 md:p-10 rounded-xs shadow-xs border border-[#e5e2df]">
      {/* 1. SEO Structured Data JSON-LD */}
      <NewsArticleJsonLd
        url={articleCanonicalUrl}
        title={article.title}
        description={article.excerpt || article.title}
        images={article.thumbnail_url ? [article.thumbnail_url] : []}
        datePublished={article.published_at || new Date().toISOString()}
        dateModified={article.published_at || new Date().toISOString()}
        authorName={authorName}
        publisherName={siteName}
        publisherLogoUrl={branding.logo_url}
        categoryName={categoryName || undefined}
        categoryUrl={categoryUrl ? `${siteUrl}${categoryUrl}` : undefined}
        locale={locale}
      />

      {/* 2. Category Breadcrumb & Eyebrow */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-[#e5e2df]">
        {categoryName && categoryUrl && (
          <nav className="flex items-center gap-2 text-xs font-semibold text-[#5c5b59]" aria-label="Breadcrumb">
            <Link href={locale === 'en' ? '/en' : '/'} className="hover:text-[#a1000c] transition-colors">
              {locale === 'kn' ? 'ಮುಖಪುಟ' : 'Home'}
            </Link>
            <span>/</span>
            <Link href={categoryUrl} className="text-[#a1000c] hover:underline uppercase tracking-wide font-bold">
              {categoryName}
            </Link>
            {article.location_name && (
              <>
                <span>/</span>
                <span className="text-[#5c5b59] font-normal">{article.location_name}</span>
              </>
            )}
          </nav>
        )}

        <div className="flex items-center gap-2">
          {article.is_breaking && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-xs bg-[#dc2626] text-white text-[10px] sm:text-[11px] font-bold uppercase tracking-wider shadow-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse motion-reduce:animate-none" />
              {locale === 'kn' ? 'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್' : 'BREAKING NEWS'}
            </span>
          )}
          <span className="px-2.5 py-0.5 rounded-xs bg-[#a1000c] text-white text-[10px] sm:text-[11px] font-bold uppercase tracking-wider">
            {categoryName || (locale === 'kn' ? 'ವಿಶೇಷ ವರದಿ' : 'SPECIAL REPORT')}
          </span>
        </div>
      </div>

      {/* Article Top Ad Slot (if active) */}
      {isTopAdEligible && articleTopAd && (
        <AdSlot placement="article_top" ad={articleTopAd} locale={locale} className="my-4" />
      )}

      {/* 3. Article Title & Subtitle */}
      <header className="mb-6">
        <h1 className="font-serif-kn text-2xl sm:text-4xl md:text-[42px] font-bold text-[#1a1a1a] tracking-tight leading-[1.28] mb-3">
          {article.title}
        </h1>

        {article.subtitle && (
          <p className="font-serif-kn text-base sm:text-lg text-[#5c5b59] font-medium leading-relaxed mb-4">
            {article.subtitle}
          </p>
        )}

        {/* 4. Author Byline & Timestamps (Western Numerals Strictly Enforced) */}
        <div className="flex flex-wrap items-center justify-between gap-4 py-3.5 border-y border-[#e5e2df] text-xs sm:text-sm text-[#5c5b59]">
          <div className="flex items-center gap-3">
            {article.author?.avatar_url ? (
              <div className="relative w-10 h-10 rounded-full overflow-hidden shrink-0 border border-[#e5e2df]">
                <NewsImage
                  src={article.author.avatar_url}
                  alt={authorName}
                  width={40}
                  height={40}
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <div className="w-10 h-10 rounded-full bg-[#a1000c]/10 text-[#a1000c] font-bold flex items-center justify-center text-sm border border-[#a1000c]/20">
                {authorName.charAt(0)}
              </div>
            )}
            <div>
              <div className="font-bold text-[#1a1a1a] text-sm sm:text-base">{authorName}</div>
              <div className="text-[11px] sm:text-xs text-[#5c5b59] flex flex-wrap items-center gap-2 mt-0.5">
                <span>{publishedDateFormatted}</span>
                {timeAgo && (
                  <>
                    <span>•</span>
                    <span className="text-[#a1000c] font-semibold">{timeAgo}</span>
                  </>
                )}
                {article.read_time_minutes && (
                  <>
                    <span>•</span>
                    <span>{article.read_time_minutes} {locale === 'kn' ? 'ನಿಮಿಷ ಓದು' : 'min read'}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Social Share Bar */}
          <SocialShareButtons url={articleCanonicalUrl} title={article.title} />
        </div>
      </header>

      {/* 5. Bilingual Toggle Banner (if translation available) */}
      {article.has_translation && (
        <div className="my-4 p-3.5 bg-[#f5f3f1] border border-[#e5e2df] rounded-xs flex items-center justify-between text-xs sm:text-sm">
          <span className="text-[#1a1a1a] font-medium font-serif-kn">
            {locale === 'kn'
              ? 'ಈ ಲೇಖನವು ಇಂಗ್ಲಿಷ್ ಭಾಷೆಯಲ್ಲೂ ಲಭ್ಯವಿದೆ.'
              : 'This article is also available in Kannada.'}
          </span>
          <Link
            href={locale === 'kn' ? `/en/news/${slug}` : `/news/${slug}`}
            className="px-3 py-1 bg-[#a1000c] text-white rounded-xs text-xs font-semibold hover:bg-[#c81e1e] transition-colors shadow-xs"
          >
            {locale === 'kn' ? 'Read in English' : 'ಕನ್ನಡದಲ್ಲಿ ಓದಿ'}
          </Link>
        </div>
      )}

      {/* 6. Lead Media (Hero Image - Primary LCP Candidate) */}
      {article.thumbnail_url && (
        <figure className="my-6">
          <div className="relative aspect-[16/10] sm:aspect-[16/9] rounded-xs overflow-hidden bg-[#ebe8e5] border border-[#e5e2df] shadow-xs">
            <NewsImage
              src={article.thumbnail_url}
              alt={article.title}
              priority={true}
              sizes="(max-width: 768px) 100vw, 768px"
              className="object-cover"
            />
          </div>
          {article.source && (
            <figcaption className="mt-2 text-right text-xs text-[#5c5b59] italic">
              {locale === 'kn' ? 'ಚಿತ್ರ ಕೃಪೆ' : 'Photo Credit'}: {article.source}
            </figcaption>
          )}
        </figure>
      )}

      {/* 7. Lead Paragraph Callout (if excerpt exists) */}
      {article.excerpt && (
        <div className="border-l-4 border-[#a1000c] pl-4 py-2.5 text-[16px] sm:text-[17px] font-serif-kn font-medium bg-[#f5f3f1] rounded-r-xs my-6 text-[#1a1a1a] leading-relaxed">
          {article.excerpt}
        </div>
      )}

      {/* Editorial Correction Notice (if published public corrections exist) */}
      {publicCorrections.length > 0 && (
        <section
          aria-label={locale === 'kn' ? 'ಸಂಪಾದಕೀಯ ತಿದ್ದುಪಡಿ' : 'Editorial Correction'}
          className="my-6 p-4 bg-[#fffbeb] border-l-4 border-amber-500 rounded-r-xs shadow-xs text-[#1a1a1a]"
        >
          <div className="flex items-center gap-2 mb-2 font-bold text-amber-900 text-sm sm:text-base font-serif-kn">
            <span aria-hidden="true">📌</span>
            <h3>{locale === 'kn' ? 'ಸಂಪಾದಕೀಯ ತಿದ್ದುಪಡಿ' : 'Editorial Correction'}</h3>
          </div>
          <div className="space-y-3">
            {publicCorrections.map((corr) => (
              <div key={corr.id} className="text-xs sm:text-sm font-serif-kn leading-relaxed text-[#2d2c2a]">
                <p className="font-bold text-amber-950 mb-0.5">
                  {locale === 'kn' ? corr.title_kn : corr.title_en || corr.title_kn}
                </p>
                <p className="whitespace-pre-wrap">
                  {locale === 'kn' ? corr.correction_text_kn : corr.correction_text_en || corr.correction_text_kn}
                </p>
                {corr.published_at && (
                  <div className="text-[11px] text-[#78716c] mt-1 font-sans">
                    {locale === 'kn' ? 'ತಿದ್ದುಪಡಿ ದಿನಾಂಕ:' : 'Correction Date:'}{' '}
                    {formatDate(corr.published_at, locale, { useKannadaNumerals: false, includeTime: false })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 8. Article Body Content */}
      <div className="prose prose-lg max-w-none my-8 font-serif-kn text-[#1a1a1a] leading-[1.85]">
        <TiptapContentRenderer
          content={article.content}
          plainTextFallback={article.content_plain || article.excerpt || ''}
          middleSlot={middleAdSlot}
        />
      </div>

      {/* 9. In-Feed Ad Slot (if active) */}
      {isInlineAdEligible && inlineAd && (
        <AdSlot placement="in_feed" ad={inlineAd} locale={locale} className="my-8" />
      )}

      {/* Article Bottom Ad Slot (if active) */}
      {isBottomAdEligible && articleBottomAd && (
        <AdSlot placement="article_bottom" ad={articleBottomAd} locale={locale} className="my-8" />
      )}

      {/* 10. Bottom Share & Return Action */}
      <div className="pt-6 pb-6 border-t border-[#e5e2df] flex flex-col sm:flex-row items-center justify-between gap-4">
        <SocialShareButtons url={articleCanonicalUrl} title={article.title} />
        <Link
          href={categoryUrl || (locale === 'en' ? '/en' : '/')}
          className="text-xs sm:text-sm font-bold text-[#a1000c] hover:underline flex items-center gap-1"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
          </svg>
          <span>{locale === 'kn' ? 'ಇನ್ನಷ್ಟು ಸುದ್ದಿಗಳು' : 'More News'}</span>
        </Link>
      </div>

      {/* 11. Related Articles Section */}
      {relatedArticles.length > 0 && (
        <section className="mt-8 pt-6 border-t-2 border-[#1a1a1a]" aria-label="Related News">
          <div className="flex items-center gap-2.5 mb-6">
            <span className="w-2.5 h-6 bg-[#a1000c] rounded-xs inline-block" />
            <h2 className="font-serif-kn text-xl sm:text-2xl font-bold text-[#1a1a1a] tracking-tight">
              {locale === 'kn' ? 'ಸಂಬಂಧಿತ ವರದಿಗಳು' : 'Related Stories'}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
            {relatedArticles.slice(0, 3).map((item) => (
              <ArticleCard key={item.id} article={item} variant="grid" locale={locale} />
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
