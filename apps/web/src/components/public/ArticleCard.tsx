import React from 'react';
import Link from 'next/link';
import { formatTimeAgo } from '@vartha/shared';
import { NewsImage } from './NewsImage';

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
  borderAccentColor?: string | null;
  alertBadge?: string | null;
  tag?: string | null;
  views?: string | null;
  rank?: string | number | null;
  bureau?: string | null;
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
  priorityImage,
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

  const timeAgo = article.published_at
    ? formatTimeAgo(article.published_at, locale, { useKannadaNumerals: false })
    : '';

  const readTimeLabel = article.read_time_minutes
    ? `${article.read_time_minutes} ${locale === 'kn' ? 'ನಿಮಿಷ ಓದು' : 'min read'}`
    : null;

  // Fallback image gradient if no thumbnail
  const imagePlaceholder = (
    <div className="w-full h-full bg-[#ebe8e5] flex items-center justify-center p-4 border border-[#e5e2df]">
      <span className="text-[#9e9c99] font-serif-kn font-bold text-xl tracking-wider uppercase">
        {categoryName || 'ವಾರ್ತಾ'}
      </span>
    </div>
  );

  // Variant: HERO (Stitch High-Impact Editorial Lead Card)
  if (variant === 'hero') {
    return (
      <article className="flex flex-col bg-white p-4 sm:p-6 rounded-xs shadow-xs border border-[#e5e2df] text-[#1a1a1a]">
        {/* Lead Eyebrow & Badges */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-2 border-b border-[#e5e2df]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-xs bg-[#a1000c] text-white text-[10px] sm:text-[11px] font-bold tracking-wider uppercase">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              {locale === 'kn' ? 'ವಿಶೇಷ ವರದಿ | EXCLUSIVE' : 'SPECIAL REPORT | EXCLUSIVE'}
            </span>
            {article.is_breaking && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-xs bg-[#dc2626] text-white text-[10px] sm:text-[11px] font-bold tracking-wider uppercase shadow-xs">
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                {locale === 'kn' ? 'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್' : 'BREAKING NEWS'}
              </span>
            )}
            {article.alertBadge && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-xs bg-[#dc2626]/10 text-[#dc2626] text-[10px] sm:text-[11px] font-bold tracking-wider border border-[#dc2626]/20">
                {article.alertBadge}
              </span>
            )}
            {categoryName && categoryUrl && (
              <Link
                href={categoryUrl}
                className="text-[11px] font-bold text-[#1e3a8a] hover:underline uppercase tracking-wide"
              >
                {categoryName}
              </Link>
            )}
          </div>

          {/* Timestamps & Metadata (Western numerals strictly enforced) */}
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#5c5b59]">
            {article.bureau && (
              <>
                <span className="font-medium text-[#1a1a1a]">{article.bureau}</span>
                <span>•</span>
              </>
            )}
            {timeAgo && <span className="text-[#a1000c] font-semibold">{timeAgo}</span>}
            {readTimeLabel && (
              <>
                <span>•</span>
                <span>{readTimeLabel}</span>
              </>
            )}
            {article.views && (
              <>
                <span>•</span>
                <span className="text-[#5c5b59]">{article.views}</span>
              </>
            )}
          </div>
        </div>

        {/* Dominant Serif Headline */}
        <Link href={articleUrl} className="group block py-1.5">
          <h1 className="font-serif-kn text-[22px] sm:text-[28px] lg:text-[34px] font-bold text-[#1a1a1a] leading-tight tracking-tight group-hover:text-[#a1000c] transition-colors">
            {article.title}
          </h1>
        </Link>

        {/* 16:9 Hero Image */}
        <Link
          href={articleUrl}
          className="relative w-full aspect-[16/9] overflow-hidden rounded-xs bg-[#ebe8e5] group block my-3 shadow-xs"
        >
          {article.thumbnail_url ? (
            <NewsImage
              src={article.thumbnail_url}
              alt={article.title}
              priority={priorityImage ?? true}
              sizes="(max-width: 1024px) 100vw, 66vw"
              className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.02]"
              fallbackPlaceholder={imagePlaceholder}
            />
          ) : (
            imagePlaceholder
          )}
          {article.tag && (
            <div className="absolute top-3 left-3 bg-[#161718]/90 text-white px-2.5 py-1 rounded-xs text-[10px] font-bold flex items-center gap-1.5 shadow-xs z-10">
              <span>{article.tag}</span>
            </div>
          )}
        </Link>

        {/* Lead Paragraph / Excerpt */}
        {article.excerpt && (
          <p className="font-serif-kn text-[16px] sm:text-[17px] text-[#1a1a1a] leading-relaxed font-normal pt-1">
            {article.excerpt}
          </p>
        )}

        {/* Author Footer */}
        {authorName && (
          <div className="flex items-center gap-2 pt-3 mt-2 border-t border-[#e5e2df] text-xs text-[#5c5b59]">
            {article.author?.avatar_url && (
              <div className="relative w-6 h-6 rounded-full overflow-hidden shrink-0 border border-[#e5e2df]">
                <NewsImage
                  src={article.author.avatar_url}
                  alt={authorName}
                  width={24}
                  height={24}
                  className="w-full h-full object-cover"
                />
              </div>
            )}
            <span className="font-medium text-[#1a1a1a]">{authorName}</span>
          </div>
        )}
      </article>
    );
  }

  // Variant: LEAD (Sub-Stories or Secondary Leads)
  if (variant === 'lead') {
    const hasAccent = Boolean(article.borderAccentColor);
    return (
      <article
        style={hasAccent ? { borderLeftColor: article.borderAccentColor || '#a1000c' } : undefined}
        className={`group flex flex-col justify-between ${
          hasAccent
            ? 'bg-[#f5f3f1] p-3.5 sm:p-4 rounded-xs border-l-4 border-[#e5e2df] hover:bg-[#edeae6]'
            : 'bg-white rounded-xs overflow-hidden border border-[#e5e2df] shadow-xs hover:shadow-sm'
        } transition-colors`}
      >
        {!hasAccent && (
          <Link href={articleUrl} className="block relative aspect-[16/10] w-full overflow-hidden bg-[#ebe8e5]">
            {article.thumbnail_url ? (
              <NewsImage
                src={article.thumbnail_url}
                alt={article.title}
                priority={priorityImage ?? false}
                sizes="(max-width: 768px) 100vw, 50vw"
                className="object-cover group-hover:scale-105 transition-transform duration-300"
                fallbackPlaceholder={imagePlaceholder}
              />
            ) : (
              imagePlaceholder
            )}
            {categoryName && (
              <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-xs text-[11px] font-bold bg-[#a1000c] text-white shadow-xs z-10">
                {categoryName}
              </span>
            )}
          </Link>
        )}

        <div className={hasAccent ? '' : 'p-4 flex-1 flex flex-col justify-between'}>
          <div>
            {hasAccent && (
              <div className="flex items-center justify-between gap-2 pb-1.5 text-xs">
                {categoryName && (
                  <span
                    className="text-[11px] font-bold uppercase tracking-wider"
                    style={{ color: article.borderAccentColor || '#a1000c' }}
                  >
                    {categoryName}
                  </span>
                )}
                {readTimeLabel && <span className="text-[11px] text-[#5c5b59]">{readTimeLabel}</span>}
              </div>
            )}
            <Link href={articleUrl} className="block">
              <h3 className="font-serif-kn text-base sm:text-lg font-bold text-[#1a1a1a] leading-snug line-clamp-2 group-hover:text-[#a1000c] transition-colors mb-2">
                {article.title}
              </h3>
            </Link>
            {article.excerpt && (
              <p className="font-serif-kn text-xs sm:text-sm text-[#5c5b59] line-clamp-2 leading-relaxed mb-3">
                {article.excerpt}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 text-xs text-[#5c5b59] pt-2 border-t border-[#e5e2df]/60">
            {authorName && <span className="font-medium text-[#1a1a1a]">{authorName}</span>}
            {authorName && timeAgo && <span>•</span>}
            {timeAgo && <span className="text-[#a1000c] font-semibold">{timeAgo}</span>}
          </div>
        </div>
      </article>
    );
  }

  // Variant: HORIZONTAL (Split thumbnail left, text right)
  if (variant === 'horizontal') {
    return (
      <article className="group flex gap-3.5 items-start py-3 border-b border-[#e5e2df] last:border-b-0">
        <Link
          href={articleUrl}
          className="relative flex-shrink-0 w-24 sm:w-32 aspect-[4/3] rounded-xs overflow-hidden bg-[#ebe8e5] border border-[#e5e2df]/70 shadow-xs"
        >
          {article.thumbnail_url ? (
            <NewsImage
              src={article.thumbnail_url}
              alt={article.title}
              priority={priorityImage ?? false}
              sizes="128px"
              className="object-cover group-hover:scale-105 transition-transform duration-300"
              fallbackPlaceholder={imagePlaceholder}
            />
          ) : (
            imagePlaceholder
          )}
        </Link>
        <div className="flex-1 min-w-0">
          {categoryName && (
            <span className="text-[10px] font-bold text-[#a1000c] uppercase tracking-wider mb-0.5 inline-block">
              {categoryName}
            </span>
          )}
          <Link href={articleUrl} className="block">
            <h4 className="font-serif-kn text-sm sm:text-[15px] font-bold text-[#1a1a1a] leading-snug line-clamp-2 group-hover:text-[#a1000c] transition-colors mb-1.5">
              {article.title}
            </h4>
          </Link>
          <div className="flex items-center gap-2 text-xs text-[#5c5b59]">
            {timeAgo && <span className="text-[#a1000c] font-semibold">{timeAgo}</span>}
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

  // Variant: COMPACT (Ranked wire list / Trending rail)
  if (variant === 'compact') {
    const rankDisplay = article.rank ? String(article.rank).padStart(2, '0') : null;
    return (
      <article className="group py-2.5 border-b border-[#e5e2df] last:border-b-0">
        <div className="flex items-start gap-3">
          {rankDisplay && (
            <span className="font-serif text-[22px] font-black text-[#a1000c]/40 group-hover:text-[#a1000c] transition-colors leading-none pt-0.5 select-none shrink-0 w-7">
              {rankDisplay}
            </span>
          )}
          <div className="flex-1 min-w-0">
            {categoryName && !rankDisplay && (
              <span className="text-[10px] font-bold text-[#a1000c] uppercase tracking-wider mb-0.5 inline-block">
                {categoryName}
              </span>
            )}
            <Link href={articleUrl} className="block">
              <h4 className="font-serif-kn text-sm sm:text-[15px] leading-[22px] font-semibold text-[#1a1a1a] group-hover:text-[#a1000c] transition-colors line-clamp-2 mb-1">
                {article.title}
              </h4>
            </Link>
            <div className="flex items-center gap-2 text-[11px] text-[#5c5b59]">
              {categoryName && rankDisplay && (
                <span className="text-[#94231d] font-semibold">{categoryName}</span>
              )}
              {categoryName && rankDisplay && timeAgo && <span>•</span>}
              {timeAgo && <span>{timeAgo}</span>}
            </div>
          </div>
        </div>
      </article>
    );
  }

  // Default Variant: GRID (Standard 4-col or 3-col card)
  return (
    <article className="group flex flex-col rounded-xs overflow-hidden bg-white border border-[#e5e2df] shadow-xs hover:shadow-sm transition-shadow">
      <Link href={articleUrl} className="block relative aspect-[4/3] sm:aspect-[16/10] w-full overflow-hidden bg-[#ebe8e5]">
        {article.thumbnail_url ? (
          <NewsImage
            src={article.thumbnail_url}
            alt={article.title}
            priority={priorityImage ?? false}
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
            className="object-cover group-hover:scale-105 transition-transform duration-300"
            fallbackPlaceholder={imagePlaceholder}
          />
        ) : (
          imagePlaceholder
        )}
        {categoryName && (
          <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-xs text-[10px] sm:text-[11px] font-bold bg-[#a1000c] text-white shadow-xs z-10">
            {categoryName}
          </span>
        )}
      </Link>
      <div className="p-4 flex-1 flex flex-col justify-between">
        <div>
          <Link href={articleUrl} className="block">
            <h3 className="font-serif-kn text-base font-bold text-[#1a1a1a] leading-snug line-clamp-2 group-hover:text-[#a1000c] transition-colors mb-2">
              {article.title}
            </h3>
          </Link>
          {article.excerpt && (
            <p className="font-serif-kn text-xs sm:text-sm text-[#5c5b59] line-clamp-2 leading-relaxed mb-3">
              {article.excerpt}
            </p>
          )}
        </div>
        <div className="flex items-center justify-between text-xs text-[#5c5b59] pt-2 border-t border-[#e5e2df]/60">
          <span className="truncate max-w-[120px] font-medium text-[#1a1a1a]">{authorName || 'ವಾರ್ತಾ'}</span>
          {timeAgo && <span className="text-[#a1000c] font-semibold">{timeAgo}</span>}
        </div>
      </div>
    </article>
  );
}
