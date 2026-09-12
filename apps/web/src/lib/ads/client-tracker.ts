/**
 * Lightweight client-side advertisement tracking helper.
 * 
 * SECURITY:
 * - Never imports service-role key or admin Supabase client.
 * - Communicates ONLY with /api/ads/impression and /api/ads/click.
 * - Maintains an in-memory session Set to prevent duplicate impression dispatches.
 */

// Memory cache to prevent duplicate impression beacons on re-renders
const recordedImpressions = new Set<string>();

function getSessionId(): string {
  if (typeof window === 'undefined') return '';
  try {
    let sid = window.sessionStorage.getItem('vartha_ad_sid');
    if (!sid) {
      sid = 's_' + Math.random().toString(36).slice(2, 11) + '_' + Date.now().toString(36);
      window.sessionStorage.setItem('vartha_ad_sid', sid);
    }
    return sid;
  } catch {
    return 's_ephemeral_' + Math.random().toString(36).slice(2, 11);
  }
}

export interface TrackAdParams {
  adId: string;
  placement: string;
  locale?: string;
  pageUrl?: string;
}

export function trackAdImpression({ adId, placement, locale = 'kn', pageUrl }: TrackAdParams): void {
  if (typeof window === 'undefined') return;
  if (!adId || recordedImpressions.has(adId)) return;

  recordedImpressions.add(adId);

  const currentPage = pageUrl || window.location.pathname + window.location.search;
  const sessionId = getSessionId();

  const payload = JSON.stringify({
    adId,
    placement,
    pageUrl: currentPage,
    locale,
    sessionId,
  });

  try {
    if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
      const blob = new Blob([payload], { type: 'application/json' });
      navigator.sendBeacon('/api/ads/impression', blob);
    } else {
      fetch('/api/ads/impression', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    }
  } catch {
    // Fail silently in browser — never disrupt user reading experience
  }
}

export function trackAdClick({ adId, placement, locale = 'kn', pageUrl }: TrackAdParams): void {
  if (typeof window === 'undefined') return;
  if (!adId) return;

  const currentPage = pageUrl || window.location.pathname + window.location.search;
  const sessionId = getSessionId();

  const payload = JSON.stringify({
    adId,
    placement,
    pageUrl: currentPage,
    locale,
    sessionId,
  });

  try {
    if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
      const blob = new Blob([payload], { type: 'application/json' });
      navigator.sendBeacon('/api/ads/click', blob);
    } else {
      fetch('/api/ads/click', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    }
  } catch {
    // Fail silently in browser
  }
}
