import React from 'react';

export interface AdData {
  id: string;
  title: string;
  image_url: string;
  destination_url: string;
  width?: number | null;
  height?: number | null;
}

export interface AdSlotProps {
  placement: string;
  ad?: AdData | null;
  className?: string;
  locale?: string;
}

export function AdSlot({ placement, ad, className = '', locale = 'kn' }: AdSlotProps) {
  if (!ad) {
    return null;
  }

  const label = locale === 'kn' ? 'ಜಾಹೀರಾತು' : 'ADVERTISEMENT';

  return (
    <div className={`ad-slot my-4 flex flex-col items-center justify-center ${className}`}>
      <span className="text-[10px] uppercase font-medium text-gray-400 tracking-wider mb-1">
        {label}
      </span>
      <a
        href={ad.destination_url}
        target="_blank"
        rel="sponsored noopener noreferrer"
        className="block overflow-hidden rounded border border-gray-100 shadow-sm transition-opacity hover:opacity-95"
        title={ad.title}
        data-placement={placement}
        data-ad-id={ad.id}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={ad.image_url}
          alt={ad.title}
          className="max-w-full h-auto object-cover"
          loading="lazy"
        />
      </a>
    </div>
  );
}
