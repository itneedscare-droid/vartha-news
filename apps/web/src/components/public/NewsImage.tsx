import React from 'react';
import Image from 'next/image';
import { isSafePublicImageUrl, isOptimizableImageUrl } from '@/lib/media/safety';

export interface NewsImageProps {
  src?: string | null;
  alt: string;
  priority?: boolean;
  sizes?: string;
  fill?: boolean;
  width?: number;
  height?: number;
  className?: string;
  fallbackPlaceholder?: React.ReactNode;
  loading?: 'lazy' | 'eager';
  objectFit?: 'cover' | 'contain' | 'fill' | 'none' | 'scale-down';
}

/**
 * Production-ready image component for news articles, media desks, and editorial cards.
 *
 * - Automatically validates source URLs against dangerous schemes and private storage paths.
 * - Routes local and Supabase Storage images through Next.js Image Optimization (AVIF/WebP + responsive srcset).
 * - Safely falls back to native <img> for verified external URLs not in remotePatterns to prevent runtime host crashes.
 * - Enforces stable dimensions / fill layout to completely eliminate Cumulative Layout Shift (CLS).
 * - Prioritizes above-the-fold hero/LCP images only when explicitly requested.
 */
export function NewsImage({
  src,
  alt,
  priority = false,
  sizes,
  fill,
  width,
  height,
  className = '',
  fallbackPlaceholder = null,
  loading,
}: NewsImageProps) {
  // Validate safety
  if (!src || !isSafePublicImageUrl(src)) {
    return <>{fallbackPlaceholder}</>;
  }

  const safeSrc = src.trim();
  const effectiveLoading = loading || (priority ? 'eager' : 'lazy');
  const shouldUseFill = fill ?? (!width && !height);

  // If URL is supported by Next.js image optimization
  if (isOptimizableImageUrl(safeSrc)) {
    if (shouldUseFill) {
      return (
        <Image
          src={safeSrc}
          alt={alt}
          fill
          priority={priority}
          sizes={sizes || '100vw'}
          className={className}
          loading={priority ? undefined : effectiveLoading}
        />
      );
    }

    return (
      <Image
        src={safeSrc}
        alt={alt}
        width={width || 600}
        height={height || 400}
        priority={priority}
        sizes={sizes}
        className={className}
        loading={priority ? undefined : effectiveLoading}
      />
    );
  }

  // Safe external image (native img with async decoding and layout preservation)
  if (shouldUseFill) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={safeSrc}
        alt={alt}
        loading={effectiveLoading}
        decoding="async"
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={safeSrc}
      alt={alt}
      width={width}
      height={height}
      loading={effectiveLoading}
      decoding="async"
      className={className}
    />
  );
}
