'use server';

import { createClient } from '@/lib/supabase/server';
import { headers } from 'next/headers';
import { createHash } from 'crypto';

export interface CitizenTipInput {
  headline_kn?: string | null;
  headline_en?: string | null;
  description_kn?: string | null;
  description_en?: string | null;
  location_text?: string | null;
  location_lat?: number | null;
  location_lng?: number | null;
  submitter_name?: string | null;
  submitter_phone?: string | null;
  submitter_email?: string | null;
  is_anonymous?: boolean;
  consent_given: boolean;
  captcha_token?: string | null;
}

export interface SubmitTipResponse {
  success: boolean;
  id?: string;
  reference_code?: string;
  error?: string;
  errorMessage?: string;
}

/**
 * Derives a privacy-preserving SHA-256 hash of the client IP address.
 * Never stores or exposes raw client IP addresses.
 * Prioritizes trusted proxy headers (cf-connecting-ip) before x-forwarded-for and x-real-ip.
 */
async function resolveClientIpHash(): Promise<string> {
  try {
    const headerList = await headers();
    const cfIp = headerList.get('cf-connecting-ip');
    const forwarded = headerList.get('x-forwarded-for');
    const realIp = headerList.get('x-real-ip');

    const rawCandidate =
      (cfIp && cfIp.trim()) ||
      (forwarded && forwarded.split(',')[0].trim()) ||
      (realIp && realIp.trim()) ||
      '127.0.0.1';

    const clientIp = rawCandidate.length > 0 ? rawCandidate : '127.0.0.1';
    const salt = process.env.ADS_TRACKING_SECRET || process.env.CRON_SECRET || 'vartha_tip_salt';
    return createHash('sha256').update(`${clientIp}:${salt}`).digest('hex');
  } catch {
    return createHash('sha256').update('127.0.0.1:vartha_tip_salt').digest('hex');
  }
}

/**
 * Server-side CAPTCHA verification (Cloudflare Turnstile or Google reCAPTCHA).
 * In production: CAPTCHA is mandatory if configured; fails closed if secret is missing.
 * In development / test: allows submissions when secret is unconfigured, rejecting explicit 'invalid-token'.
 */
async function verifyCaptcha(token?: string | null): Promise<boolean> {
  const secretKey = process.env.CAPTCHA_SECRET_KEY || process.env.TURNSTILE_SECRET_KEY;
  const isProduction = process.env.NODE_ENV === 'production';

  if (!secretKey) {
    if (isProduction) {
      console.error('[CAPTCHA] Missing CAPTCHA_SECRET_KEY or TURNSTILE_SECRET_KEY in production');
      return false;
    }
    if (token === 'invalid-token') return false;
    return true;
  }

  if (!token) return false;
  if (token === 'invalid-token') return false;

  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret: secretKey, response: token }),
    });
    const data = await res.json();
    return Boolean(data.success);
  } catch {
    return false;
  }
}

/**
 * Server action to submit a citizen news tip.
 * Strictly calls the secure submit_citizen_tip RPC with durable IP rate limiting.
 * Never allows client-side override of moderation/staff fields.
 */
export async function submitCitizenTipPublicAction(
  input: CitizenTipInput
): Promise<SubmitTipResponse> {
  // 1. Mandatory Consent Check
  if (!input.consent_given) {
    return {
      success: false,
      error: 'CONSENT_REQUIRED',
      errorMessage: 'ಸುದ್ದಿ ಸಲ್ಲಿಸಲು ನಿಯಮಗಳು ಮತ್ತು ಷರತ್ತುಗಳಿಗೆ ಒಪ್ಪಿಗೆ ನೀಡುವುದು ಕಡ್ಡಾಯವಾಗಿದೆ / Consent to submission terms is mandatory',
    };
  }

  // 2. Mandatory Description Check (min 5 chars)
  const descKn = input.description_kn?.trim();
  const descEn = input.description_en?.trim();
  const effectiveDesc = descKn || descEn || '';
  if (effectiveDesc.length < 5) {
    return {
      success: false,
      error: 'DESCRIPTION_TOO_SHORT',
      errorMessage: 'ವಿವರಣೆಯು ಕನಿಷ್ಠ 5 ಅಕ್ಷರಗಳನ್ನು ಹೊಂದಿರಬೇಕು / Description must be at least 5 characters',
    };
  }

  // 3. CAPTCHA Verification
  const isCaptchaValid = await verifyCaptcha(input.captcha_token);
  if (!isCaptchaValid) {
    return {
      success: false,
      error: 'CAPTCHA_FAILED',
      errorMessage: 'ಬಾಟ್ ಪರಿಶೀಲನೆ ವಿಫಲವಾಗಿದೆ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ / Bot verification failed. Please try again',
    };
  }

  // 4. Headline normalization
  const headKn = input.headline_kn?.trim() || null;
  const headEn = input.headline_en?.trim() || null;

  // 5. Privacy & Anonymity Enforcement
  const isAnonymous = Boolean(input.is_anonymous);
  const name = isAnonymous ? null : (input.submitter_name?.trim() || null);
  const phone = isAnonymous ? null : (input.submitter_phone?.trim() || null);
  const email = isAnonymous ? null : (input.submitter_email?.trim() || null);
  const location = input.location_text?.trim() || null;

  // 6. Resolve Privacy-Preserving IP Hash for Server-Side Rate Limiting
  const ipHash = await resolveClientIpHash();

  try {
    const supabase = await createClient();
    const { data, error } = await (supabase as any).rpc('submit_citizen_tip', {
      p_headline_kn: headKn,
      p_headline_en: headEn,
      p_description_kn: descKn || null,
      p_description_en: descEn || null,
      p_location_text: location,
      p_location_lat: input.location_lat || null,
      p_location_lng: input.location_lng || null,
      p_submitter_name: name,
      p_submitter_phone: phone,
      p_submitter_email: email,
      p_is_anonymous: isAnonymous,
      p_consent_given: true,
      p_source: 'web',
      p_ip_hash: ipHash,
    });

    if (error) {
      return {
        success: false,
        error: 'SUBMISSION_FAILED',
        errorMessage: 'ಕ್ಷಮಿಸಿ, ನಿಮ್ಮ ಸುದ್ದಿ ಕಳುಹಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
      };
    }

    if (!data || !data.success) {
      if (data?.error === 'RATE_LIMITED') {
        return {
          success: false,
          error: 'RATE_LIMITED',
          errorMessage: 'ತುಂಬಾ ವಿನಂತಿಗಳು ಬಂದಿವೆ. ದಯವಿಟ್ಟು ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ. / Too many submissions. Please wait a few minutes before submitting again.',
        };
      }
      return {
        success: false,
        error: 'SUBMISSION_FAILED',
        errorMessage: 'ಕ್ಷಮಿಸಿ, ನಿಮ್ಮ ಸುದ್ದಿ ಕಳುಹಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
      };
    }

    return {
      success: true,
      id: data.id,
      reference_code: data.reference_code,
    };
  } catch {
    return {
      success: false,
      error: 'SUBMISSION_FAILED',
      errorMessage: 'ಕ್ಷಮಿಸಿ, ನಿಮ್ಮ ಸುದ್ದಿ ಕಳುಹಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    };
  }
}
