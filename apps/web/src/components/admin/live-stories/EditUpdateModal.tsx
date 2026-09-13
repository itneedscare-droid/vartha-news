'use client';

import React, { useState, useEffect } from 'react';
import { updateLiveStoryUpdateAction, type UpdateLiveStoryUpdateInput } from '@/lib/cms/live-stories';
import type { LiveStoryUpdateEntry, LiveStoryUpdateType } from '@vartha/shared';

interface EditUpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  update: LiveStoryUpdateEntry | null;
  onSuccess: () => void;
  locale?: string;
}

const UPDATE_TYPES: Array<{ type: LiveStoryUpdateType; labelKn: string; labelEn: string }> = [
  { type: 'text', labelKn: 'ಪಠ್ಯ', labelEn: 'Text' },
  { type: 'photo', labelKn: 'ಫೋಟೋ', labelEn: 'Photo' },
  { type: 'video', labelKn: 'ವೀಡಿಯೋ', labelEn: 'Video' },
  { type: 'quote', labelKn: 'ಉಲ್ಲೇಖ', labelEn: 'Quote' },
  { type: 'alert', labelKn: 'ಎಚ್ಚರಿಕೆ', labelEn: 'Alert' },
  { type: 'fact_update', labelKn: 'ಮಾಹಿತಿ ನವೀಕರಣ', labelEn: 'Fact Update' },
  { type: 'correction', labelKn: 'ತಿದ್ದುಪಡಿ', labelEn: 'Correction' },
];

