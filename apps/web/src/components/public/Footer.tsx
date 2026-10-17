import React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { isSafePublicImageUrl } from '@/lib/media/safety';

export interface FooterProps {
  branding: Record<string, string>;
  locale?: string;
}

export function Footer({ branding, locale = 'kn' }: FooterProps) {
  const t = useTranslations('common');

  const siteName = locale === 'kn' ? branding.site_name_kn || 'ವಾರ್ತಾ' : branding.site_name_en || 'Vartha';
  const siteTagline = locale === 'kn' ? branding.site_tagline_kn || 'ಕೊಡಗಿನ ಧ್ವನಿ' : branding.site_tagline_en || 'The Voice of Kodagu';
  const copyright = locale === 'kn'
    ? branding.copyright_text_kn || '© 2026 ವಾರ್ತಾ'
    : branding.copyright_text_en || '© 2026 Vartha';

  const taluks = [
    { slug: 'madikeri', name_kn: 'ಮಡಿಕೇರಿ', name_en: 'Madikeri' },
    { slug: 'virajpet', name_kn: 'ವಿರಾಜಪೇಟೆ', name_en: 'Virajpet' },
    { slug: 'somwarpet', name_kn: 'ಸೋಮವಾರಪೇಟೆ', name_en: 'Somwarpet' },
    { slug: 'kushalnagar', name_kn: 'ಕುಶಾಲನಗರ', name_en: 'Kushalnagar' },
    { slug: 'ponnampet', name_kn: 'ಪೊನ್ನಂಪೇಟೆ', name_en: 'Ponnampet' },
  ];

  const mainCategories = [
    { slug: 'karnataka', name_kn: 'ಕರ್ನಾಟಕ', name_en: 'Karnataka' },
    { slug: 'politics', name_kn: 'ರಾಜಕೀಯ', name_en: 'Politics' },
    { slug: 'agriculture', name_kn: 'ಕೃಷಿ', name_en: 'Agriculture' },
    { slug: 'tourism', name_kn: 'ಪ್ರವಾಸೋದ್ಯಮ', name_en: 'Tourism' },
    { slug: 'sports', name_kn: 'ಕ್ರೀಡೆ', name_en: 'Sports' },
    { slug: 'special-report', name_kn: 'ವಿಶೇಷ ವರದಿ', name_en: 'Special Report' },
  ];

  const footerLogoUrl = (branding.logo_url && isSafePublicImageUrl(branding.logo_url))
    ? branding.logo_url
    : (branding.logo_mobile_url && isSafePublicImageUrl(branding.logo_mobile_url))
      ? branding.logo_mobile_url
      : '';

  return (
    <footer className="bg-[#161718] text-gray-300 text-sm border-t-4 border-[#a1000c] mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8">
          {/* Column 1 & 2: Brand & Mission */}
          <div className="lg:col-span-2 space-y-4">
            <div>
              <Link href={locale === 'en' ? '/en' : '/'} className="inline-block" data-testid="footer-brand-link">
                {footerLogoUrl ? (
                  <div className="flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={footerLogoUrl}
                      alt={siteName}
                      data-testid="footer-logo"
                      className="h-10 w-auto object-contain brightness-0 invert"
                    />
                    <div>
                      <h3 className="font-serif-kn text-xl font-black text-white tracking-tight">
                        {siteName}
                      </h3>
                      <p className="text-[10px] font-bold text-[#dc2626] tracking-widest uppercase">
                        {siteTagline}
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                    <h3 className="font-serif-kn text-2xl sm:text-3xl font-black text-white tracking-tight">
                      {siteName}
                    </h3>
                    <p className="text-[11px] font-bold text-[#dc2626] tracking-widest uppercase mt-0.5">
                      {siteTagline}
                    </p>
                  </>
                )}
              </Link>
            </div>
            <p className="text-gray-400 text-xs sm:text-sm leading-relaxed max-w-md">
              {t('editorial_mission')}
            </p>

            {/* Social Links */}
            <div className="flex items-center space-x-3 pt-2">
              <a
                href={branding.social_facebook || 'https://facebook.com'}
                target="_blank"
                rel="noopener noreferrer"
                className="w-8 h-8 rounded-full bg-[#202123] border border-[#2c2d30] hover:bg-[#a1000c] hover:border-[#a1000c] text-white flex items-center justify-center transition-colors shadow-xs"
                aria-label="Facebook"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                </svg>
              </a>
              <a
                href={branding.social_instagram || 'https://instagram.com'}
                target="_blank"
                rel="noopener noreferrer"
                className="w-8 h-8 rounded-full bg-[#202123] border border-[#2c2d30] hover:bg-[#a1000c] hover:border-[#a1000c] text-white flex items-center justify-center transition-colors shadow-xs"
                aria-label="Instagram"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                </svg>
              </a>
              <a
                href={branding.social_twitter || 'https://x.com'}
                target="_blank"
                rel="noopener noreferrer"
                className="w-8 h-8 rounded-full bg-[#202123] border border-[#2c2d30] hover:bg-[#a1000c] hover:border-[#a1000c] text-white flex items-center justify-center transition-colors shadow-xs"
                aria-label="X (Twitter)"
              >
                <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
              </a>
              <a
                href={branding.social_youtube || 'https://youtube.com'}
                target="_blank"
                rel="noopener noreferrer"
                className="w-8 h-8 rounded-full bg-[#202123] border border-[#2c2d30] hover:bg-[#a1000c] hover:border-[#a1000c] text-white flex items-center justify-center transition-colors shadow-xs"
                aria-label="YouTube"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                </svg>
              </a>
            </div>
          </div>

          {/* Column 3: Kodagu Taluks */}
          <div>
            <h4 className="text-white font-serif-kn font-bold uppercase tracking-wider text-xs mb-3 pb-1 border-b border-[#2c2d30]">
              {t('taluks')} (ಕೊಡಗು)
            </h4>
            <ul className="space-y-2">
              {taluks.map((tItem) => {
                const label = locale === 'kn' ? tItem.name_kn : tItem.name_en;
                const href = locale === 'en' ? `/en/category/${tItem.slug}` : `/category/${tItem.slug}`;
                return (
                  <li key={tItem.slug}>
                    <Link href={href} className="text-xs text-gray-400 hover:text-white transition-colors block">
                      {label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Column 4: Key Categories */}
          <div>
            <h4 className="text-white font-serif-kn font-bold uppercase tracking-wider text-xs mb-3 pb-1 border-b border-[#2c2d30]">
              {t('quick_links')}
            </h4>
            <ul className="space-y-2">
              {mainCategories.map((cItem) => {
                const label = locale === 'kn' ? cItem.name_kn : cItem.name_en;
                const href = locale === 'en' ? `/en/category/${cItem.slug}` : `/category/${cItem.slug}`;
                return (
                  <li key={cItem.slug}>
                    <Link href={href} className="text-xs text-gray-400 hover:text-white transition-colors block">
                      {label}
                    </Link>
                  </li>
                );
              })}
              <li className="pt-1 border-t border-[#2c2d30]/60">
                <Link
                  href={locale === 'en' ? '/en/polls' : '/polls'}
                  className="text-xs text-[#a1000c] hover:text-[#c81e1e] font-semibold transition-colors block"
                >
                  📊 {locale === 'kn' ? 'ಸಮೀಕ್ಷೆಗಳು' : 'Public Polls'}
                </Link>
              </li>
              <li>
                <Link
                  href={locale === 'en' ? '/en/send-news' : '/send-news'}
                  className="text-xs text-[#a1000c] hover:text-[#c81e1e] font-semibold transition-colors block"
                >
                  📰 {locale === 'kn' ? 'ಸುದ್ದಿ ಕಳುಹಿಸಿ' : 'Send Us News'}
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 5: Compliance & Legal */}
          <div>
            <h4 className="text-white font-serif-kn font-bold uppercase tracking-wider text-xs mb-3 pb-1 border-b border-[#2c2d30]">
              ಮಾಹಿತಿ / Legal
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <span className="text-gray-400">{t('about_us')}</span>
              </li>
              <li>
                <span className="text-gray-400">{t('editorial_policy')}</span>
              </li>
              <li>
                <span className="text-gray-400">{t('grievance')}</span>
              </li>
              <li>
                <span className="text-gray-400">{t('privacy_policy')}</span>
              </li>
              <li>
                <span className="text-gray-400">{t('terms_of_service')}</span>
              </li>
              <li>
                <a href="/feed.xml" className="text-[#a1000c] hover:text-[#c81e1e] transition-colors inline-flex items-center gap-1 font-semibold">
                  <svg className="w-3 h-3 fill-current" viewBox="0 0 24 24">
                    <circle cx="6.18" cy="17.82" r="2.18" />
                    <path d="M4 4.44v2.83c7.03 0 12.73 5.7 12.73 12.73h2.83c0-8.59-6.97-15.56-15.56-15.56zm0 5.66v2.83c3.9 0 7.07 3.17 7.07 7.07h2.83c0-5.47-4.43-9.9-9.9-9.9z" />
                  </svg>
                  <span>{t('rss_feed')}</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar: Copyright & Rights */}
        <div className="border-t border-[#2c2d30] mt-10 pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-gray-500">
          <p>{copyright}. {t('all_rights_reserved')}</p>
          <p className="mt-2 sm:mt-0 font-serif-kn">
            {siteName} Digital News Platform
          </p>
        </div>
      </div>
    </footer>
  );
}
