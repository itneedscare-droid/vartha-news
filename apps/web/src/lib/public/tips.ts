'use server';

import { createClient } from '@/lib/supabase/server';
import { headers } from 'next/headers';
import { createHash } from 'crypto';
import { verifyTurnstileToken } from './turnstile';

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
  honeypot?: string | null;
}

export interface SubmitTipResponse {
  success: boolean;
  id?: string;
  reference_code?: string;
  error?: string;
  errorMessage?: string;
}

/**
 * Extracts raw client IP candidate for Turnstile remoteip verification.
 */
async function resolveRawClientIp(): Promise<string | null> {
  try {
    const headerList = await headers();
    const cfIp = headerList.get('cf-connecting-ip');
    const forwarded = headerList.get('x-forwarded-for');
    const realIp = headerList.get('x-real-ip');

    const rawCandidate =
      (cfIp && cfIp.trim()) ||
      (forwarded && forwarded.split(',')[0].trim()) ||
      (realIp && realIp.trim()) ||
      null;

    return rawCandidate;
  } catch {
    return null;
  }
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
 * Legacy/internal CAPTCHA verification helper wrapping verifyTurnstileToken.
 */
async function verifyCaptcha(token?: string | null): Promise<boolean> {
  const result = await verifyTurnstileToken(token);
  return result.success;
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

  // 3. Anti-Spam Honeypot Check
  if (input.honeypot && input.honeypot.trim().length > 0) {
    return {
      success: false,
      error: 'SPAM_DETECTED',
      errorMessage: 'ವಿನಂತಿಯನ್ನು ತಿರಸ್ಕರಿಸಲಾಗಿದೆ / Request rejected',
    };
  }

  // 4. Cloudflare Turnstile Verification
  // In production, captcha_token is strictly mandatory.
  const isProduction = process.env.NODE_ENV === 'production';
  if (isProduction && (!input.captcha_token || !input.captcha_token.trim())) {
    return {
      success: false,
      error: 'CAPTCHA_REQUIRED',
      errorMessage: 'ಬಾಟ್ ಪರಿಶೀಲನೆ (Turnstile) ಕಡ್ಡಾಯವಾಗಿದೆ / Security verification (Turnstile) is required',
    };
  }

  const rawClientIp = await resolveRawClientIp();
  const turnstileResult = await verifyTurnstileToken(input.captcha_token, {
    clientIp: rawClientIp,
    expectedAction: 'citizen_tip',
    expectedHostname: 'vartha-kappa.vercel.app',
  });

  if (!turnstileResult.success) {
    return {
      success: false,
      error: 'CAPTCHA_FAILED',
      errorMessage: 'ಬಾಟ್ ಪರಿಶೀಲನೆ (Turnstile) ವಿಫಲವಾಗಿದೆ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ / Bot verification failed. Please try again',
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
