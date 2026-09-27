/**
 * YouTube Live Validation Module
 *
 * Provides strict, server-side validation and canonicalization of YouTube URLs and video IDs.
 * Rejects malicious schemes, arbitrary external domains, and malformed inputs.
 */

export const YOUTUBE_VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

export interface YouTubeValidationResult {
  valid: boolean;
  videoId?: string;
  canonicalUrl?: string;
  error?: string;
}

const FORBIDDEN_SCHEME_PREFIXES = ['javascript:', 'data:', 'vbscript:', 'file:'];

const TRUSTED_YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

/**
 * Validates and canonicalizes a YouTube URL or direct 11-character video ID.
 */
export function validateAndCanonicalizeYouTubeInput(rawInput: unknown): YouTubeValidationResult {
  if (typeof rawInput !== 'string') {
    return { valid: false, error: 'YouTube input must be a non-empty string' };
  }

  const input = rawInput.trim();
  if (!input) {
    return { valid: false, error: 'YouTube input cannot be empty' };
  }

  const lower = input.toLowerCase();

  // 1. Immediately reject dangerous URI schemes
  for (const scheme of FORBIDDEN_SCHEME_PREFIXES) {
    if (lower.startsWith(scheme)) {
      return { valid: false, error: `Protocol '${scheme}' is strictly prohibited` };
    }
  }

  // 2. Direct 11-character Video ID format
  if (YOUTUBE_VIDEO_ID_REGEX.test(input)) {
    return {
      valid: true,
      videoId: input,
      canonicalUrl: `https://www.youtube.com/watch?v=${input}`,
    };
  }

  // 3. Attempt URL parsing
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(input);
  } catch {
    return { valid: false, error: 'Invalid URL format or malformed YouTube ID' };
  }

  // 4. Protocol check (must be http: or https:)
  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    return { valid: false, error: `Invalid protocol: '${parsedUrl.protocol}'. Only HTTP(S) permitted.` };
  }

  // 5. Hostname check
  const hostname = parsedUrl.hostname.toLowerCase();
  if (!TRUSTED_YOUTUBE_HOSTS.has(hostname)) {
    return { valid: false, error: `Arbitrary external domain '${hostname}' is not a trusted YouTube host` };
  }

  // 6. Extract video ID based on path / query
  let extractedId: string | null = null;

  if (hostname === 'youtu.be' || hostname === 'www.youtu.be') {
    // Format: https://youtu.be/VIDEO_ID
    const pathPart = parsedUrl.pathname.slice(1);
    const slashIdx = pathPart.indexOf('/');
    extractedId = slashIdx >= 0 ? pathPart.substring(0, slashIdx) : pathPart;
  } else {
    // Format: https://www.youtube.com/watch?v=VIDEO_ID
    if (parsedUrl.pathname === '/watch') {
      extractedId = parsedUrl.searchParams.get('v');
    }
    // Format: https://www.youtube.com/live/VIDEO_ID
    else if (parsedUrl.pathname.startsWith('/live/')) {
      const parts = parsedUrl.pathname.split('/');
      extractedId = parts[2] || null;
    }
    // Format: https://www.youtube.com/embed/VIDEO_ID
    else if (parsedUrl.pathname.startsWith('/embed/')) {
      const parts = parsedUrl.pathname.split('/');
      extractedId = parts[2] || null;
    }
    // Format: https://www.youtube.com/v/VIDEO_ID
    else if (parsedUrl.pathname.startsWith('/v/')) {
      const parts = parsedUrl.pathname.split('/');
      extractedId = parts[2] || null;
    }
  }

  if (!extractedId || !YOUTUBE_VIDEO_ID_REGEX.test(extractedId)) {
    return {
      valid: false,
      error: 'Could not extract a valid 11-character YouTube video ID from the provided URL',
    };
  }

  return {
    valid: true,
    videoId: extractedId,
    canonicalUrl: `https://www.youtube.com/watch?v=${extractedId}`,
  };
}

/**
 * Returns canonical YouTube thumbnail URLs for a validated video ID.
 * Returns null if the video ID does not match the strict 11-character regex.
 */
export function getYouTubeThumbnailUrls(videoId: string | null | undefined): {
  maxres: string;
  hq: string;
  mq: string;
  default: string;
} | null {
  if (!videoId || typeof videoId !== 'string') {
    return null;
  }
  const cleanId = videoId.trim();
  if (!YOUTUBE_VIDEO_ID_REGEX.test(cleanId)) {
    return null;
  }
  return {
    maxres: `https://i.ytimg.com/vi/${cleanId}/maxresdefault.jpg`,
    hq: `https://i.ytimg.com/vi/${cleanId}/hqdefault.jpg`,
    mq: `https://i.ytimg.com/vi/${cleanId}/mqdefault.jpg`,
    default: `https://i.ytimg.com/vi/${cleanId}/default.jpg`,
  };
}
