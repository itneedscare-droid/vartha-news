import React from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { getPublicArticles } from '@/lib/public-data';
import { getBranding } from '@/lib/branding/config';
import { ArticleCard } from '@/components/public/ArticleCard';

interface CategoryPageProps {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ page?: string }>;
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const supabase = await createClient();
  const [branding, { data: categoryRaw }] = await Promise.all([
    getBranding(),
    supabase
      .from('categories')
      .select('name_kn, name_en, description_kn, description_en')
      .eq('slug', slug)
      .eq('is_active', true)
      .maybeSingle(),
  ]);

  const category = (categoryRaw as unknown) as {
    name_kn: string;
    name_en?: string | null;
    description_kn?: string | null;
    description_en?: string | null;
  } | null;

  if (!category) {
    return {
      title: locale === 'kn' ? 'ವಿಭಾಗ ಕಂಡುಬಂದಿಲ್ಲ | ವಾರ್ತಾ' : 'Category Not Found | Vartha',
    };
  }

  const siteName = locale === 'kn' ? branding.site_name_kn || 'ವಾರ್ತಾ' : branding.site_name_en || 'Vartha';
  const categoryName = locale === 'kn' ? category.name_kn : category.name_en || category.name_kn;
  const description = locale === 'kn'
    ? category.description_kn || `${categoryName} ಇತ್ತೀಚಿನ ಸುದ್ದಿಗಳು ಮತ್ತು ವಿಶ್ಲೇಷಣೆ - ${siteName}`
    : category.description_en || `Latest ${categoryName} news and updates - ${siteName}`;

  return {
    title: `${categoryName} | ${siteName}`,
    description: description,
    alternates: {
      canonical: locale === 'en' ? `/en/category/${slug}` : `/category/${slug}`,
      languages: {
        kn: `/category/${slug}`,
        en: `/en/category/${slug}`,
      },
    },
  };
}

