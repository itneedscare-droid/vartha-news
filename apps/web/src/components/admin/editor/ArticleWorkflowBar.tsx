'use client';

import React, { useState } from 'react';
import {
  ROLES,
  ARTICLE_STATUSES,
  type Role,
  type ArticleStatus,
} from '@vartha/shared';

interface ArticleWorkflowBarProps {
  articleId?: string;
  currentStatus: ArticleStatus;
  role: Role;
  isSaving: boolean;
  onSaveDraft: () => Promise<void>;
  onTransitionStatus: (newStatus: ArticleStatus, options?: { reason?: string; scheduledAt?: string }) => Promise<void>;
  onPermanentDelete?: () => Promise<void>;
  onDeleteDraft?: () => Promise<void>;
  locale?: string;
}

const STATUS_LABELS: Record<ArticleStatus, { kn: string; en: string }> = {
  [ARTICLE_STATUSES.DRAFT]: { kn: 'ಕರಡು', en: 'Draft' },
  [ARTICLE_STATUSES.SUBMITTED]: { kn: 'ಸಲ್ಲಿಸಿದವು', en: 'Submitted' },
  [ARTICLE_STATUSES.IN_REVIEW]: { kn: 'ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ', en: 'In Review' },
  [ARTICLE_STATUSES.APPROVED]: { kn: 'ಅನುಮೋದಿತ', en: 'Approved' },
  [ARTICLE_STATUSES.CHANGES_REQUESTED]: { kn: 'ಬದಲಾವಣೆ ಕೋರಿದವು', en: 'Changes Requested' },
  [ARTICLE_STATUSES.SCHEDULED]: { kn: 'ನಿಗದಿತ', en: 'Scheduled' },
  [ARTICLE_STATUSES.PUBLISHED]: { kn: 'ಪ್ರಕಟಿತ', en: 'Published' },
  [ARTICLE_STATUSES.UNPUBLISHED]: { kn: 'ಅಪ್ರಕಟಿತ', en: 'Unpublished' },
  [ARTICLE_STATUSES.RETRACTED]: { kn: 'ಹಿಂಪಡೆಯಲಾಗಿದೆ', en: 'Retracted' },
  [ARTICLE_STATUSES.ARCHIVED]: { kn: 'ಸಂಗ್ರಹಿತ', en: 'Archived' },
  [ARTICLE_STATUSES.DELETED]: { kn: 'ಕಸದಬುಟ್ಟಿ', en: 'Trash' },
};

