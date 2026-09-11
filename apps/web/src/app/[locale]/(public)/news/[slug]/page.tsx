import React from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';
import {
  getPublicArticleBySlug,
  getPublicArticles,
  getPublicActiveAd,
} from '@/lib/public-data';
import { getBranding } from '@/lib/branding/config';
import { formatDate, formatTimeAgo } from '@vartha/shared';
import { TiptapContentRenderer } from '@/components/public/TiptapContentRenderer';
import { NewsArticleJsonLd } from '@/components/public/NewsArticleJsonLd';
import { SocialShareButtons } from '@/components/public/SocialShareButtons';
import { ArticleCard } from '@/components/public/ArticleCard';
import { AdSlot } from '@/components/public/AdSlot';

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
  const [relatedArticles, inlineAd] = await Promise.all([
    categorySlug
      ? getPublicArticles({ categorySlug, limit: 4, excludeId: article.id })
      : Promise.resolve([]),
    getPublicActiveAd('in_feed'),
  ]);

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
    ? formatDate(article.published_at, locale, { formatStyle: 'long', includeTime: true })
    : '';

  const timeAgo = article.published_at
    ? formatTimeAgo(article.published_at, locale)
    : '';

  return (
    <article className="max-w-4xl mx-auto py-4">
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

      {/* 2. Category Breadcrumb */}
      {categoryName && categoryUrl && (
        <nav className="flex items-center gap-2 text-xs font-semibold text-gray-500 mb-4" aria-label="Breadcrumb">
          <Link href={locale === 'en' ? '/en' : '/'} className="hover:text-primary-600">
            {locale === 'kn' ? 'ಮುಖಪುಟ' : 'Home'}
          </Link>
          <span>/</span>
          <Link href={categoryUrl} className="text-primary-700 hover:text-primary-900 uppercase tracking-wide">
            {categoryName}
          </Link>
          {article.location_name && (
            <>
              <span>/</span>
              <span className="text-gray-400 font-normal">{article.location_name}</span>
            </>
          )}
        </nav>
      )}

      {/* 3. Article Title & Subtitle */}
      <header className="mb-6">
        <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-gray-950 tracking-tight leading-tight mb-4 font-sans">
          {article.title}
        </h1>

        {article.subtitle && (
          <p className="text-lg sm:text-xl text-gray-600 font-medium leading-relaxed mb-4">
            {article.subtitle}
          </p>
        )}

        {/* 4. Author Byline & Timestamps */}
        <div className="flex flex-wrap items-center justify-between gap-4 py-3.5 border-y border-gray-100 text-sm text-gray-600">
          <div className="flex items-center gap-3">
            {article.author?.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={article.author.avatar_url}
                alt={authorName}
                className="w-10 h-10 rounded-full object-cover border border-gray-200"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-primary-100 text-primary-700 font-bold flex items-center justify-center text-sm">
                {authorName.charAt(0)}
              </div>
            )}
            <div>
              <div className="font-bold text-gray-900">{authorName}</div>
              <div className="text-xs text-gray-500 flex items-center gap-2">
                <span>{publishedDateFormatted}</span>
                {timeAgo && <span>({timeAgo})</span>}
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
        <div className="my-4 p-3.5 bg-primary-50 border border-primary-200 rounded-lg flex items-center justify-between text-sm">
          <span className="text-primary-900 font-medium">
            {locale === 'kn'
              ? 'ಈ ಲೇಖನವು ಇಂಗ್ಲಿಷ್ ಭಾಷೆಯಲ್ಲೂ ಲಭ್ಯವಿದೆ.'
              : 'This article is also available in Kannada.'}
          </span>
          <Link
            href={locale === 'kn' ? `/en/news/${slug}` : `/news/${slug}`}
            className="px-3 py-1 bg-primary-600 text-white rounded text-xs font-semibold hover:bg-primary-700 transition-colors"
          >
            {locale === 'kn' ? 'Read in English' : 'ಕನ್ನಡದಲ್ಲಿ ಓದಿ'}
          </Link>
        </div>
      )}

      {/* 6. Lead Media (Hero Image) */}
      {article.thumbnail_url && (
        <figure className="my-6">
          <div className="relative aspect-[16/10] sm:aspect-[16/9] rounded-2xl overflow-hidden bg-gray-100 shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={article.thumbnail_url}
              alt={article.title}
              className="w-full h-full object-cover"
              loading="eager"
            />
          </div>
          {article.source && (
            <figcaption className="mt-2 text-right text-xs text-gray-400">
              ಚಿತ್ರ ಕೃಪೆ: {article.source}
            </figcaption>
          )}
        </figure>
      )}

      {/* 7. Article Body Content */}
      <div className="prose prose-lg max-w-none my-8">
        <TiptapContentRenderer
          content={article.content}
          plainTextFallback={article.content_plain || article.excerpt || ''}
        />
      </div>

      {/* 8. In-Feed Ad Slot (if active) */}
      {inlineAd && (
        <AdSlot placement="in_feed" ad={inlineAd} locale={locale} className="my-8" />
      )}

      {/* 9. Bottom Share & Return Action */}
      <div className="pt-6 pb-8 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-4">
        <SocialShareButtons url={articleCanonicalUrl} title={article.title} />
        <Link
          href={categoryUrl || (locale === 'en' ? '/en' : '/')}
          className="text-sm font-semibold text-primary-600 hover:text-primary-800 flex items-center gap-1"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
          </svg>
          <span>{locale === 'kn' ? 'ಇನ್ನಷ್ಟು ಸುದ್ದಿಗಳು' : 'More News'}</span>
        </Link>
      </div>

      {/* 10. Related Articles Section */}
      {relatedArticles.length > 0 && (
        <section className="mt-12 pt-8 border-t-2 border-gray-100" aria-label="Related News">
          <div className="flex items-center gap-2 mb-6">
            <span className="w-2 h-5 bg-accent-500 rounded-xs inline-block" />
            <h2 className="text-xl sm:text-2xl font-bold text-gray-900">
              {locale === 'kn' ? 'ಸಂಬಂಧಿತ ಸುದ್ದಿಗಳು' : 'Related News'}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
            {relatedArticles.slice(0, 3).map((item) => (
              <ArticleCard key={item.id} article={item} variant="grid" locale={locale} />
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