export default async function CategoryArchivePage({
  params,
  searchParams,
}: CategoryPageProps) {
  const { locale, slug } = await params;
  const { page } = await searchParams;

  const currentPage = Math.max(1, parseInt(page || '1', 10));
  const limit = 12;
  const offset = (currentPage - 1) * limit;

  const supabase = await createClient();

  // Fetch category details
  const { data: categoryData } = await supabase
    .from('categories')
    .select('id, name_kn, name_en, slug, description_kn, description_en, parent_id')
    .eq('slug', slug)
    .eq('is_active', true)
    .maybeSingle();

  const category = (categoryData as unknown) as {
    id: string;
    name_kn: string;
    name_en?: string | null;
    slug: string;
    description_kn?: string | null;
    description_en?: string | null;
    parent_id?: string | null;
  } | null;

  if (!category) {
    notFound();
  }

  // Fetch published articles in this category
  const articles = await getPublicArticles({
    categorySlug: slug,
    limit,
    offset,
  });

  const categoryName = locale === 'kn' ? category.name_kn : category.name_en || category.name_kn;
  const description = locale === 'kn' ? category.description_kn : category.description_en;

  // Kodagu sub-taluks filter tabs if on kodagu category
  const isKodaguMain = slug === 'kodagu';
  const taluks = [
    { slug: 'madikeri', name_kn: 'ಮಡಿಕೇರಿ', name_en: 'Madikeri' },
    { slug: 'virajpet', name_kn: 'ವಿರಾಜಪೇಟೆ', name_en: 'Virajpet' },
    { slug: 'somwarpet', name_kn: 'ಸೋಮವಾರಪೇಟೆ', name_en: 'Somwarpet' },
    { slug: 'kushalnagar', name_kn: 'ಕುಶಾಲನಗರ', name_en: 'Kushalnagar' },
    { slug: 'ponnampet', name_kn: 'ಪೊನ್ನಂಪೇಟೆ', name_en: 'Ponnampet' },
  ];

  return (
    <div className="space-y-8 py-2">
      {/* 1. Category Header & Breadcrumbs */}
      <div className="bg-white rounded-2xl p-6 sm:p-8 border border-gray-100 shadow-xs">
        <nav className="flex items-center gap-2 text-xs font-semibold text-gray-400 mb-3" aria-label="Breadcrumb">
          <Link href={locale === 'en' ? '/en' : '/'} className="hover:text-primary-600">
            {locale === 'kn' ? 'ಮುಖಪುಟ' : 'Home'}
          </Link>
          <span>/</span>
          <span className="text-primary-700">{categoryName}</span>
        </nav>

        <h1 className="text-3xl sm:text-4xl font-black text-gray-950 tracking-tight leading-tight">
          {categoryName}
        </h1>

        {description && (
          <p className="mt-2 text-sm sm:text-base text-gray-600 max-w-2xl leading-relaxed">
            {description}
          </p>
        )}

        {/* Subcategory / Taluks pills for Kodagu */}
        {isKodaguMain && (
          <div className="mt-5 pt-4 border-t border-gray-100 flex items-center gap-2 overflow-x-auto text-xs scrollbar-none">
            <span className="text-gray-400 font-semibold uppercase tracking-wider flex-shrink-0">
              ತಾಲೂಕುಗಳು:
            </span>
            {taluks.map((t) => (
              <Link
                key={t.slug}
                href={locale === 'en' ? `/en/category/${t.slug}` : `/category/${t.slug}`}
                className="px-3 py-1 rounded-full bg-gray-100 hover:bg-primary-50 hover:text-primary-700 font-medium text-gray-700 transition-colors whitespace-nowrap"
              >
                {locale === 'kn' ? t.name_kn : t.name_en}
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* 2. Article Grid */}
      {articles.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {articles.map((article) => (
            <ArticleCard key={article.id} article={article} variant="grid" locale={locale} />
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-2xl p-12 text-center border border-gray-100 shadow-xs">
          <div className="w-12 h-12 mx-auto rounded-full bg-gray-100 text-gray-400 flex items-center justify-center mb-3">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z" />
            </svg>
          </div>
          <h3 className="text-lg font-bold text-gray-800 mb-1">
            {locale === 'kn' ? 'ಈ ವಿಭಾಗದಲ್ಲಿ ಸದ್ಯಕ್ಕೆ ಲೇಖನಗಳಿಲ್ಲ' : 'No articles in this category yet'}
          </h3>
          <p className="text-sm text-gray-500 mb-4">
            {locale === 'kn'
              ? 'ಹೊಸ ಸುದ್ದಿಗಳು ಶೀಘ್ರದಲ್ಲೇ ಪ್ರಕಟವಾಗಲಿವೆ.'
              : 'New updates will be published soon.'}
          </p>
          <Link
            href={locale === 'en' ? '/en' : '/'}
            className="inline-flex items-center px-4 py-2 rounded-lg bg-primary-600 text-white text-xs font-semibold hover:bg-primary-700 transition-colors"
          >
            {locale === 'kn' ? 'ಮುಖಪುಟಕ್ಕೆ ಹಿಂತಿರುಗಿ' : 'Back to Home'}
          </Link>
        </div>
      )}

      {/* 3. Pagination Controls */}
      {articles.length >= limit && (
        <div className="flex items-center justify-center gap-3 pt-6">
          {currentPage > 1 && (
            <Link
              href={`/category/${slug}?page=${currentPage - 1}`}
              className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
              {locale === 'kn' ? 'ಹಿಂದಿನ ಪುಟ' : 'Previous'}
            </Link>
          )}
          <span className="text-xs text-gray-500">
            {locale === 'kn' ? `ಪುಟ ${currentPage}` : `Page ${currentPage}`}
          </span>
          <Link
            href={`/category/${slug}?page=${currentPage + 1}`}
            className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            {locale === 'kn' ? 'ಮುಂದಿನ ಪುಟ' : 'Next'}
          </Link>
        </div>
      )}
    </div>
  );
}
