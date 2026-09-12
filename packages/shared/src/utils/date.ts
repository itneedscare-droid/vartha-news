/**
 * Date and time formatting utilities with native Kannada and English support.
 */

const KANNADA_NUMERALS = ['೦', '೧', '೨', '೩', '೪', '೫', '೬', '೭', '೮', '೯'];

/**
 * Converts western Arabic numerals in a string/number to Kannada numerals (e.g. 2026 -> ೨೦೨೬).
 */
export function toKannadaNumerals(val: number | string): string {
  return String(val).replace(/[0-9]/g, (digit) => KANNADA_NUMERALS[parseInt(digit, 10)] ?? digit);
}

/**
 * Formats a Date or ISO date string into a localized display date.
 */
export function formatDate(
  dateInput: string | Date | number,
  locale: string = 'kn',
  options: {
    includeTime?: boolean;
    useKannadaNumerals?: boolean;
    formatStyle?: 'full' | 'long' | 'medium' | 'short';
  } = {}
): string {
  const { includeTime = false, useKannadaNumerals = true, formatStyle = 'long' } = options;
  const date = typeof dateInput === 'string' || typeof dateInput === 'number' ? new Date(dateInput) : dateInput;

  if (isNaN(date.getTime())) {
    return '';
  }

  const intlLocale = locale === 'kn' ? 'kn-IN' : 'en-US';

  const dateOptions: Intl.DateTimeFormatOptions = {
    dateStyle: formatStyle,
    ...(includeTime ? { timeStyle: 'short' } : {}),
  };

  const formatted = new Intl.DateTimeFormat(intlLocale, dateOptions).format(date);

  if (locale === 'kn' && useKannadaNumerals) {
    return toKannadaNumerals(formatted);
  }

  return formatted;
}

/**
 * Formats a date as human-readable relative time (e.g., "೫ ನಿಮಿಷಗಳ ಹಿಂದೆ" / "5 minutes ago").
 */
export function formatTimeAgo(
  dateInput: string | Date | number,
  locale: string = 'kn',
  options: {
    useKannadaNumerals?: boolean;
  } = {}
): string {
  const { useKannadaNumerals = false } = options;
  const date = typeof dateInput === 'string' || typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();

  if (isNaN(date.getTime()) || diffMs < 0) {
    return locale === 'kn' ? 'ಈಗಷ್ಟೇ' : 'just now';
  }

  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHours = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (locale === 'kn') {
    if (diffSec < 60) return 'ಈಗಷ್ಟೇ';
    const num = (v: number) => (useKannadaNumerals ? toKannadaNumerals(v) : String(v));
    if (diffMin < 60) return `${num(diffMin)} ನಿಮಿಷಗಳ ಹಿಂದೆ`;
    if (diffHours < 24) return `${num(diffHours)} ಗಂಟೆಗಳ ಹಿಂದೆ`;
    if (diffDays === 1) return 'ನಿನ್ನೆ';
    if (diffDays < 7) return `${num(diffDays)} ದಿನಗಳ ಹಿಂದೆ`;
    return formatDate(date, 'kn', { formatStyle: 'medium', useKannadaNumerals });
  }

  // English fallback
  if (diffSec < 60) return 'just now';
  if (diffMin === 1) return '1 minute ago';
  if (diffMin < 60) return `${diffMin} minutes ago`;
  if (diffHours === 1) return '1 hour ago';
  if (diffHours < 24) return `${diffHours} hours ago`;
  if (diffDays === 1) return 'yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  return formatDate(date, 'en', { formatStyle: 'medium', useKannadaNumerals: false });
}

/**
 * Calculates estimated reading time for article plain text.
 */
export function calculateReadTime(text: string, wordsPerMinute: number = 180): number {
  if (!text) return 1;
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / wordsPerMinute));
}
