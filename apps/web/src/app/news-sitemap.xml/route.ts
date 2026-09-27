import { NextResponse } from 'next/server';
import { getPublicSupabaseClient } from '@/lib/supabase/public';
import { getBranding } from '@/lib/branding/config';

export const dynamic = 'force-dynamic';

export async function GET() {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const supabase = getPublicSupabaseClient();
  const branding = await getBranding();
  const publicationName = branding.site_name_kn || 'ವಾರ್ತಾ';

  // Google News guidelines strictly require articles published within the last 48 hours
  const twoDaysAgo = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();

  const { data: articlesData } = await supabase
    .from('articles')
    .select('title, slug, published_at')
    .eq('status', 'published')
    .is('deleted_at', null)
    .gte('published_at', twoDaysAgo)
    .order('published_at', { ascending: false })
    .limit(250);

  const articles = (articlesData as unknown) as Array<{
    title: string;
    slug: string;
    published_at?: string | null;
  }> | null;

  const itemsXml = (articles || [])
    .map((article) => {
      const pubDate = article.published_at ? new Date(article.published_at).toISOString() : new Date().toISOString();
      const escapedTitle = article.title
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');

      return `  <url>
    <loc>${baseUrl}/news/${article.slug}</loc>
    <news:news>
      <news:publication>
        <news:name>${publicationName}</news:name>
        <news:language>kn</news:language>
      </news:publication>
      <news:publication_date>${pubDate}</news:publication_date>
      <news:title>${escapedTitle}</news:title>
    </news:news>
  </url>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${itemsXml}
</urlset>`;

  return new NextResponse(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
    },
  });
}
