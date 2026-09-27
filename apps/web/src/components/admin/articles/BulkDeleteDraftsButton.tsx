'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { bulkDeleteDraftsAction } from '@/lib/cms/articles';

interface BulkDeleteDraftsButtonProps {
  locale?: string;
  totalDrafts?: number;
}

export function BulkDeleteDraftsButton({
  locale = 'kn',
  totalDrafts = 0,
}: BulkDeleteDraftsButtonProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleBulkDelete() {
    setLoading(true);
    setError(null);
    try {
      const res = await bulkDeleteDraftsAction({ deleteAllDrafts: true });
      setIsOpen(false);
      router.refresh();
    } catch (err: any) {
      setError(err?.message || 'Failed to delete drafts');
    } finally {
      setLoading(false);
    }
  }

  if (totalDrafts === 0) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
        title={locale === 'kn' ? 'ಎಲ್ಲಾ ಕರಡುಗಳನ್ನು ತೆರವುಗೊಳಿಸಿ' : 'Clear All Drafts'}
      >
        <svg className="w-3.5 h-3.5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
          />
        </svg>
        <span>
          {locale === 'kn'
            ? `ಎಲ್ಲಾ ಕರಡುಗಳನ್ನು ತೆರವುಗೊಳಿಸಿ (${totalDrafts})`
            : `Delete All Drafts (${totalDrafts})`}
        </span>
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 text-left">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-100 text-xs animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-2 text-red-600 mb-3">
              <span className="text-2xl">⚠️</span>
              <h4 className="text-base font-bold text-gray-900">
                {locale === 'kn'
                  ? 'ಎಲ್ಲಾ ಕರಡುಗಳನ್ನು ಅಳಿಸಬೇಕೆ?'
                  : 'Delete All Draft Articles?'}
              </h4>
            </div>

            <p className="text-gray-700 font-semibold mb-2">
              {locale === 'kn'
                ? `ಒಟ್ಟು ${totalDrafts} ಕರಡು ಲೇಖನಗಳನ್ನು ಕಸದಬುಟ್ಟಿಗೆ ಸರಿಸಲಾಗುವುದು.`
                : `A total of ${totalDrafts} draft article(s) will be moved to trash.`}
            </p>

            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 mb-4 text-amber-900 text-[11px] leading-relaxed">
              <p className="font-bold mb-1">
                {locale === 'kn' ? 'ಸುರಕ್ಷತಾ ಮಾಹಿತಿ (Safety Guarantee):' : 'Safety Guarantee:'}
              </p>
              <p>
                {locale === 'kn'
                  ? 'ಪ್ರಕಟಿತ, ಅನುಮೋದಿತ ಅಥವಾ ಪರಿಶೀಲನೆಯಲ್ಲಿರುವ ಲೇಖನಗಳು ಯಾವುದೇ ಕಾರಣಕ್ಕೂ ಅಳಿಸಲ್ಪಡುವುದಿಲ್ಲ. ಕೇವಲ ಕರಡು ಲೇಖನಗಳನ್ನು ಮಾತ್ರ ತೆರವುಗೊಳಿಸಲಾಗುತ್ತದೆ.'
                  : 'Published, approved, scheduled, or in-review stories are strictly protected and will NOT be touched. Only draft copies will be cleared.'}
              </p>
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 p-2.5 rounded-lg mb-3 text-xs">
                {error}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                disabled={loading}
                className="px-3.5 py-2 border border-gray-300 text-gray-700 hover:bg-gray-50 rounded-xl font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                {locale === 'kn' ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleBulkDelete}
                disabled={loading}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shadow-xs"
              >
                {loading ? (
                  <span>{locale === 'kn' ? 'ಅಳಿಸಲಾಗುತ್ತಿದೆ...' : 'Deleting...'}</span>
                ) : (
                  <span>{locale === 'kn' ? 'ಹೌದು, ಅಳಿಸಿ' : 'Yes, Delete All Drafts'}</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
