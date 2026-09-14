import React from 'react';
import { safeJsonLdStringify } from '@vartha/shared';

export interface NewsArticleJsonLdProps {
  url: string;
  title: string;
  description: string;
  images: string[];
  datePublished: string;
  dateModified: string;
  authorName: string;
  authorUrl?: string;
  publisherName: string;
  publisherLogoUrl?: string;
  categoryName?: string;
  categoryUrl?: string;
  locale?: string;
}

export function NewsArticleJsonLd({
  url,
  title,
  description,
  images,
  datePublished,
  dateModified,
  authorName,
  authorUrl,
  publisherName,
  publisherLogoUrl,
  categoryName,
  categoryUrl,
  locale = 'kn',
}: NewsArticleJsonLdProps) {
  const schemaArticle = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': url,
    },
    headline: title,
    description: description,
    image: images.length > 0 ? images : undefined,
    datePublished: datePublished,
    dateModified: dateModified || datePublished,
    inLanguage: locale === 'kn' ? 'kn-IN' : 'en-US',
    author: {
      '@type': 'Person',
      name: authorName,
      url: authorUrl || undefined,
    },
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

  const schemaBreadcrumbs = categoryName && categoryUrl
    ? {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: locale === 'kn' ? 'ಮುಖಪುಟ' : 'Home',
            item: url.split('/news/')[0] || '/',
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: categoryName,
            item: categoryUrl,
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: title,
            item: url,
          },
        ],
      }
    : null;

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(schemaArticle) }}
      />
      {schemaBreadcrumbs && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(schemaBreadcrumbs) }}
        />
      )}
    </>
  );
}
