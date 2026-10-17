import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { getPublicSupabaseClient } from '@/lib/supabase/public';
import type { ArticleCardData } from '@/components/public/ArticleCard';
import type { HeaderCategory } from '@/components/public/Header';
import type { YouTubeLiveConfigData } from '@/components/public/YouTubeLiveBanner';
import type { AdData } from '@/components/public/AdSlot';
import type { PublicLiveStory, PublicLiveStoryUpdate } from '@vartha/shared';

/**
 * Public Data Access Layer.
 * Strictly uses anonymous client with Row Level Security (RLS) enforced at database kernel level.
 * Public reads are cached via Next.js Data Cache (unstable_cache) with deterministic keys and tags.
 * No cookies or auth sessions are accessed in this layer.
 */

// --- CATEGORIES ---

const fetchPublicCategoriesCached = unstable_cache(
  async (): Promise<HeaderCategory[]> => {
    try {
      const supabase = getPublicSupabaseClient();
      const { data, error } = await supabase
        .from('categories')
        .select('name_kn, name_en, slug, sort_order')
        .eq('is_active', true)
        .order('sort_order', { ascending: true });

      if (error || !data) {
        return [];
      }

      return data as HeaderCategory[];
    } catch {
      return [];
    }
  },
  ['public-categories'],
  {
    revalidate: 3600, // 1 hour
    tags: ['categories'],
  }
);

/**
 * Fetches all active categories for navigation and filtering.
 * Memoized per server-render request lifecycle with React cache().
 */
export const getPublicCategories = cache(async function getPublicCategories(): Promise<HeaderCategory[]> {
  return fetchPublicCategoriesCached();
});

export interface PublicCategoryDetail {
  id: string;
  name_kn: string;
  name_en?: string | null;
  slug: string;
  description_kn?: string | null;
  description_en?: string | null;
  parent_id?: string | null;
}

/**
 * Fetches category details by slug.
 * Memoized per server-render request lifecycle with React cache().
 */
export const getPublicCategoryBySlug = cache(async function getPublicCategoryBySlug(
  slug: string
): Promise<PublicCategoryDetail | null> {
  if (!slug) return null;

  return unstable_cache(
    async (): Promise<PublicCategoryDetail | null> => {
      try {
        const supabase = getPublicSupabaseClient();
        const { data, error } = await supabase
          .from('categories')
          .select('id, name_kn, name_en, slug, description_kn, description_en, parent_id')
          .eq('slug', slug)
          .eq('is_active', true)
          .maybeSingle();

        if (error || !data) {
          return null;
        }

        return data as unknown as PublicCategoryDetail;
      } catch {
        return null;
      }
    },
    ['public-category-by-slug', slug],
    {
      revalidate: 3600, // 1 hour
      tags: ['categories', `category:${slug}`],
    }
  )();
});

// --- ARTICLES ---

/**
 * Fetches published articles with optional filtering and pagination.
 */
export async function getPublicArticles(options: {
  categorySlug?: string;
  isFeatured?: boolean;
  isBreaking?: boolean;
  limit?: number;
  offset?: number;
  excludeId?: string;
} = {}): Promise<ArticleCardData[]> {
  const {
    categorySlug,
    isFeatured,
    isBreaking,
    limit = 10,
    offset = 0,
    excludeId,
  } = options;

  const cacheKey = [
    'public-articles',
    categorySlug || '__all__',
    isFeatured !== undefined ? String(isFeatured) : '__all__',
    isBreaking !== undefined ? String(isBreaking) : '__all__',
    String(limit),
    String(offset),
    excludeId || '__none__',
  ];

  const tags = ['articles'];
  if (categorySlug) {
    tags.push(`category:${categorySlug}`);
  }
  if (isBreaking) {
    tags.push('breaking-news');
  }

  return unstable_cache(
    async (): Promise<ArticleCardData[]> => {
      try {
        const supabase = getPublicSupabaseClient();

        let query = supabase
          .from('articles')
          .select(`
            id,
            title,
            slug,
            subtitle,
            excerpt,
            thumbnail_url,
            published_at,
            read_time_minutes,
            priority,
            is_breaking,
            is_featured,
            category:categories (
              name_kn,
              name_en,
              slug
            ),
            author:profiles!articles_author_id_fkey (
              full_name,
              display_name_kn,
              display_name_en,
              avatar_url
            )
          `)
          .eq('status', 'published')
          .is('deleted_at', null)
          .order('published_at', { ascending: false })
          .range(offset, offset + limit - 1);

        if (categorySlug) {
          query = query.eq('categories.slug', categorySlug);
        }
        if (isFeatured !== undefined) {
          query = query.eq('is_featured', isFeatured);
        }
        if (isBreaking !== undefined) {
          query = query.eq('is_breaking', isBreaking);
        }
        if (excludeId) {
          query = query.neq('id', excludeId);
        }

        const { data, error } = await query;

        if (error || !data) {
          return [];
        }

        return (data as unknown) as ArticleCardData[];
      } catch {
        return [];
      }
    },
    cacheKey,
    {
      revalidate: 60, // 60 seconds
      tags,
    }
  )();
}

