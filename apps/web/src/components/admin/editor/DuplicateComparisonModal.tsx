'use client';

import React, { useState, useEffect } from 'react';
import type { Role } from '@vartha/shared';
import { getCandidateComparisonAction } from '@/lib/cms/duplicate-detection';

interface CandidateDetails {
  id: string;
  title: string;
  excerpt: string;
  content_plain: string;
  status: string;
  published_at: string | null;
  created_at: string;
  author_name: string;
  category_name: string;
}

interface DuplicateComparisonModalProps {
  isOpen: boolean;
  onClose: () => void;
  candidateId: string;
  candidateTitle: string;
  currentArticle: {
    title: string;
    excerpt?: string;
    contentPlain?: string;
    categoryName?: string;
  };
  role: Role;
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

export function DuplicateComparisonModal({
  isOpen,
  onClose,
  candidateId,
  candidateTitle,
  currentArticle,
  role: _role,
  locale = 'kn',
}: DuplicateComparisonModalProps) {
  const [candidate, setCandidate] = useState<CandidateDetails | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !candidateId) {
      setCandidate(null);
      setErrorMessage(null);
      return;
    }

    let isMounted = true;
    setIsLoading(true);
    setErrorMessage(null);

    getCandidateComparisonAction(candidateId)
      .then((data) => {
        if (isMounted) {
          setCandidate(data);
          setIsLoading(false);
        }
      })
      .catch((err: any) => {
        if (isMounted) {
          setIsLoading(false);
          const msg = err?.message || '';
          if (msg.includes('Reporters cannot inspect') || msg.includes('Forbidden')) {
            setErrorMessage(
              locale === 'kn'
                ? 'ವರದಿಗಾರರಿಗೆ ಇತರ ಲೇಖಕರ ಅಪ್ರಕಟಿತ ಕರಡುಗಳ ಪೂರ್ಣ ವಿವರ ಲಭ್ಯವಿಲ್ಲ (Reporters cannot inspect unpublished candidates of other authors).'
                : 'Reporters cannot inspect unpublished candidates of other authors.'
            );
          } else {
            setErrorMessage(
              locale === 'kn'
                ? 'ಲೇಖನದ ವಿವರಗಳನ್ನು ಲೋಡ್ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಪುನಃ ಪ್ರಯತ್ನಿಸಿ.'
                : 'Failed to load candidate article details. Please try again.'
            );
          }
        }
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, candidateId, locale]);

  // Handle ESC key
  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="comparison-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 overflow-y-auto bg-black/60 flex items-center justify-center p-4 backdrop-blur-xs"
    >
      <div className="relative bg-white rounded-2xl max-w-5xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-gray-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-gray-50">
          <div>
            <h3 id="comparison-modal-title" className="text-base font-bold text-gray-900 flex items-center gap-2">
              <span>🔍</span>
              <span>{locale === 'kn' ? 'ಲೇಖನಗಳ ಹೋಲಿಕೆ ಪರಿಶೀಲನೆ' : 'Article Comparison Review'}</span>
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              {locale === 'kn'
                ? 'ಪ್ರಸ್ತುತ ಲೇಖನ ಮತ್ತು ಸಂಭಾವ್ಯ ನಕಲು ಲೇಖನದ ನಡುವಿನ ವಿಷಯ ಹೋಲಿಕೆ'
                : 'Side-by-side editorial comparison of content and metadata'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={locale === 'kn' ? 'ಮುಚ್ಚಿ' : 'Close'}
            className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 transition focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {isLoading && (
            <div className="py-16 text-center space-y-3">
              <div className="inline-block w-8 h-8 border-3 border-primary-600 border-t-transparent rounded-full animate-spin" />
              <p className="text-sm font-medium text-gray-600">
                {locale === 'kn'
                  ? 'ಹೋಲಿಕೆ ವಿವರಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ...'
                  : 'Loading comparison details...'}
              </p>
            </div>
          )}

          {errorMessage && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm flex items-start gap-3">
              <span className="text-base">⚠️</span>
              <div>
                <p className="font-semibold">{locale === 'kn' ? 'ಗಮನಿಸಿ' : 'Notice'}</p>
                <p className="text-xs mt-0.5">{errorMessage}</p>
              </div>
            </div>
          )}

          {!isLoading && !errorMessage && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Left Column: Current Article */}
              <div className="border border-blue-200 rounded-xl bg-blue-50/30 p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-blue-100 pb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-700 bg-blue-100 px-2 py-0.5 rounded">
                    {locale === 'kn' ? 'ಪ್ರಸ್ತುತ ಲೇಖನ (Current)' : 'Current Article'}
                  </span>
                  {currentArticle.categoryName && (
                    <span className="text-xs text-gray-600 font-medium">
                      {currentArticle.categoryName}
                    </span>
                  )}
                </div>

