'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { deleteDraftAction } from '@/lib/cms/articles';

interface DeleteDraftListButtonProps {
  articleId: string;
  articleTitle: string;
  locale?: string;
}

export function DeleteDraftListButton({
  articleId,
  articleTitle,
  locale = 'kn',
}: DeleteDraftListButtonProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleDelete() {
    setLoading(true);
    try {
      await deleteDraftAction(articleId);
      setIsOpen(false);
      router.refresh();
    } catch (err: any) {
      alert(`Delete draft failed: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="px-2 py-1 text-red-600 hover:text-red-800 hover:bg-red-50 rounded font-semibold transition-colors text-[11px] cursor-pointer"
        title={locale === 'kn' ? 'ಕರಡು ಅಳಿಸಿ' : 'Delete Draft'}
      >
        {locale === 'kn' ? 'ಅಳಿಸಿ' : 'Delete'}
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 text-left">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-100 text-xs">
            <div className="flex items-center gap-2 text-red-600 mb-3">
              <span className="text-xl">⚠️</span>
              <h4 className="text-base font-bold text-gray-900">
                {locale === 'kn' ? 'ಕರಡು ಲೇಖನ ಅಳಿಸುವಿರಾ?' : 'Delete Draft Article?'}
              </h4>
            </div>

            <p className="text-gray-700 font-medium mb-1 line-clamp-2">
              &ldquo;{articleTitle}&rdquo;
            </p>
            <p className="text-gray-500 leading-relaxed mb-4 text-[11px]">
              {locale === 'kn'
                ? 'ಈ ಕರಡನ್ನು ಅಳಿಸಿದರೆ ಮರಳಿ ಪಡೆಯಲು ಸಾಧ್ಯವಿಲ್ಲ. ಯಾವುದೇ ನಿಯೋಜಿತ ಕಾರ್ಯಭಾರಗಳು ಅನ್‌ಲಿಂಕ್ ಆಗುತ್ತವೆ.'
                : 'Are you sure you want to delete this draft? This cannot be undone. Any linked assignments will be unlinked.'}
            </p>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
              <button
                type="button"
                disabled={loading}
                onClick={() => setIsOpen(false)}
                className="px-4 py-2 border border-gray-300 text-gray-700 hover:bg-gray-50 rounded-xl font-bold cursor-pointer"
              >
                {locale === 'kn' ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleDelete}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold transition-colors cursor-pointer"
              >
                {loading
                  ? (locale === 'kn' ? 'ಅಳಿಸಲಾಗುತ್ತಿದೆ...' : 'Deleting...')
                  : (locale === 'kn' ? 'ಖಚಿತವಾಗಿ ಅಳಿಸಿ' : 'Confirm Delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
