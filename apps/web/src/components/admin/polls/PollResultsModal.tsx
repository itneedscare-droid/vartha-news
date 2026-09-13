'use client';

import React, { useEffect, useState } from 'react';
import { getAdminPollResultsAction, type PollResultsData } from '@/lib/cms/polls';

interface PollResultsModalProps {
  pollId: string;
  isOpen: boolean;
  onClose: () => void;
  locale: string;
}

export function PollResultsModal({
  pollId,
  isOpen,
  onClose,
  locale,
}: PollResultsModalProps) {
  const [data, setData] = useState<PollResultsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isKn = locale !== 'en';

  useEffect(() => {
    if (!isOpen || !pollId) return;

    let mounted = true;
    setLoading(true);
    setError(null);

    getAdminPollResultsAction(pollId)
      .then((res) => {
        if (mounted) {
          setData(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (mounted) {
          setError(err.message || 'Failed to load results');
          setLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [isOpen, pollId]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6">
      <div className="relative bg-white dark:bg-zinc-900 rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-zinc-200 dark:border-zinc-800 animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-start justify-between pb-4 border-b border-zinc-100 dark:border-zinc-800">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                {isKn ? 'ಸಮೀಕ್ಷೆ ಫಲಿತಾಂಶಗಳು' : 'Poll Results'}
              </span>
              {data && (
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  {data.is_active
                    ? isKn
                      ? 'ಸಕ್ರಿಯ'
                      : 'Active'
                    : isKn
                    ? 'ಮುಕ್ತಾಯ / ಅಸಕ್ರಿಯ'
                    : 'Closed / Inactive'}
                </span>
              )}
            </div>
            <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              {data?.question_kn || (isKn ? 'ಫಲಿತಾಂಶಗಳ ವಿವರ' : 'Results Breakdown')}
            </h3>
            {data?.question_en && (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                {data.question_en}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Content Body */}
        <div className="py-6">
          {loading && (
            <div className="flex flex-col items-center justify-center py-12 text-zinc-500">
              <div className="w-8 h-8 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mb-3"></div>
              <p className="text-sm">{isKn ? 'ಫಲಿತಾಂಶಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ...' : 'Loading poll results...'}</p>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-sm">
              <p className="font-semibold">{isKn ? 'ದೋಷ ಸಂಭವಿಸಿದೆ' : 'Error loading results'}</p>
              <p className="text-xs mt-1">{error}</p>
            </div>
          )}

          {!loading && !error && data && (
            <div className="space-y-6">
              {/* Total votes counter */}
              <div className="flex items-center justify-between p-4 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-100 dark:border-zinc-800">
                <div>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    {isKn ? 'ಒಟ್ಟು ಮತಗಳು' : 'Total Ballots Cast'}
                  </span>
                  <div className="text-2xl font-black text-zinc-900 dark:text-zinc-50 tracking-tight">
                    {data.total_votes}
                  </div>
                </div>
                <div className="text-right text-xs text-zinc-500 dark:text-zinc-400">
                  {data.starts_at && (
                    <div>
                      {isKn ? 'ಪ್ರಾರಂಭ:' : 'Starts:'} {new Date(data.starts_at).toLocaleDateString()}
                    </div>
                  )}
                  {data.ends_at && (
                    <div>
                      {isKn ? 'ಅಂತ್ಯ:' : 'Ends:'} {new Date(data.ends_at).toLocaleDateString()}
                    </div>
                  )}
                </div>
              </div>

              {/* Options breakdown */}
              <div className="space-y-4">
                {data.options.map((opt, i) => (
                  <div
                    key={opt.option_id || i}
                    className="p-3.5 rounded-xl border border-zinc-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm"
                  >
                    <div className="flex items-center justify-between mb-1.5 text-sm">
                      <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                        {opt.text_kn || opt.text_en}
                        {opt.text_en && opt.text_kn && opt.text_en !== opt.text_kn && (
                          <span className="ml-2 text-xs font-normal text-zinc-500 dark:text-zinc-400">
                            ({opt.text_en})
                          </span>
                        )}
                      </span>
                      <span className="font-bold text-zinc-900 dark:text-zinc-100 text-sm">
                        {opt.percentage}%{' '}
                        <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400">
                          ({opt.vote_count} {isKn ? 'ಮತಗಳು' : 'votes'})
                        </span>
                      </span>
                    </div>
                    {/* Progress bar */}
                    <div className="w-full h-3 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-emerald-500 to-teal-600 rounded-full transition-all duration-500"
                        style={{ width: `${Math.min(100, Math.max(0, opt.percentage))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end pt-4 border-t border-zinc-100 dark:border-zinc-800">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-sm font-semibold text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
          >
            {isKn ? 'ಮುಚ್ಚಿ' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
