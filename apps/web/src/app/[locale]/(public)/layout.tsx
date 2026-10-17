import React from 'react';
import { getBranding } from '@/lib/branding/config';
import {
  getPublicCategories,
  getPublicBreakingNews,
  getActiveYouTubeLive,
  getPublicActiveAd,
} from '@/lib/public-data';
import { formatDate } from '@vartha/shared';
import { Header } from '@/components/public/Header';
import { LiveNowBar } from '@/components/public/YouTubeLiveBanner';
import { BreakingNewsTicker } from '@/components/public/BreakingNewsTicker';
import { Footer } from '@/components/public/Footer';
import { AdSlot } from '@/components/public/AdSlot';

export default async function PublicLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  // Server-side parallel fetch for public chrome
  const [branding, categories, breakingItems, liveConfig, headerAd, footerAd, mobileTopAd] = await Promise.all([
    getBranding(),
    getPublicCategories(),
    getPublicBreakingNews(),
    getActiveYouTubeLive(),
    getPublicActiveAd('header_banner'),
    getPublicActiveAd('footer'),
    getPublicActiveAd('mobile_top'),
  ]);

  const renderedLayoutAdIds = new Set<string>();
  if (headerAd?.id) renderedLayoutAdIds.add(headerAd.id);

  const effectiveMobileTopAd =
    mobileTopAd && !renderedLayoutAdIds.has(mobileTopAd.id) ? mobileTopAd : null;
  if (effectiveMobileTopAd?.id) renderedLayoutAdIds.add(effectiveMobileTopAd.id);

  const effectiveFooterAd =
    footerAd && !renderedLayoutAdIds.has(footerAd.id) ? footerAd : null;
  if (effectiveFooterAd?.id) renderedLayoutAdIds.add(effectiveFooterAd.id);

  const todayFormatted = formatDate(new Date(), locale, {
    formatStyle: 'full',
    useKannadaNumerals: false,
  });

  return (
    <div className="flex flex-col min-h-screen bg-[#fbf9f8] text-[#1a1a1a] font-sans selection:bg-[#a1000c]/10 selection:text-[#a1000c]">
      <Header
        branding={branding}
        categories={categories}
        todayFormatted={todayFormatted}
        liveActive={Boolean(liveConfig?.is_active)}
        headerAd={headerAd}
        locale={locale}
      />

      <LiveNowBar config={liveConfig} locale={locale} />

      <BreakingNewsTicker items={breakingItems} locale={locale} />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {effectiveMobileTopAd && (
          <AdSlot
            placement="mobile_top"
            ad={effectiveMobileTopAd}
            locale={locale}
            className="sm:hidden mb-6"
          />
        )}
        {children}
      </main>

      {effectiveFooterAd && (
        <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <AdSlot
            placement="footer"
            ad={effectiveFooterAd}
            locale={locale}
            className="my-6"
          />
        </div>
      )}

      <Footer branding={branding} locale={locale} />
    </div>
  );
}