export function ArticleWorkflowBar({
  articleId,
  currentStatus,
  role,
  isSaving,
  onSaveDraft,
  onTransitionStatus,
  onPermanentDelete,
  onDeleteDraft,
  locale = 'kn',
}: ArticleWorkflowBarProps) {
  const [reasonModal, setReasonModal] = useState<{
    isOpen: boolean;
    targetStatus: ArticleStatus | null;
    title: string;
  }>({ isOpen: false, targetStatus: null, title: '' });

  const [reasonText, setReasonText] = useState('');
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduledDateTime, setScheduledDateTime] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmDeleteDraftOpen, setConfirmDeleteDraftOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  // Execute status change with reason
  async function handleConfirmReason() {
    if (!reasonText.trim() || !reasonModal.targetStatus) return;
    setActionLoading(true);
    try {
      await onTransitionStatus(reasonModal.targetStatus, { reason: reasonText.trim() });
      setReasonModal({ isOpen: false, targetStatus: null, title: '' });
      setReasonText('');
    } catch (err: any) {
      alert(`Workflow error: ${err.message}`);
    } finally {
      setActionLoading(false);
    }
  }

  // Execute scheduling
  async function handleConfirmSchedule() {
    if (!scheduledDateTime) return;
    setActionLoading(true);
    try {
      await onTransitionStatus(ARTICLE_STATUSES.SCHEDULED, { scheduledAt: scheduledDateTime });
      setScheduleModalOpen(false);
    } catch (err: any) {
      alert(`Scheduling error: ${err.message}`);
    } finally {
      setActionLoading(false);
    }
  }

  return (
    <div className="bg-white border-t border-gray-200 sticky bottom-0 z-20 py-3.5 px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 shadow-lg">
      {/* Current Status Pill */}
      <div className="flex items-center gap-2">
        <span className="text-xs text-gray-500 font-medium">
          {locale === 'kn' ? 'ಸ್ಥಿತಿ:' : 'Status:'}
        </span>
        <span
          className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
            currentStatus === ARTICLE_STATUSES.PUBLISHED
              ? 'bg-emerald-100 text-emerald-800'
              : currentStatus === ARTICLE_STATUSES.SUBMITTED || currentStatus === ARTICLE_STATUSES.IN_REVIEW
              ? 'bg-amber-100 text-amber-800'
              : currentStatus === ARTICLE_STATUSES.CHANGES_REQUESTED
              ? 'bg-rose-100 text-rose-800'
              : currentStatus === ARTICLE_STATUSES.APPROVED
              ? 'bg-blue-100 text-blue-800'
              : 'bg-gray-100 text-gray-800'
          }`}
        >
          {locale === 'kn'
            ? STATUS_LABELS[currentStatus]?.kn || currentStatus
            : STATUS_LABELS[currentStatus]?.en || currentStatus}
        </span>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        {/* 1. Save Button (Context-aware: Save Changes for published, Save Draft for draft/others) */}
        <button
          type="button"
          onClick={onSaveDraft}
          disabled={isSaving || actionLoading}
          className="px-4 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-lg text-xs font-bold shadow-xs disabled:opacity-50 transition-colors"
        >
          {isSaving ? (
            <span>{locale === 'kn' ? 'ಉಳಿಸಲಾಗುತ್ತಿದೆ...' : 'Saving...'}</span>
          ) : currentStatus === ARTICLE_STATUSES.PUBLISHED ? (
            <span>{locale === 'kn' ? 'ಬದಲಾವಣೆ ಉಳಿಸಿ' : 'Save Changes'}</span>
          ) : (
            <span>{locale === 'kn' ? 'ಕರಡು ಉಳಿಸಿ' : 'Save Draft'}</span>
          )}
        </button>

        {/* 2. Reporter Action: Submit for approval */}
        {role === ROLES.REPORTER && (currentStatus === 'draft' || currentStatus === 'changes_requested') && (
          <button
            type="button"
            onClick={() => onTransitionStatus(ARTICLE_STATUSES.SUBMITTED)}
            disabled={actionLoading}
            className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors"
          >
            {locale === 'kn' ? 'ಅನುಮೋದನೆಗೆ ಸಲ್ಲಿಸಿ' : 'Submit for Approval'}
          </button>
        )}

        {/* 3. Editor & Chief Actions: Review, Request Changes */}
        {(role === ROLES.EDITOR || role === ROLES.CHIEF_EDITOR) &&
          (currentStatus === 'submitted' || currentStatus === 'in_review') && (
            <button
              type="button"
              onClick={() =>
                setReasonModal({
                  isOpen: true,
                  targetStatus: 'changes_requested',
                  title: locale === 'kn' ? 'ಬದಲಾವಣೆಗಳನ್ನು ಕೋರಿ (Request Changes)' : 'Request Changes',
                })
              }
              className="px-3 py-2 bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 rounded-lg text-xs font-bold transition-colors"
            >
              {locale === 'kn' ? 'ಬದಲಾವಣೆ ವಿನಂತಿಸಿ' : 'Request Changes'}
            </button>
          )}

        {/* 4. Chief Editor Actions: Approve, Reject, Publish, Schedule */}
        {role === ROLES.CHIEF_EDITOR && (
          <>
            {/* Reject button */}
            {(currentStatus === 'submitted' || currentStatus === 'in_review') && (
              <button
                type="button"
                onClick={() =>
                  setReasonModal({
                    isOpen: true,
                    targetStatus: ARTICLE_STATUSES.DRAFT,
                    title: locale === 'kn' ? 'ಲೇಖನ ತಿರಸ್ಕರಿಸಿ / ಕರಡಿಗೆ ಮರಳಿ ಕಳುಹಿಸಿ' : 'Reject / Return to Draft',
                  })
                }
                className="px-3 py-2 bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 rounded-lg text-xs font-bold transition-colors"
              >
                {locale === 'kn' ? 'ತಿರಸ್ಕರಿಸಿ' : 'Reject'}
              </button>
            )}

            {/* Approve button */}
            {(currentStatus === 'submitted' || currentStatus === 'in_review') && (
              <button
                type="button"
                onClick={() => onTransitionStatus(ARTICLE_STATUSES.APPROVED)}
                className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors"
              >
                {locale === 'kn' ? 'ಅನುಮೋದಿಸಿ' : 'Approve'}
              </button>
            )}

            {/* Schedule publication */}
            {(currentStatus === 'approved' || currentStatus === 'draft') && (
              <button
                type="button"
                onClick={() => setScheduleModalOpen(true)}
                className="px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors"
              >
                {locale === 'kn' ? 'ವೇಳಾಪಟ್ಟಿ ನಿಗದಿಪಡಿಸಿ' : 'Schedule'}
              </button>
            )}

            {/* Publish immediately */}
            {currentStatus !== ARTICLE_STATUSES.PUBLISHED && (
              <button
                type="button"
                onClick={() => onTransitionStatus(ARTICLE_STATUSES.PUBLISHED)}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors"
              >
                {locale === 'kn' ? 'ತಕ್ಷಣ ಪ್ರಕಟಿಸಿ' : 'Publish Now'}
              </button>
            )}

            {/* Unpublish */}
            {currentStatus === ARTICLE_STATUSES.PUBLISHED && (
              <button
                type="button"
                onClick={() => onTransitionStatus(ARTICLE_STATUSES.UNPUBLISHED)}
                className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors"
              >
                {locale === 'kn' ? 'ಅಪ್ರಕಟಿತಗೊಳಿಸಿ' : 'Unpublish'}
              </button>
            )}

            {/* Soft delete */}
            {currentStatus !== ARTICLE_STATUSES.DELETED && articleId && (
              <button
                type="button"
                onClick={() => onTransitionStatus(ARTICLE_STATUSES.DELETED)}
                className="px-3 py-2 text-gray-500 hover:text-red-700 hover:bg-red-50 rounded-lg text-xs font-semibold transition-colors"
              >
                {locale === 'kn' ? 'ಕಸದಬುಟ್ಟಿಗೆ ಸರಿಸಿ' : 'Trash'}
              </button>
            )}

            {/* Permanent delete (Chief Editor only when deleted) */}
            {currentStatus === ARTICLE_STATUSES.DELETED && onPermanentDelete && (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="px-3 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold transition-colors"
              >
                {locale === 'kn' ? 'ಶಾಶ್ವತವಾಗಿ ಅಳಿಸಿ' : 'Permanently Delete'}
              </button>
            )}
          </>
        )}

        {/* Delete Draft Button (for drafts and changes_requested) */}
        {(currentStatus === 'draft' || currentStatus === 'changes_requested') && articleId && onDeleteDraft && (
          <button
            type="button"
            onClick={() => setConfirmDeleteDraftOpen(true)}
            disabled={actionLoading || isSaving}
            className="px-3 py-2 text-red-600 hover:text-red-800 hover:bg-red-50 border border-red-200 rounded-lg text-xs font-bold transition-colors cursor-pointer"
          >
            🗑️ {locale === 'kn' ? 'ಕರಡು ಅಳಿಸಿ' : 'Delete Draft'}
          </button>
        )}
      </div>

      {/* Mandatory Reason Modal (Changes Requested / Rejection) */}
      {reasonModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-100">
            <h4 className="text-base font-bold text-gray-900 mb-2">{reasonModal.title}</h4>
            <p className="text-xs text-gray-500 mb-3">
              {locale === 'kn'
                ? 'ವರದಿಗಾರರಿಗೆ ಕಾರಣವನ್ನು ನಮೂದಿಸುವುದು ಕಡ್ಡಾಯವಾಗಿದೆ.'
                : 'Providing an explanatory reason to the author is mandatory.'}
            </p>
            <textarea
              rows={4}
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
              placeholder={locale === 'kn' ? 'ಸ್ಪಷ್ಟವಾದ ಕಾರಣ ಅಥವಾ ಬದಲಾವಣೆಗಳ ವಿವರ ಬರೆಯಿರಿ...' : 'Enter clear feedback or rejection rationale...'}
              className="w-full p-3 text-sm border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 mb-4"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReasonModal({ isOpen: false, targetStatus: null, title: '' })}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReason}
                disabled={!reasonText.trim() || actionLoading}
                className="px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold"
              >
                Submit Feedback
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Scheduling Datetime Modal */}
      {scheduleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-100">
            <h4 className="text-base font-bold text-gray-900 mb-2">
              {locale === 'kn' ? 'ಪ್ರಕಟಣೆಗೆ ಸಮಯ ನಿಗದಿಪಡಿಸಿ' : 'Schedule Article Publication'}
            </h4>
            <p className="text-xs text-gray-500 mb-4">
              {locale === 'kn'
                ? 'ಲೇಖನವನ್ನು ಪ್ರಕಟಿಸಬೇಕಾದ ಭವಿಷ್ಯದ ದಿನಾಂಕ ಮತ್ತು ಸಮಯವನ್ನು ಆರಿಸಿ.'
                : 'Select the scheduled future publication date and time.'}
            </p>
            <input
              type="datetime-local"
              value={scheduledDateTime}
              onChange={(e) => setScheduledDateTime(e.target.value)}
              className="w-full p-3 text-sm border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 mb-4"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setScheduleModalOpen(false)}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmSchedule}
                disabled={!scheduledDateTime || actionLoading}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold"
              >
                Confirm Schedule
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Permanent Deletion Double Confirmation Flow */}
      {confirmDeleteOpen && onPermanentDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-red-200">
            <h4 className="text-base font-bold text-red-600 mb-2">
              {locale === 'kn' ? 'ಶಾಶ್ವತವಾಗಿ ಅಳಿಸಲು ದೃಢೀಕರಿಸಿ' : 'Confirm Permanent Deletion'}
            </h4>
            <p className="text-xs text-gray-600 mb-4">
              {locale === 'kn'
                ? 'ಈ ಲೇಖನವನ್ನು ಶಾಶ್ವತವಾಗಿ ಅಳಿಸಲಾಗುತ್ತದೆ. ಇದನ್ನು ಮರುಪಡೆಯಲು ಸಾಧ್ಯವಿಲ್ಲ. ಮುಂದುವರಿಯಲು ಖಚಿತಪಡಿಸಿ.'
                : 'This action permanently removes the article from the database. This cannot be undone.'}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onPermanentDelete();
                  setConfirmDeleteOpen(false);
                }}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold"
              >
                Permanently Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Draft Confirmation Modal */}
      {confirmDeleteDraftOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-100 text-xs">
            <div className="flex items-center gap-3 text-red-600 mb-3">
              <span className="text-2xl">⚠️</span>
              <h4 className="text-base font-bold text-gray-900">
                {locale === 'kn' ? 'ಕರಡು ಲೇಖನ ಅಳಿಸುವಿರಾ?' : 'Delete Draft Article?'}
              </h4>
            </div>

            <p className="text-gray-600 leading-relaxed mb-4">
              {locale === 'kn'
                ? 'ಈ ಕರಡನ್ನು ಅಳಿಸಿದರೆ ಹಿಂಪಡೆಯಲು ಸಾಧ್ಯವಿಲ್ಲ. ಯಾವುದೇ ನಿಯೋಜಿತ ಕಾರ್ಯಭಾರಗಳು (assignments) ಸುರಕ್ಷಿತವಾಗಿ ಅನ್‌ಲಿಂಕ್ ಆಗುತ್ತವೆ.'
                : 'Are you sure you want to delete this draft? This action cannot be undone. Any linked assignments will be safely unlinked.'}
            </p>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => setConfirmDeleteDraftOpen(false)}
                className="px-4 py-2 border border-gray-300 text-gray-700 hover:bg-gray-50 rounded-xl font-bold cursor-pointer"
              >
                {locale === 'kn' ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={async () => {
                  if (!onDeleteDraft) return;
                  setActionLoading(true);
                  try {
                    await onDeleteDraft();
                    setConfirmDeleteDraftOpen(false);
                  } catch (err: any) {
                    alert(`Error deleting draft: ${err.message}`);
                  } finally {
                    setActionLoading(false);
                  }
                }}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold transition-colors cursor-pointer"
              >
                {actionLoading
                  ? (locale === 'kn' ? 'ಅಳಿಸಲಾಗುತ್ತಿದೆ...' : 'Deleting...')
                  : (locale === 'kn' ? 'ಖಚಿತವಾಗಿ ಅಳಿಸಿ' : 'Confirm Delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
