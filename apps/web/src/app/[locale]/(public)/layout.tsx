import React from 'react';
import { getBranding } from '@/lib/branding/config';
import {
  getPublicCategories,
  getPublicBreakingNews,
  getPublicYouTubeLive,
} from '@/lib/public-data';
import { formatDate } from '@vartha/shared';
import { Header } from '@/components/public/Header';
import { BreakingNewsTicker } from '@/components/public/BreakingNewsTicker';
import { Footer } from '@/components/public/Footer';

export default async function PublicLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  // Server-side parallel fetch for public chrome
  const [branding, categories, breakingItems, liveConfig] = await Promise.all([
    getBranding(),
    getPublicCategories(),
    getPublicBreakingNews(),
    getPublicYouTubeLive(),
  ]);

  const todayFormatted = formatDate(new Date(), locale, {
    formatStyle: 'full',
    useKannadaNumerals: true,
  });

  return (
    <div className="flex flex-col min-h-screen bg-[#fafafa] text-gray-900 font-sans selection:bg-primary-100 selection:text-primary-900">
      <Header
        branding={branding}
        categories={categories}
        todayFormatted={todayFormatted}
        liveActive={Boolean(liveConfig?.is_active)}
        locale={locale}
      />

      <BreakingNewsTicker items={breakingItems} locale={locale} />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {children}
      </main>

      <Footer branding={branding} locale={locale} />
    </div>
  );
}