                <div>
                  <span className="text-[11px] font-semibold text-gray-500 uppercase block">
                    {locale === 'kn' ? 'ಶೀರ್ಷಿಕೆ (Headline)' : 'Headline'}
                  </span>
                  <h4 className="text-sm font-bold text-gray-900 mt-0.5">
                    {currentArticle.title || (locale === 'kn' ? '(ಶೀರ್ಷಿಕೆ ಇಲ್ಲ)' : '(Untitled)')}
                  </h4>
                </div>

                {currentArticle.excerpt && (
                  <div>
                    <span className="text-[11px] font-semibold text-gray-500 uppercase block">
                      {locale === 'kn' ? 'ಸಾರಾಂಶ (Excerpt)' : 'Excerpt'}
                    </span>
                    <p className="text-xs text-gray-700 mt-0.5 italic">
                      {currentArticle.excerpt}
                    </p>
                  </div>
                )}

                <div>
                  <span className="text-[11px] font-semibold text-gray-500 uppercase block">
                    {locale === 'kn' ? 'ಮುಖ್ಯ ವಿಷಯ (Body Preview)' : 'Body Content'}
                  </span>
                  <div className="mt-1 p-3 bg-white rounded-lg border border-gray-200 text-xs text-gray-800 max-h-60 overflow-y-auto whitespace-pre-wrap leading-relaxed font-sans">
                    {currentArticle.contentPlain || (locale === 'kn' ? '(ಯಾವುದೇ ಪಠ್ಯವಿಲ್ಲ)' : '(No plain text available)')}
                  </div>
                </div>
              </div>

              {/* Right Column: Candidate Article */}
              <div className="border border-slate-200 rounded-xl bg-slate-50/50 p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700 bg-slate-200 px-2 py-0.5 rounded">
                    {locale === 'kn' ? 'ಹೊಂದಾಣಿಕೆಯಾದ ಲೇಖನ (Candidate)' : 'Matched Candidate'}
                  </span>
                  {candidate && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs px-2 py-0.5 rounded font-medium bg-gray-100 text-gray-700 border border-gray-300">
                        {candidate.status}
                      </span>
                      {candidate.category_name && (
                        <span className="text-xs text-gray-600 font-medium">
                          {candidate.category_name}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <span className="text-[11px] font-semibold text-gray-500 uppercase block">
                    {locale === 'kn' ? 'ಶೀರ್ಷಿಕೆ (Headline)' : 'Headline'}
                  </span>
                  <h4 className="text-sm font-bold text-gray-900 mt-0.5">
                    {candidate ? candidate.title : candidateTitle}
                  </h4>
                </div>

                {candidate && (
                  <div className="text-xs text-gray-500 flex flex-wrap gap-x-4 gap-y-1">
                    <span>
                      {locale === 'kn' ? 'ಲೇಖಕರು: ' : 'Author: '}
                      <strong className="text-gray-700">{candidate.author_name}</strong>
                    </span>
                    {candidate.published_at && (
                      <span>
                        {locale === 'kn' ? 'ಪ್ರಕಟಣೆ: ' : 'Published: '}
                        <strong className="text-gray-700">
                          {formatWesternDateTime(candidate.published_at)}
                        </strong>
                      </span>
                    )}
                  </div>
                )}

                {candidate?.excerpt && (
                  <div>
                    <span className="text-[11px] font-semibold text-gray-500 uppercase block">
                      {locale === 'kn' ? 'ಸಾರಾಂಶ (Excerpt)' : 'Excerpt'}
                    </span>
                    <p className="text-xs text-gray-700 mt-0.5 italic">
                      {candidate.excerpt}
                    </p>
                  </div>
                )}

                <div>
                  <span className="text-[11px] font-semibold text-gray-500 uppercase block">
                    {locale === 'kn' ? 'ಮುಖ್ಯ ವಿಷಯ (Body Preview)' : 'Body Content'}
                  </span>
                  <div className="mt-1 p-3 bg-white rounded-lg border border-gray-200 text-xs text-gray-800 max-h-60 overflow-y-auto whitespace-pre-wrap leading-relaxed font-sans">
                    {candidate ? (
                      candidate.content_plain || (locale === 'kn' ? '(ಯಾವುದೇ ಪಠ್ಯವಿಲ್ಲ)' : '(No plain text available)')
                    ) : (
                      <span className="text-gray-400 italic">
                        {locale === 'kn' ? 'ವಿವರ ಲಭ್ಯವಿಲ್ಲ' : 'Details unavailable'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-gray-200 bg-gray-50 flex items-center justify-between">
          <p className="text-xs text-gray-500">
            {locale === 'kn'
              ? 'ಸಂಪಾದಕೀಯ ಮಾರ್ಗದರ್ಶಿ: ಅಂತಿಮ ನಿರ್ಧಾರವು ಸಂಪಾದಕರ ವಿವೇಚನೆಗೆ ಒಳಪಟ್ಟಿರುತ್ತದೆ.'
              : 'Editorial guideline: Duplicate detection is assistive. Final decision rests with the editor.'}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 text-xs font-semibold rounded-lg transition focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
            {locale === 'kn' ? 'ಮುಚ್ಚಿ (Close)' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
