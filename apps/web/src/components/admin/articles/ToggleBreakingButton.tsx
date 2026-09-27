'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toggleArticleBreakingAction } from '@/lib/cms/articles';

interface ToggleBreakingButtonProps {
  articleId: string;
  isBreaking: boolean;
  articleTitle: string;
  locale?: string;
  canManage?: boolean;
}

export function ToggleBreakingButton({
  articleId,
  isBreaking,
  articleTitle,
  locale = 'kn',
  canManage = true,
}: ToggleBreakingButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isKn = locale === 'kn';

  if (!canManage) {
    if (!isBreaking) return null;
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-800 border border-red-200">
        🚨 {isKn ? 'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್' : 'Breaking News'}
      </span>
    );
  }

  const handleToggle = () => {
    setError(null);
    startTransition(async () => {
      try {
        const res = await toggleArticleBreakingAction(articleId, !isBreaking);
        if (!res.success) {
          setError(res.error || 'Failed to update breaking news status');
          return;
        }
        setShowConfirm(false);
        router.refresh();
      } catch (err: any) {
        setError(err.message || 'Error occurred');
      }
    });
  };

  return (
    <div className="inline-flex items-center">
      {isBreaking ? (
        <>
          <button
            type="button"
            data-testid={`toggle-breaking-${articleId}`}
            onClick={() => setShowConfirm(true)}
            disabled={isPending}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-red-600 hover:bg-red-700 text-white transition-colors shadow-xs group cursor-pointer disabled:opacity-50"
            title={isKn ? 'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್ ಪಟ್ಟಿಯಿಂದ ತೆಗೆಯಿರಿ' : 'Remove from Breaking News'}
          >
            <span className="animate-pulse" aria-hidden="true">🚨</span>
            <span>{isKn ? 'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್' : 'Breaking News'}</span>
            <span className="hidden group-hover:inline ml-0.5 text-red-200">✕</span>
          </button>

          {/* Confirmation Modal to prevent accidental removal */}
          {showConfirm && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
              <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl border border-gray-200 text-left">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                  </div>
                  <div>
                    <h4 className="font-bold text-gray-900 text-sm">
                      {isKn ? 'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್ ಪಟ್ಟಿಯಿಂದ ತೆಗೆಯುವುದೇ?' : 'Remove from Breaking News?'}
                    </h4>
                    <p className="text-xs text-gray-500 line-clamp-1 mt-0.5">
                      {articleTitle}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-gray-600 mb-4 leading-relaxed">
                  {isKn
                    ? 'ಈ ಲೇಖನವನ್ನು ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್ ಪಟ್ಟಿಯಿಂದ ತೆಗೆದುಹಾಕಲಾಗುತ್ತದೆ. ಲೇಖನವು ಪ್ರಕಟಿತ ಸ್ಥಿತಿಯಲ್ಲೇ ಮುಂದುವರಿಯುತ್ತದೆ (ಅನ್‌ಪಬ್ಲಿಶ್ ಆಗುವುದಿಲ್ಲ).'
                    : 'This article will be removed from the Breaking News banner. Its publication status remains completely unchanged.'}
                </p>

                {error && (
                  <div className="p-2 mb-3 bg-red-50 text-red-700 text-xs rounded border border-red-200">
                    {error}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowConfirm(false)}
                    disabled={isPending}
                    className="px-3 py-1.5 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                  >
                    {isKn ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    data-testid="confirm-remove-breaking-btn"
                    onClick={handleToggle}
                    disabled={isPending}
                    className="px-3.5 py-1.5 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors disabled:opacity-50 flex items-center gap-1 shadow-xs"
                  >
                    {isPending ? (
                      <span>{isKn ? 'ತೆಗೆಯಲಾಗುತ್ತಿದೆ...' : 'Removing...'}</span>
                    ) : (
                      <span>{isKn ? 'ಹೌದು, ತೆಗೆಯಿರಿ' : 'Yes, Remove'}</span>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      ) : (
        <button
          type="button"
          data-testid={`toggle-breaking-${articleId}`}
          onClick={handleToggle}
          disabled={isPending}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold text-gray-500 hover:text-red-700 hover:bg-red-50 border border-gray-200 transition-colors disabled:opacity-50"
          title={isKn ? 'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್ ಎಂದು ಗುರುತಿಸಿ' : 'Mark as Breaking News'}
        >
          <span>🚨</span>
          <span className="hidden sm:inline">{isKn ? '+ ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್' : '+ Breaking'}</span>
        </button>
      )}
    </div>
  );
}
