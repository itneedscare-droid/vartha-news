'use client';

import React, { useState } from 'react';
import {
  type DuplicateDetectionResult,
  type DuplicateReviewDecision,
} from '@vartha/shared';

interface DuplicateDetectionCardProps {
  result: DuplicateDetectionResult;
  canReview?: boolean;
  onReview?: (decision: DuplicateReviewDecision, notes?: string) => Promise<void> | void;
  onCompare?: (candidateId: string, candidateTitle: string) => void;
  isUpdating?: boolean;
  locale?: string;
}

function formatWesternDateTime(dateStr: string | null | undefined): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => n.toString().padStart(2, '0');
  const day = pad(d.getDate());
  const month = pad(d.getMonth() + 1);
  const year = d.getFullYear();
  let hours = d.getHours();
  const minutes = pad(d.getMinutes());
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12;
  return `${day}/${month}/${year}, ${pad(hours)}:${minutes} ${ampm}`;
}

/**
 * Editorial intelligence card displaying a duplicate detection match.
 * Editorial assistance only — displays similarity signals for human review.
 * Strictly uses Western numerals (0-9).
 * Non-color-only confidence indicators.
 */
export function DuplicateDetectionCard({
  result,
  canReview = false,
  onReview,
  onCompare,
  isUpdating = false,
  locale = 'kn',
}: DuplicateDetectionCardProps) {
  const scorePercent = Math.round(result.score * 100);
  const signals = result.matching_signals;

  const [selectedDecision, setSelectedDecision] = useState<DuplicateReviewDecision>(
    result.review_decision || 'unreviewed'
  );
  const [reviewNotes, setReviewNotes] = useState<string>(result.review_notes || '');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [showConfirmOverride, setShowConfirmOverride] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);

  const hasExistingReview = result.review_decision && result.review_decision !== 'unreviewed';

  const confidenceBadge = () => {
    switch (result.confidence_level) {
      case 'high':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-bold rounded-md bg-red-100 text-red-900 border border-red-300">
            <span aria-hidden="true">⚠️</span>
            <span>{locale === 'kn' ? `ಹೆಚ್ಚಿನ ಹೊಂದಾಣಿಕೆ (HIGH - ${scorePercent}%)` : `HIGH MATCH (${scorePercent}%)`}</span>
          </span>
        );
      case 'medium':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-bold rounded-md bg-amber-100 text-amber-900 border border-amber-300">
            <span aria-hidden="true">⚡</span>
            <span>{locale === 'kn' ? `ಮಧ್ಯಮ ಹೊಂದಾಣಿಕೆ (MEDIUM - ${scorePercent}%)` : `MEDIUM MATCH (${scorePercent}%)`}</span>
          </span>
        );
      case 'low':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-medium rounded-md bg-slate-100 text-slate-800 border border-slate-300">
            <span aria-hidden="true">ℹ️</span>
            <span>{locale === 'kn' ? `ಕಡಿಮೆ ಹೊಂದಾಣಿಕೆ (LOW - ${scorePercent}%)` : `LOW MATCH (${scorePercent}%)`}</span>
          </span>
        );
    }
  };

  const decisionBadge = () => {
    switch (result.review_decision) {
      case 'confirmed_duplicate':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold rounded bg-rose-600 text-white">
            <span aria-hidden="true">🛑</span>
            <span>{locale === 'kn' ? 'ದೃಢಪಡಿಸಿದ ನಕಲು (Confirmed Duplicate)' : 'Confirmed Duplicate'}</span>
          </span>
        );
      case 'possible_duplicate':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold rounded bg-amber-500 text-white">
            <span aria-hidden="true">⚠️</span>
            <span>{locale === 'kn' ? 'ಸಂಭಾವ್ಯ ನಕಲು (Possible Duplicate)' : 'Possible Duplicate'}</span>
          </span>
        );
      case 'not_duplicate':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold rounded bg-emerald-600 text-white">
            <span aria-hidden="true">✅</span>
            <span>{locale === 'kn' ? 'ನಕಲು ಅಲ್ಲ (Not Duplicate)' : 'Not Duplicate'}</span>
          </span>
        );
      case 'unreviewed':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded bg-slate-200 text-slate-700 font-medium">
            <span aria-hidden="true">⏳</span>
            <span>{locale === 'kn' ? 'ಪರಿಶೀಲಿಸಲಾಗಿಲ್ಲ (Unreviewed)' : 'Unreviewed'}</span>
          </span>
        );
    }
  };

  const handleStartReview = () => {
    setSelectedDecision(result.review_decision || 'unreviewed');
    setReviewNotes(result.review_notes || '');
    setClientError(null);
    setIsFormOpen(true);
  };

  const handleSubmitReview = async () => {
    if (!onReview) return;

    if (reviewNotes.length > 2000) {
      setClientError(
        locale === 'kn'
          ? 'ಟಿಪ್ಪಣಿ 2000 ಅಕ್ಷರಗಳನ್ನು ಮೀರಬಾರದು (Review notes cannot exceed 2000 characters).'
          : 'Review notes cannot exceed 2000 characters.'
      );
      return;
    }

    // Require confirmation if overriding an existing human decision
    if (hasExistingReview && selectedDecision !== result.review_decision && !showConfirmOverride) {
      setShowConfirmOverride(true);
      return;
    }

    setClientError(null);
    setShowConfirmOverride(false);

    try {
      await onReview(selectedDecision, reviewNotes);
      setIsFormOpen(false);
    } catch (err: any) {
      setClientError(err?.message || 'Failed to submit review');
    }
  };

  return (
    <div className="border border-slate-200 rounded-xl p-4 bg-white shadow-xs space-y-3 transition-all hover:border-slate-300">
      {/* Top Bar: Confidence & Human Decision */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
        <div className="flex flex-wrap items-center gap-2">
          {confidenceBadge()}
          {decisionBadge()}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 font-mono">
            Score: {Number(result.score).toFixed(4)}
          </span>
          {onCompare && (
            <button
              type="button"
              onClick={() => onCompare(result.candidate_article_id, signals.candidate_title)}
              className="px-2 py-1 text-xs font-semibold text-primary-700 hover:text-primary-800 bg-primary-50 hover:bg-primary-100 rounded-md border border-primary-200 transition flex items-center gap-1 focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <span>🔍</span>
              <span>{locale === 'kn' ? 'ಹೋಲಿಕೆ ವೀಕ್ಷಿಸಿ' : 'Compare'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Candidate Metadata */}
      <div>
        <h4 className="font-bold text-slate-900 text-sm leading-snug">
          {signals.candidate_title || (locale === 'kn' ? 'ಶೀರ್ಷಿಕೆ ಇಲ್ಲ' : 'Untitled Candidate')}
        </h4>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-slate-500">
          <span>
            {locale === 'kn' ? 'ಸ್ಥಿತಿ: ' : 'Status: '}
            <strong className="text-slate-700">{signals.candidate_status}</strong>
          </span>
          {signals.candidate_published_at && (
            <span>
              {locale === 'kn' ? 'ಪ್ರಕಟಿತ ದಿನಾಂಕ: ' : 'Published: '}
              <strong className="text-slate-700 font-mono">
                {formatWesternDateTime(signals.candidate_published_at)}
              </strong>
            </span>
          )}
        </div>
      </div>

      {/* Signal Breakdown Grid */}
      <div className="grid grid-cols-3 gap-2 bg-slate-50 p-2.5 rounded-lg text-xs text-slate-700 border border-slate-100">
        <div>
          <span className="text-slate-500 block text-[11px]">
            {locale === 'kn' ? 'ಶೀರ್ಷಿಕೆ ಹೋಲಿಕೆ:' : 'Headline:'}
          </span>
          <span className="font-bold text-slate-900">{Math.round(signals.headline_sim * 100)}%</span>
        </div>
        <div>
          <span className="text-slate-500 block text-[11px]">
            {locale === 'kn' ? 'ವಿಷಯ ಹೋಲಿಕೆ:' : 'Body Content:'}
          </span>
          <span className="font-bold text-slate-900">{Math.round(signals.body_sim * 100)}%</span>
        </div>
        <div>
          <span className="text-slate-500 block text-[11px]">
            {locale === 'kn' ? 'ವಾಕ್ಯಾಂಶ ಹೋಲಿಕೆ:' : 'Phrases:'}
          </span>
          <span className="font-bold text-slate-900">{Math.round(signals.phrases_sim * 100)}%</span>
        </div>
      </div>

      {/* Shared Keywords */}
      {signals.shared_key_terms && signals.shared_key_terms.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-xs text-slate-500">
            {locale === 'kn' ? 'ಹೊಂದಿಕೆಯಾದ ಪದಗಳು:' : 'Matching Terms:'}
          </span>
          {signals.shared_key_terms.slice(0, 6).map((term, i) => (
            <span
              key={i}
              className="inline-block px-2 py-0.5 text-xs bg-slate-100 text-slate-800 rounded-md border border-slate-200"
            >
              {term}
            </span>
          ))}
        </div>
      )}

      {/* Preserved Human Decision & Notes Display */}
      {hasExistingReview && (
        <div className="p-2.5 rounded-lg bg-emerald-50/60 border border-emerald-200 text-xs space-y-1">
          <div className="flex items-center justify-between text-emerald-900 font-medium">
            <span className="flex items-center gap-1">
              <span>👤</span>
              <span>{locale === 'kn' ? 'ಮಾನವ ನಿರ್ಧಾರ ಧೃಢೀಕರಿಸಲಾಗಿದೆ' : 'Editorial Review Recorded'}</span>
            </span>
            {result.reviewed_at && (
              <span className="text-[11px] text-emerald-700 font-mono">
                {formatWesternDateTime(result.reviewed_at)}
              </span>
            )}
          </div>
          {result.review_notes && (
            <p className="text-slate-700 italic bg-white/70 p-2 rounded border border-emerald-100 mt-1 whitespace-pre-wrap">
              &quot;{result.review_notes}&quot;
            </p>
          )}
        </div>
      )}

      {/* Editorial Review Actions for L2/L3 */}
      {canReview && onReview && (
        <div className="pt-2 border-t border-slate-100">
          {!isFormOpen ? (
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-600 font-medium">
                {locale === 'kn' ? 'ಸಂಪಾದಕೀಯ ವಿಮರ್ಶೆ:' : 'Editorial Review:'}
              </span>
              <button
                type="button"
                onClick={handleStartReview}
                className="px-3 py-1 text-xs font-semibold rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 transition"
              >
                {hasExistingReview
                  ? locale === 'kn'
                    ? 'ನಿರ್ಧಾರ ಬದಲಿಸಿ (Update Decision)'
                    : 'Update Decision'
                  : locale === 'kn'
                    ? 'ನಿರ್ಧಾರ ದಾಖಲಿಸಿ (Record Review)'
                    : 'Record Review'}
              </button>
            </div>
          ) : (
            <div className="space-y-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">
                  {locale === 'kn' ? 'ಸಂಪಾದಕೀಯ ನಿರ್ಧಾರ ಆಯ್ಕೆಮಾಡಿ:' : 'Select Editorial Decision:'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setIsFormOpen(false);
                    setShowConfirmOverride(false);
                    setClientError(null);
                  }}
                  className="text-xs text-slate-500 hover:text-slate-700 font-medium"
                >
                  {locale === 'kn' ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
                </button>
              </div>

              {/* Decision Buttons */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedDecision('not_duplicate')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition text-left flex items-center gap-1.5 ${
                    selectedDecision === 'not_duplicate'
                      ? 'bg-emerald-600 text-white border-emerald-700 ring-2 ring-emerald-300'
                      : 'bg-white text-emerald-800 border-emerald-300 hover:bg-emerald-50'
                  }`}
                >
                  <span>✅</span>
                  <span>{locale === 'kn' ? 'ನಕಲು ಅಲ್ಲ' : 'Not Duplicate'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedDecision('possible_duplicate')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition text-left flex items-center gap-1.5 ${
                    selectedDecision === 'possible_duplicate'
                      ? 'bg-amber-500 text-white border-amber-600 ring-2 ring-amber-300'
                      : 'bg-white text-amber-800 border-amber-300 hover:bg-amber-50'
                  }`}
                >
                  <span>⚠️</span>
                  <span>{locale === 'kn' ? 'ಸಂಭಾವ್ಯ ನಕಲು' : 'Possible Duplicate'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedDecision('confirmed_duplicate')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition text-left flex items-center gap-1.5 ${
                    selectedDecision === 'confirmed_duplicate'
                      ? 'bg-rose-600 text-white border-rose-700 ring-2 ring-rose-300'
                      : 'bg-white text-rose-800 border-rose-300 hover:bg-rose-50'
                  }`}
                >
                  <span>🛑</span>
                  <span>{locale === 'kn' ? 'ದೃಢಪಡಿಸಿದ ನಕಲು' : 'Confirmed Duplicate'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedDecision('unreviewed')}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition text-left flex items-center gap-1.5 ${
                    selectedDecision === 'unreviewed'
                      ? 'bg-slate-600 text-white border-slate-700 ring-2 ring-slate-300'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span>⏳</span>
                  <span>{locale === 'kn' ? 'ಪರಿಶೀಲಿಸಲಾಗಿಲ್ಲ' : 'Unreviewed'}</span>
                </button>
              </div>

              {/* Review Notes Textarea with Character Counter */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-600">
                    {locale === 'kn'
                      ? 'ಸಂಪಾದಕೀಯ ವಿಮರ್ಶೆ ಟಿಪ್ಪಣಿ (ಐಚ್ಛಿಕ):'
                      : 'Review Notes (Optional):'}
                  </label>
                  <span
                    className={`text-[11px] font-mono ${
                      reviewNotes.length > 2000 ? 'text-red-600 font-bold' : 'text-slate-500'
                    }`}
                  >
                    {reviewNotes.length} / 2000
                  </span>
                </div>
                <textarea
                  rows={2}
                  maxLength={2100}
                  value={reviewNotes}
                  onChange={(e) => {
                    setReviewNotes(e.target.value);
                    if (e.target.value.length > 2000) {
                      setClientError(
                        locale === 'kn'
                          ? 'ಟಿಪ್ಪಣಿ 2000 ಅಕ್ಷರಗಳನ್ನು ಮೀರಬಾರದು.'
                          : 'Review notes cannot exceed 2000 characters.'
                      );
                    } else {
                      setClientError(null);
                    }
                  }}
                  placeholder={
                    locale === 'kn'
                      ? 'ಸಂಪಾದಕೀಯ ವಿಮರ್ಶೆಯ ಕಾರಣ ಅಥವಾ ವಿವರಣೆ...'
                      : 'Editorial reasoning or context...'
                  }
                  className="w-full text-xs p-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:outline-none"
                />
              </div>

              {/* Confirmation Alert when overriding existing human decision */}
              {showConfirmOverride && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs space-y-2 animate-in fade-in duration-100">
                  <p className="font-bold flex items-center gap-1">
                    <span>⚠️</span>
                    <span>
                      {locale === 'kn'
                        ? 'ಹಿಂದಿನ ಸಂಪಾದಕೀಯ ನಿರ್ಧಾರವನ್ನು ಬದಲಾಯಿಸಲು ಖಚಿತಪಡಿಸಿ'
                        : 'Confirm Changing Existing Decision'}
                    </span>
                  </p>
                  <p className="text-[11px]">
                    {locale === 'kn'
                      ? 'ಈ ನಕಲು ಪರಿಶೀಲನೆಗೆ ಈಗಾಗಲೇ ಮಾನವ ನಿರ್ಧಾರ ದಾಖಲಾಗಿದೆ. ಹೊಸ ನಿರ್ಧಾರವನ್ನು ಉಳಿಸಲು ಕೆಳಗಿನ ಬಟನ್ ಒತ್ತಿ.'
                      : 'A human review decision was already recorded. Click confirm to proceed with the change.'}
                  </p>
                </div>
              )}

              {/* Client Error Display */}
              {clientError && (
                <p className="text-xs text-red-600 font-semibold">{clientError}</p>
              )}

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsFormOpen(false);
                    setShowConfirmOverride(false);
                    setClientError(null);
                  }}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-800 font-medium rounded-lg"
                >
                  {locale === 'kn' ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={isUpdating || reviewNotes.length > 2000}
                  onClick={handleSubmitReview}
                  className="px-4 py-1.5 text-xs font-bold text-white bg-primary-600 hover:bg-primary-700 rounded-lg shadow-xs disabled:opacity-50 transition flex items-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  {isUpdating && (
                    <span className="inline-block w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  )}
                  <span>
                    {showConfirmOverride
                      ? locale === 'kn'
                        ? 'ಹೌದು, ಬದಲಿಸಿ (Confirm Change)'
                        : 'Confirm Change'
                      : locale === 'kn'
                        ? 'ಉಳಿಸಿ (Save Decision)'
                        : 'Save Decision'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* L1 Reporter View Notice */}
      {!canReview && (
        <div className="pt-2 border-t border-slate-100">
          <p className="text-[11px] text-slate-500 italic">
            {locale === 'kn'
              ? '🔒 ವರದಿಗಾರರಿಗೆ ಕೇವಲ ವೀಕ್ಷಣಾ ಅನುಮತಿ ಇದೆ. ಸಂಪಾದಕೀಯ ನಿರ್ಧಾರ ಬದಲಾವಣೆಯು ಉಪ-ಸಂಪಾದಕರಿಗೆ ಮಾತ್ರ ಸೀಮಿತವಾಗಿದೆ.'
              : '🔒 View-only access. Editorial decisions are restricted to Editors and Chief Editor.'}
          </p>
        </div>
      )}
    </div>
  );
}
