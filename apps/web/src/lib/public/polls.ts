'use server';

import { getPublicSupabaseClient } from '@/lib/supabase/public';
import { revalidateTag } from 'next/cache';

export interface PublicPollOptionResult {
  option_id: string;
  label_kn: string;
  label_en: string | null;
  sort_order: number;
  vote_count: number;
  percentage: number;
}

export interface PublicPollResultData {
  poll_id: string;
  question_kn: string;
  question_en: string | null;
  description_kn: string | null;
  description_en: string | null;
  status: string;
  is_active: boolean;
  total_votes: number;
  results_hidden: boolean;
  has_voted: boolean;
  message?: string;
  options?: PublicPollOptionResult[];
}

export interface SubmitVoteResult {
  success: boolean;
  error?: 'ALREADY_VOTED' | 'POLL_CLOSED' | 'INVALID_OPTION' | 'INVALID_INPUT' | 'VOTE_FAILED';
  errorMessage?: string;
  vote_id?: string;
}

/**
 * Fetches aggregated poll results using the secure SECURITY DEFINER RPC.
 * Respects show_results_before_vote, show_results_after_vote, and active status.
 */
export async function getPublicPollResultsAction(
  pollId: string,
  voterTokenHash?: string
): Promise<PublicPollResultData | null> {
  if (!pollId) return null;

  try {
    const supabase = getPublicSupabaseClient();
    const { data, error } = await (supabase as any).rpc('get_poll_results', {
      p_poll_id: pollId,
      p_voter_token_hash: voterTokenHash && voterTokenHash.length >= 16 ? voterTokenHash : null,
    });

    if (error || !data) {
      return null;
    }

    return data as PublicPollResultData;
  } catch {
    return null;
  }
}

/**
 * Submits an anonymous ballot using the secure submit_poll_vote RPC.
 * Strictly prevents duplicate submissions per voter token hash or user ID.
 */
export async function submitPublicPollVoteAction(
  pollId: string,
  optionId: string,
  voterTokenHash: string
): Promise<SubmitVoteResult> {
  if (!pollId || !optionId) {
    return { success: false, error: 'INVALID_INPUT', errorMessage: 'ಅಮಾನ್ಯ ವಿನಂತಿ / Invalid request' };
  }

  if (!voterTokenHash || voterTokenHash.trim().length < 16) {
    return { success: false, error: 'INVALID_INPUT', errorMessage: 'ಅಮಾನ್ಯ ಟೋಕನ್ / Invalid voter token' };
  }

  try {
    const supabase = getPublicSupabaseClient();
    const { data, error } = await (supabase as any).rpc('submit_poll_vote', {
      p_poll_id: pollId,
      p_option_id: optionId,
      p_voter_token_hash: voterTokenHash.trim(),
    });

    if (error) {
      const msg = error.message || '';
      if (msg.includes('already cast a ballot') || msg.includes('uq_poll_votes_token')) {
        return {
          success: false,
          error: 'ALREADY_VOTED',
          errorMessage: 'ನೀವು ಈಗಾಗಲೇ ಈ ಸಮೀಕ್ಷೆಯಲ್ಲಿ ಮತ ಚಲಾಯಿಸಿದ್ದೀರಿ / You have already voted in this poll',
        };
      }
      if (msg.includes('schedule') || msg.includes('concluded') || msg.includes('closed') || msg.includes('inactive')) {
        return {
          success: false,
          error: 'POLL_CLOSED',
          errorMessage: 'ಈ ಸಮೀಕ್ಷೆ ಮುಕ್ತಾಯಗೊಂಡಿದೆ / This poll is closed or not active',
        };
      }
      if (msg.includes('Option does not belong') || msg.includes('Option ID')) {
        return {
          success: false,
          error: 'INVALID_OPTION',
          errorMessage: 'ಆಯ್ಕೆ ಅಮಾನ್ಯವಾಗಿದೆ / Invalid poll option selected',
        };
      }

      return {
        success: false,
        error: 'VOTE_FAILED',
        errorMessage: 'ಕ್ಷಮಿಸಿ, ಮತ ದಾಖಲಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ನಂತರ ಪ್ರಯತ್ನಿಸಿ.',
      };
    }

    try {
      revalidateTag('polls');
    } catch {
      // Non-blocking if invoked outside Next.js request context
    }

    return {
      success: true,
      vote_id: data?.vote_id,
    };
  } catch {
    return {
      success: false,
      error: 'VOTE_FAILED',
      errorMessage: 'ಕ್ಷಮಿಸಿ, ಮತ ದಾಖಲಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ನಂತರ ಪ್ರಯತ್ನಿಸಿ.',
    };
  }
}
