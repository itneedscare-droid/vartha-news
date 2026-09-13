'use server';

import { createClient } from '@/lib/supabase/server';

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
}

export interface SubmitTipResponse {
  success: boolean;
  id?: string;
  reference_code?: string;
  error?: string;
  errorMessage?: string;
}

/**
 * Server action to submit a citizen news tip.
 * Strictly calls the secure submit_citizen_tip RPC.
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

  // 3. Headline normalization
  const headKn = input.headline_kn?.trim() || null;
  const headEn = input.headline_en?.trim() || null;

  // 4. Privacy & Anonymity Enforcement
  const isAnonymous = Boolean(input.is_anonymous);
  const name = isAnonymous ? null : (input.submitter_name?.trim() || null);
  const phone = isAnonymous ? null : (input.submitter_phone?.trim() || null);
  const email = isAnonymous ? null : (input.submitter_email?.trim() || null);
  const location = input.location_text?.trim() || null;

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
    });

    if (error) {
      return {
        success: false,
        error: 'SUBMISSION_FAILED',
        errorMessage: 'ಕ್ಷಮಿಸಿ, ನಿಮ್ಮ ಸುದ್ದಿ ಕಳುಹಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
      };
    }

    if (!data || !data.success) {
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
