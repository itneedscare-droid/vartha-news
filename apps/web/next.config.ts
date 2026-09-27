import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const securityHeaders = [
  {
    key: 'X-DNS-Prefetch-Control',
    value: 'on',
  },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=31536000; includeSubDomains; preload',
  },
  {
    key: 'X-Frame-Options',
    value: 'DENY',
  },
  {
    key: 'X-Content-Type-Options',
    value: 'nosniff',
  },
  {
    key: 'Referrer-Policy',
    value: 'strict-origin-when-cross-origin',
  },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(self)',
  },
  {
    key: 'Cross-Origin-Opener-Policy',
    value: 'same-origin',
  },
  {
    key: 'X-Permitted-Cross-Domain-Policies',
    value: 'none',
  },
];

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
let customSupabasePattern: {
  protocol: 'http' | 'https';
  hostname: string;
  port?: string;
  pathname: string;
} | null = null;

if (supabaseUrl) {
  try {
    const parsed = new URL(supabaseUrl);
    if (parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1' && !parsed.hostname.endsWith('.supabase.co')) {
      customSupabasePattern = {
        protocol: parsed.protocol.replace(':', '') as 'http' | 'https',
        hostname: parsed.hostname,
        port: parsed.port || undefined,
        pathname: '/storage/v1/object/public/**',
      };
    }
  } catch {
    // Ignore malformed URL
  }
}

const remotePatterns: Array<{
  protocol: 'http' | 'https';
  hostname: string;
  port?: string;
  pathname: string;
}> = [
  // Local development Supabase Storage
  {
    protocol: 'http',
    hostname: 'localhost',
    port: '54321',
    pathname: '/storage/v1/object/public/**',
  },
  {
    protocol: 'http',
    hostname: '127.0.0.1',
    port: '54321',
    pathname: '/storage/v1/object/public/**',
  },
  // Production Supabase Storage (strictly public bucket paths only)
  {
    protocol: 'https',
    hostname: '*.supabase.co',
    pathname: '/storage/v1/object/public/**',
  },
  // Curated Unsplash fallback images for multimedia editorial previews
  {
    protocol: 'https',
    hostname: 'images.unsplash.com',
    pathname: '/**',
  },
  // Canonical YouTube video and live stream thumbnails
  {
    protocol: 'https',
    hostname: 'i.ytimg.com',
    pathname: '/vi/**',
  },
];

if (customSupabasePattern) {
  remotePatterns.push(customSupabasePattern);
}

const nextConfig: NextConfig = {
  // Transpile the shared package
  transpilePackages: ['@vartha/shared'],
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 60,
    remotePatterns,
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '15mb',
    },
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
    ];
  },
};

export default withNextIntl(nextConfig);
