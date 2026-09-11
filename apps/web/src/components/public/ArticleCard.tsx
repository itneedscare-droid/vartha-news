import React from 'react';
import Link from 'next/link';
import { formatTimeAgo } from '@vartha/shared';

export interface ArticleCardData {
  id: string;
  title: string;
  slug: string;
  subtitle?: string | null;
  excerpt?: string | null;
  thumbnail_url?: string | null;
  published_at?: string | null;
  read_time_minutes?: number | null;
  category?: {
    name_kn: string;
    name_en?: string | null;
    slug: string;
  } | null;
  author?: {
    full_name: string;
    display_name_kn?: string | null;
    display_name_en?: string | null;
    avatar_url?: string | null;
  } | null;
  priority?: string | null;
  is_breaking?: boolean | null;
}

export interface ArticleCardProps {
  article: ArticleCardData;
  locale?: string;
  variant?: 'hero' | 'lead' | 'grid' | 'horizontal' | 'compact';
  priorityImage?: boolean;
}

export function ArticleCard({
  article,
  locale = 'kn',
  variant = 'grid',
}: ArticleCardProps) {
  const articleUrl = locale === 'en' ? `/en/news/${article.slug}` : `/news/${article.slug}`;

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
    : null;

  const timeAgo = article.published_at ? formatTimeAgo(article.published_at, locale) : '';

  // Fallback image gradient if no thumbnail
  const imagePlaceholder = (
    <div className="w-full h-full bg-gradient-to-tr from-primary-900 via-primary-700 to-primary-500 flex items-center justify-center p-4">
      <span className="text-white/30 font-bold text-2xl tracking-widest uppercase">
        {categoryName || 'ವಾರ್ತಾ'}
      </span>
    </div>
  );

  // Variant: HERO (Big lead story on homepage)
  if (variant === 'hero') {
    return (
      <article className="group relative rounded-2xl overflow-hidden bg-white border border-gray-100 shadow-md hover:shadow-lg transition-all duration-300">
        <Link href={articleUrl} className="block relative aspect-[16/10] sm:aspect-[16/9] w-full overflow-hidden bg-gray-100">
          {article.thumbnail_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={article.thumbnail_url}
              alt={article.title}
              className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500 ease-out"
              loading="eager"
            />
          ) : (
            imagePlaceholder
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />

          {categoryName && categoryUrl && (
            <div className="absolute top-4 left-4 z-10">
              <span className="inline-block px-3 py-1 rounded-md text-xs font-semibold uppercase tracking-wider bg-primary-600 text-white shadow-sm">
                {categoryName}
              </span>
            </div>
          )}

          <div className="absolute bottom-0 left-0 right-0 p-5 sm:p-8 text-white">
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight leading-tight group-hover:text-primary-200 transition-colors drop-shadow-sm mb-3">
              {article.title}
            </h2>
            {article.excerpt && (
              <p className="text-sm sm:text-base text-gray-200 line-clamp-2 sm:line-clamp-3 mb-4 max-w-3xl leading-relaxed">
                {article.excerpt}
              </p>
            )}
            <div className="flex items-center gap-3 text-xs sm:text-sm text-gray-300">
              {authorName && (
                <span className="font-medium text-white">{authorName}</span>
              )}
              {authorName && timeAgo && <span>•</span>}
              {timeAgo && <span>{timeAgo}</span>}
              {article.read_time_minutes && (
                <>
                  <span>•</span>
                  <span>{article.read_time_minutes} {locale === 'kn' ? 'ನಿಮಿಷ ಓದು' : 'min read'}</span>
                </>
              )}
            </div>
          </div>
        </Link>
      </article>
    );
  }

  // Variant: LEAD (Secondary lead stories)
  if (variant === 'lead') {
    return (
      <article className="group flex flex-col rounded-xl overflow-hidden bg-white border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
        <Link href={articleUrl} className="block relative aspect-[16/10] w-full overflow-hidden bg-gray-100">
          {article.thumbnail_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={article.thumbnail_url}
              alt={article.title}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              loading="lazy"
            />
          ) : (
            imagePlaceholder
          )}
          {categoryName && (
            <span className="absolute top-3 left-3 px-2.5 py-0.5 rounded text-xs font-semibold bg-primary-600 text-white shadow-sm">
              {categoryName}
            </span>
          )}
        </Link>
        <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
          <div>
            <Link href={articleUrl} className="block group-hover:text-primary-700 transition-colors">
              <h3 className="text-lg sm:text-xl font-bold text-gray-900 leading-snug line-clamp-2 mb-2">
                {article.title}
              </h3>
            </Link>
            {article.excerpt && (
              <p className="text-sm text-gray-600 line-clamp-2 leading-relaxed mb-3">
                {article.excerpt}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 text-xs text-gray-500 pt-2 border-t border-gray-50">
            {authorName && <span className="font-medium text-gray-700">{authorName}</span>}
            {authorName && timeAgo && <span>•</span>}
            {timeAgo && <span>{timeAgo}</span>}
          </div>
        </div>
      </article>
    );
  }

  // Variant: HORIZONTAL (Split image left, text right)
  if (variant === 'horizontal') {
    return (
      <article className="group flex gap-4 items-start py-3.5 border-b border-gray-100 last:border-b-0">
        <Link
          href={articleUrl}
          className="relative flex-shrink-0 w-28 sm:w-36 aspect-[4/3] rounded-lg overflow-hidden bg-gray-100 shadow-sm"
        >
          {article.thumbnail_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={article.thumbnail_url}
              alt={article.title}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              loading="lazy"
            />
          ) : (
            imagePlaceholder
          )}
        </Link>
        <div className="flex-1 min-w-0">
          {categoryName && (
            <span className="text-[11px] font-semibold text-primary-700 uppercase tracking-wide mb-1 inline-block">
              {categoryName}
            </span>
          )}
          <Link href={articleUrl} className="block group-hover:text-primary-700 transition-colors">
            <h4 className="text-sm sm:text-base font-bold text-gray-900 leading-snug line-clamp-2 mb-1.5">
              {article.title}
            </h4>
          </Link>
          <div className="flex items-center gap-2 text-xs text-gray-500">
            {timeAgo && <span>{timeAgo}</span>}
            {authorName && (
              <>
                <span>•</span>
                <span className="truncate">{authorName}</span>
              </>
            )}
          </div>
        </div>
      </article>
    );
  }

  // Variant: COMPACT (Text only, for trending / numbered lists)
  if (variant === 'compact') {
    return (
      <article className="group py-2.5 border-b border-gray-100 last:border-b-0">
        {categoryName && (
          <span className="text-[10px] font-semibold text-primary-700 uppercase tracking-wider mb-0.5 inline-block">
            {categoryName}
          </span>
        )}
        <Link href={articleUrl} className="block group-hover:text-primary-700 transition-colors">
          <h4 className="text-sm font-semibold text-gray-900 leading-snug line-clamp-2 mb-1">
            {article.title}
          </h4>
        </Link>
        {timeAgo && <span className="text-[11px] text-gray-400">{timeAgo}</span>}
      </article>
    );
  }

  // Default Variant: GRID (Standard 3-col card)
  return (
    <article className="group flex flex-col rounded-xl overflow-hidden bg-white border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
      <Link href={articleUrl} className="block relative aspect-[16/10] w-full overflow-hidden bg-gray-100">
        {article.thumbnail_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={article.thumbnail_url}
            alt={article.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
          />
        ) : (
          imagePlaceholder
        )}
        {categoryName && (
          <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded text-[11px] font-semibold bg-primary-600 text-white shadow-sm">
            {categoryName}
          </span>
        )}
      </Link>
      <div className="p-4 flex-1 flex flex-col justify-between">
        <div>
          <Link href={articleUrl} className="block group-hover:text-primary-700 transition-colors">
            <h3 className="text-base font-bold text-gray-900 leading-snug line-clamp-2 mb-2">
              {article.title}
            </h3>
          </Link>
          {article.excerpt && (
            <p className="text-xs sm:text-sm text-gray-600 line-clamp-2 leading-relaxed mb-3">
              {article.excerpt}
            </p>
          )}
        </div>
        <div className="flex items-center justify-between text-xs text-gray-500 pt-2 border-t border-gray-50">
          <span className="truncate max-w-[120px]">{authorName || 'ವಾರ್ತಾ'}</span>
          <span>{timeAgo}</span>
        </div>
      </div>
    </article>
  );
}
