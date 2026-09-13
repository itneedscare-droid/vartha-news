'use client';

import React, { useState, useRef } from 'react';
import { createLiveStoryUpdateAction, type CreateLiveStoryUpdateInput } from '@/lib/cms/live-stories';
import type { LiveStoryUpdateType, Role } from '@vartha/shared';
import { ROLES } from '@vartha/shared';

interface LiveUpdateComposerProps {
  storyId: string;
  role: Role;
  canPublishUpdates: boolean;
  onSuccess: () => void;
  locale?: string;
}

const UPDATE_TYPES: Array<{ type: LiveStoryUpdateType; labelKn: string; labelEn: string; icon: string }> = [
  { type: 'text', labelKn: 'ಪಠ್ಯ', labelEn: 'Text', icon: '📝' },
  { type: 'photo', labelKn: 'ಫೋಟೋ', labelEn: 'Photo', icon: '📷' },
  { type: 'video', labelKn: 'ವೀಡಿಯೋ', labelEn: 'Video', icon: '🎥' },
  { type: 'quote', labelKn: 'ಉಲ್ಲೇಖ', labelEn: 'Quote', icon: '💬' },
  { type: 'alert', labelKn: 'ಎಚ್ಚರಿಕೆ', labelEn: 'Alert', icon: '⚡' },
  { type: 'fact_update', labelKn: 'ಮಾಹಿತಿ ನವೀಕರಣ', labelEn: 'Fact Update', icon: '📌' },
  { type: 'correction', labelKn: 'ತಿದ್ದುಪಡಿ', labelEn: 'Correction', icon: '✏️' },
];