export interface FullArticleData extends ArticleCardData {
  content: unknown;
  content_plain?: string | null;
  location_name?: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
  og_image_url?: string | null;
  source?: string | null;
  source_url?: string | null;
  has_translation?: boolean | null;
  locale?: string | null;
  author_id?: string | null;
  category_id?: string | null;
}

/**
 * Fetches a single published article by its transliterated English slug.
 * If locale === 'en', attempts to merge the translation from article_translations.
 */
export const getPublicArticleBySlug = cache(async function getPublicArticleBySlug(
  slug: string,
  locale: string = 'kn'
): Promise<FullArticleData | null> {
  if (!slug) return null;

  return unstable_cache(
    async (): Promise<FullArticleData | null> => {
      try {
        const supabase = getPublicSupabaseClient();

        const { data: article, error } = await supabase
          .from('articles')
          .select(`
            id,
            title,
            slug,
            subtitle,
            content,
            content_plain,
            excerpt,
            thumbnail_url,
            published_at,
            read_time_minutes,
            location_name,
            seo_title,
            seo_description,
            og_image_url,
            source,
            source_url,
            has_translation,
            locale,
            priority,
            is_breaking,
            category:categories (
              name_kn,
              name_en,
              slug
            ),
            author:profiles!articles_author_id_fkey (
              full_name,
              display_name_kn,
              display_name_en,
              avatar_url
            )
          `)
          .eq('slug', slug)
          .eq('status', 'published')
          .is('deleted_at', null)
          .maybeSingle();

        if (error || !article) {
          return null;
        }

        const fullArticle = (article as unknown) as FullArticleData;

        // If English locale requested, check for translation
        if (locale === 'en' && fullArticle.has_translation) {
          const { data: translationRaw } = await supabase
            .from('article_translations')
            .select('title, subtitle, content, content_plain, excerpt, seo_title, seo_description')
            .eq('article_id', fullArticle.id)
            .eq('locale', 'en')
            .maybeSingle();

          const translation = (translationRaw as unknown) as {
            title: string;
            subtitle?: string | null;
            content?: unknown;
            content_plain?: string | null;
            excerpt?: string | null;
            seo_title?: string | null;
            seo_description?: string | null;
          } | null;

          if (translation) {
            fullArticle.title = translation.title;
            if (translation.subtitle) fullArticle.subtitle = translation.subtitle;
            if (translation.content) fullArticle.content = translation.content;
            if (translation.content_plain) fullArticle.content_plain = translation.content_plain;
            if (translation.excerpt) fullArticle.excerpt = translation.excerpt;
            if (translation.seo_title) fullArticle.seo_title = translation.seo_title;
            if (translation.seo_description) fullArticle.seo_description = translation.seo_description;
          }
        }

        return fullArticle;
      } catch {
        return null;
      }
    },
    ['public-article-by-slug', slug, locale],
    {
      revalidate: 300, // 5 minutes
      tags: ['articles', `article:${slug}`],
    }
  )();
});

/**
 * Fetches active breaking news items.
 */
