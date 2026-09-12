import crypto from 'crypto';

export type TrackingEventType = 'impression' | 'click';

/**
 * Thrown when ADS_TRACKING_SECRET is absent or empty.
 * Server tracking operations fail closed immediately.
 */
export class MissingTrackingSecretError extends Error {
  constructor() {
    super(
      'ADS_TRACKING_SECRET is not configured on the server. Tracking operations cannot proceed without a configured cryptographic secret.'
    );
    this.name = 'MissingTrackingSecretError';
  }
}

/**
 * Retrieves the server-only ADS_TRACKING_SECRET.
 * Fails closed if missing: never falls back to any hard-coded or database credential.
 */
export function getAdsTrackingSecret(): string {
  const secret = process.env.ADS_TRACKING_SECRET;
  if (!secret || secret.trim().length === 0) {
    throw new MissingTrackingSecretError();
  }
  return secret.trim();
}

/**
 * Computes a privacy-preserving SHA-256 hash of an IP address salted with ADS_TRACKING_SECRET.
 * Raw IP addresses are NEVER stored in the database.
 */
export function hashIp(ip: string): string {
  const salt = getAdsTrackingSecret();
  return crypto.createHash('sha256').update(`${ip}:${salt}`).digest('hex');
}

/**
 * Generates a server-signed HMAC-SHA256 tracking token.
 */
export function generateTrackingToken(
  adId: string,
  placement: string,
  eventType: TrackingEventType,
  ttlSeconds = 3600
): string {
  const secret = getAdsTrackingSecret();
  const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${adId}:${placement}:${eventType}:${expiresAt}`;
  const hmac = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return Buffer.from(`${payload}:${hmac}`).toString('base64url');
}

/**
 * Verifies a server-signed HMAC-SHA256 tracking token.
 * Robust against timing attacks and buffer length mismatches (never throws on malformed signature).
 */
export function verifyTrackingToken(
  token: string,
  expectedEventType: TrackingEventType
): { valid: boolean; adId?: string; placement?: string; error?: string } {
  try {
    const secret = getAdsTrackingSecret();
    const decoded = Buffer.from(token, 'base64url').toString('utf8');
    const parts = decoded.split(':');
    if (parts.length !== 5) {
      return { valid: false, error: 'Malformed tracking token' };
    }
    const [adId, placement, eventType, expStr, signature] = parts;
    const expiresAt = parseInt(expStr, 10);

    if (isNaN(expiresAt) || Math.floor(Date.now() / 1000) > expiresAt) {
      return { valid: false, error: 'Tracking token has expired' };
    }
    if (eventType !== expectedEventType) {
      return { valid: false, error: 'Token event type mismatch' };
    }

    const payload = `${adId}:${placement}:${eventType}:${expiresAt}`;
    const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('hex');

    const sigBuffer = Buffer.from(signature, 'hex');
    const expectedSigBuffer = Buffer.from(expectedSig, 'hex');

    // Critical protection against crypto.timingSafeEqual RangeError when buffer lengths differ
    if (sigBuffer.length !== expectedSigBuffer.length) {
      return { valid: false, error: 'Invalid token signature' };
    }

    if (!crypto.timingSafeEqual(sigBuffer, expectedSigBuffer)) {
      return { valid: false, error: 'Invalid token signature' };
    }

    return { valid: true, adId, placement };
  } catch (err) {
    if (err instanceof MissingTrackingSecretError) {
      throw err;
    }
    return { valid: false, error: 'Failed to parse tracking token' };
  }
}
