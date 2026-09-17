import React from 'react';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { getBranding } from '@/lib/branding/config';
import { SendNewsForm } from '@/components/public/tips/SendNewsForm';

interface SendNewsPageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: SendNewsPageProps): Promise<Metadata> {
  const { locale } = await params;
  const branding = await getBranding();
  const siteName = locale === 'kn' ? branding.site_name_kn || 'ವಾರ್ತಾ' : branding.site_name_en || 'Vartha';

  const title =
    locale === 'kn'
      ? `ನಮಗೆ ಸುದ್ದಿ ಕಳುಹಿಸಿ | ನಾಗರಿಕ ಪತ್ರಿಕೋದ್ಯಮ | ${siteName}`
      : `Send Us News | Citizen Journalism | ${siteName}`;

  const description =
    locale === 'kn'
      ? 'ನಿಮ್ಮ ಊರಿನ ಸಮಸ್ಯೆ, ಘಟನೆ ಅಥವಾ ವಿಶೇಷ ಸುದ್ದಿಗಳನ್ನು ವಾರ್ತಾ ಸಂಪಾದಕೀಯ ಮಂಡಳಿಗೆ ನೇರವಾಗಿ ಕಳುಹಿಸಿ.'
      : 'Submit local news, incidents, community stories, or investigative tips directly to Vartha.';

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
      locale: locale === 'kn' ? 'kn_IN' : 'en_US',
    },
    alternates: {
      canonical: locale === 'en' ? '/en/send-news' : '/send-news',
    },
  };
}

export default async function SendNewsPage({ params }: SendNewsPageProps) {
  const { locale } = await params;
  const headerList = await headers();
  const nonce = headerList.get('x-nonce') || undefined;

  return (
    <div className="py-2">
      <SendNewsForm locale={locale} nonce={nonce} />
    </div>
  );
}
