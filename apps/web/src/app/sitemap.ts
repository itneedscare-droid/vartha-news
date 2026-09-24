import type { MetadataRoute } from 'next';
import { getPublicSupabaseClient } from '@/lib/supabase/public';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const supabase = getPublicSupabaseClient();

  // Static core routes
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      lastModified: new Date(),
      changeFrequency: 'always',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/en`,
      lastModified: new Date(),
      changeFrequency: 'always',
      priority: 0.8,
    },
  ];

  try {
    // 1. Fetch active categories
    const { data: categoriesData } = await supabase
      .from('categories')
      .select('slug, updated_at')
      .eq('is_active', true);

    const categories = (categoriesData as unknown) as Array<{
      slug: string;
      updated_at?: string | null;
    }> | null;

    const categoryEntries: MetadataRoute.Sitemap = (categories || []).flatMap((cat) => [
      {
        url: `${baseUrl}/category/${cat.slug}`,
        lastModified: cat.updated_at ? new Date(cat.updated_at) : new Date(),
        changeFrequency: 'hourly',
        priority: 0.8,
      },
      {
        url: `${baseUrl}/en/category/${cat.slug}`,
        lastModified: cat.updated_at ? new Date(cat.updated_at) : new Date(),
        changeFrequency: 'hourly',
        priority: 0.7,
      },
    ]);

    // 2. Fetch recent published articles (RLS enforced: published & non-deleted only)
    const { data: articlesData } = await supabase
      .from('articles')
      .select('slug, updated_at, published_at, has_translation')
      .eq('status', 'published')
      .is('deleted_at', null)
      .order('published_at', { ascending: false })
      .limit(1000);

    const articles = (articlesData as unknown) as Array<{
      slug: string;
      updated_at?: string | null;
      published_at?: string | null;
      has_translation?: boolean | null;
    }> | null;

    const articleEntries: MetadataRoute.Sitemap = (articles || []).flatMap((article) => {
      const lastMod = article.updated_at || article.published_at || new Date().toISOString();
      const entries: MetadataRoute.Sitemap = [
        {
          url: `${baseUrl}/news/${article.slug}`,
          lastModified: new Date(lastMod),
          changeFrequency: 'daily',
          priority: 0.9,
        },
      ];

      if (article.has_translation) {
        entries.push({
          url: `${baseUrl}/en/news/${article.slug}`,
          lastModified: new Date(lastMod),
          changeFrequency: 'daily',
          priority: 0.8,
        });
      }

      return entries;
    });

    return [...staticRoutes, ...categoryEntries, ...articleEntries];
  } catch {
    return staticRoutes;
  }
}
