'use client';

import React, { useEffect, useState } from 'react';

export type AutoSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

interface AutoSaveManagerProps {
  status: AutoSaveStatus;
  lastSavedAt?: Date | null;
  onRecoverLocalDraft?: (draft: any) => void;
  draftKey: string;
  currentData: any;
  locale?: string;
  isPublished?: boolean;
}

export function AutoSaveManager({
  status,
  lastSavedAt,
  onRecoverLocalDraft,
  draftKey,
  currentData,
  locale = 'kn',
  isPublished = false,
}: AutoSaveManagerProps) {
  const [hasLocalBackup, setHasLocalBackup] = useState(false);

  // Periodic local storage caching
  useEffect(() => {
    if (!draftKey) return;
    try {
      const existing = localStorage.getItem(`draft_${draftKey}`);
      if (existing) {
        setHasLocalBackup(true);
      }
    } catch {}
  }, [draftKey]);

  // Save to local storage on change
  useEffect(() => {
    if (!draftKey || !currentData) return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(
          `draft_${draftKey}`,
          JSON.stringify({ data: currentData, timestamp: new Date().toISOString() })
        );
      } catch {}
    }, 1500);
    return () => clearTimeout(timer);
  }, [currentData, draftKey]);

  function recoverDraft() {
    try {
      const item = localStorage.getItem(`draft_${draftKey}`);
      if (item && onRecoverLocalDraft) {
        const parsed = JSON.parse(item);
        onRecoverLocalDraft(parsed.data);
        setHasLocalBackup(false);
      }
    } catch {}
  }

  function dismissBackup() {
    try {
      localStorage.removeItem(`draft_${draftKey}`);
      setHasLocalBackup(false);
    } catch {}
  }

  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs py-2 px-3 bg-gray-50 border border-gray-200 rounded-lg">
      <div className="flex items-center gap-2">
        {status === 'saving' && (
          <span className="flex items-center gap-1.5 text-primary-600 font-medium animate-pulse">
            <svg className="w-3.5 h-3.5 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
            </svg>
            <span>{locale === 'kn' ? 'ಬದಲಾವಣೆಗಳನ್ನು ಉಳಿಸಲಾಗುತ್ತಿದೆ...' : 'Saving draft...'}</span>
          </span>
        )}

        {status === 'saved' && (
          <span className="flex items-center gap-1.5 text-emerald-600 font-medium">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
            </svg>
            <span>
              {isPublished
                ? locale === 'kn' ? 'ಬದಲಾವಣೆಗಳು ಉಳಿದಿವೆ' : 'Changes saved'
                : locale === 'kn' ? 'ಕರಡು ಉಳಿಸಲಾಗಿದೆ' : 'Draft saved'}
              {lastSavedAt && ` (${lastSavedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`}
            </span>
          </span>
        )}

        {status === 'error' && (
          <span className="flex items-center gap-1.5 text-red-600 font-medium">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>{locale === 'kn' ? 'ಸ್ವಯಂ-ಉಳಿಸಲು ವಿಫಲವಾಗಿದೆ (ಸ್ಥಳೀಯ ಬ್ಯಾಕಪ್ ಸಕ್ರಿಯ)' : 'Auto-save failed (local backup active)'}</span>
          </span>
        )}

        {status === 'idle' && (
          <span className="text-gray-400">
            {locale === 'kn' ? 'ಸ್ವಯಂ-ಉಳಿಸುವಿಕೆ ಸಿದ್ಧ' : 'Auto-save ready'}
          </span>
        )}
      </div>

      {hasLocalBackup && onRecoverLocalDraft && (
        <div className="flex items-center gap-2 bg-amber-50 px-2.5 py-1 rounded border border-amber-200 text-amber-800">
          <span>{locale === 'kn' ? 'ಹಿಂದಿನ ಸ್ಥಳೀಯ ಬ್ಯಾಕಪ್ ಲಭ್ಯವಿದೆ' : 'Local backup available'}</span>
          <button
            type="button"
            onClick={recoverDraft}
            className="font-bold underline hover:text-amber-950"
          >
            {locale === 'kn' ? 'ಮರುಪಡೆಯಿರಿ' : 'Recover'}
          </button>
          <button
            type="button"
            onClick={dismissBackup}
            className="text-gray-400 hover:text-gray-600 text-xs ml-1"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
