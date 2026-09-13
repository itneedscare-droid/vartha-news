'use client';

import React, { useState, useEffect } from 'react';
import { getLiveStoryUpdateVersions } from '@/lib/cms/live-stories';
import type { LiveStoryUpdateVersion } from '@vartha/shared';

interface LiveUpdateHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  updateId: string;
  sequenceNumber: number;
  locale?: string;
}

function formatWesternDateTime(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '—';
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

export function LiveUpdateHistoryModal({
  isOpen,
  onClose,
  updateId,
  sequenceNumber,
  locale = 'kn',
}: LiveUpdateHistoryModalProps) {
  const isKn = locale !== 'en';
  const [versions, setVersions] = useState<LiveStoryUpdateVersion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && updateId) {
      setLoading(true);
      setError(null);
      getLiveStoryUpdateVersions(updateId)
        .then((data) => setVersions(data))
        .catch((err: any) => setError(err?.message || 'Failed to load update history'))
        .finally(() => setLoading(false));
    }
  }, [isOpen, updateId]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-modal-title"
    >
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden border border-gray-200 animate-in fade-in zoom-in-95 duration-150 my-8 flex flex-col max-h-[85vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-gray-50 border-b border-gray-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-full bg-blue-100 text-blue-600">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </span>
            <h3 id="history-modal-title" className="text-base font-bold text-gray-900 font-serif-kn">
              {isKn ? `ಅಪ್ಡೇಟ್ #${sequenceNumber} ಬದಲಾವಣೆ ಇತಿಹಾಸ` : `Update #${sequenceNumber} Version History`}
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

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {loading && (
            <div className="py-12 text-center text-gray-500 text-xs flex flex-col items-center gap-2">
              <svg className="animate-spin w-5 h-5 text-primary-600" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
              <span>{isKn ? 'ಇತಿಹಾಸ ಲೋಡ್ ಆಗುತ್ತಿದೆ...' : 'Loading version history...'}</span>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
              {error}
            </div>
          )}

          {!loading && !error && versions.length === 0 && (
            <div className="py-12 text-center text-gray-400 text-xs">
              {isKn
                ? 'ಈ ಅಪ್ಡೇಟ್‌ನಲ್ಲಿ ಯಾವುದೇ ಹಿಂದಿನ ಬದಲಾವಣೆಗಳು ಇಲ್ಲ (ಇದು ಮೂಲ ಆವೃತ್ತಿಯಾಗಿದೆ)'
                : 'No prior edits recorded for this update (currently in original version).'}
            </div>
          )}

          {!loading &&
            versions.map((ver) => {
              const editorName =
                (ver as any).editor?.display_name_kn ||
                (ver as any).editor?.full_name ||
                (isKn ? 'ಸಂಪಾದಕ' : 'Editor');

              return (
                <div
                  key={ver.id}
                  className="p-4 rounded-lg border border-gray-200 bg-gray-50/50 space-y-2.5 text-xs"
                >
                  <div className="flex items-center justify-between pb-2 border-b border-gray-200/60">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-mono font-bold text-[11px]">
                        v{ver.version_number}
                      </span>
                      <span className="font-semibold text-gray-700">{editorName}</span>
                    </div>
                    <span className="text-gray-500 font-mono text-[11px]">
                      {formatWesternDateTime(ver.created_at)}
                    </span>
                  </div>

                  {ver.change_reason && (
                    <div className="text-xs text-amber-800 bg-amber-50 px-2.5 py-1.5 rounded border border-amber-200/60">
                      <span className="font-semibold">{isKn ? 'ಕಾರಣ: ' : 'Reason: '}</span>
                      {ver.change_reason}
                    </div>
                  )}

                  <div className="space-y-1">
                    {ver.title_kn && (
                      <div className="font-bold text-gray-900 font-serif-kn">
                        {ver.title_kn}
                      </div>
                    )}
                    <div className="text-gray-800 font-serif-kn whitespace-pre-wrap leading-relaxed">
                      {ver.body_kn}
                    </div>
                    {ver.body_en && (
                      <div className="text-gray-600 italic whitespace-pre-wrap border-t border-gray-100 pt-1 mt-1">
                        {ver.body_en}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 bg-gray-50 border-t border-gray-200 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-200 rounded-lg transition-colors"
          >
            {isKn ? 'ಮುಚ್ಚಿ' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
