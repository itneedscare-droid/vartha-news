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
    <div className="flex flex-col min-h-screen bg-[#fbf9f8] text-[#1a1a1a] font-sans selection:bg-primary/20 selection:text-primary">
      {/* Skip to Content for Keyboard & Screen Reader Accessibility */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-white focus:text-[#1a365d] focus:font-bold focus:shadow-xl focus:rounded-md focus:outline-none focus:ring-2 focus:ring-[#1a365d] focus:border focus:border-gray-200"
      >
        {locale === 'kn' ? 'ಮುಖ್ಯ ವಿಷಯಕ್ಕೆ ತೆರಳಿ' : 'Skip to main content'}
      </a>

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

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 focus:outline-none" id="main-content" tabIndex={-1}>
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
