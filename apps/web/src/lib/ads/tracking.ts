import crypto from 'crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import { SUPPORTED_LOCALES, type Locale } from '@vartha/shared';
export * from './security';
import {
  hashIp,
  verifyTrackingToken,
  MissingTrackingSecretError,
} from './security';

export type TrackingEventType = 'impression' | 'click';
export type DeviceType = 'desktop' | 'mobile' | 'tablet';

export interface TrackingRequestPayload {
  adId?: string;
  placement?: string;
  pageUrl?: string;
  locale?: string;
  deviceType?: string;
  sessionId?: string;
  eventId?: string;
  token?: string;
}

export interface ValidatedTrackingData {
  adId: string;
  placement?: string;
  pageUrl: string;
  locale: Locale;
  deviceType: DeviceType;
  sessionId?: string;
  eventId?: string;
}

export interface TrackingResult {
  success: boolean;
  status: number;
  error?: string;
  destinationUrl?: string;
  deduplicated?: boolean;
}

// Configurable constants
export const MAX_PAYLOAD_SIZE = 16384; // 16 KB max request body
export const MAX_PAGE_URL_LENGTH = 2048;
export const MAX_SESSION_ID_LENGTH = 128;
export const MAX_USER_AGENT_LENGTH = 500;
export const DEDUPLICATION_WINDOW_IMPRESSION_MS = 10000; // 10 seconds for impressions
export const DEDUPLICATION_WINDOW_CLICK_MS = 2000; // 2 seconds for clicks
export const RATE_LIMIT_MAX_REQUESTS = 60; // 60 requests per minute per IP
export const RATE_LIMIT_WINDOW_MS = 60000; // 1 minute

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IDENTIFIER_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const PLACEMENT_REGEX = /^[a-zA-Z0-9_]{2,50}$/;

// ---------------------------------------------------------------------------
// Rate Limiter & Deduplication In-Memory Stores
// Note on Serverless Architecture:
// In a serverless/multi-instance deployment, this in-memory sliding window operates
// per process/isolate. For distributed environments with clustered instances, an
// external KV store (e.g. Upstash Redis) is the standard upgrade path.
// ---------------------------------------------------------------------------
interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const rateLimitStore = new Map<string, RateLimitBucket>();
const deduplicationStore = new Map<string, number>();

// Periodic cleanup of stale cache entries
function cleanupStores() {
  const now = Date.now();
  for (const [key, bucket] of rateLimitStore.entries()) {
    if (now > bucket.resetAt) {
      rateLimitStore.delete(key);
    }
  }
  for (const [key, timestamp] of deduplicationStore.entries()) {
    if (now - timestamp > DEDUPLICATION_WINDOW_IMPRESSION_MS * 2) {
      deduplicationStore.delete(key);
    }
  }
}

// Run cleanup every 2 minutes
setInterval(cleanupStores, 120000).unref();

export function isRateLimited(ipHash: string): boolean {
  const now = Date.now();
  let bucket = rateLimitStore.get(ipHash);
  if (!bucket || now > bucket.resetAt) {
    bucket = { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS };
    rateLimitStore.set(ipHash, bucket);
    return false;
  }
  bucket.count++;
  return bucket.count > RATE_LIMIT_MAX_REQUESTS;
}

export function isDuplicateEvent(
  eventType: TrackingEventType,
  adId: string,
  identifier: string
): boolean {
  const now = Date.now();
  const key = `${eventType}:${adId}:${identifier}`;
  const lastRecorded = deduplicationStore.get(key);
  const windowMs =
    eventType === 'impression'
      ? DEDUPLICATION_WINDOW_IMPRESSION_MS
      : DEDUPLICATION_WINDOW_CLICK_MS;

  if (lastRecorded && now - lastRecorded < windowMs) {
    return true;
  }

  deduplicationStore.set(key, now);
  return false;
}

// ---------------------------------------------------------------------------
// IP & User Agent Privacy-Safe Extraction
// ---------------------------------------------------------------------------
export function getClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0].trim();
    if (first) return first;
  }
  const realIp = req.headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  return '127.0.0.1';
}

export function detectDeviceType(userAgent: string): DeviceType {
  const ua = userAgent.toLowerCase();
  if (/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua)) {
    return 'tablet';
  }
  if (
    /Mobile|Android|iP(hone|od)|IEMobile|BlackBerry|Kindle|Silk-Accelerated|(hpw|web)OS|Opera M(obi|ini)/i.test(
      ua
    )
  ) {
    return 'mobile';
  }
  return 'desktop';
}

