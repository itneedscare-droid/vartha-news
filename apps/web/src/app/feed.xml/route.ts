import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getBranding } from '@/lib/branding/config';

export const dynamic = 'force-dynamic';

export async function GET() {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const supabase = await createClient();
  const branding = await getBranding();

  const siteTitle = `${branding.site_name_kn || 'ವಾರ್ತಾ'} - ${branding.site_tagline_kn || 'ಕೊಡಗಿನ ಧ್ವನಿ'}`;
  const siteDesc = 'ಕೊಡಗು ಮತ್ತು ಕರ್ನಾಟಕದ ನೈಜ, ನಿಷ್ಪಕ್ಷಪಾತ ಮತ್ತು ವಿಶ್ವಾಸಾರ್ಹ ಜನಪರ ಡಿಜಿಟಲ್ ಪತ್ರಿಕೋದ್ಯಮ.';

  const { data: articlesData } = await supabase
    .from('articles')
    .select(`
      id,
      title,
      slug,
      excerpt,
      published_at,
      author:profiles!articles_author_id_fkey (
        display_name_kn,
        full_name
      )
    `)
    .eq('status', 'published')
    .is('deleted_at', null)
    .order('published_at', { ascending: false })
    .limit(50);

  const articles = (articlesData as unknown) as Array<{
    id: string;
    title: string;
    slug: string;
    excerpt?: string | null;
    published_at?: string | null;
    author?: {
      display_name_kn?: string | null;
      full_name?: string;
    } | null;
  }> | null;

  const itemsXml = (articles || [])
    .map((article) => {
      const pubDate = article.published_at ? new Date(article.published_at).toUTCString() : new Date().toUTCString();
      const articleUrl = `${baseUrl}/news/${article.slug}`;
      const author = article.author?.display_name_kn || article.author?.full_name || 'ವಾರ್ತಾ';

      const escapeXml = (str: string) =>
        str
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&apos;');

      return `    <item>
      <title>${escapeXml(article.title)}</title>
      <link>${articleUrl}</link>
      <guid isPermaLink="true">${articleUrl}</guid>
      <pubDate>${pubDate}</pubDate>
      <description>${escapeXml(article.excerpt || article.title)}</description>
      <author>${escapeXml(author)}</author>
    </item>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${siteTitle}</title>
    <link>${baseUrl}</link>
    <description>${siteDesc}</description>
    <language>kn</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
    <atom:link href="${baseUrl}/feed.xml" rel="self" type="application/rss+xml"/>
${itemsXml}
  </channel>
</rss>`;

  return new NextResponse(xml, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1200',
    },
  });
}