const fetchBreakingNewsCached = unstable_cache(
  async (): Promise<Array<{ id: string; title: string; slug: string }>> => {
    try {
      const supabase = getPublicSupabaseClient();
      const { data } = await supabase
        .from('articles')
        .select('id, title, slug')
        .eq('status', 'published')
        .eq('is_breaking', true)
        .is('deleted_at', null)
        .order('published_at', { ascending: false })
        .limit(5);

      return (data || []) as unknown as Array<{ id: string; title: string; slug: string }>;
    } catch {
      return [];
    }
  },
  ['public-breaking-news'],
  {
    revalidate: 60, // 60 seconds
    tags: ['articles', 'breaking-news'],
  }
);

export async function getPublicBreakingNews(): Promise<Array<{ id: string; title: string; slug: string }>> {
  return fetchBreakingNewsCached();
}

/**
 * Fetches the authoritative active YouTube Live configuration for public rendering.
 * Returns null if YouTube Live is inactive or unconfigured.
 */
const fetchActiveYouTubeLiveCached = unstable_cache(
  async (): Promise<YouTubeLiveConfigData | null> => {
    try {
      const supabase = getPublicSupabaseClient();
      const { data } = await supabase
        .from('youtube_live_config')
        .select('id, is_active, youtube_url, youtube_video_id, title_kn, title_en')
        .eq('is_active', true)
        .maybeSingle();

      const liveData = (data as unknown) as YouTubeLiveConfigData | null;
      if (!liveData || !liveData.is_active) {
        return null;
      }

      // Require a valid 11-character YouTube video ID
      if (!liveData.youtube_video_id || !/^[a-zA-Z0-9_-]{11}$/.test(liveData.youtube_video_id.trim())) {
        return null;
      }

      return liveData;
    } catch {
      return null;
    }
  },
  ['public-youtube-live'],
  {
    revalidate: 30, // 30 seconds
    tags: ['youtube-live'],
  }
);

export async function getActiveYouTubeLive(): Promise<YouTubeLiveConfigData | null> {
  return fetchActiveYouTubeLiveCached();
}

/**
 * Backwards-compatible alias for getActiveYouTubeLive.
 */
export const getPublicYouTubeLive = getActiveYouTubeLive;

/**
 * Fetches an active advertisement for a placement code.
 */
export async function getPublicActiveAd(placementCode: string): Promise<AdData | null> {
  if (!placementCode) return null;

  return unstable_cache(
    async (): Promise<AdData | null> => {
      try {
        const supabase = getPublicSupabaseClient();
        const now = new Date().toISOString();

        const { data } = await supabase
          .from('advertisements')
          .select('id, title, image_url, image_mobile_url, destination_url, alt_text')
          .eq('placement', placementCode)
          .eq('is_active', true)
          .is('deleted_at', null)
          .or(`start_date.is.null,start_date.lte.${now}`)
          .or(`end_date.is.null,end_date.gte.${now}`)
          .order('priority', { ascending: false })
          .limit(1)
          .maybeSingle();

        return (data as unknown) as AdData | null;
      } catch {
        return null;
      }
    },
    ['public-active-ad', placementCode],
    {
      revalidate: 60, // 60 seconds
      tags: ['ads', `ad:${placementCode}`],
    }
  )();
}

/**
 * Searches published articles using text filtering.
 */
export async function searchPublicArticles(
  query: string,
  options: { limit?: number; offset?: number } = {}
): Promise<ArticleCardData[]> {
  const { limit = 20, offset = 0 } = options;
  if (!query || query.trim().length === 0) {
    return [];
  }
  const term = query.trim();

  return unstable_cache(
    async (): Promise<ArticleCardData[]> => {
      try {
        const supabase = getPublicSupabaseClient();

        const { data, error } = await supabase
          .from('articles')
          .select(`
            id,
            title,
            slug,
            subtitle,
            excerpt,
            thumbnail_url,
            published_at,
            read_time_minutes,
            priority,
            category:categories (
              name_kn,
              name_en,
              slug
            ),
            author:profiles!articles_author_id_fkey (
              full_name,
              display_name_kn,
              display_name_en
            )
          `)
          .eq('status', 'published')
          .is('deleted_at', null)
          .ilike('title', `%${term}%`)
          .order('published_at', { ascending: false })
          .range(offset, offset + limit - 1);

        if (error || !data) {
          return [];
        }

        return (data as unknown) as ArticleCardData[];
      } catch {
        return [];
      }
    },
    ['public-search-articles', term, String(limit), String(offset)],
    {
      revalidate: 60, // 60 seconds
      tags: ['articles'],
    }
  )();
}