// ---------------------------------------------------------------------------
// Page URL Validation (Same-Site / Expected Origin Enforcement)
// ---------------------------------------------------------------------------
export function validatePageUrl(
  pageUrl: string | undefined,
  requestUrl: string
): { valid: boolean; normalizedUrl?: string; error?: string } {
  if (!pageUrl || typeof pageUrl !== 'string') {
    return { valid: false, error: 'pageUrl is required and must be a string' };
  }

  const trimmed = pageUrl.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_PAGE_URL_LENGTH) {
    return { valid: false, error: `pageUrl length must be between 1 and ${MAX_PAGE_URL_LENGTH} characters` };
  }

  // Relative path validation
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//')) {
      return { valid: false, error: 'Protocol-relative URLs are prohibited' };
    }
    return { valid: true, normalizedUrl: trimmed };
  }

  // Absolute URL validation
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, error: 'Only http and https protocols are allowed for pageUrl' };
    }

    // Origin validation: compare against site URL or current request origin
    const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
    const allowedHosts = new Set<string>();

    if (configuredSiteUrl) {
      try {
        allowedHosts.add(new URL(configuredSiteUrl).host.toLowerCase());
      } catch { /* ignore */ }
    }

    try {
      allowedHosts.add(new URL(requestUrl).host.toLowerCase());
    } catch { /* ignore */ }

    // Always allow localhost in dev
    allowedHosts.add('localhost:3000');
    allowedHosts.add('127.0.0.1:3000');
    allowedHosts.add('localhost');
    allowedHosts.add('127.0.0.1');

    if (!allowedHosts.has(parsed.host.toLowerCase())) {
      return { valid: false, error: 'Arbitrary external URLs are not permitted for pageUrl' };
    }

    return { valid: true, normalizedUrl: parsed.pathname + parsed.search };
  } catch {
    return { valid: false, error: 'Malformed pageUrl format' };
  }
}

// ---------------------------------------------------------------------------
// Request Payload Validation
// ---------------------------------------------------------------------------
export function validateTrackingPayload(
  rawBody: any,
  requestUrl: string
): { valid: boolean; data?: ValidatedTrackingData; error?: string; status: number } {
  if (!rawBody || typeof rawBody !== 'object') {
    return { valid: false, error: 'Request body must be a valid JSON object', status: 400 };
  }

  const { adId, placement, pageUrl, locale, deviceType, sessionId, eventId } = rawBody;

  // 1. adId validation
  if (!adId || typeof adId !== 'string' || !UUID_REGEX.test(adId)) {
    return { valid: false, error: 'Invalid or missing adId (must be a valid UUID)', status: 400 };
  }

  // 2. placement validation (if provided)
  if (placement !== undefined) {
    if (typeof placement !== 'string' || !PLACEMENT_REGEX.test(placement)) {
      return { valid: false, error: 'Invalid placement format', status: 400 };
    }
  }

  // 3. pageUrl validation
  const urlCheck = validatePageUrl(pageUrl, requestUrl);
  if (!urlCheck.valid) {
    return { valid: false, error: urlCheck.error, status: 400 };
  }

  // 4. locale validation
  const validLocale = locale || 'kn';
  if (!SUPPORTED_LOCALES.includes(validLocale as Locale)) {
    return { valid: false, error: `Invalid locale. Supported locales: ${SUPPORTED_LOCALES.join(', ')}`, status: 400 };
  }

  // 5. deviceType validation
  let validDevice: DeviceType = 'desktop';
  if (deviceType !== undefined) {
    if (deviceType !== 'desktop' && deviceType !== 'mobile' && deviceType !== 'tablet') {
      return { valid: false, error: 'Invalid deviceType. Must be desktop, mobile, or tablet', status: 400 };
    }
    validDevice = deviceType;
  }

  // 6. sessionId / eventId format validation
  if (sessionId !== undefined && (typeof sessionId !== 'string' || !IDENTIFIER_REGEX.test(sessionId))) {
    return { valid: false, error: 'Invalid sessionId format', status: 400 };
  }
  if (eventId !== undefined && (typeof eventId !== 'string' || !IDENTIFIER_REGEX.test(eventId))) {
    return { valid: false, error: 'Invalid eventId format', status: 400 };
  }

  return {
    valid: true,
    status: 200,
    data: {
      adId,
      placement,
      pageUrl: urlCheck.normalizedUrl!,
      locale: validLocale as Locale,
      deviceType: validDevice,
      sessionId,
      eventId,
    },
  };
}

