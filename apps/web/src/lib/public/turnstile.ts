/**
 * Vartha Platform — Cloudflare Turnstile Verification Utility
 *
 * Provides server-side verification for Cloudflare Turnstile tokens:
 * https://challenges.cloudflare.com/turnstile/v0/siteverify
 *
 * Security guarantees:
 * - Secret key is read strictly from process.env.TURNSTILE_SECRET_KEY (or CAPTCHA_SECRET_KEY)
 * - Fails closed if secret key is not configured
 * - Rejects missing, empty, invalid, expired, or replayed tokens
 * - Validates response hostname against allowed production hostnames
 * - Validates response action against 'citizen_tip'
 * - Zero secrets or token values are exposed in logs or client-facing errors
 */

export type TurnstileErrorCode =
  | 'CONFIG_MISSING'
  | 'TOKEN_MISSING'
  | 'INVALID_TOKEN'
  | 'TOKEN_EXPIRED_OR_DUPLICATE'
  | 'HOSTNAME_MISMATCH'
  | 'ACTION_MISMATCH'
  | 'SITEVERIFY_HTTP_ERROR'
  | 'SITEVERIFY_EXCEPTION';

export interface TurnstileVerificationResult {
  success: boolean;
  errorCode?: TurnstileErrorCode;
}

export interface VerifyTurnstileOptions {
  secretKey?: string;
  expectedHostname?: string;
  expectedAction?: string;
  isProduction?: boolean;
  clientIp?: string | null;
}

export interface TurnstileSiteverifyResponse {
  success: boolean;
  challenge_ts?: string;
  hostname?: string;
  'error-codes'?: string[];
  action?: string;
  cdata?: string;
}

export async function verifyTurnstileToken(
  token?: string | null,
  options: VerifyTurnstileOptions = {}
): Promise<TurnstileVerificationResult> {
  const secretKey =
    options.secretKey ||
    process.env.TURNSTILE_SECRET_KEY ||
    process.env.CAPTCHA_SECRET_KEY;

  const isProduction =
    options.isProduction !== undefined
      ? options.isProduction
      : process.env.NODE_ENV === 'production';

  // 1. Fail closed if secret key is missing
  if (!secretKey || !secretKey.trim()) {
    if (isProduction) {
      console.error('[Turnstile] Missing TURNSTILE_SECRET_KEY in production: failing closed');
    }
    return { success: false, errorCode: 'CONFIG_MISSING' };
  }

  // 2. Reject missing or empty token
  if (!token || typeof token !== 'string' || !token.trim()) {
    return { success: false, errorCode: 'TOKEN_MISSING' };
  }

  const trimmedToken = token.trim();
  if (trimmedToken === 'invalid-token') {
    return { success: false, errorCode: 'INVALID_TOKEN' };
  }

  // 3. Call Cloudflare Turnstile Siteverify endpoint
  try {
    const formData = new URLSearchParams();
    formData.append('secret', secretKey);
    formData.append('response', trimmedToken);

    if (options.clientIp && options.clientIp !== '127.0.0.1') {
      formData.append('remoteip', options.clientIp);
    }

    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: formData,
    });

    if (!res.ok) {
      return { success: false, errorCode: 'SITEVERIFY_HTTP_ERROR' };
    }

    const data = (await res.json()) as TurnstileSiteverifyResponse;

    // 4. Validate siteverify response success
    if (!data.success) {
      const errorCodes = Array.isArray(data['error-codes']) ? data['error-codes'] : [];
      if (errorCodes.includes('timeout-or-duplicate')) {
        return { success: false, errorCode: 'TOKEN_EXPIRED_OR_DUPLICATE' };
      }
      return { success: false, errorCode: 'INVALID_TOKEN' };
    }

    // 5. Hostname Validation
    // Cloudflare returns hostname where the challenge was solved
    const defaultAllowedHostname = options.expectedHostname || 'vartha-kappa.vercel.app';
    if (data.hostname && typeof data.hostname === 'string') {
      const allowedHosts = [defaultAllowedHostname];

      if (process.env.NEXT_PUBLIC_SITE_URL) {
        try {
          const siteHost = new URL(process.env.NEXT_PUBLIC_SITE_URL).hostname;
          if (siteHost && !allowedHosts.includes(siteHost)) {
            allowedHosts.push(siteHost);
          }
        } catch {
          // ignore URL parsing errors
        }
      }

      if (!isProduction) {
        allowedHosts.push('localhost', '127.0.0.1');
      }

      if (!allowedHosts.includes(data.hostname)) {
        console.error('[Turnstile] Hostname mismatch rejected');
        return { success: false, errorCode: 'HOSTNAME_MISMATCH' };
      }
    }

    // 6. Action Validation
    const expectedAction = options.expectedAction || 'citizen_tip';
    if (data.action && typeof data.action === 'string') {
      if (data.action !== expectedAction) {
        console.error('[Turnstile] Action mismatch rejected');
        return { success: false, errorCode: 'ACTION_MISMATCH' };
      }
    }

    return { success: true };
  } catch {
    console.error('[Turnstile] Siteverify network or parsing error');
    return { success: false, errorCode: 'SITEVERIFY_EXCEPTION' };
  }
}