export interface PublicPollOptionData {
  id: string;
  poll_id: string;
  label_kn: string;
  label_en: string | null;
  sort_order: number;
}

export interface PublicPollData {
  id: string;
  question_kn: string;
  question_en: string | null;
  description_kn: string | null;
  description_en: string | null;
  status: string;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  total_votes: number;
  show_results_before_vote: boolean;
  show_results_after_vote: boolean;
  options: PublicPollOptionData[];
}

/**
 * Fetches active, eligible public polls adhering strictly to public RLS and scheduling.
 */
export async function getPublicActivePolls(limit: number = 10): Promise<PublicPollData[]> {
  return unstable_cache(
    async (): Promise<PublicPollData[]> => {
      try {
        const supabase = getPublicSupabaseClient();
        const now = new Date().toISOString();
        const { data, error } = await supabase
          .from('polls')
          .select(`
            id,
            question_kn,
            question_en,
            description_kn,
            description_en,
            status,
            is_active,
            starts_at,
            ends_at,
            total_votes,
            show_results_before_vote,
            show_results_after_vote,
            options:poll_options (
              id,
              poll_id,
              label_kn,
              label_en,
              sort_order
            )
          `)
          .in('status', ['active', 'published'])
          .eq('is_active', true)
          .is('deleted_at', null)
          .or(`starts_at.is.null,starts_at.lte.${now}`)
          .or(`ends_at.is.null,ends_at.gte.${now}`)
          .order('created_at', { ascending: false })
          .limit(limit);

        if (error || !data) {
          return [];
        }

        return (data as any[]).map((poll) => ({
          ...poll,
          options: (poll.options || []).sort((a: any, b: any) => a.sort_order - b.sort_order),
        })) as PublicPollData[];
      } catch {
        return [];
      }
    },
    ['public-active-polls', String(limit)],
    {
      revalidate: 60, // 60 seconds
      tags: ['polls'],
    }
  )();
}

/**
 * Fetches the primary active public poll for homepage or widget embedding.
 */
export async function getPublicActivePoll(): Promise<PublicPollData | null> {
  const polls = await getPublicActivePolls(1);
  return polls[0] || null;
}

/**
 * Fetches published, public editorial corrections for an article.
 * Strictly exposes only the approved public correction fields.
 */
export async function getPublicArticleCorrections(articleId: string): Promise<Array<{
  id: string;
  title_kn: string;
  title_en: string | null;
  correction_text_kn: string;
  correction_text_en: string | null;
  affected_field: string | null;
  published_at: string | null;
}>> {
  if (!articleId) return [];

  return unstable_cache(
    async () => {
      try {
        const supabase = getPublicSupabaseClient();
        const { data } = await supabase
          .from('article_corrections')
          .select('id, title_kn, title_en, correction_text_kn, correction_text_en, affected_field, published_at')
          .eq('article_id', articleId)
          .eq('status', 'published')
          .eq('is_public', true)
          .order('published_at', { ascending: false });

        return (data || []) as any;
      } catch {
        return [];
      }
    },
    ['public-article-corrections', articleId],
    {
      revalidate: 60, // 60 seconds
      tags: ['corrections', `corrections:${articleId}`],
    }
  )();
}

/**
 * Fetches active public live stories (live, closed, or archived).
 * Guaranteed RLS enforcement at kernel level.
 */