// ---------------------------------------------------------------------------
// Server-Side Ad Eligibility Check
// ---------------------------------------------------------------------------
export async function validateAdEligibility(
  adId: string,
  expectedPlacement?: string
): Promise<{ eligible: boolean; error?: string; status: number; ad?: any }> {
  const supabase = createAdminClient();

  // 1. Fetch advertisement
  const { data: ad, error: adError } = await supabase
    .from('advertisements')
    .select('id, title, placement, is_active, start_date, end_date, deleted_at, destination_url')
    .eq('id', adId)
    .maybeSingle();

  if (adError || !ad) {
    return { eligible: false, error: 'Advertisement not found', status: 404 };
  }

  // 2. Check soft deletion
  if (ad.deleted_at !== null) {
    return { eligible: false, error: 'Advertisement has been deleted', status: 400 };
  }

  // 3. Check active state
  if (ad.is_active !== true) {
    return { eligible: false, error: 'Advertisement is inactive', status: 400 };
  }

  // 4. Check scheduling window
  const now = Date.now();
  if (ad.start_date && new Date(ad.start_date).getTime() > now) {
    return { eligible: false, error: 'Advertisement is scheduled for future publication', status: 400 };
  }
  if (ad.end_date && new Date(ad.end_date).getTime() < now) {
    return { eligible: false, error: 'Advertisement has expired', status: 400 };
  }

  // 5. Check placement match
  if (expectedPlacement && ad.placement !== expectedPlacement) {
    return { eligible: false, error: `Placement mismatch. Expected '${expectedPlacement}', ad belongs to '${ad.placement}'`, status: 400 };
  }

  // 6. Check placement active state
  const { data: placement, error: plError } = await supabase
    .from('ad_placements')
    .select('code, is_active')
    .eq('code', ad.placement)
    .maybeSingle();

  if (plError || !placement) {
    return { eligible: false, error: `Placement '${ad.placement}' not found`, status: 400 };
  }

  if (placement.is_active !== true) {
    return { eligible: false, error: `Placement '${ad.placement}' is inactive`, status: 400 };
  }

  return { eligible: true, status: 200, ad };
}

// ---------------------------------------------------------------------------
// Core Event Recording Dispatcher
// ---------------------------------------------------------------------------
export async function processTrackingEvent(
  eventType: TrackingEventType,
  req: Request
): Promise<TrackingResult> {
  // 1. Check Content-Length / Request Size
  const contentLength = req.headers.get('content-length');
  if (contentLength && parseInt(contentLength, 10) > MAX_PAYLOAD_SIZE) {
    return { success: false, status: 413, error: 'Payload Too Large' };
  }

  // 2. Parse JSON safely
  let body: any;
  try {
    body = await req.json();
  } catch {
    return { success: false, status: 400, error: 'Malformed JSON payload' };
  }

  // 3. Extract request metadata
  const ip = getClientIp(req);
  let ipHashed: string;
  try {
    ipHashed = hashIp(ip);
  } catch (err) {
    if (err instanceof MissingTrackingSecretError) {
      return { success: false, status: 500, error: 'Server tracking configuration error' };
    }
    throw err;
  }
  const rawUserAgent = req.headers.get('user-agent') || '';
  const userAgent = rawUserAgent.slice(0, MAX_USER_AGENT_LENGTH);
  const referrer = req.headers.get('referer')?.slice(0, MAX_PAGE_URL_LENGTH) || null;

  // 4. Rate limiting check
  if (isRateLimited(ipHashed)) {
    return { success: false, status: 429, error: 'Too Many Requests' };
  }

  // 5. Validate payload
  const validation = validateTrackingPayload(body, req.url);
  if (!validation.valid || !validation.data) {
    return { success: false, status: validation.status, error: validation.error };
  }

  const { adId, placement, pageUrl, locale, deviceType, sessionId } = validation.data;

  // 6. Optional token verification (if token was supplied)
  if (body.token) {
    try {
      const tokenCheck = verifyTrackingToken(body.token, eventType);
      if (!tokenCheck.valid) {
        return { success: false, status: 400, error: tokenCheck.error };
      }
      if (tokenCheck.adId !== adId) {
        return { success: false, status: 400, error: 'Token ad ID does not match request adId' };
      }
    } catch (err) {
      if (err instanceof MissingTrackingSecretError) {
        return { success: false, status: 500, error: 'Server tracking configuration error' };
      }
      throw err;
    }
  }

  // 7. Server-side Ad Eligibility Verification
  const eligibility = await validateAdEligibility(adId, placement);
  if (!eligibility.eligible || !eligibility.ad) {
    return { success: false, status: eligibility.status, error: eligibility.error };
  }

  // 8. Deduplication check
  const dedupKey = sessionId || ipHashed;
  if (isDuplicateEvent(eventType, adId, dedupKey)) {
    // Return success to avoid client retry storms, but skip database duplicate insert
    return {
      success: true,
      status: 200,
      deduplicated: true,
      destinationUrl: eventType === 'click' ? eligibility.ad.destination_url : undefined,
    };
  }

  // 9. Trusted Database Insert via Service-Role Client
  const supabase = createAdminClient();
  const table = eventType === 'impression' ? 'ad_impressions' : 'ad_clicks';

  // Explicitly construct insert payload — never accept client-supplied timestamps or IDs
  const insertPayload = {
    ad_id: eligibility.ad.id,
    page_url: pageUrl,
    ip_hash: ipHashed,
    user_agent: userAgent,
    session_id: sessionId || null,
    referrer: referrer,
    locale: locale,
    device_type: deviceType,
  };

  const { error: insertError } = await supabase.from(table).insert(insertPayload);
  if (insertError) {
    return { success: false, status: 500, error: 'Database tracking error' };
  }

  return {
    success: true,
    status: 200,
    destinationUrl: eventType === 'click' ? eligibility.ad.destination_url : undefined,
  };
}
