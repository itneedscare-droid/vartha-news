'use client';

import React, { useState } from 'react';

interface EditorialCorrectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (notice: string, reason: string) => void;
  existingNotice?: string;
  existingReason?: string;
  locale?: string;
}

export function EditorialCorrectionModal({
  isOpen,
  onClose,
  onSave,
  existingNotice = '',
  existingReason = '',
  locale = 'kn',
}: EditorialCorrectionModalProps) {
  const [notice, setNotice] = useState(existingNotice);
  const [reason, setReason] = useState(existingReason);

  if (!isOpen) return null;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!notice.trim() || !reason.trim()) {
      alert(locale === 'kn' ? 'ತಿದ್ದುಪಡಿ ವಿವರ ಮತ್ತು ಕಾರಣ ಕಡ್ಡಾಯವಾಗಿದೆ.' : 'Correction notice and reason are required.');
      return;
    }
    onSave(notice.trim(), reason.trim());
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-100">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 bg-amber-500 rounded-full" />
            <h4 className="text-base font-bold text-gray-900">
              {locale === 'kn' ? 'ಸಂಪಾದಕೀಯ ತಿದ್ದುಪಡಿ ದಾಖಲಿಸಿ' : 'Record Editorial Correction'}
            </h4>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-700 rounded"
          >
            ✕
          </button>
        </div>

        <p className="text-xs text-gray-500 mb-4 leading-relaxed">
          {locale === 'kn'
            ? 'ಪ್ರಕಟಿತ ಲೇಖನದಲ್ಲಿನ ಪ್ರಮುಖ ತಿದ್ದುಪಡಿಗಳನ್ನು ಸಾರ್ವಜನಿಕ ಪಾರದರ್ಶಕತೆಗಾಗಿ ದಾಖಲಿಸಲಾಗುತ್ತದೆ. ಹಿಂದಿನ ಆವೃತ್ತಿಯು ಇತಿಹಾಸದಲ್ಲಿ ಸುರಕ್ಷಿತವಾಗಿರುತ್ತದೆ.'
            : 'Important editorial corrections on published articles are recorded transparently. Prior revisions remain preserved in history.'}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              {locale === 'kn' ? 'ತಿದ್ದುಪಡಿ ಸೂಚನೆ (Public Correction Notice)' : 'Correction Notice'}
            </label>
            <textarea
              rows={2}
              value={notice}
              onChange={(e) => setNotice(e.target.value)}
              placeholder={locale === 'kn' ? 'ಉದಾಹರಣೆಗೆ: ಈ ಲೇಖನದ ಹಿಂದಿನ ಆವೃತ್ತಿಯಲ್ಲಿ ದಿನಾಂಕವನ್ನು ತಪ್ಪಾಗಿ ನಮೂದಿಸಲಾಗಿತ್ತು...' : 'e.g. An earlier version incorrectly stated the event date...'}
              className="w-full p-3 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              {locale === 'kn' ? 'ತಿದ್ದುಪಡಿಯ ಕಾರಣ (Internal Editorial Reason)' : 'Editorial Reason'}
            </label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={locale === 'kn' ? 'ತಿದ್ದುಪಡಿಯ ಆಂತರಿಕ ಕಾರಣ...' : 'Reason for correction...'}
              className="w-full p-3 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold transition-colors"
            >
              Save Correction Notice
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