export function LiveUpdateComposer({
  storyId,
  role,
  canPublishUpdates,
  onSuccess,
  locale = 'kn',
}: LiveUpdateComposerProps) {
  const isKn = locale !== 'en';

  const [bodyKn, setBodyKn] = useState('');
  const [bodyEn, setBodyEn] = useState('');
  const [titleKn, setTitleKn] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [updateType, setUpdateType] = useState<LiveStoryUpdateType>('text');
  const [isBreaking, setIsBreaking] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [publishImmediately, setPublishImmediately] = useState(canPublishUpdates);
  const [mediaId, setMediaId] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);

  async function handleAddUpdate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const cleanBodyKn = bodyKn.trim();
    if (!cleanBodyKn) {
      setError(isKn ? 'ಅಪ್ಡೇಟ್ ವಿವರ (ಕನ್ನಡ) ಕಡ್ಡಾಯವಾಗಿದೆ' : 'Update body (Kannada) is required');
      return;
    }

    setSubmitting(true);
    try {
      // Ensure idempotency key remains stable across retries of the same compose attempt,
      // but resets to a fresh key upon successful submission.
      if (!idempotencyKeyRef.current && typeof crypto !== 'undefined' && crypto.randomUUID) {
        idempotencyKeyRef.current = crypto.randomUUID();
      }
      const idempotencyKey = idempotencyKeyRef.current;

      const input: CreateLiveStoryUpdateInput = {
        body_kn: cleanBodyKn,
        body_en: bodyEn.trim() || null,
        title_kn: titleKn.trim() || null,
        title_en: titleEn.trim() || null,
        update_type: updateType,
        is_breaking: isBreaking,
        is_pinned: isPinned,
        publish_immediately: canPublishUpdates ? publishImmediately : false,
        media_id: mediaId.trim() || null,
        idempotency_key: idempotencyKey,
      };

      const res = await createLiveStoryUpdateAction(storyId, input);

      if (!res.success) {
        setError(res.error || (isKn ? 'ಅಪ್ಡೇಟ್ ಸೇರಿಸಲು ವಿಫಲವಾಗಿದೆ' : 'Failed to add update'));
        setSubmitting(false);
        return;
      }

      // Reset idempotency key for next fresh update
      idempotencyKeyRef.current = null;

      // Reset fields
      setBodyKn('');
      setBodyEn('');
      setTitleKn('');
      setTitleEn('');
      setUpdateType('text');
      setIsBreaking(false);
      setIsPinned(false);
      setMediaId('');
      setPublishImmediately(canPublishUpdates);

      setSuccessMsg(
        isKn
          ? publishImmediately
            ? 'ಅಪ್ಡೇಟ್ ಯಶಸ್ವಿಯಾಗಿ ಪ್ರಕಟಗೊಂಡಿದೆ!'
            : 'ಅಪ್ಡೇಟ್ ಕರಡಾಗಿ ಉಳಿಸಲಾಗಿದೆ!'
          : publishImmediately
          ? 'Update published successfully!'
          : 'Update saved as draft!'
      );

      setTimeout(() => setSuccessMsg(null), 3500);
      onSuccess();
    } catch (err: any) {
      setError(err?.message || (isKn ? 'ದೋಷ ಸಂಭವಿಸಿದೆ' : 'An error occurred'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-xs">
      <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse" />
          <h2 className="text-sm font-bold text-gray-900 font-serif-kn">
            {isKn ? 'ಹೊಸ ಲೈವ್ ಅಪ್ಡೇಟ್ ಸೇರಿಸಿ' : 'Add Live Update'}
          </h2>
        </div>
        <span className="text-[11px] text-gray-400 font-medium">
          {role === ROLES.REPORTER
            ? isKn
              ? 'ವರದಿಗಾರ (L1) - ಕರಡು ಮಾತ್ರ'
              : 'Reporter (L1) - Draft Only'
            : isKn
            ? 'ಸಂಪಾದಕೀಯ ವಿಭಾಗ'
            : 'Editorial Desk'}
        </span>
      </div>

      <form onSubmit={handleAddUpdate} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
            <svg className="w-4 h-4 shrink-0 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-2">
            <svg className="w-4 h-4 shrink-0 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
            </svg>
            <span>{successMsg}</span>
          </div>
        )}

        {/* Update Type Selector */}
        <div>
          <label className="block text-[11px] font-bold text-gray-600 uppercase tracking-wider mb-1.5">
            {isKn ? 'ಅಪ್ಡೇಟ್ ಪ್ರಕಾರ (Type)' : 'Update Type'}
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {UPDATE_TYPES.map((t) => (
              <button
                key={t.type}
                type="button"
                onClick={() => setUpdateType(t.type)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-colors ${
                  updateType === t.type
                    ? 'bg-primary-600 text-white border-primary-600 shadow-xs'
                    : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                }`}
              >
                <span>{t.icon}</span>
                <span>{isKn ? t.labelKn : t.labelEn}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Sub-heading (Optional) */}
        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1">
            {isKn ? 'ಉಪಶೀರ್ಷಿಕೆ (ಐಚ್ಛಿಕ)' : 'Sub-heading (Optional)'}
          </label>
          <input
            type="text"
            value={titleKn}
            onChange={(e) => setTitleKn(e.target.value)}
            placeholder={isKn ? 'ಉದಾ: ಸ್ಥಳಕ್ಕೆ ಧಾವಿಸಿದ ತುರ್ತು ರಕ್ಷಣಾ ತಂಡ' : 'e.g. Emergency rescue arrives'}
            className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs font-serif-kn focus:ring-2 focus:ring-primary-500"
          />
        </div>

        {/* Body Kn (Required) */}
        <div>
          <label className="block text-xs font-bold text-gray-800 mb-1">
            {isKn ? 'ಅಪ್ಡೇಟ್ ವಿವರ (ಕನ್ನಡ) *' : 'Update Body (Kannada) *'}
          </label>
          <textarea
            rows={3}
            value={bodyKn}
            onChange={(e) => setBodyKn(e.target.value)}
            placeholder={isKn ? 'ತಾಜಾ ಬೆಳವಣಿಗೆಯ ವಿವರಗಳನ್ನು ನಮೂದಿಸಿ...' : 'Enter the live update details...'}
            required
            className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-xs font-serif-kn focus:ring-2 focus:ring-primary-500"
          />
        </div>

        {/* Body En (Optional) */}
        <div>
          <label className="block text-xs font-semibold text-gray-600 mb-1">
            {isKn ? 'ವಿವರ (ಇಂಗ್ಲಿಷ್ - ಐಚ್ಛಿಕ)' : 'Update Body (English - Optional)'}
          </label>
          <textarea
            rows={2}
            value={bodyEn}
            onChange={(e) => setBodyEn(e.target.value)}
            placeholder="English summary..."
            className="w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs focus:ring-2 focus:ring-primary-500"
          />
        </div>

        {/* Optional Media ID */}
        {(updateType === 'photo' || updateType === 'video') && (
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              {isKn ? 'ಮೀಡಿಯಾ ಐಡಿ / Media ID (ಐಚ್ಛಿಕ)' : 'Media ID (Optional)'}
            </label>
            <input
              type="text"
              value={mediaId}
              onChange={(e) => setMediaId(e.target.value)}
              placeholder="Media UUID from media library"
              className="w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-mono focus:ring-2 focus:ring-primary-500"
            />
          </div>
        )}

        {/* Toggles */}
        <div className="flex flex-wrap items-center gap-4 pt-1">
          <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-gray-700 select-none">
            <input
              type="checkbox"
              checked={isBreaking}
              onChange={(e) => setIsBreaking(e.target.checked)}
              className="w-4 h-4 rounded text-red-600 focus:ring-red-500 border-gray-300"
            />
            <span>{isKn ? '🔴 ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್' : '🔴 BREAKING NEWS'}</span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-gray-700 select-none">
            <input
              type="checkbox"
              checked={isPinned}
              onChange={(e) => setIsPinned(e.target.checked)}
              className="w-4 h-4 rounded text-primary-600 focus:ring-primary-500 border-gray-300"
            />
            <span>{isKn ? '📌 ಪಿನ್ ಮಾಡಿ' : 'Pin to top'}</span>
          </label>
        </div>

        {/* Publish Immediately Option (RBAC Gated) */}
        <div className="pt-2 border-t border-gray-100">
          {canPublishUpdates ? (
            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-gray-900 select-none">
              <input
                type="checkbox"
                checked={publishImmediately}
                onChange={(e) => setPublishImmediately(e.target.checked)}
                className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-gray-300"
              />
              <span className="text-emerald-700">
                {isKn ? 'ತಕ್ಷಣ ಪ್ರಕಟಿಸಿ (Publish Immediately)' : 'Publish immediately to public timeline'}
              </span>
            </label>
          ) : (
            <div className="text-[11px] text-gray-500 flex items-center gap-1.5 bg-gray-50 p-2 rounded-md">
              <svg className="w-3.5 h-3.5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>
                {isKn
                  ? 'ವರದಿಗಾರರು ರಚಿಸಿದ ಅಪ್ಡೇಟ್‌ಗಳು ಕರಡಾಗಿ ಉಳಿಯುತ್ತವೆ. ಸಂಪಾದಕರು ಪರಿಶೀಲಿಸಿ ಪ್ರಕಟಿಸಬೇಕು.'
                  : 'Updates by reporters are saved as drafts. An editor must review and publish.'}
              </span>
            </div>
          )}
        </div>

        {/* Submit Button */}
        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto px-5 py-2 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-xs font-bold shadow-xs disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
          >
            {submitting ? (
              <>
                <svg className="animate-spin w-4 h-4 text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
                <span>{isKn ? 'ಸೇರಿಸಲಾಗುತ್ತಿದೆ...' : 'Submitting...'}</span>
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
                </svg>
                <span>{isKn ? 'ಅಪ್ಡೇಟ್ ಸೇರಿಸಿ' : 'Add Update'}</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
