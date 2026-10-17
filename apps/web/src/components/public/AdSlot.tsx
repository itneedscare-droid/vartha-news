'use client';

import React, { useEffect } from 'react';
import { trackAdImpression, trackAdClick } from '@/lib/ads/client-tracker';
import { isSafePublicImageUrl } from '@/lib/media/safety';

export interface AdData {
  id: string;
  title: string;
  image_url: string;
  image_mobile_url?: string | null;
  destination_url: string | null;
  width?: number | null;
  height?: number | null;
  alt_text?: string | null;
}

export interface AdSlotProps {
  placement: string;
  ad?: AdData | null;
  className?: string;
  locale?: string;
}

const PLACEMENT_DEFAULT_DIMENSIONS: Record<string, { width: number; height: number }> = {
  header_banner: { width: 728, height: 90 },
  homepage_top: { width: 970, height: 250 },
  homepage_middle: { width: 728, height: 90 },
  homepage_sidebar: { width: 300, height: 250 },
  sidebar_top: { width: 300, height: 250 },
  sidebar_bottom: { width: 300, height: 250 },
  in_feed: { width: 300, height: 250 },
  article_top: { width: 728, height: 90 },
  article_middle: { width: 728, height: 90 },
  article_bottom: { width: 728, height: 90 },
  footer: { width: 728, height: 90 },
  mobile_top: { width: 320, height: 100 },
  mobile_middle: { width: 320, height: 250 },
};

export function AdSlot({ placement, ad, className = '', locale = 'kn' }: AdSlotProps) {
  useEffect(() => {
    if (ad?.id) {
      trackAdImpression({ adId: ad.id, placement, locale });
    }
  }, [ad?.id, placement, locale]);

  if (!ad || !isSafePublicImageUrl(ad.image_url)) {
    return null;
  }

  const defaultDims = PLACEMENT_DEFAULT_DIMENSIONS[placement] || { width: 300, height: 250 };
  const effectiveWidth = ad.width || defaultDims.width;
  const effectiveHeight = ad.height || defaultDims.height;
  const label = locale === 'kn' ? 'ಜಾಹೀರಾತು' : 'ADVERTISEMENT';

  const hasLink = Boolean(ad.destination_url && ad.destination_url.trim());
  const hasMobileImage = Boolean(ad.image_mobile_url && isSafePublicImageUrl(ad.image_mobile_url));

  const imageElement = (
    <picture className="block max-w-full">
      {hasMobileImage && (
        <source media="(max-width: 640px)" srcSet={ad.image_mobile_url!} />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={ad.image_url}
        alt={ad.alt_text || ad.title}
        width={effectiveWidth}
        height={effectiveHeight}
        className="max-w-full h-auto object-cover mx-auto"
        loading="lazy"
        decoding="async"
      />
    </picture>
  );

  return (
    <div className={`ad-slot my-4 flex flex-col items-center justify-center w-full max-w-full overflow-hidden ${className}`}>
      <span className="text-[10px] uppercase font-medium text-gray-400 tracking-wider mb-1">
        {label}
      </span>
      {hasLink ? (
        <a
          href={ad.destination_url!}
          target="_blank"
          rel="sponsored noopener noreferrer"
          className="block overflow-hidden rounded border border-gray-100 shadow-sm transition-opacity hover:opacity-95 max-w-full"
          title={ad.title}
          data-placement={placement}
          data-ad-id={ad.id}
          onClick={() => {
            trackAdClick({ adId: ad.id, placement, locale });
          }}
        >
          {imageElement}
        </a>
      ) : (
        <div
          className="block overflow-hidden rounded border border-gray-100 shadow-sm max-w-full"
          title={ad.title}
          data-placement={placement}
          data-ad-id={ad.id}
        >
          {imageElement}
        </div>
      )}
    </div>
  );
}
