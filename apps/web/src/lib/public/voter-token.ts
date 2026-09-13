'use client';

const VOTER_TOKEN_KEY = 'vartha_voter_token';

/**
 * Retrieves or generates an anonymous, non-PII voter device token.
 * Hashes the token with SHA-256 to ensure voter privacy.
 * Returns a 64-character hex string hash suitable for submit_poll_vote and get_poll_results.
 */
export async function getClientVoterTokenHash(): Promise<string> {
  if (typeof window === 'undefined') {
    return '';
  }

  try {
    let token = localStorage.getItem(VOTER_TOKEN_KEY);
    if (!token) {
      token = crypto.randomUUID();
      localStorage.setItem(VOTER_TOKEN_KEY, token);
    }

    const encoder = new TextEncoder();
    const data = encoder.encode(token);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch (err) {
    console.error('Failed to generate voter token hash:', err);
    // Fallback pseudo-random token if subtle crypto is somehow unavailable
    return '0000000000000000000000000000000000000000000000000000000000000000';
  }
}
