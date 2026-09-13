'use client';

import React, { useState } from 'react';
import { retractLiveStoryUpdateAction } from '@/lib/cms/live-stories';

interface RetractUpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  updateId: string;
  sequenceNumber: number;
  onSuccess: () => void;
  locale?: string;
}

export function RetractUpdateModal({
  isOpen,
  onClose,
  updateId,
  sequenceNumber,
  onSuccess,
  locale = 'kn',
}: RetractUpdateModalProps) {
  const isKn = locale !== 'en';
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  async function handleRetract(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanReason = reason.trim();
    if (!cleanReason) {
      setError(
        isKn
          ? 'ನವೀಕರಣವನ್ನು ಹಿಂಪಡೆಯಲು ಕಾರಣವನ್ನು ನಮೂದಿಸುವುದು ಕಡ್ಡಾಯವಾಗಿದೆ'
          : 'Reason for retraction is strictly required'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await retractLiveStoryUpdateAction(updateId, cleanReason);
      if (!res.success) {
        setError(res.error || (isKn ? 'ಹಿಂಪಡೆಯಲು ವಿಫಲವಾಗಿದೆ' : 'Failed to retract update'));
        setSubmitting(false);
        return;
      }

      setReason('');
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err?.message || (isKn ? 'ದೋಷ ಸಂಭವಿಸಿದೆ' : 'An error occurred'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="retract-modal-title"
    >
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden border border-gray-200 animate-in fade-in zoom-in-95 duration-150">
        <div className="px-6 py-4 bg-red-50 border-b border-red-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-full bg-red-100 text-red-600">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </span>
            <h3 id="retract-modal-title" className="text-base font-bold text-red-900 font-serif-kn">
              {isKn ? `ಅಪ್ಡೇಟ್ #${sequenceNumber} ಹಿಂಪಡೆಯಿರಿ` : `Retract Update #${sequenceNumber}`}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 p-1 rounded-lg"
            aria-label="Close"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleRetract} className="p-6 space-y-4">
          <div className="text-xs text-gray-600 leading-relaxed">
            {isKn
              ? 'ಈ ಅಪ್ಡೇಟ್ ಅನ್ನು ಸಾರ್ವಜನಿಕ ಲೈವ್ ಸ್ಟ್ರೀಮ್‌ನಿಂದ ತಕ್ಷಣವೇ ತೆಗೆದುಹಾಕಲಾಗುತ್ತದೆ. ಈ ಕ್ರಿಯೆಯು ಸಂಪಾದಕೀಯ ಆಡಿಟ್ ದಾಖಲೆಗಳಲ್ಲಿ ದಾಖಲಾಗುತ್ತದೆ. ಕಾರಣವನ್ನು ನಮೂದಿಸುವುದು ಕಡ್ಡಾಯ.'
              : 'This update will be removed from the public timeline immediately. This action is permanently logged in editorial audit logs. A retraction reason is strictly required.'}
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-gray-800 mb-1">
              {isKn ? 'ನವೀಕರಣವನ್ನು ಹಿಂಪಡೆಯಲು ಕಾರಣ *' : 'Reason for retraction *'}
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                isKn
                  ? 'ಉದಾ: ದೃಢೀಕರಿಸದ ಮಾಹಿತಿ ಅಥವಾ ತಪ್ಪಾದ ಅಂಕಿಅಂಶ ಹಿಂಪಡೆಯಲಾಗಿದೆ...'
                  : 'e.g. Unverified claim retracted, correcting factual error...'
              }
              required
              className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs focus:ring-2 focus:ring-red-500 focus:border-red-500"
            />
          </div>

          <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            >
              {isKn ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={submitting || !reason.trim()}
              className="px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs"
            >
              {submitting ? (
                <>
                  <svg className="animate-spin w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                  </svg>
                  <span>{isKn ? 'ಹಿಂಪಡೆಯಲಾಗುತ್ತಿದೆ...' : 'Retracting...'}</span>
                </>
              ) : (
                <span>{isKn ? 'ಹಿಂಪಡೆಯಿರಿ' : 'Retract Update'}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