export function EditUpdateModal({
  isOpen,
  onClose,
  update,
  onSuccess,
  locale = 'kn',
}: EditUpdateModalProps) {
  const isKn = locale !== 'en';

  const [bodyKn, setBodyKn] = useState('');
  const [bodyEn, setBodyEn] = useState('');
  const [titleKn, setTitleKn] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [updateType, setUpdateType] = useState<LiveStoryUpdateType>('text');
  const [isBreaking, setIsBreaking] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [changeReason, setChangeReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isPublished = update?.status === 'published';

  useEffect(() => {
    if (isOpen && update) {
      setBodyKn(update.body_kn || '');
      setBodyEn(update.body_en || '');
      setTitleKn(update.title_kn || '');
      setTitleEn(update.title_en || '');
      setUpdateType((update.update_type as LiveStoryUpdateType) || 'text');
      setIsBreaking(Boolean(update.is_breaking));
      setIsPinned(Boolean(update.is_pinned));
      setChangeReason('');
      setError(null);
    }
  }, [isOpen, update]);

  if (!isOpen || !update) return null;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!update) return;
    setError(null);

    const cleanBodyKn = bodyKn.trim();
    if (!cleanBodyKn) {
      setError(isKn ? 'ಕನ್ನಡ ಅಪ್ಡೇಟ್ ವಿವರ ಕಡ್ಡಾಯವಾಗಿದೆ' : 'Kannada update body is required');
      return;
    }

    if (isPublished && !changeReason.trim()) {
      setError(
        isKn
          ? 'ಪ್ರಕಟಿತ ಅಪ್ಡೇಟ್ ಬದಲಾಯಿಸಲು ಬದಲಾವಣೆ ಕಾರಣ ಕಡ್ಡಾಯವಾಗಿದೆ'
          : 'Change reason is required for published updates'
      );
      return;
    }

    setSubmitting(true);
    try {
      const input: UpdateLiveStoryUpdateInput = {
        body_kn: cleanBodyKn,
        body_en: bodyEn.trim() || null,
        title_kn: titleKn.trim() || null,
        title_en: titleEn.trim() || null,
        update_type: updateType,
        is_breaking: isBreaking,
        is_pinned: isPinned,
        change_reason: changeReason.trim() || null,
      };

      const res = await updateLiveStoryUpdateAction(update.id, input);
      if (!res.success) {
        setError(res.error || (isKn ? 'ನವೀಕರಣ ವಿಫಲವಾಗಿದೆ' : 'Failed to update'));
        setSubmitting(false);
        return;
      }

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
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-update-modal-title"
    >
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden border border-gray-200 animate-in fade-in zoom-in-95 duration-150 my-8">
        <div className="px-6 py-4 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
          <h3 id="edit-update-modal-title" className="text-base font-bold text-gray-900 font-serif-kn">
            {isKn ? `ಅಪ್ಡೇಟ್ #${update.sequence_number} ಸಂಪಾದಿಸಿ` : `Edit Update #${update.sequence_number}`}
          </h3>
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

        <form onSubmit={handleSave} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
              {error}
            </div>
          )}

          {/* Type Selector */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              {isKn ? 'ಅಪ್ಡೇಟ್ ಪ್ರಕಾರ (Type)' : 'Update Type'}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {UPDATE_TYPES.map((t) => (
                <button
                  key={t.type}
                  type="button"
                  onClick={() => setUpdateType(t.type)}
                  className={`px-2 py-1.5 rounded-lg text-xs font-medium border text-center transition-colors ${
                    updateType === t.type
                      ? 'bg-primary-600 text-white border-primary-600 shadow-xs'
                      : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {isKn ? t.labelKn : t.labelEn}
                </button>
              ))}
            </div>
          </div>

          {/* Title (Optional) */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              {isKn ? 'ಉಪಶೀರ್ಷಿಕೆ (ಕನ್ನಡ - ಐಚ್ಛಿಕ)' : 'Sub-heading (Kannada - Optional)'}
            </label>
            <input
              type="text"
              value={titleKn}
              onChange={(e) => setTitleKn(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs font-serif-kn focus:ring-2 focus:ring-primary-500"
            />
          </div>

          {/* Body Kn */}
          <div>
            <label className="block text-xs font-bold text-gray-800 mb-1">
              {isKn ? 'ಅಪ್ಡೇಟ್ ವಿವರ (ಕನ್ನಡ) *' : 'Update Body (Kannada) *'}
            </label>
            <textarea
              rows={4}
              value={bodyKn}
              onChange={(e) => setBodyKn(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs font-serif-kn focus:ring-2 focus:ring-primary-500"
            />
          </div>

          {/* Body En */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              {isKn ? 'ವಿವರ (ಇಂಗ್ಲಿಷ್ - ಐಚ್ಛಿಕ)' : 'Update Body (English - Optional)'}
            </label>
            <textarea
              rows={2}
              value={bodyEn}
              onChange={(e) => setBodyEn(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs focus:ring-2 focus:ring-primary-500"
            />
          </div>

          {/* Toggles */}
          <div className="flex items-center gap-6 pt-1">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-gray-700">
              <input
                type="checkbox"
                checked={isBreaking}
                onChange={(e) => setIsBreaking(e.target.checked)}
                className="w-4 h-4 rounded text-red-600 focus:ring-red-500 border-gray-300"
              />
              <span>{isKn ? '🔴 ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್' : '🔴 BREAKING NEWS'}</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-gray-700">
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(e) => setIsPinned(e.target.checked)}
                className="w-4 h-4 rounded text-primary-600 focus:ring-primary-500 border-gray-300"
              />
              <span>{isKn ? '📌 ಪಿನ್ ಮಾಡಿ' : 'Pin update'}</span>
            </label>
          </div>

          {/* Change reason (required if published) */}
          {isPublished && (
            <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 space-y-1.5">
              <label className="block text-xs font-bold text-amber-900">
                {isKn ? 'ಬದಲಾವಣೆಯ ಕಾರಣ (ಆಡಿಟ್ ಇತಿಹಾಸಕ್ಕಾಗಿ) *' : 'Reason for Edit (For Version History) *'}
              </label>
              <input
                type="text"
                value={changeReason}
                onChange={(e) => setChangeReason(e.target.value)}
                placeholder={isKn ? 'ಉದಾ: ಕಾಗುಣಿತ ತಿದ್ದುಪಡಿ, ಹೊಸ ಮಾಹಿತಿ ಸೇರ್ಪಡೆ...' : 'e.g. Typo fix, factual refinement...'}
                required={isPublished}
                className="w-full px-3 py-1.5 rounded-md border border-amber-300 text-xs bg-white focus:ring-2 focus:ring-amber-500"
              />
              <p className="text-[11px] text-amber-700">
                {isKn
                  ? 'ಈ ಅಪ್ಡೇಟ್ ಪ್ರಕಟಿತವಾಗಿರುವುದರಿಂದ, ಈ ಸಂಪಾದನೆಯು ಬದಲಾವಣೆ ಇತಿಹಾಸದಲ್ಲಿ ಶಾಶ್ವತವಾಗಿ ದಾಖಲಾಗುತ್ತದೆ.'
                  : 'Because this update is published, this change will be immutably recorded in version history.'}
              </p>
            </div>
          )}

          {/* Action Buttons */}
          <div className="pt-3 border-t border-gray-200 flex items-center justify-end gap-2.5">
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
              disabled={submitting}
              className="px-4 py-2 text-xs font-bold text-white bg-primary-600 hover:bg-primary-700 disabled:opacity-50 rounded-lg shadow-xs transition-colors flex items-center gap-1.5"
            >
              {submitting ? (
                <>
                  <svg className="animate-spin w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                  </svg>
                  <span>{isKn ? 'ಉಳಿಸಲಾಗುತ್ತಿದೆ...' : 'Saving...'}</span>
                </>
              ) : (
                <span>{isKn ? 'ಬದಲಾವಣೆ ಉಳಿಸಿ' : 'Save Changes'}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
