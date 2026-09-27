import { NextIntlClientProvider, hasLocale } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/i18n/routing';
import { Noto_Sans_Kannada, Noto_Serif_Kannada, Inter } from 'next/font/google';

const notoSansKannada = Noto_Sans_Kannada({
  subsets: ['kannada'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-noto-sans-kannada',
});

const notoSerifKannada = Noto_Serif_Kannada({
  subsets: ['kannada'],
  weight: ['600', '700'],
  display: 'swap',
  variable: '--font-noto-serif-kannada',
});

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-inter',
});

import { getBranding } from '@/lib/branding/config';

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  const [messages, branding] = await Promise.all([
    getMessages(),
    getBranding(),
  ]);

  const rawColor = branding.primary_color || '#1a365d';
  const safePrimaryColor = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(rawColor.trim())
    ? rawColor.trim()
    : '#1a365d';

  return (
    <html
      lang={locale}
      dir="ltr"
      className={`${notoSansKannada.variable} ${notoSerifKannada.variable} ${inter.variable}`}
    >
      <head>
        <style
          id="dynamic-branding-theme"
          dangerouslySetInnerHTML={{
            __html: `
              :root {
                --color-primary: ${safePrimaryColor};
                --color-primary-500: ${safePrimaryColor};
                --brand-primary: ${safePrimaryColor};
              }
            `,
          }}
        />
      </head>
      <body className="font-sans antialiased bg-white text-gray-900">
        <NextIntlClientProvider messages={messages}>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
