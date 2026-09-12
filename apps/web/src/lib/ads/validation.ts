/**
 * Ad URL and Schedule Validation Utilities
 * Standalone without framework imports for isomorphic use in client, server, and test runners.
 */

/**
 * Strictly validates destination URLs.
 * Rejects javascript:, data:, vbscript:, file:, ftp:, relative paths, or malformed strings.
 * Only http: and https: protocols are permitted.
 */
export function validateDestinationUrl(url: string): { valid: boolean; error?: string } {
  if (!url || typeof url !== 'string' || !url.trim()) {
    return { valid: false, error: 'Destination URL is required' };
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
    if (!parsed.hostname || parsed.hostname.length < 3) {
      return { valid: false, error: 'Invalid destination URL hostname' };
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
