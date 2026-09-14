'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useTranslations } from 'next-intl';

export interface SocialShareButtonsProps {
  url: string;
  title: string;
  className?: string;
}

export function SocialShareButtons({ url, title, className = '' }: SocialShareButtonsProps) {
  const t = useTranslations('common');
  const [copied, setCopied] = useState(false);
  const copyTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current) {
        clearTimeout(copyTimeoutRef.current);
      }
    };
  }, []);

  const encodedUrl = encodeURIComponent(url);
  const encodedTitle = encodeURIComponent(title);

  const whatsappUrl = `https://api.whatsapp.com/send?text=${encodedTitle}%20${encodedUrl}`;
  const facebookUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`;
  const twitterUrl = `https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`;
  const telegramUrl = `https://t.me/share/url?url=${encodedUrl}&text=${encodedTitle}`;

  const handleCopyLink = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        if (copyTimeoutRef.current) {
          clearTimeout(copyTimeoutRef.current);
        }
        copyTimeoutRef.current = setTimeout(() => setCopied(false), 2500);
      }
    } catch {
      // fallback
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title,
          url,
        });
      } catch {
        // user cancelled or share failed
      }
    }
  };

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider mr-1">
        {t('share')}:
      </span>

      {/* WhatsApp */}
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        title={t('share_whatsapp')}
        className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-green-600 text-white hover:bg-green-700 transition-colors shadow-sm"
        aria-label={t('share_whatsapp')}
      >
        <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
          <path d="M17.472 14.382c-.301-.15-1.782-.878-2.058-.978-.276-.1-.476-.15-.676.15s-.777.978-.952 1.179c-.175.201-.35.226-.651.075s-1.272-.469-2.423-1.496c-.896-.799-1.501-1.786-1.677-2.087s-.019-.464.132-.614c.135-.135.301-.35.451-.526.15-.175.201-.301.301-.501.101-.201.05-.376-.025-.526s-.676-1.63-1.026-2.232c-.341-.585-.688-.506-.948-.519l-.808-.015c-.276 0-.726.104-1.106.518-.38 1.013-1.453 2.83-1.453 5.485 0 2.655 1.93 5.217 2.2 5.578.27.361 3.8 5.803 9.207 8.136 1.286.555 2.29.887 3.072 1.135 1.293.411 2.469.353 3.399.214 1.037-.156 3.187-1.303 3.638-2.562.451-1.259.451-2.338.316-2.563-.135-.226-.336-.351-.637-.501z" />
          <path d="M12.004 0C5.373 0 0 5.373 0 12.004c0 2.115.548 4.184 1.587 6.008L0 24l6.163-1.617c1.761.96 3.754 1.467 5.841 1.467 6.631 0 12.004-5.373 12.004-12.004C24.008 5.373 18.635 0 12.004 0zm0 22.007c-1.896 0-3.753-.51-5.371-1.474l-.385-.228-3.992 1.047 1.066-3.892-.25-.398A9.972 9.972 0 012.001 12.004C2.001 6.488 6.488 2.001 12.004 2.001c5.516 0 10.003 4.487 10.003 10.003 0 5.516-4.487 10.003-10.003 10.003z" />
        </svg>
      </a>

      {/* Facebook */}
      <a
        href={facebookUrl}
        target="_blank"
        rel="noopener noreferrer"
        title={t('share_facebook')}
        className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-blue-600 text-white hover:bg-blue-700 transition-colors shadow-sm"
        aria-label={t('share_facebook')}
      >
        <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
        </svg>
      </a>

      {/* X / Twitter */}
      <a
        href={twitterUrl}
        target="_blank"
        rel="noopener noreferrer"
        title={t('share_twitter')}
        className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-black text-white hover:bg-gray-800 transition-colors shadow-sm"
        aria-label={t('share_twitter')}
      >
        <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      </a>

      {/* Telegram */}
      <a
        href={telegramUrl}
        target="_blank"
        rel="noopener noreferrer"
        title="Telegram"
        className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-sky-500 text-white hover:bg-sky-600 transition-colors shadow-sm"
        aria-label="Telegram"
      >
        <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
          <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.562 8.161c-.18.895-1.025 4.887-1.455 7.185-.182.973-.541 1.3-.888 1.332-.754.069-1.325-.498-2.057-.978-1.144-.751-1.79-1.218-2.898-1.948-1.282-.845-.451-1.311.28-2.071.191-.199 3.515-3.222 3.579-3.496.008-.035.015-.164-.061-.232-.077-.068-.19-.045-.272-.027-.116.026-1.96 1.246-5.534 3.659-.523.36-1 .536-1.423.526-.468-.01-1.369-.265-2.039-.483-.822-.267-1.477-.409-1.42-.863.03-.236.356-.479.977-.728 3.829-1.668 6.384-2.768 7.665-3.3 3.649-1.513 4.407-1.776 4.901-1.785.109-.002.35.025.507.152.132.107.168.252.185.354.017.102.038.332.02.513z" />
        </svg>
      </a>

      {/* Copy Link Button */}
      <button
        type="button"
        onClick={handleCopyLink}
        title={t('copy_link')}
        className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-gray-100 text-gray-700 hover:bg-gray-200 transition-colors shadow-sm relative"
        aria-label={t('copy_link')}
      >
        <svg className="w-4 h-4 fill-none stroke-current stroke-2" viewBox="0 0 24 24">
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </svg>
        {copied && (
          <span className="absolute -top-8 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-xs px-2 py-1 rounded whitespace-nowrap shadow-md">
            {t('link_copied')}
          </span>
        )}
      </button>

      {/* Native Web Share Button (if supported) */}
      {typeof navigator !== 'undefined' && 'share' in navigator && (
        <button
          type="button"
          onClick={handleNativeShare}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-gray-100 text-gray-700 text-xs font-medium hover:bg-gray-200 transition-colors ml-1 sm:hidden"
        >
          <svg className="w-3.5 h-3.5 fill-none stroke-current stroke-2" viewBox="0 0 24 24">
            <circle cx="18" cy="5" r="3" />
            <circle cx="6" cy="12" r="3" />
            <circle cx="18" cy="19" r="3" />
            <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
            <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
          </svg>
          <span>{t('share')}</span>
        </button>
      )}
    </div>
  );
}
