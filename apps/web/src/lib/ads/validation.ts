/**
 * Ad URL and Schedule Validation Utilities
 * Standalone without framework imports for isomorphic use in client, server, and test runners.
 */

/**
 * Strictly validates destination URLs.
 * Rejects javascript:, data:, vbscript:, file:, ftp:, relative paths, or malformed strings.
 * Only http: and https: protocols are permitted.
 */
export function validateDestinationUrl(url?: string | null): { valid: boolean; error?: string } {
  // Destination URL is optional. Empty, null, or whitespace-only values are valid.
  if (!url || typeof url !== 'string' || !url.trim()) {
    return { valid: true };
  }

  const trimmed = url.trim();

  // Explicit check for dangerous schemes before URL constructor
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:') ||
    lower.startsWith('about:') ||
    lower.startsWith('blob:') ||
    lower.startsWith('ftp:')
  ) {
    return { valid: false, error: 'Unsafe URL protocol detected' };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, error: 'Destination URL must use http:// or https:// protocol' };
    }
    // Reject URLs with embedded credentials
    if (parsed.username || parsed.password) {
      return { valid: false, error: 'Destination URL cannot contain embedded credentials' };
    }
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!host || host.length < 1) {
      return { valid: false, error: 'Invalid destination URL hostname' };
    }
    // Reject loopback addresses (IPv4, IPv6, unspecified 0.0.0.0, and IPv4-mapped IPv6)
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '0' ||
      host === '::1' ||
      host === '::' ||
      /^127\./.test(host) ||
      host.includes('127.0.0.1') ||
      host.includes('7f00:1') ||
      host.startsWith('::ffff:7f') ||
      host.startsWith('::ffff:127.')
    ) {
      return { valid: false, error: 'Destination URL cannot point to loopback address' };
    }
    // Reject cloud metadata service endpoints (AWS, GCP, Azure, DigitalOcean, and IPv4-mapped IPv6)
    if (
      host === '169.254.169.254' ||
      host === 'metadata.google.internal' ||
      /^169\.254\./.test(host) ||
      host.includes('169.254') ||
      host.includes('a9fe:a9fe') ||
      host.includes('169.254.169.254')
    ) {
      return { valid: false, error: 'Destination URL cannot point to cloud metadata service' };
    }
    // Reject private RFC1918 and CGNAT network addresses
    if (
      /^10\./.test(host) ||
      /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^100\.(6[4-9]|[7-9][0-9]|1[0-1][0-9]|12[0-7])\./.test(host) ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80:')
    ) {
      return { valid: false, error: 'Destination URL cannot point to private network address' };
    }
    return { valid: true };
  } catch {
    return { valid: false, error: 'Invalid URL format' };
  }
}

/**
 * Validates date ranges for ad scheduling.
 */
export function validateAdSchedule(
  startDate?: string | null,
  endDate?: string | null
): { valid: boolean; error?: string } {
  if (startDate && isNaN(Date.parse(startDate))) {
    return { valid: false, error: 'Invalid start date format' };
  }
  if (endDate && isNaN(Date.parse(endDate))) {
    return { valid: false, error: 'Invalid end date format' };
  }
  if (startDate && endDate) {
    const start = new Date(startDate).getTime();
    const end = new Date(endDate).getTime();
    if (end < start) {
      return { valid: false, error: 'End date must be after or equal to start date' };
    }
  }
  return { valid: true };
}
