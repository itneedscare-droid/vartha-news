'use client';

import React, { useState } from 'react';
import { publishLiveStoryUpdateAction } from '@/lib/cms/live-stories';
import { EditUpdateModal } from './EditUpdateModal';
import { RetractUpdateModal } from './RetractUpdateModal';
import { LiveUpdateHistoryModal } from './LiveUpdateHistoryModal';
import type { LiveStoryUpdateEntry, Role } from '@vartha/shared';

interface LiveUpdateStreamProps {
  updates: LiveStoryUpdateEntry[];
  role: Role;
  canPublishUpdates: boolean;
  canRetractUpdates: boolean;
  canEditUpdates: boolean;
  onRefresh: () => void;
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

const TYPE_CONFIG: Record<string, { labelKn: string; labelEn: string; icon: string }> = {
  text: { labelKn: 'ಪಠ್ಯ', labelEn: 'Text', icon: '📝' },
  photo: { labelKn: 'ಫೋಟೋ', labelEn: 'Photo', icon: '📷' },
  video: { labelKn: 'ವೀಡಿಯೋ', labelEn: 'Video', icon: '🎥' },
  quote: { labelKn: 'ಉಲ್ಲೇಖ', labelEn: 'Quote', icon: '💬' },
  alert: { labelKn: 'ಎಚ್ಚರಿಕೆ', labelEn: 'Alert', icon: '⚡' },
  fact_update: { labelKn: 'ಮಾಹಿತಿ ನವೀಕರಣ', labelEn: 'Fact Update', icon: '📌' },
  correction: { labelKn: 'ತಿದ್ದುಪಡಿ', labelEn: 'Correction', icon: '✏️' },
};

export function LiveUpdateStream({
  updates,
  role,
  canPublishUpdates,
  canRetractUpdates,
  canEditUpdates,
  onRefresh,
  locale = 'kn',
}: LiveUpdateStreamProps) {
  const isKn = locale !== 'en';

  const [selectedForEdit, setSelectedForEdit] = useState<LiveStoryUpdateEntry | null>(null);
  const [selectedForRetract, setSelectedForRetract] = useState<LiveStoryUpdateEntry | null>(null);
  const [selectedForHistory, setSelectedForHistory] = useState<LiveStoryUpdateEntry | null>(null);

  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function handlePublish(updateId: string) {
    setActionError(null);
    setPublishingId(updateId);
    try {
      const res = await publishLiveStoryUpdateAction(updateId);
      if (!res.success) {
        setActionError(res.error || (isKn ? 'ಪ್ರಕಟಿಸಲು ವಿಫಲವಾಗಿದೆ' : 'Failed to publish update'));
      } else {
        onRefresh();
      }
    } catch (err: any) {
      setActionError(err?.message || (isKn ? 'ದೋಷ ಸಂಭವಿಸಿದೆ' : 'An error occurred'));
    } finally {
      setPublishingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-bold text-gray-900 font-serif-kn">
            {isKn ? 'ಲೈವ್ ಟೈಮ್‌ಲೈನ್ ಅಪ್ಡೇಟ್‌ಗಳು' : 'Live Timeline Updates'}
          </h2>
          <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-gray-100 text-gray-700 font-mono">
            {updates.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="text-xs text-gray-500 hover:text-gray-900 flex items-center gap-1 hover:bg-gray-100 p-1.5 rounded-md transition-colors"
          title={isKn ? 'ನವೀಕರಿಸಿ' : 'Refresh'}
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          <span>{isKn ? 'ರಿಫ್ರೆಶ್' : 'Refresh'}</span>
        </button>
      </div>

      {actionError && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
          <svg className="w-4 h-4 shrink-0 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span>{actionError}</span>
        </div>
      )}

      {updates.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center">
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-gray-100 text-gray-400 mb-2">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h3 className="text-sm font-bold text-gray-800 font-serif-kn mb-1">
            {isKn ? 'ಇನ್ನೂ ಯಾವುದೇ ಅಪ್ಡೇಟ್‌ಗಳು ಸೇರಿಸಲಾಗಿಲ್ಲ' : 'No updates added yet'}
          </h3>
          <p className="text-xs text-gray-500 max-w-sm mx-auto">
            {isKn
              ? 'ಹೊಸ ಲೈವ್ ಅಪ್ಡೇಟ್ ರಚಿಸಲು ಬಲಭಾಗದಲ್ಲಿರುವ ಕಂಪೋಸರ್ ಫಾರ್ಮ್ ಬಳಸಿ.'
              : 'Use the composer form to publish the first live update.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {updates.map((update) => {
            const typeConf = TYPE_CONFIG[update.update_type] || TYPE_CONFIG.text;
            const authorName =
              (update as any).creator?.display_name_kn ||
              (update as any).creator?.full_name ||
              (isKn ? 'ವರದಿಗಾರ' : 'Reporter');

            const isPublished = update.status === 'published';
            const isDraft = update.status === 'draft';
            const isRetracted = update.status === 'retracted';

            return (
              <div
                key={update.id}
                className={`bg-white rounded-xl border transition-all p-4 space-y-3 ${
                  update.is_pinned
                    ? 'border-primary-300 ring-1 ring-primary-100 bg-primary-50/20'
                    : isRetracted
                    ? 'border-gray-200 bg-gray-50/80 opacity-75'
                    : 'border-gray-200 hover:border-gray-300 shadow-xs'
                }`}
              >
                {/* Header: Sequence #, Type, Badges, Time */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    {/* Server-controlled Sequence Number */}
                    <span className="px-2.5 py-0.5 rounded-md font-mono font-bold bg-gray-900 text-white text-xs">
                      #{update.sequence_number}
                    </span>

                    {/* Type Badge */}
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-gray-100 text-gray-700 text-[11px] font-medium">
                      <span>{typeConf.icon}</span>
                      <span>{isKn ? typeConf.labelKn : typeConf.labelEn}</span>
                    </span>

                    {/* Status Badge */}
                    {isPublished && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px]">
                        {isKn ? 'ಪ್ರಕಟಿತ' : 'Published'}
                      </span>
                    )}
                    {isDraft && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-bold text-[10px]">
                        {isKn ? 'ಕರಡು' : 'Draft'}
                      </span>
                    )}
                    {isRetracted && (
                      <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 font-bold text-[10px]">
                        {isKn ? 'ಹಿಂಪಡೆಯಲಾಗಿದೆ' : 'Retracted'}
                      </span>
                    )}

                    {/* Breaking Badge */}
                    {update.is_breaking && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-xs bg-red-600 text-white font-bold text-[10px] tracking-wider uppercase">
                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                        {isKn ? 'ಬ್ರೇಕಿಂಗ್' : 'BREAKING'}
                      </span>
                    )}

                    {/* Pinned Badge */}
                    {update.is_pinned && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-xs bg-primary-700 text-white font-bold text-[10px]">
                        📌 {isKn ? 'ಪಿನ್' : 'PINNED'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-gray-500 font-mono text-[11px]">
                    <span>{formatWesternDateTime(update.occurred_at || update.created_at)}</span>
                    <span className="text-gray-400 font-sans">({authorName})</span>
                  </div>
                </div>

                {/* Content */}
                <div className="space-y-1 text-xs">
                  {update.title_kn && (
                    <h4 className="font-bold text-gray-900 font-serif-kn text-sm">
                      {update.title_kn}
                    </h4>
                  )}
                  <p className="text-gray-800 font-serif-kn whitespace-pre-wrap leading-relaxed">
                    {update.body_kn}
                  </p>
                  {update.body_en && (
                    <p className="text-gray-600 italic whitespace-pre-wrap pt-1 border-t border-gray-100">
                      {update.body_en}
                    </p>
                  )}
                </div>

                {/* Media Attachment Preview if present */}
                {(update as any).media && (update as any).media.storage_path_public && (
                  <div className="rounded-md overflow-hidden border border-gray-200 max-w-xs bg-gray-50">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={(update as any).media.storage_path_public}
                      alt={(update as any).media.alt_text_kn || update.title_kn || 'Media'}
                      className="w-full max-h-48 object-cover"
                      loading="lazy"
                    />
                    {(update as any).media.caption_kn && (
                      <p className="p-1.5 text-[10px] text-gray-500 bg-gray-50 border-t border-gray-100 font-serif-kn">
                        {(update as any).media.caption_kn}
                      </p>
                    )}
                  </div>
                )}

                {/* Retraction notice if retracted */}
                {isRetracted && (update as any).retraction_reason && (
                  <div className="p-2.5 rounded-lg bg-red-50/80 border border-red-200 text-xs text-red-800 space-y-0.5">
                    <div className="font-bold flex items-center gap-1.5">
                      <svg className="w-3.5 h-3.5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                      <span>{isKn ? 'ಹಿಂಪಡೆದ ಕಾರಣ:' : 'Retraction Reason:'}</span>
                    </div>
                    <div className="text-[11px] text-red-700 italic pl-5">
                      {(update as any).retraction_reason}
                    </div>
                  </div>
                )}

                {/* Actions Footer */}
                <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedForHistory(update)}
                    className="text-gray-500 hover:text-gray-800 text-[11px] font-medium flex items-center gap-1 px-2 py-1 rounded hover:bg-gray-100 transition-colors"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <span>{isKn ? 'ಇತಿಹಾಸ / ಆವೃತ್ತಿಗಳು' : 'History'}</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    {/* Draft actions */}
                    {isDraft && (
                      <>
                        {canEditUpdates && (
                          <button
                            type="button"
                            onClick={() => setSelectedForEdit(update)}
                            className="px-2.5 py-1 text-gray-700 hover:bg-gray-100 rounded text-xs font-semibold transition-colors"
                          >
                            {isKn ? 'ಸಂಪಾದಿಸಿ' : 'Edit'}
                          </button>
                        )}
                        {canPublishUpdates && (
                          <button
                            type="button"
                            onClick={() => handlePublish(update.id)}
                            disabled={publishingId === update.id}
                            className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-bold shadow-xs disabled:opacity-50 transition-colors flex items-center gap-1"
                          >
                            {publishingId === update.id ? (
                              <span>...</span>
                            ) : (
                              <span>{isKn ? 'ಪ್ರಕಟಿಸಿ' : 'Publish'}</span>
                            )}
                          </button>
                        )}
                      </>
                    )}

                    {/* Published actions */}
                    {isPublished && (
                      <>
                        {canEditUpdates && (
                          <button
                            type="button"
                            onClick={() => setSelectedForEdit(update)}
                            className="px-2.5 py-1 text-gray-700 hover:bg-gray-100 rounded text-xs font-semibold transition-colors"
                          >
                            {isKn ? 'ತಿದ್ದುಪಡಿ / ಸಂಪಾದಿಸಿ' : 'Edit'}
                          </button>
                        )}
                        {canRetractUpdates && (
                          <button
                            type="button"
                            onClick={() => setSelectedForRetract(update)}
                            className="px-2.5 py-1 text-red-600 hover:bg-red-50 rounded text-xs font-semibold transition-colors"
                          >
                            {isKn ? 'ಹಿಂಪಡೆಯಿರಿ' : 'Retract'}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Modal */}
      {selectedForEdit && (
        <EditUpdateModal
          isOpen={Boolean(selectedForEdit)}
          onClose={() => setSelectedForEdit(null)}
          update={selectedForEdit}
          onSuccess={() => {
            setSelectedForEdit(null);
            onRefresh();
          }}
          locale={locale}
        />
      )}

      {/* Retract Modal */}
      {selectedForRetract && (
        <RetractUpdateModal
          isOpen={Boolean(selectedForRetract)}
          onClose={() => setSelectedForRetract(null)}
          updateId={selectedForRetract.id}
          sequenceNumber={selectedForRetract.sequence_number}
          onSuccess={() => {
            setSelectedForRetract(null);
            onRefresh();
          }}
          locale={locale}
        />
      )}

      {/* History Modal */}
      {selectedForHistory && (
        <LiveUpdateHistoryModal
          isOpen={Boolean(selectedForHistory)}
          onClose={() => setSelectedForHistory(null)}
          updateId={selectedForHistory.id}
          sequenceNumber={selectedForHistory.sequence_number}
          locale={locale}
        />
      )}
    </div>
  );
}
