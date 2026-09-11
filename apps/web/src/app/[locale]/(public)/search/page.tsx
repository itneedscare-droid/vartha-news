import React from 'react';
import type { Metadata } from 'next';
import { searchPublicArticles } from '@/lib/public-data';
import { getBranding } from '@/lib/branding/config';
import { ArticleCard } from '@/components/public/ArticleCard';

interface SearchPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string }>;
}

export async function generateMetadata({ params, searchParams }: SearchPageProps): Promise<Metadata> {
  const { locale } = await params;
  const { q } = await searchParams;
  const branding = await getBranding();
  const siteName = locale === 'kn' ? branding.site_name_kn || 'ವಾರ್ತಾ' : branding.site_name_en || 'Vartha';

  const title = q
    ? `${q} - ${locale === 'kn' ? 'ಹುಡುಕಾಟದ ಫಲಿತಾಂಶಗಳು' : 'Search Results'} | ${siteName}`
    : `${locale === 'kn' ? 'ಸುದ್ದಿ ಹುಡುಕಿ' : 'Search News'} | ${siteName}`;

  return {
    title,
    robots: {
      index: false, // Don't index dynamic search result pages
      follow: true,
    },
  };
}

export default async function SearchPage({ params, searchParams }: SearchPageProps) {
  const { locale } = await params;
  const { q } = await searchParams;
  const query = q?.trim() || '';

  const results = query ? await searchPublicArticles(query, { limit: 24 }) : [];

  return (
    <div className="max-w-4xl mx-auto space-y-8 py-4">
      {/* Search Bar Header */}
      <div className="bg-white rounded-2xl p-6 sm:p-8 border border-gray-100 shadow-xs">
        <h1 className="text-2xl sm:text-3xl font-black text-gray-900 mb-4">
          {locale === 'kn' ? 'ಸುದ್ದಿ ಹುಡುಕಿ' : 'Search News'}
        </h1>

        <form action={locale === 'en' ? '/en/search' : '/search'} method="GET" className="relative">
          <input
            type="search"
            name="q"
            defaultValue={query}
            placeholder={locale === 'kn' ? 'ಸುದ್ದಿ, ವಿಷಯ ಅಥವಾ ಸ್ಥಳದ ಹೆಸರು ನಮೂದಿಸಿ...' : 'Enter keywords, topic, or location...'}
            className="w-full px-5 py-3.5 pl-12 pr-28 text-base border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent bg-gray-50 text-gray-900"
            autoFocus
          />
          <svg
            className="w-5 h-5 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <button
            type="submit"
            className="absolute right-2 top-1/2 -translate-y-1/2 px-5 py-2 bg-primary-600 text-white rounded-lg text-sm font-semibold hover:bg-primary-700 transition-colors shadow-xs"
          >
            {locale === 'kn' ? 'ಹುಡುಕಿ' : 'Search'}
          </button>
        </form>
      </div>

      {/* Results Section */}
      {query && (
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-gray-200 text-sm text-gray-600">
            <span>
              {locale === 'kn' ? 'ಹುಡುಕಾಟದ ಫಲಿತಾಂಶಗಳು:' : 'Search results for:'}{' '}
              <strong className="text-gray-900">&quot;{query}&quot;</strong>
            </span>
            <span className="font-medium text-xs bg-gray-100 px-2.5 py-1 rounded-full text-gray-700">
              {results.length} {locale === 'kn' ? 'ವರದಿಗಳು' : 'articles'}
            </span>
          </div>

          {results.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {results.map((article) => (
                <ArticleCard key={article.id} article={article} variant="lead" locale={locale} />
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-2xl p-12 text-center border border-gray-100 shadow-xs">
              <div className="w-12 h-12 mx-auto rounded-full bg-gray-100 text-gray-400 flex items-center justify-center mb-3">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <h3 className="text-lg font-bold text-gray-800 mb-1">
                {locale === 'kn' ? 'ಯಾವುದೇ ಫಲಿತಾಂಶಗಳು ಕಂಡುಬಂದಿಲ್ಲ' : 'No articles matched your search'}
              </h3>
              <p className="text-sm text-gray-500">
                {locale === 'kn'
                  ? 'ದಯವಿಟ್ಟು ಬೇರೆ ಪದಗಳನ್ನು ಬಳಸಿ ಅಥವಾ ಕಾಗುಣಿತವನ್ನು ಪರೀಕ್ಷಿಸಿ ಮತ್ತೊಮ್ಮೆ ಪ್ರಯತ್ನಿಸಿ.'
                  : 'Please check the spelling or try searching with different keywords.'}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