export async function getPublicActiveLiveStories(options: {
  limit?: number;
  status?: 'live' | 'closed' | 'archived';
} = {}): Promise<PublicLiveStory[]> {
  const { limit = 10, status } = options;

  return unstable_cache(
    async (): Promise<PublicLiveStory[]> => {
      try {
        const supabase = getPublicSupabaseClient();
        let query = supabase
          .from('live_stories')
          .select(`
            id,
            article_id,
            title_kn,
            title_en,
            slug,
            description_kn,
            description_en,
            status,
            category_id,
            thumbnail_url,
            is_featured,
            starts_at,
            ends_at,
            published_at,
            closed_at,
            archived_at,
            created_at,
            updated_at,
            category:categories (
              name_kn,
              name_en,
              slug
            )
          `)
          .is('deleted_at', null)
          .order('is_featured', { ascending: false })
          .order('published_at', { ascending: false })
          .limit(limit);

        if (status) {
          query = query.eq('status', status);
        } else {
          query = query.in('status', ['live', 'closed', 'archived']);
        }

        const { data, error } = await query;

        if (error || !data) {
          return [];
        }

        return data as unknown as PublicLiveStory[];
      } catch {
        return [];
      }
    },
    ['public-active-live-stories', String(limit), status || 'all'],
    {
      revalidate: 30, // 30 seconds
      tags: ['live-stories'],
    }
  )();
}

/**
 * Fetches a single publicly visible live story by its unique slug.
 * Memoized per server-render request lifecycle with React cache().
 */
export const getPublicLiveStoryBySlug = cache(async function getPublicLiveStoryBySlug(
  slug: string
): Promise<PublicLiveStory | null> {
  if (!slug) return null;

  return unstable_cache(
    async (): Promise<PublicLiveStory | null> => {
      try {
        const supabase = getPublicSupabaseClient();
        const { data, error } = await supabase
          .from('live_stories')
          .select(`
            id,
            article_id,
            title_kn,
            title_en,
            slug,
            description_kn,
            description_en,
            status,
            category_id,
            thumbnail_url,
            is_featured,
            starts_at,
            ends_at,
            published_at,
            closed_at,
            archived_at,
            created_at,
            updated_at,
            category:categories (
              name_kn,
              name_en,
              slug
            )
          `)
          .eq('slug', slug)
          .in('status', ['live', 'closed', 'archived'])
          .is('deleted_at', null)
          .maybeSingle();

        if (error || !data) {
          return null;
        }

        return data as unknown as PublicLiveStory;
      } catch {
        return null;
      }
    },
    ['public-live-story-by-slug', slug],
    {
      revalidate: 30, // 30 seconds
      tags: ['live-stories', `live-story:${slug}`],
    }
  )();
});

/**
 * Fetches published timeline updates for a public live story.
 */
export async function getPublicLiveStoryUpdates(
  storyId: string,
  options: { limit?: number; offset?: number } = {}
): Promise<PublicLiveStoryUpdate[]> {
  const { limit = 100, offset = 0 } = options;
  if (!storyId) return [];

  return unstable_cache(
    async (): Promise<PublicLiveStoryUpdate[]> => {
      try {
        const supabase = getPublicSupabaseClient();
        const { data, error } = await supabase
          .from('live_story_updates')
          .select(`
            id,
            live_story_id,
            sequence_number,
            title_kn,
            title_en,
            body_kn,
            body_en,
            update_type,
            status,
            is_breaking,
            is_pinned,
            occurred_at,
            published_at,
            media_id,
            public_metadata,
            created_at,
            updated_at,
            media:media (
              storage_path_public,
              thumbnail_path,
              caption_kn,
              alt_text_kn,
              width,
              height
            )
          `)
          .eq('live_story_id', storyId)
          .eq('status', 'published')
          .order('is_pinned', { ascending: false })
          .order('sequence_number', { ascending: false })
          .range(offset, offset + limit - 1);

        if (error || !data) {
          return [];
        }

        return data as unknown as PublicLiveStoryUpdate[];
      } catch {
        return [];
      }
    },
    ['public-live-story-updates', storyId, String(limit), String(offset)],
    {
      revalidate: 15, // 15 seconds
      tags: ['live-stories', `live-story-updates:${storyId}`],
    }
  )();
}
