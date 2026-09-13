import React from 'react';
import type { Metadata } from 'next';
import { getPublicActivePolls } from '@/lib/public-data';
import { getBranding } from '@/lib/branding/config';
import { PublicPollsList } from '@/components/public/polls/PublicPollsList';

interface PollsPageProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: PollsPageProps): Promise<Metadata> {
  const { locale } = await params;
  const branding = await getBranding();
  const siteName = locale === 'kn' ? branding.site_name_kn || 'ವಾರ್ತಾ' : branding.site_name_en || 'Vartha';

  const title =
    locale === 'kn'
      ? `ಸಾರ್ವಜನಿಕ ಸಮೀಕ್ಷೆಗಳು | ${siteName}`
      : `Public Opinion Polls | ${siteName}`;

  const description =
    locale === 'kn'
      ? 'ಕೊಡಗು ಮತ್ತು ಕರ್ನಾಟಕದ ಪ್ರಮುಖ ವಿಷಯಗಳ ಕುರಿತು ನಿಮ್ಮ ಅನಿಸಿಕೆಯನ್ನು ಸಮೀಕ್ಷೆಯ ಮೂಲಕ ಹಂಚಿಕೊಳ್ಳಿ.'
      : 'Share your perspective on key topics in Kodagu and Karnataka through our public opinion polls.';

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
      canonical: locale === 'en' ? '/en/polls' : '/polls',
    },
  };
}

export default async function PollsPage({ params }: PollsPageProps) {
  const { locale } = await params;
  const polls = await getPublicActivePolls(20);

  return (
    <div className="max-w-5xl mx-auto py-2">
      <PublicPollsList polls={polls} locale={locale} />
    </div>
  );
}
