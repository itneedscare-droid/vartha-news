import React from 'react';
import type { PublicLiveStoryUpdate } from '@vartha/shared';

export interface LiveStoryJsonLdProps {
  url: string;
  title: string;
  description: string;
  images?: string[];
  startsAt?: string | null;
  endsAt?: string | null;
  publishedAt?: string | null;
  updatedAt?: string | null;
  publisherName: string;
  publisherLogoUrl?: string;
  locale?: string;
  categoryName?: string | null;
  categoryUrl?: string | null;
  updates?: PublicLiveStoryUpdate[];
}

/**
 * Escapes characters that could break out of a `<script>` tag.
 */
function safeJsonLdStringify(obj: any): string {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

export function LiveStoryJsonLd({
  url,
  title,
  description,
  images = [],
  startsAt,
  endsAt,
  publishedAt,
  updatedAt,
  publisherName,
  publisherLogoUrl,
  locale = 'kn',
  categoryName,
  categoryUrl,
  updates = [],
}: LiveStoryJsonLdProps) {
  const isKn = locale !== 'en';
  const pubDate = publishedAt || startsAt || new Date().toISOString();
  const modDate = updatedAt || pubDate;

  // Schema.org LiveBlogPosting representation
  // Strict isolation: only safe whitelisted fields are emitted.
  const schemaLiveBlog: Record<string, any> = {
    '@context': 'https://schema.org',
    '@type': 'LiveBlogPosting',
    '@id': url,
    headline: title,
    description: description || title,
    image: images.length > 0 ? images : undefined,
    coverageStartTime: startsAt || pubDate,
    coverageEndTime: endsAt || undefined,
    datePublished: pubDate,
    dateModified: modDate,
    inLanguage: isKn ? 'kn-IN' : 'en-US',
    url: url,
    publisher: {
      '@type': 'NewsMediaOrganization',
      name: publisherName,
      logo: publisherLogoUrl
        ? {
            '@type': 'ImageObject',
            url: publisherLogoUrl,
          }
        : undefined,
    },
  };

  // Include up to 50 latest published updates in structured data
  if (updates.length > 0) {
    schemaLiveBlog.liveBlogUpdate = updates.slice(0, 50).map((u) => {
      const uPub = u.published_at || u.occurred_at || u.created_at;
      return {
        '@type': 'BlogPosting',
        headline: u.title_kn || u.title_en || `Live Update #${u.sequence_number}`,
        articleBody: u.body_kn,
        datePublished: uPub,
        dateModified: u.updated_at || uPub,
        url: `${url}#update-${u.sequence_number}`,
      };
    });
  }

  // Breadcrumbs
  const siteUrl = url.split('/live')[0] || '';
  const schemaBreadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: isKn ? 'ಮುಖಪುಟ' : 'Home',
        item: siteUrl || '/',
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: isKn ? 'ಲೈವ್ ಕವರೇಜ್' : 'Live Coverage',
        item: `${siteUrl}${locale === 'en' ? '/en' : ''}/live`,
      },
      ...(categoryName && categoryUrl
        ? [
            {
              '@type': 'ListItem',
              position: 3,
              name: categoryName,
              item: categoryUrl.startsWith('http') ? categoryUrl : `${siteUrl}${categoryUrl}`,
            },
            {
              '@type': 'ListItem',
              position: 4,
              name: title,
              item: url,
            },
          ]
        : [
            {
              '@type': 'ListItem',
              position: 3,
              name: title,
              item: url,
            },
          ]),
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(schemaLiveBlog) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(schemaBreadcrumbs) }}
      />
    </>
  );
}
