'use client';

import React, { useState, useEffect, useCallback } from 'react';
import type { Role, DuplicateDetectionResult, DuplicateReviewDecision } from '@vartha/shared';
import { ROLES } from '@vartha/shared';
import {
  runDuplicateDetectionAction,
  reviewDuplicateDetectionAction,
  getArticleDuplicateResults,
} from '@/lib/cms/duplicate-detection';
import { DuplicateDetectionCard } from './DuplicateDetectionCard';
import { DuplicateComparisonModal } from './DuplicateComparisonModal';

interface DuplicateDetectionPanelProps {
  articleId?: string;
  role: Role;
  locale?: string;
  title: string;
  contentPlain?: string;
  excerpt?: string;
  categoryName?: string;
  onMatchesCountChange?: (count: number) => void;
}

function formatWesternDateTime(date: Date | string | null | undefined): string {
  if (!date) return '';
  const d = date instanceof Date ? date : new Date(date);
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
 * Editorial intelligence panel for duplicate detection.
 * Positioned in the article editor inspection sidebar.
 * Strictly assistive — never alters article workflow or publishing state.
 * Uses 100% Western numerals (0-9).
 */
export function DuplicateDetectionPanel({
  articleId,
  role,
  locale = 'kn',
  title,
  contentPlain,
  excerpt,
  categoryName,
  onMatchesCountChange,
}: DuplicateDetectionPanelProps) {
  const [results, setResults] = useState<DuplicateDetectionResult[]>([]);
  const [status, setStatus] = useState<'idle' | 'checking' | 'completed' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<Date | null>(null);
  const [updatingResultId, setUpdatingResultId] = useState<string | null>(null);
  const [selectedCandidate, setSelectedCandidate] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [isExpanded, setIsExpanded] = useState(true);

  const canReview = role === ROLES.EDITOR || role === ROLES.CHIEF_EDITOR;

  // Load existing results on mount or when articleId changes
  const loadExistingResults = useCallback(async () => {
    if (!articleId) return;

    try {
      const existing = await getArticleDuplicateResults(articleId);
      setResults(existing);
      onMatchesCountChange?.(existing.length);

      if (existing.length > 0) {
        // Use most recent updated_at/created_at
        const timestamps = existing
          .map((r) => new Date(r.updated_at || r.created_at).getTime())
          .filter((t) => !isNaN(t));
        if (timestamps.length > 0) {
          setLastCheckedAt(new Date(Math.max(...timestamps)));
        }
        setStatus('completed');
      }
    } catch {
      // Non-blocking for initial load
    }
  }, [articleId, onMatchesCountChange]);

  useEffect(() => {
    loadExistingResults();
  }, [loadExistingResults]);

  // Run duplicate detection action
  const handleRunDetection = async () => {
    if (!articleId) {
      setErrorMessage(
        locale === 'kn'
          ? 'ನಕಲು ಪರಿಶೀಲಿಸಲು ಮೊದಲು ಲೇಖನವನ್ನು ಡ್ರಾಫ್ಟ್ ಆಗಿ ಉಳಿಸಿ (Save draft first).'
          : 'Please save article draft before running duplicate detection.'
      );
      return;
    }

    setStatus('checking');
    setErrorMessage(null);

    try {
      await runDuplicateDetectionAction(articleId);
      const freshResults = await getArticleDuplicateResults(articleId);
      setResults(freshResults);
      setLastCheckedAt(new Date());
      setStatus('completed');
      onMatchesCountChange?.(freshResults.length);
    } catch (err: any) {
      setStatus('error');
      // Friendly message: never leak database credentials or internal RPC names
      setErrorMessage(
        locale === 'kn'
          ? 'ಡುಪ್ಲಿಕೇಟ್ ಪರಿಶೀಲನೆ ಪೂರ್ಣಗೊಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಪುನಃ ಪ್ರಯತ್ನಿಸಿ.'
          : 'Duplicate detection could not be completed. Please try again.'
      );
    }
  };

  // Handle editorial review decision
  const handleReview = async (
    resultId: string,
    decision: DuplicateReviewDecision,
    notes?: string
  ) => {
    if (!canReview) return;

    setUpdatingResultId(resultId);
    try {
      await reviewDuplicateDetectionAction(resultId, decision, notes);

      // Update local state with reviewed data
      setResults((prev) =>
        prev.map((item) =>
          item.id === resultId
            ? {
                ...item,
                review_decision: decision,
                review_notes: notes || null,
                reviewed_at: new Date().toISOString(),
              }
            : item
        )
      );
    } catch (err: any) {
      alert(
        locale === 'kn'
          ? `ನಿರ್ಧಾರ ಉಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ: ${err?.message || 'ಅಜ್ಞಾತ ದೋಷ'}`
          : `Failed to save review decision: ${err?.message || 'Unknown error'}`
      );
    } finally {
      setUpdatingResultId(null);
    }
  };

  return (
    <div
      id="duplicate-detection-section"
      className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden transition-all"
    >
      {/* Panel Header */}
      <div className="p-4 bg-slate-50 border-b border-gray-200 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-base" aria-hidden="true">🔍</span>
          <div>
            <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-2">
              <span>{locale === 'kn' ? 'ಡುಪ್ಲಿಕೇಟ್ ಪರಿಶೀಲನೆ' : 'Duplicate Detection'}</span>
              {results.length > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                  {results.length} {locale === 'kn' ? 'ಹೊಂದಾಣಿಕೆ' : 'matches'}
                </span>
              )}
            </h3>
            <p className="text-[11px] text-gray-500 mt-0.5">
              {locale === 'kn'
                ? 'ಸಂಪಾದಕೀಯ ಗುಪ್ತಚರ ಸಹಾಯಕ (Editorial Intelligence)'
                : 'Deterministic editorial intelligence assistance'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsExpanded(!isExpanded)}
          aria-expanded={isExpanded}
          aria-label={isExpanded ? 'Collapse panel' : 'Expand panel'}
          className="text-gray-400 hover:text-gray-600 p-1 rounded-md hover:bg-gray-200/50 transition focus:outline-none focus:ring-2 focus:ring-primary-500"
        >
          <svg
            className={`w-4 h-4 transform transition-transform ${isExpanded ? 'rotate-180' : ''}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
          </svg>
        </button>
      </div>

      {/* Panel Body */}
      {isExpanded && (
        <div className="p-5 space-y-4">
          {/* Action Bar: Check Button & Timestamp */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-gray-100">
            <button
              type="button"
              disabled={status === 'checking'}
              onClick={handleRunDetection}
              className="px-3.5 py-2 bg-primary-600 hover:bg-primary-700 disabled:bg-primary-400 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center gap-2 focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              {status === 'checking' ? (
                <>
                  <span className="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>{locale === 'kn' ? 'ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ...' : 'Checking...'}</span>
                </>
              ) : (
                <>
                  <span>🔍</span>
                  <span>
                    {results.length > 0
                      ? locale === 'kn'
                        ? 'ಮತ್ತೊಮ್ಮೆ ಪರಿಶೀಲಿಸಿ (Re-check)'
                        : 'Re-check for Duplicates'
                      : locale === 'kn'
                        ? 'ನಕಲು ಪರಿಶೀಲಿಸಿ (Check)'
                        : 'Check for Duplicates'}
                  </span>
                </>
              )}
            </button>

            <div className="text-right">
              <span className="text-[10px] text-gray-400 block uppercase font-medium">
                {locale === 'kn' ? 'ಕೊನೆಯ ಪರಿಶೀಲನೆ:' : 'Last Checked:'}
              </span>
              <span className="text-xs font-semibold text-gray-700 font-mono">
                {lastCheckedAt
                  ? formatWesternDateTime(lastCheckedAt)
                  : locale === 'kn'
                    ? 'ಇನ್ನೂ ಪರಿಶೀಲಿಸಿಲ್ಲ'
                    : 'Not checked yet'}
              </span>
            </div>
          </div>

          {/* Checking / Loading State */}
          {status === 'checking' && (
            <div
              role="status"
              aria-live="polite"
              className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-xs flex items-center gap-3 animate-pulse"
            >
              <span className="inline-block w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
              <div>
                <p className="font-bold">
                  {locale === 'kn' ? 'ಡುಪ್ಲಿಕೇಟ್ ಪರಿಶೀಲನೆ ನಡೆಯುತ್ತಿದೆ...' : 'Checking for duplicates...'}
                </p>
                <p className="text-[11px] text-blue-600 mt-0.5">
                  {locale === 'kn'
                    ? 'ಡೇಟಾಬೇಸ್‌ನಲ್ಲಿರುವ ಪ್ರಕಟಿತ ಮತ್ತು ಚಾಲ್ತಿಯಲ್ಲಿರುವ ಲೇಖನಗಳ ಹೋಲಿಕೆ ಮಾಡಲಾಗುತ್ತಿದೆ.'
                    : 'Comparing against published and active editorial articles.'}
                </p>
              </div>
            </div>
          )}

          {/* Error State */}
          {status === 'error' && errorMessage && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2.5"
            >
              <span className="text-sm">⚠️</span>
              <div>
                <p className="font-bold">{locale === 'kn' ? 'ಪರಿಶೀಲನಾ ದೋಷ' : 'Detection Error'}</p>
                <p className="text-[11px] text-red-700 mt-0.5">{errorMessage}</p>
              </div>
            </div>
          )}

          {/* Completed with No Matches State */}
          {status === 'completed' && results.length === 0 && (
            <div
              role="status"
              aria-live="polite"
              className="p-5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-emerald-900 text-xs text-center space-y-1"
            >
              <div className="text-base" aria-hidden="true">✅</div>
              <p className="font-bold text-sm text-emerald-900">
                {locale === 'kn'
                  ? 'ಯಾವುದೇ ನಕಲು ಲೇಖನಗಳು ಕಂಡುಬಂದಿಲ್ಲ.'
                  : 'No meaningful duplicate matches found.'}
              </p>
              <p className="text-[11px] text-emerald-700">
                {locale === 'kn'
                  ? 'ಈ ಲೇಖನವು ಇತರ ಲೇಖನಗಳೊಂದಿಗೆ ಗಮನಾರ್ಹ ಹೋಲಿಕೆಯನ್ನು ಹೊಂದಿಲ್ಲ.'
                  : 'This article does not meaningfully overlap with existing newsroom articles.'}
              </p>
            </div>
          )}

          {/* Results List */}
          {results.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-gray-500 px-1">
                <span>
                  {locale === 'kn' ? 'ಪತ್ತೆಯಾದ ಸಂಭಾವ್ಯ ಹೊಂದಾಣಿಕೆಗಳು:' : 'Candidate Matches:'}
                </span>
                <span className="font-semibold text-gray-700">
                  {results.length} {locale === 'kn' ? 'ಲೇಖನಗಳು' : 'articles'}
                </span>
              </div>

              {results.map((res) => (
                <DuplicateDetectionCard
                  key={res.id}
                  result={res}
                  canReview={canReview}
                  locale={locale}
                  isUpdating={updatingResultId === res.id}
                  onReview={(decision, notes) => handleReview(res.id, decision, notes)}
                  onCompare={(cId, cTitle) =>
                    setSelectedCandidate({ id: cId, title: cTitle })
                  }
                />
              ))}
            </div>
          )}

          {/* Assistive Notice */}
          <div className="pt-2 border-t border-gray-100">
            <p className="text-[10px] text-gray-400 text-center leading-normal">
              {locale === 'kn'
                ? 'ℹ️ ನಕಲು ಪತ್ತೆ ವ್ಯವಸ್ಥೆಯು ಸಂಪಾದಕೀಯ ಸಹಾಯಕ್ಕಾಗಿ ಮಾತ್ರ. ಇದು ಯಾವುದೇ ಲೇಖನವನ್ನು ಸ್ವಯಂಚಾಲಿತವಾಗಿ ರದ್ದುಗೊಳಿಸುವುದಿಲ್ಲ ಅಥವಾ ತಿರಸ್ಕರಿಸುವುದಿಲ್ಲ.'
                : 'ℹ️ Duplicate detection is assistive only. It never automatically rejects or alters articles. Editorial discretion is authoritative.'}
            </p>
          </div>
        </div>
      )}

      {/* Comparison Modal */}
      {selectedCandidate && (
        <DuplicateComparisonModal
          isOpen={Boolean(selectedCandidate)}
          onClose={() => setSelectedCandidate(null)}
          candidateId={selectedCandidate.id}
          candidateTitle={selectedCandidate.title}
          role={role}
          locale={locale}
          currentArticle={{
            title,
            contentPlain,
            excerpt,
            categoryName,
          }}
        />
      )}
    </div>
  );
}
