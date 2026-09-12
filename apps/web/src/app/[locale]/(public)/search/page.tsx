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
    <div className="max-w-4xl mx-auto space-y-6 sm:space-y-8 py-2">
      {/* Search Bar Header */}
      <div className="bg-white rounded-xs p-5 sm:p-8 border border-[#e5e2df] shadow-xs">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-2.5 h-7 bg-[#a1000c] rounded-xs shrink-0" />
          <h1 className="font-serif-kn text-2xl sm:text-3xl font-bold text-[#1a1a1a]">
            {locale === 'kn' ? 'ಸುದ್ದಿ ಹುಡುಕಿ' : 'Search News'}
          </h1>
        </div>

        <form action={locale === 'en' ? '/en/search' : '/search'} method="GET" className="relative">
          <input
            type="search"
            name="q"
            defaultValue={query}
            placeholder={locale === 'kn' ? 'ಸುದ್ದಿ, ವಿಷಯ ಅಥವಾ ಸ್ಥಳದ ಹೆಸರು ನಮೂದಿಸಿ...' : 'Enter keywords, topic, or location...'}
            className="w-full px-5 py-3.5 pl-12 pr-28 text-sm sm:text-base border border-[#e5e2df] rounded-xs focus:outline-none focus:ring-2 focus:ring-[#a1000c] focus:border-transparent bg-[#f5f3f1] text-[#1a1a1a]"
            autoFocus
          />
          <svg
            className="w-5 h-5 text-[#5c5b59] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <button
            type="submit"
            className="absolute right-2 top-1/2 -translate-y-1/2 px-5 py-2 bg-[#a1000c] text-white rounded-xs text-xs font-bold uppercase tracking-wider hover:bg-[#c81e1e] transition-colors shadow-xs"
          >
            {locale === 'kn' ? 'ಹುಡುಕಿ' : 'Search'}
          </button>
        </form>
      </div>

      {/* Results Section */}
      {query && (
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-[#e5e2df] text-xs sm:text-sm text-[#5c5b59]">
            <span>
              {locale === 'kn' ? 'ಹುಡುಕಾಟದ ಫಲಿತಾಂಶಗಳು:' : 'Search results for:'}{' '}
              <strong className="text-[#1a1a1a] font-bold">&quot;{query}&quot;</strong>
            </span>
            <span className="font-bold text-xs bg-[#f5f3f1] border border-[#e5e2df] px-2.5 py-1 rounded-xs text-[#a1000c]">
              {results.length} {locale === 'kn' ? 'ವರದಿಗಳು' : 'articles'}
            </span>
          </div>

          {results.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
              {results.map((article) => (
                <ArticleCard key={article.id} article={article} variant="lead" locale={locale} />
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-xs p-12 text-center border border-[#e5e2df] shadow-xs">
              <div className="w-12 h-12 mx-auto rounded-full bg-[#a1000c]/10 text-[#a1000c] flex items-center justify-center mb-3">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <h3 className="font-serif-kn text-lg font-bold text-[#1a1a1a] mb-1">
                {locale === 'kn' ? 'ಯಾವುದೇ ಫಲಿತಾಂಶಗಳು ಕಂಡುಬಂದಿಲ್ಲ' : 'No articles matched your search'}
              </h3>
              <p className="font-serif-kn text-sm text-[#5c5b59]">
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
