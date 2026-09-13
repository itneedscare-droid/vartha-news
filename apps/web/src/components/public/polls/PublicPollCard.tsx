'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { getClientVoterTokenHash } from '@/lib/public/voter-token';
import {
  getPublicPollResultsAction,
  submitPublicPollVoteAction,
  type PublicPollResultData,
} from '@/lib/public/polls';
import type { PublicPollData, PublicPollOptionData } from '@/lib/public-data';

export interface PublicPollCardProps {
  poll: PublicPollData;
  locale?: string;
  compact?: boolean;
}

export function PublicPollCard({
  poll,
  locale = 'kn',
  compact = false,
}: PublicPollCardProps) {
  const isKn = locale === 'kn';
  const [selectedOptionId, setSelectedOptionId] = useState<string>('');
  const [voterTokenHash, setVoterTokenHash] = useState<string>('');
  const [resultsData, setResultsData] = useState<PublicPollResultData | null>(null);
  const [isLoadingResults, setIsLoadingResults] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [voteSubmitted, setVoteSubmitted] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Initialize voter token and fetch initial results / vote status
  const loadPollState = useCallback(async (tokenHash: string) => {
    try {
      setIsLoadingResults(true);
      const res = await getPublicPollResultsAction(poll.id, tokenHash);
      if (res) {
        setResultsData(res);
        if (res.has_voted) {
          setVoteSubmitted(true);
        }
      }
    } catch {
      // Graceful fallback
    } finally {
      setIsLoadingResults(false);
    }
  }, [poll.id]);

  useEffect(() => {
    let mounted = true;
    getClientVoterTokenHash().then((hash) => {
      if (mounted) {
        setVoterTokenHash(hash);
        loadPollState(hash);
      }
    });
    return () => {
      mounted = false;
    };
  }, [loadPollState]);

  const handleVote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOptionId || isSubmitting) return;

    setIsSubmitting(true);
    setStatusMessage(null);

    try {
      let hash = voterTokenHash;
      if (!hash) {
        hash = await getClientVoterTokenHash();
        setVoterTokenHash(hash);
      }

      const res = await submitPublicPollVoteAction(poll.id, selectedOptionId, hash);

      if (res.success) {
        setVoteSubmitted(true);
        setStatusMessage({
          type: 'success',
          text: isKn ? 'ನಿಮ್ಮ ಮತ ದಾಖಲಾಗಿದೆ! ಧನ್ಯವಾದಗಳು.' : 'Your vote has been recorded! Thank you.',
        });
        // Refresh aggregate results
        await loadPollState(hash);
      } else if (res.error === 'ALREADY_VOTED') {
        setVoteSubmitted(true);
        setStatusMessage({
          type: 'info',
          text: isKn
            ? 'ನೀವು ಈಗಾಗಲೇ ಈ ಸಮೀಕ್ಷೆಯಲ್ಲಿ ಮತ ಚಲಾಯಿಸಿದ್ದೀರಿ.'
            : 'You have already voted in this poll.',
        });
        await loadPollState(hash);
      } else {
        setStatusMessage({
          type: 'error',
          text: res.errorMessage || (isKn ? 'ಮತ ಚಲಾಯಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.' : 'Unable to submit vote.'),
        });
      }
    } catch {
      setStatusMessage({
        type: 'error',
        text: isKn
          ? 'ಕ್ಷಮಿಸಿ, ಸಂಪರ್ಕ ದೋಷ ಸಂಭವಿಸಿದೆ. ದಯವಿಟ್ಟು ನಂತರ ಪ್ರಯತ್ನಿಸಿ.'
          : 'Network error. Please try again later.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const question = isKn ? poll.question_kn : poll.question_en || poll.question_kn;
  const description = isKn ? poll.description_kn : poll.description_en || poll.description_kn;

  const isClosed = !poll.is_active || poll.status === 'closed' || poll.status === 'archived';
  const showResults = Boolean(
    resultsData &&
    !resultsData.results_hidden &&
    resultsData.options &&
    resultsData.options.length > 0
  );

  const totalVotes = resultsData?.total_votes ?? poll.total_votes ?? 0;

  return (
    <div
      className={`bg-white rounded-xs border border-[#e5e2df] shadow-xs overflow-hidden transition-all ${
        compact ? 'p-4 sm:p-5' : 'p-5 sm:p-7'
      }`}
    >
      {/* Header Badge */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#e5e2df] mb-4">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#a1000c] animate-pulse" />
          <span className="text-[11px] font-bold uppercase tracking-widest text-[#a1000c] font-sans">
            {isKn ? 'ಸಾರ್ವಜನಿಕ ಸಮೀಕ್ಷೆ' : 'PUBLIC OPINION POLL'}
          </span>
        </div>
        {isClosed ? (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded-xs bg-[#f5f3f1] text-[#5c5b59] border border-[#e5e2df]">
            {isKn ? 'ಮುಕ್ತಾಯಗೊಂಡಿದೆ' : 'Concluded'}
          </span>
        ) : (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded-xs bg-emerald-50 text-emerald-700 border border-emerald-200">
            {isKn ? 'ಸಕ್ರಿಯ' : 'Active'}
          </span>
        )}
      </div>

      {/* Question */}
      <h3
        className={`font-serif-kn font-bold text-[#1a1a1a] leading-snug ${
          compact ? 'text-[17px] sm:text-[18px]' : 'text-[20px] sm:text-[22px]'
        }`}
      >
        {question}
      </h3>

      {/* Optional Description */}
      {description && (
        <p className="text-xs sm:text-sm text-[#5c5b59] font-serif-kn mt-2 leading-relaxed">
          {description}
        </p>
      )}

      {/* Status Alert Banner */}
      {statusMessage && (
        <div
          role="alert"
          className={`mt-4 p-3 rounded-xs text-xs font-medium border flex items-center gap-2 ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : statusMessage.type === 'info'
              ? 'bg-blue-50 text-blue-800 border-blue-200'
              : 'bg-red-50 text-red-800 border-red-200'
          }`}
        >
          <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 20 20">
            {statusMessage.type === 'error' ? (
              <path
                fillRule="evenodd"
                d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                clipRule="evenodd"
              />
            ) : (
              <path
                fillRule="evenodd"
                d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                clipRule="evenodd"
              />
            )}
          </svg>
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Main Interactive Content */}
      <div className="mt-5">
        {isLoadingResults && !resultsData ? (
          <div className="py-6 flex flex-col items-center justify-center text-gray-400 text-xs gap-2">
            <div className="w-5 h-5 border-2 border-[#a1000c] border-t-transparent rounded-full animate-spin" />
            <span>{isKn ? 'ಲೋಡ್ ಆಗುತ್ತಿದೆ...' : 'Loading poll...'}</span>
          </div>
        ) : showResults && (voteSubmitted || isClosed || poll.show_results_before_vote) ? (
          /* Results View */
          <div className="space-y-3.5">
            <div className="flex items-center justify-between text-xs text-[#5c5b59] font-medium pb-1 border-b border-[#f5f3f1]">
              <span className="font-semibold">{isKn ? 'ಫಲಿತಾಂಶಗಳು' : 'Results'}</span>
              <span>
                {isKn ? `ಒಟ್ಟು ಮತಗಳು: ${totalVotes}` : `Total Votes: ${totalVotes}`}
              </span>
            </div>

            {resultsData?.options?.map((opt) => {
              const label = isKn ? opt.label_kn : opt.label_en || opt.label_kn;
              const pct = typeof opt.percentage === 'number' ? opt.percentage : 0;
              return (
                <div key={opt.option_id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-medium text-[#1a1a1a]">
                    <span className="font-serif-kn">{label}</span>
                    <span className="font-sans font-bold text-[#a1000c] ml-2 shrink-0">
                      {pct}%
                    </span>
                  </div>
                  <div className="w-full bg-[#f5f3f1] h-3 rounded-full overflow-hidden border border-[#e5e2df]/50">
                    <div
                      className="bg-[#a1000c] h-full rounded-full transition-all duration-500 ease-out"
                      style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                    />
                  </div>
                </div>
              );
            })}

            {voteSubmitted && (
              <p className="text-[11px] text-emerald-700 font-medium pt-2 flex items-center gap-1 font-serif-kn">
                <svg className="w-3.5 h-3.5 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path
                    fillRule="evenodd"
                    d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                    clipRule="evenodd"
                  />
                </svg>
                <span>{isKn ? 'ನೀವು ಈಗಾಗಲೇ ಈ ಸಮೀಕ್ಷೆಗೆ ಮತ ಚಲಾಯಿಸಿದ್ದೀರಿ' : 'You have voted in this poll'}</span>
              </p>
            )}
          </div>
        ) : isClosed ? (
          /* Closed Poll Notice */
          <div className="py-5 text-center bg-[#f5f3f1] rounded-xs border border-[#e5e2df] p-4">
            <p className="text-xs text-[#5c5b59] font-serif-kn font-medium">
              {isKn
                ? 'ಈ ಸಮೀಕ್ಷೆಯ ಮತದಾನದ ಸಮಯ ಮುಕ್ತಾಯಗೊಂಡಿದೆ. ಫಲಿತಾಂಶಗಳನ್ನು ಶೀಘ್ರದಲ್ಲೇ ಪ್ರಕಟಿಸಲಾಗುವುದು.'
                : 'Voting for this poll has concluded. Results will be published soon.'}
            </p>
          </div>
        ) : (
          /* Voting Options Radio Form */
          <form onSubmit={handleVote} className="space-y-3">
            <fieldset>
              <legend className="sr-only">
                {isKn ? 'ಸಮೀಕ್ಷೆಯ ಆಯ್ಕೆಗಳು' : 'Poll Options'}
              </legend>

              <div className="space-y-2.5">
                {poll.options?.map((opt: PublicPollOptionData) => {
                  const label = isKn ? opt.label_kn : opt.label_en || opt.label_kn;
                  const isSelected = selectedOptionId === opt.id;
                  return (
                    <label
                      key={opt.id}
                      className={`flex items-center gap-3 p-3 rounded-xs border cursor-pointer transition-all ${
                        isSelected
                          ? 'border-[#a1000c] bg-[#a1000c]/5 font-semibold text-[#1a1a1a]'
                          : 'border-[#e5e2df] bg-white hover:bg-[#f5f3f1] text-[#333]'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`poll_${poll.id}`}
                        value={opt.id}
                        checked={isSelected}
                        onChange={() => setSelectedOptionId(opt.id)}
                        disabled={isSubmitting}
                        className="w-4 h-4 text-[#a1000c] focus:ring-[#a1000c] focus:ring-offset-0 border-[#ccc]"
                      />
                      <span className="font-serif-kn text-sm leading-snug">{label}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {/* Submit Vote Button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={!selectedOptionId || isSubmitting}
                className={`w-full py-2.5 px-4 rounded-xs text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-xs ${
                  !selectedOptionId || isSubmitting
                    ? 'bg-gray-200 text-gray-400 cursor-not-allowed border border-gray-300'
                    : 'bg-[#a1000c] text-white hover:bg-[#c81e1e] active:scale-[0.99] border border-transparent'
                }`}
              >
                {isSubmitting ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>{isKn ? 'ಮತ ಚಲಾಯಿಸಲಾಗುತ್ತಿದೆ...' : 'Submitting Vote...'}</span>
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                    </svg>
                    <span>{isKn ? 'ಮತ ಚಲಾಯಿಸಿ' : 'Vote Now'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Footer Utility / Link to all polls */}
      {compact && (
        <div className="mt-4 pt-3 border-t border-[#e5e2df] flex items-center justify-between text-[11px]">
          <span className="text-[#8c8985] font-serif-kn">
            {isKn ? 'ನಿಮ್ಮ ಅಭಿಪ್ರಾಯ ಮುಖ್ಯ' : 'Your opinion matters'}
          </span>
          <Link
            href={locale === 'en' ? '/en/polls' : '/polls'}
            className="text-[#a1000c] hover:underline font-bold flex items-center gap-1"
          >
            <span>{isKn ? 'ಎಲ್ಲಾ ಸಮೀಕ್ಷೆಗಳು' : 'All Polls'}</span>
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        </div>
      )}
    </div>
  );
}
