'use client';

import React from 'react';
import {
  type DuplicateDetectionResult,
  type DuplicateReviewDecision,
} from '@vartha/shared';

interface DuplicateDetectionCardProps {
  result: DuplicateDetectionResult;
  canReview?: boolean;
  onReview?: (decision: DuplicateReviewDecision, notes?: string) => void;
  isUpdating?: boolean;
}

/**
 * Editorial intelligence card displaying a duplicate detection match.
 * Editorial assistance only — displays similarity signals for human review.
 * Strictly uses Western numerals (0-9).
 */
export function DuplicateDetectionCard({
  result,
  canReview = false,
  onReview,
  isUpdating = false,
}: DuplicateDetectionCardProps) {
  const scorePercent = Math.round(result.score * 100);
  const signals = result.matching_signals;

  const confidenceBadge = () => {
    switch (result.confidence_level) {
      case 'high':
        return (
          <span className="px-2 py-0.5 text-xs font-bold rounded bg-red-100 text-red-800 border border-red-300">
            ಹೆಚ್ಚಿನ ಹೋಲಿಕೆ (HIGH - {scorePercent}%)
          </span>
        );
      case 'medium':
        return (
          <span className="px-2 py-0.5 text-xs font-semibold rounded bg-amber-100 text-amber-800 border border-amber-300">
            ಮಧ್ಯಮ ಹೋಲಿಕೆ (MEDIUM - {scorePercent}%)
          </span>
        );
      case 'low':
      default:
        return (
          <span className="px-2 py-0.5 text-xs font-medium rounded bg-gray-100 text-gray-700 border border-gray-300">
            ಕಡಿಮೆ ಹೋಲಿಕೆ (LOW - {scorePercent}%)
          </span>
        );
    }
  };

  const decisionBadge = () => {
    switch (result.review_decision) {
      case 'confirmed_duplicate':
        return (
          <span className="px-2 py-0.5 text-xs font-semibold rounded bg-red-600 text-white">
            ದೃಢಪಡಿಸಿದ ನಕಲು (Confirmed Duplicate)
          </span>
        );
      case 'possible_duplicate':
        return (
          <span className="px-2 py-0.5 text-xs font-semibold rounded bg-amber-500 text-white">
            ಸಂಭಾವ್ಯ ನಕಲು (Possible Duplicate)
          </span>
        );
      case 'not_duplicate':
        return (
          <span className="px-2 py-0.5 text-xs font-semibold rounded bg-green-600 text-white">
            ನಕಲು ಅಲ್ಲ (Not Duplicate)
          </span>
        );
      case 'unreviewed':
      default:
        return (
          <span className="px-2 py-0.5 text-xs rounded bg-slate-200 text-slate-700">
            ಪರಿಶೀಲಿಸಲಾಗಿಲ್ಲ (Unreviewed)
          </span>
        );
    }
  };

  return (
    <div className="border border-slate-200 rounded-lg p-4 bg-white shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
        <div className="flex items-center gap-2">
          {confidenceBadge()}
          {decisionBadge()}
        </div>
        <span className="text-xs text-slate-500 font-mono">
          Score: {Number(result.score).toFixed(4)}
        </span>
      </div>

      <div>
        <h4 className="font-semibold text-slate-900 text-sm">
          {signals.candidate_title || 'Untitled Candidate'}
        </h4>
        <div className="flex items-center gap-2 mt-1 text-xs text-slate-500">
          <span>ಸ್ಥಿತಿ: {signals.candidate_status}</span>
          {signals.candidate_published_at && (
            <span>
              ಪ್ರಕಟಿತ: {new Date(signals.candidate_published_at).toISOString().split('T')[0]}
            </span>
          )}
        </div>
      </div>

      {/* Signal breakdown */}
      <div className="grid grid-cols-3 gap-2 bg-slate-50 p-2 rounded text-xs text-slate-700">
        <div>
          <span className="text-slate-500 block">ಶೀರ್ಷಿಕೆ ಹೋಲಿಕೆ:</span>
          <span className="font-semibold">{Math.round(signals.headline_sim * 100)}%</span>
        </div>
        <div>
          <span className="text-slate-500 block">ವಿವರಣೆ ಹೋಲಿಕೆ:</span>
          <span className="font-semibold">{Math.round(signals.body_sim * 100)}%</span>
        </div>
        <div>
          <span className="text-slate-500 block">ಪ್ರಮುಖ ಪದಗಳು:</span>
          <span className="font-semibold">{Math.round(signals.phrases_sim * 100)}%</span>
        </div>
      </div>

      {signals.shared_key_terms && signals.shared_key_terms.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-xs text-slate-500">ಹೊಂದಿಕೆಯಾದ ಪದಗಳು:</span>
          {signals.shared_key_terms.slice(0, 5).map((term, i) => (
            <span
              key={i}
              className="inline-block px-1.5 py-0.5 text-xs bg-slate-100 text-slate-700 rounded"
            >
              {term}
            </span>
          ))}
        </div>
      )}

      {/* Editorial review actions for L2/L3 */}
      {canReview && onReview && (
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-600 font-medium">ಸಂಪಾದಕೀಯ ನಿರ್ಧಾರ:</span>
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => onReview('not_duplicate')}
            className="px-2.5 py-1 text-xs font-medium rounded bg-emerald-50 text-emerald-700 border border-emerald-300 hover:bg-emerald-100 transition disabled:opacity-50"
          >
            ನಕಲು ಅಲ್ಲ
          </button>
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => onReview('possible_duplicate')}
            className="px-2.5 py-1 text-xs font-medium rounded bg-amber-50 text-amber-700 border border-amber-300 hover:bg-amber-100 transition disabled:opacity-50"
          >
            ಸಂಭಾವ್ಯ ನಕಲು
          </button>
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => onReview('confirmed_duplicate')}
            className="px-2.5 py-1 text-xs font-medium rounded bg-rose-50 text-rose-700 border border-rose-300 hover:bg-rose-100 transition disabled:opacity-50"
          >
            ದೃಢಪಡಿಸಿದ ನಕಲು
          </button>
        </div>
      )}
    </div>
  );
}
