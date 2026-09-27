/**
 * Media URL Safety and Next.js Image Optimizability Validation
 *
 * Enforces strict protocol and path validation on all public image sources.
 * Prevents script injection, SSRF, dangerous URI schemes, and signed storage leakage.
 */

const FORBIDDEN_SCHEME_PREFIXES = [
  'javascript:',
  'data:',
  'blob:',
  'vbscript:',
  'file:',
  'about:',
];

const PRIVATE_STORAGE_INDICATORS = [
  '/storage/v1/object/sign/',
  '/storage/v1/object/authenticated/',
  '/tip-attachments/',
  '/media-originals/',
  '/ai-creatives/',
];

/**
 * Validates whether an image URL is safe for public rendering.
 * Rejects non-strings, empty inputs, dangerous schemes, and private storage paths.
 */
export function isSafePublicImageUrl(url: unknown): boolean {
  if (!url || typeof url !== 'string') {
    return false;
  }

  const trimmed = url.trim();
  if (!trimmed) {
    return false;
  }

  const lower = trimmed.toLowerCase();

  // 1. Immediately reject dangerous protocol schemes
  for (const scheme of FORBIDDEN_SCHEME_PREFIXES) {
    if (lower.startsWith(scheme)) {
      return false;
    }
  }

  // 2. Reject protocol-relative URLs that might bypass host validation (//evil.com)
  if (lower.startsWith('//')) {
    return false;
  }

  // 3. Must be either an absolute HTTP/HTTPS URL or a clean relative path (/...)
  if (!lower.startsWith('http://') && !lower.startsWith('https://') && !lower.startsWith('/')) {
    return false;
  }

  // 4. Reject attempts to access private or signed Supabase storage buckets via public image tags
  for (const privatePath of PRIVATE_STORAGE_INDICATORS) {
    if (lower.includes(privatePath)) {
      return false;
    }
  }

  // Reject query-based signed storage access tokens or signature parameters
  if (
    lower.includes('token=') ||
    lower.includes('apikey=') ||
    lower.includes('signature=') ||
    lower.includes('x-amz-signature=')
  ) {
    return false;
  }

  // 5. If absolute URL, verify parseability
  if (lower.startsWith('http://') || lower.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return false;
      }
      if (!parsed.hostname || parsed.hostname.length < 3) {
        return false;
      }
    } catch {
      return false;
    }
  }

  return true;
}

/**
 * Checks whether an image URL matches the configured Next.js image remotePatterns,
 * allowing it to be safely optimized by next/image without runtime hostname errors.
 */
export function isOptimizableImageUrl(url: string): boolean {
  if (!isSafePublicImageUrl(url)) {
    return false;
  }

  const trimmed = url.trim();

  // Relative paths on current site are always optimizable
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }

  try {
    const parsed = new URL(trimmed);
    const hostname = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname;

    // Local Supabase Storage
    if ((hostname === 'localhost' || hostname === '127.0.0.1') && parsed.port === '54321') {
      return pathname.startsWith('/storage/v1/object/public/');
    }

    // Production Supabase Storage (*.supabase.co)
    if (hostname.endsWith('.supabase.co')) {
      return pathname.startsWith('/storage/v1/object/public/');
    }

    // Custom NEXT_PUBLIC_SUPABASE_URL if configured
    const envSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (envSupabaseUrl) {
      try {
        const envParsed = new URL(envSupabaseUrl);
        if (hostname === envParsed.hostname.toLowerCase()) {
          return pathname.startsWith('/storage/v1/object/public/');
        }
      } catch {
        // Ignore parsing error
      }
    }

    // Curated Unsplash fallback domain
    if (hostname === 'images.unsplash.com') {
      return true;
    }

    // Canonical YouTube video and live thumbnails
    if (hostname === 'i.ytimg.com' || hostname === 'img.youtube.com') {
      return pathname.startsWith('/vi/');
    }

    return false;
  } catch {
    return false;
  }
}
