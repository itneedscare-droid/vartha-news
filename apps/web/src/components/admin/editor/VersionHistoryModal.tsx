'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import type { Role, ArticleVersion } from '@vartha/shared';
import { diffArticleVersions } from '@vartha/shared';
import { listArticleVersions, restoreArticleVersionAction } from '@/lib/cms/versions';

interface ExtendedArticleVersion extends ArticleVersion {
  creator?: {
    full_name: string;
    display_name_kn?: string | null;
  } | null;
}

interface VersionHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  articleId?: string;
  currentVersion: number;
  articleStatus?: string;
  role?: Role;
  versions?: ArticleVersion[];
  onRestoreSuccess?: (restoredVersion: ArticleVersion) => void;
  locale?: string;
}

function formatWesternDateTime(dateStr: string | null | undefined): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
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

export function VersionHistoryModal({
  isOpen,
  onClose,
  articleId,
  currentVersion,
  articleStatus = 'draft',
  role = 'reporter',
  versions: initialVersions = [],
  onRestoreSuccess,
  locale = 'kn',
}: VersionHistoryModalProps) {
  const isKn = locale !== 'en';

  const [activeTab, setActiveTab] = useState<'history' | 'diff'>('history');
  const [versionList, setVersionList] = useState<ExtendedArticleVersion[]>(
    initialVersions as ExtendedArticleVersion[]
  );
  const [loading, setLoading] = useState(false);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);

  // Diff selection
  const [diffAId, setDiffAId] = useState<string | null>(null);
  const [diffBId, setDiffBId] = useState<string | null>(null);
  const [showUnchanged, setShowUnchanged] = useState(false);

  // Restore state
  const [restoreTarget, setRestoreTarget] = useState<ExtendedArticleVersion | null>(null);
  const [restoreReason, setRestoreReason] = useState('');
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoreSuccess, setRestoreSuccess] = useState<string | null>(null);

  // Keyboard navigation: Close on Escape
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (restoreTarget) {
          setRestoreTarget(null);
        } else {
          onClose();
        }
      }
    }
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, restoreTarget, onClose]);

  // Load versions if articleId provided
  const loadVersions = useCallback(async () => {
    if (!articleId) return;
    setLoading(true);
    try {
      const data = await listArticleVersions(articleId);
      setVersionList(data as ExtendedArticleVersion[]);
      if (data && data.length > 0) {
        if (!selectedVersionId) {
          setSelectedVersionId(data[0].id);
        }
        if (!diffAId) {
          const second = data[1] || data[0];
          setDiffAId(second.id);
        }
        if (!diffBId) {
          setDiffBId(data[0].id);
        }
      }
    } catch {
      // Keep initial versions if fetch fails
    } finally {
      setLoading(false);
    }
  }, [articleId, selectedVersionId, diffAId, diffBId]);

  useEffect(() => {
    if (isOpen) {
      if (initialVersions && initialVersions.length > 0) {
        setVersionList(initialVersions as ExtendedArticleVersion[]);
        if (!selectedVersionId && initialVersions[0]) {
          setSelectedVersionId(initialVersions[0].id);
        }
        if (!diffAId) {
          const second = initialVersions[1] || initialVersions[0];
          setDiffAId(second.id);
        }
        if (!diffBId) {
          setDiffBId(initialVersions[0].id);
        }
      }
      if (articleId) {
        loadVersions();
      }
      setRestoreSuccess(null);
      setRestoreError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, articleId]);

  const selectedVersion = useMemo(() => {
    return versionList.find((v) => v.id === selectedVersionId) || versionList[0] || null;
  }, [versionList, selectedVersionId]);

  const versionA = useMemo(() => {
    return versionList.find((v) => v.id === diffAId) || versionList[1] || versionList[0] || null;
  }, [versionList, diffAId]);

  const versionB = useMemo(() => {
    return versionList.find((v) => v.id === diffBId) || versionList[0] || null;
  }, [versionList, diffBId]);

  const diffResult = useMemo(() => {
    if (!versionA || !versionB) return null;
    return diffArticleVersions(versionA, versionB);
  }, [versionA, versionB]);

  // Authorization check for Restore
  // If article is published: Only Chief Editor (has article.publish) can restore.
  // If unpublished: Editor and Chief Editor can restore (Reporter cannot restore unless authorized).
  const canRestore = useMemo(() => {
    if (role === 'chief_editor') return true;
    if (articleStatus === 'published') return false;
    if (role === 'editor') return true;
    return false;
  }, [role, articleStatus]);

  async function handleConfirmRestore() {
    if (!articleId || !restoreTarget) return;
    setIsRestoring(true);
    setRestoreError(null);
    setRestoreSuccess(null);

    const reasonText =
      restoreReason.trim() ||
      (isKn
        ? `ಆವೃತ್ತಿ v${restoreTarget.version_number} ಗೆ ಮರುಸ್ಥಾಪಿಸಲಾಗಿದೆ`
        : `Restored to version v${restoreTarget.version_number}`);

    try {
      const res = await restoreArticleVersionAction(
        articleId,
        restoreTarget.version_number,
        reasonText
      );

      if (!res.success) {
        setRestoreError(
          res.error ||
            (isKn
              ? 'ಮರುಸ್ಥಾಪನೆ ವಿಫಲವಾಗಿದೆ. ದಯವಿಟ್ಟು ಅನುಮತಿಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.'
              : 'Restoration failed. Please check permissions.')
        );
        setIsRestoring(false);
        return;
      }

      setRestoreSuccess(
        isKn
          ? `ಆವೃತ್ತಿ v${res.restored_version} ಯನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಮರುಸ್ಥಾಪಿಸಲಾಗಿದೆ (ಹೊಸ ಆವೃತ್ತಿ: v${res.new_version})`
          : `Successfully restored version v${res.restored_version} (New version: v${res.new_version})`
      );

      // Refresh list
      const updated = await listArticleVersions(articleId);
      setVersionList(updated as ExtendedArticleVersion[]);
      if (updated && updated[0]) {
        setSelectedVersionId(updated[0].id);
        if (onRestoreSuccess) {
          onRestoreSuccess(updated[0]);
        }
      }
      setRestoreTarget(null);
      setRestoreReason('');
    } catch (err: unknown) {
      setRestoreError(
        err instanceof Error
          ? err.message
          : (isKn ? 'ಅನಿರೀಕ್ಷಿತ ದೋಷ ಸಂಭವಿಸಿದೆ' : 'An unexpected error occurred')
      );
    } finally {
      setIsRestoring(false);
    }
  }

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="version-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto"
    >
      <div className="bg-white rounded-2xl max-w-5xl w-full shadow-2xl border border-gray-200 flex flex-col max-h-[92vh] overflow-hidden my-auto">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gray-50/80">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 bg-primary-600 rounded-full" />
              <h3 id="version-modal-title" className="text-base sm:text-lg font-bold text-gray-900">
                {isKn ? 'ಆವೃತ್ತಿ ಇತಿಹಾಸ ಮತ್ತು ಹೋಲಿಕೆ' : 'Version History & Comparison'}
              </h3>
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              {isKn
                ? `ಪ್ರಸ್ತುತ ಸಕ್ರಿಯ ಆವೃತ್ತಿ: v${currentVersion} • ಒಟ್ಟು ಸಂಗ್ರಹಿತ ಆವೃತ್ತಿಗಳು: ${versionList.length}`
                : `Current Active Version: v${currentVersion} • Total Saved Versions: ${versionList.length}`}
            </p>
          </div>

          {/* Tab buttons & Close button */}
          <div className="flex items-center gap-2 self-end sm:self-center">
            <div className="inline-flex rounded-xl bg-gray-200/70 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  activeTab === 'history'
                    ? 'bg-white text-gray-900 shadow-xs'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {isKn ? '📜 ಇತಿಹಾಸ ಮತ್ತು ಸ್ನ್ಯಾಪ್‌ಶಾಟ್' : '📜 History & Snapshot'}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('diff')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  activeTab === 'diff'
                    ? 'bg-white text-gray-900 shadow-xs'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {isKn ? '🔍 ಆವೃತ್ತಿ ಹೋಲಿಕೆ (Diff)' : '🔍 Compare Versions'}
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-200 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500"
              aria-label={isKn ? 'ಮುಚ್ಚಿ' : 'Close'}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Global Notifications inside modal */}
        {restoreSuccess && (
          <div className="px-6 py-2.5 bg-emerald-50 border-b border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between">
            <span>✅ {restoreSuccess}</span>
            <button
              type="button"
              onClick={() => setRestoreSuccess(null)}
              className="text-emerald-700 hover:text-emerald-900 ml-2"
            >
              ✕
            </button>
          </div>
        )}
        {restoreError && (
          <div className="px-6 py-2.5 bg-red-50 border-b border-red-200 text-red-800 text-xs font-semibold flex items-center justify-between">
            <span>⚠️ {restoreError}</span>
            <button
              type="button"
              onClick={() => setRestoreError(null)}
              className="text-red-700 hover:text-red-900 ml-2"
            >
              ✕
            </button>
          </div>
        )}

        {/* Content Body */}
        <div className="flex-1 overflow-hidden flex flex-col">
          {activeTab === 'history' ? (
            /* TAB 1: HISTORY & SNAPSHOT PREVIEW */
            <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
              {/* Left Column: Version Cards List */}
              <div className="w-full md:w-80 border-r border-gray-100 overflow-y-auto p-3 space-y-2 bg-gray-50/40">
                <div className="text-[11px] font-bold text-gray-400 uppercase tracking-wider px-2 py-1 flex items-center justify-between">
                  <span>{isKn ? 'ಆವೃತ್ತಿಗಳ ಪಟ್ಟಿ' : 'Version History'}</span>
                  {loading && <span className="animate-spin text-primary-600">⟳</span>}
                </div>

                {versionList.length === 0 ? (
                  <div className="p-6 text-center text-xs text-gray-400">
                    {isKn ? 'ಯಾವುದೇ ಆವೃತ್ತಿಗಳು ದಾಖಲಾಗಿಲ್ಲ.' : 'No version history recorded yet.'}
                  </div>
                ) : (
                  versionList.map((ver) => {
                    const isSelected = selectedVersion?.id === ver.id;
                    const isCurrent = ver.version_number === currentVersion;

                    return (
                      <div
                        key={ver.id}
                        className={`p-3 rounded-xl border transition-all text-left ${
                          isSelected
                            ? 'bg-white border-primary-500 shadow-sm ring-1 ring-primary-500/20'
                            : 'bg-white/80 hover:bg-white border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 mb-1.5">
                          <span className="font-bold text-xs text-gray-900 flex items-center gap-1.5">
                            <span className="font-mono">v{ver.version_number}</span>
                            {isCurrent ? (
                              <span className="px-1.5 py-0.5 text-[9px] font-bold bg-emerald-100 text-emerald-800 rounded">
                                {isKn ? 'ಪ್ರಸ್ತುತ' : 'Current'}
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 text-[9px] font-bold bg-gray-100 text-gray-600 rounded">
                                {isKn ? 'ಇತಿಹಾಸ' : 'Archived'}
                              </span>
                            )}
                          </span>

                          <span className="text-[10px] text-gray-400 font-mono">
                            {formatWesternDateTime(ver.created_at)}
                          </span>
                        </div>

                        {/* Title preview */}
                        <div className="text-xs text-gray-700 font-medium line-clamp-1 mb-1">
                          {ver.title || (isKn ? 'ಶೀರ್ಷಿಕೆ ಇಲ್ಲ' : 'Untitled')}
                        </div>

                        {/* Metadata line: Author & Status */}
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-gray-500 mb-2">
                          {ver.creator?.full_name && (
                            <span className="truncate max-w-[120px]">
                              ✍️ {ver.creator.full_name}
                            </span>
                          )}
                          {ver.status_snapshot && (
                            <span className="px-1.5 py-0.2 bg-gray-100 rounded text-gray-600">
                              {ver.status_snapshot}
                            </span>
                          )}
                          {ver.restored_from_version && (
                            <span className="px-1.5 py-0.2 bg-amber-50 text-amber-800 font-medium rounded border border-amber-200">
                              🔄 v{ver.restored_from_version} ರಿಂದ
                            </span>
                          )}
                        </div>

                        {/* Change Reason if present */}
                        {ver.change_reason && (
                          <div className="text-[10px] text-gray-500 italic bg-gray-50 p-1.5 rounded mb-2 line-clamp-2">
                            {ver.change_reason}
                          </div>
                        )}

                        {/* Action buttons */}
                        <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-gray-100">
                          <button
                            type="button"
                            onClick={() => setSelectedVersionId(ver.id)}
                            className="px-2 py-1 text-[10px] font-semibold text-gray-700 hover:bg-gray-100 rounded transition-colors"
                          >
                            {isKn ? 'ವಿವರ ವೀಕ್ಷಿಸಿ' : 'View Snapshot'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDiffAId(ver.id);
                              setDiffBId(versionList[0]?.id || ver.id);
                              setActiveTab('diff');
                            }}
                            className="px-2 py-1 text-[10px] font-semibold text-primary-700 hover:bg-primary-50 rounded transition-colors"
                          >
                            {isKn ? 'ಹೋಲಿಕೆ' : 'Compare'}
                          </button>
                          {!isCurrent && (
                            <button
                              type="button"
                              disabled={!canRestore}
                              onClick={() => {
                                setRestoreTarget(ver);
                                setRestoreReason(
                                  isKn
                                    ? `ಆವೃತ್ತಿ v${ver.version_number} ಗೆ ಮರುಸ್ಥಾಪಿಸಲಾಗಿದೆ`
                                    : `Restored to version v${ver.version_number}`
                                );
                              }}
                              className="px-2 py-1 text-[10px] font-bold text-amber-700 hover:bg-amber-50 disabled:opacity-40 disabled:hover:bg-transparent rounded transition-colors"
                              title={
                                !canRestore && articleStatus === 'published'
                                  ? isKn
                                    ? 'ಪ್ರಕಟಿತ ಲೇಖನವನ್ನು ಮರುಸ್ಥಾಪಿಸಲು ಮುಖ್ಯ ಸಂಪಾದಕರ ಅನುಮತಿ ಅಗತ್ಯ'
                                    : 'Published article restoration requires Chief Editor permission'
                                  : undefined
                              }
                            >
                              {isKn ? 'ಮರುಸ್ಥಾಪಿಸಿ' : 'Restore'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Right Column: Read-Only Snapshot Preview */}
              <div className="flex-1 p-4 sm:p-6 overflow-y-auto bg-white">
                {selectedVersion ? (
                  <div className="space-y-5 max-w-3xl">
                    {/* Read-only status banner */}
                    <div className="p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gray-50 border-gray-200">
                      <div>
                        <div className="flex items-center gap-2">
                          {selectedVersion.version_number === currentVersion ? (
                            <span className="px-2 py-0.5 text-xs font-bold bg-emerald-100 text-emerald-800 rounded-md">
                              ✅ {isKn ? 'ಪ್ರಸ್ತುತ ಸಕ್ರಿಯ ಆವೃತ್ತಿ' : 'Current Active Version'}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 text-xs font-bold bg-amber-100 text-amber-800 rounded-md">
                              📜 {isKn ? 'ಹಿಂದಿನ ಆವೃತ್ತಿ (ಓದಲು ಮಾತ್ರ)' : 'Historical Snapshot (Read Only)'}
                            </span>
                          )}
                          <span className="text-xs font-mono font-bold text-gray-700">
                            Version {selectedVersion.version_number}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-500 mt-1">
                          {isKn
                            ? 'ಹಿಂದಿನ ಆವೃತ್ತಿಗಳನ್ನು ನೇರವಾಗಿ ತಿದ್ದಲು ಸಾಧ್ಯವಿಲ್ಲ. ಬದಲಾವಣೆಗಾಗಿ "ಮರುಸ್ಥಾಪಿಸಿ" ಆಯ್ಕೆಯನ್ನು ಬಳಸಿ.'
                            : 'Historical revisions are immutable. Use "Restore" to make this content active.'}
                        </p>
                      </div>

                      {selectedVersion.version_number !== currentVersion && (
                        <button
                          type="button"
                          disabled={!canRestore}
                          onClick={() => {
                            setRestoreTarget(selectedVersion);
                            setRestoreReason(
                              isKn
                                ? `ಆವೃತ್ತಿ v${selectedVersion.version_number} ಗೆ ಮರುಸ್ಥಾಪಿಸಲಾಗಿದೆ`
                                : `Restored to version v${selectedVersion.version_number}`
                            );
                          }}
                          className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white text-xs font-bold rounded-lg shadow-xs transition-colors shrink-0"
                          title={
                            !canRestore && articleStatus === 'published'
                              ? isKn
                                ? 'ಪ್ರಕಟಿತ ಲೇಖನ ಮರುಸ್ಥಾಪನೆಗೆ ಮುಖ್ಯ ಸಂಪಾದಕರ ಅನುಮತಿ ಅಗತ್ಯ'
                                : 'Published article restoration requires Chief Editor permission'
                              : undefined
                          }
                        >
                          🔄 {isKn ? 'ಈ ಆವೃತ್ತಿಯನ್ನು ಮರುಸ್ಥಾಪಿಸಿ' : 'Restore This Version'}
                        </button>
                      )}
                    </div>

                    {/* Metadata Header */}
                    <div className="pb-3 border-b border-gray-100 text-xs text-gray-500 space-y-1">
                      <div className="flex flex-wrap items-center gap-4">
                        <span>
                          <strong>{isKn ? 'ದಿನಾಂಕ:' : 'Created:'}</strong>{' '}
                          {formatWesternDateTime(selectedVersion.created_at)}
                        </span>
                        {selectedVersion.creator?.full_name && (
                          <span>
                            <strong>{isKn ? 'ಲೇಖಕರು:' : 'Author:'}</strong>{' '}
                            {selectedVersion.creator.full_name}
                          </span>
                        )}
                        {selectedVersion.status_snapshot && (
                          <span>
                            <strong>{isKn ? 'ಸ್ಥಿತಿ:' : 'Status:'}</strong>{' '}
                            {selectedVersion.status_snapshot}
                          </span>
                        )}
                        {selectedVersion.restored_from_version && (
                          <span className="text-amber-800 font-semibold">
                            🔄 {isKn ? `ಆವೃತ್ತಿ v${selectedVersion.restored_from_version} ರಿಂದ ಮರುಸ್ಥಾಪಿಸಲಾಗಿದೆ` : `Restored from v${selectedVersion.restored_from_version}`}
                          </span>
                        )}
                      </div>
                      {selectedVersion.change_reason && (
                        <div className="text-gray-600 pt-1">
                          <strong>{isKn ? 'ಬದಲಾವಣೆಯ ಕಾರಣ:' : 'Change Reason:'}</strong>{' '}
                          {selectedVersion.change_reason}
                        </div>
                      )}
                    </div>

                    {/* Editorial Content Preview */}
                    <div className="space-y-4">
                      {/* Flags */}
                      <div className="flex items-center gap-2">
                        {selectedVersion.is_breaking && (
                          <span className="px-2 py-0.5 bg-red-100 text-red-800 text-[11px] font-bold rounded">
                            🔴 {isKn ? 'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್' : 'Breaking News'}
                          </span>
                        )}
                        {selectedVersion.is_featured && (
                          <span className="px-2 py-0.5 bg-amber-100 text-amber-800 text-[11px] font-bold rounded">
                            ⭐ {isKn ? 'ವಿಶೇಷ ವರದಿ' : 'Featured'}
                          </span>
                        )}
                      </div>

                      {/* Headline */}
                      <div>
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                          {isKn ? 'ಮುಖ್ಯ ಶೀರ್ಷಿಕೆ (Headline)' : 'Headline'}
                        </span>
                        <h2 className="text-xl sm:text-2xl font-black text-gray-900 mt-1 leading-snug">
                          {selectedVersion.title || (isKn ? 'ಶೀರ್ಷಿಕೆ ಇಲ್ಲ' : 'No Title')}
                        </h2>
                      </div>

                      {/* Subtitle */}
                      {selectedVersion.subtitle && (
                        <div>
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                            {isKn ? 'ಉಪಶೀರ್ಷಿಕೆ (Subtitle)' : 'Subtitle'}
                          </span>
                          <p className="text-sm font-medium text-gray-700 mt-0.5">
                            {selectedVersion.subtitle}
                          </p>
                        </div>
                      )}

                      {/* Excerpt */}
                      {selectedVersion.excerpt && (
                        <div>
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                            {isKn ? 'ಸಂಕ್ಷಿಪ್ತ ವಿವರಣೆ (Excerpt)' : 'Excerpt'}
                          </span>
                          <div className="p-3 bg-gray-50 border-l-4 border-primary-500 rounded-r text-xs text-gray-700 italic mt-1">
                            {selectedVersion.excerpt}
                          </div>
                        </div>
                      )}

                      {/* Body plain text */}
                      <div>
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                          {isKn ? 'ಲೇಖನದ ವಿವರ (Content Body)' : 'Article Body'}
                        </span>
                        <div className="mt-1.5 p-4 bg-gray-50/70 border border-gray-200 rounded-xl max-h-72 overflow-y-auto text-xs text-gray-800 leading-relaxed font-sans whitespace-pre-wrap">
                          {selectedVersion.content_plain ||
                            (isKn ? 'ವಿವರಣೆ ಲಭ್ಯವಿಲ್ಲ' : 'No plain text snapshot stored.')}
                        </div>
                      </div>

                      {/* SEO & Operational fields */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-gray-100 text-xs text-gray-600">
                        {selectedVersion.slug && (
                          <div>
                            <span className="font-bold text-gray-500">Slug:</span>{' '}
                            <span className="font-mono text-[11px]">{selectedVersion.slug}</span>
                          </div>
                        )}
                        {selectedVersion.source && (
                          <div>
                            <span className="font-bold text-gray-500">{isKn ? 'ಸುದ್ದಿ ಕೃಪೆ:' : 'Source:'}</span>{' '}
                            <span>{selectedVersion.source}</span>
                          </div>
                        )}
                        {selectedVersion.seo_title && (
                          <div className="sm:col-span-2">
                            <span className="font-bold text-gray-500">SEO Title:</span>{' '}
                            <span>{selectedVersion.seo_title}</span>
                          </div>
                        )}
                        {selectedVersion.seo_description && (
                          <div className="sm:col-span-2">
                            <span className="font-bold text-gray-500">SEO Description:</span>{' '}
                            <span>{selectedVersion.seo_description}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-gray-400">
                    {isKn ? 'ಆವೃತ್ತಿಯನ್ನು ಆಯ್ಕೆಮಾಡಿ' : 'Select a version to inspect.'}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* TAB 2: STRUCTURED DIFF VIEW */
            <div className="flex-1 flex flex-col overflow-hidden p-4 sm:p-6 bg-gray-50/50">
              {/* Diff Controls Header */}
              <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <label className="text-xs font-bold text-gray-600">
                      {isKn ? 'ಮೂಲ (Before):' : 'Before:'}
                    </label>
                    <select
                      value={diffAId || ''}
                      onChange={(e) => setDiffAId(e.target.value)}
                      className="text-xs border border-gray-300 rounded-lg p-1.5 font-mono bg-white"
                    >
                      {versionList.map((v) => (
                        <option key={v.id} value={v.id}>
                          v{v.version_number} ({formatWesternDateTime(v.created_at)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const temp = diffAId;
                      setDiffAId(diffBId);
                      setDiffBId(temp);
                    }}
                    className="p-1.5 text-gray-500 hover:text-gray-800 bg-gray-100 hover:bg-gray-200 rounded-lg text-xs"
                    title={isKn ? 'ತಿರುಗಿಸಿ (Swap)' : 'Swap'}
                  >
                    ⇄
                  </button>

                  <div className="flex items-center gap-1.5">
                    <label className="text-xs font-bold text-gray-600">
                      {isKn ? 'ಹೊಸತು (After):' : 'After:'}
                    </label>
                    <select
                      value={diffBId || ''}
                      onChange={(e) => setDiffBId(e.target.value)}
                      className="text-xs border border-gray-300 rounded-lg p-1.5 font-mono bg-white"
                    >
                      {versionList.map((v) => (
                        <option key={v.id} value={v.id}>
                          v{v.version_number} ({formatWesternDateTime(v.created_at)})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="px-2 py-1 bg-primary-50 text-primary-700 text-xs font-bold rounded-lg border border-primary-200">
                    {diffResult?.changedFieldsCount ?? 0} {isKn ? 'ಬದಲಾವಣೆಗಳು' : 'changed fields'}
                  </span>

                  <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showUnchanged}
                      onChange={(e) => setShowUnchanged(e.target.checked)}
                      className="rounded text-primary-600 focus:ring-primary-500"
                    />
                    <span>{isKn ? 'ಬದಲಾಗದ ಅಂಶಗಳನ್ನು ತೋರಿಸಿ' : 'Show unchanged fields'}</span>
                  </label>
                </div>
              </div>

              {/* Diff Fields Container */}
              <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                {diffResult ? (
                  Object.entries(diffResult.fields)
                    .filter(([, data]) => showUnchanged || data.changed)
                    .map(([fieldKey, data]) => {
                      return (
                        <div
                          key={fieldKey}
                          className={`bg-white rounded-xl border p-4 transition-all ${
                            data.changed
                              ? 'border-amber-200 shadow-xs'
                              : 'border-gray-200 opacity-70'
                          }`}
                        >
                          <div className="flex items-center justify-between pb-2 mb-3 border-b border-gray-100">
                            <span className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
                              {data.changed ? (
                                <span className="w-2 h-2 rounded-full bg-amber-500" />
                              ) : (
                                <span className="w-2 h-2 rounded-full bg-gray-300" />
                              )}
                              <span>{data.field}</span>
                            </span>
                            {data.changed ? (
                              <span className="text-[10px] font-bold px-2 py-0.5 bg-amber-100 text-amber-800 rounded">
                                {isKn ? 'ಬದಲಾಗಿದೆ' : 'Modified'}
                              </span>
                            ) : (
                              <span className="text-[10px] font-semibold px-2 py-0.5 bg-gray-100 text-gray-500 rounded">
                                {isKn ? 'ಬದಲಾವಣೆ ಇಲ್ಲ' : 'Unchanged'}
                              </span>
                            )}
                          </div>

                          {/* Side-by-side Before vs After */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                            {/* Before */}
                            <div className="p-3 rounded-lg bg-red-50/50 border border-red-100">
                              <span className="text-[10px] font-bold text-red-700 uppercase tracking-wider block mb-1">
                                {isKn ? 'ಹಿಂದಿನ ಮೌಲ್ಯ (Before - v' + (versionA?.version_number ?? 0) + ')' : 'Before (v' + (versionA?.version_number ?? 0) + ')'}
                              </span>
                              <div className="font-sans text-gray-800 break-words whitespace-pre-wrap max-h-48 overflow-y-auto">
                                {data.before === null || data.before === undefined
                                  ? <em className="text-gray-400">{isKn ? 'ಖಾಲಿ' : 'Empty'}</em>
                                  : typeof data.before === 'boolean'
                                  ? (data.before ? 'ಹೌದು (Yes)' : 'ಇಲ್ಲ (No)')
                                  : String(data.before)}
                              </div>
                            </div>

                            {/* After */}
                            <div className="p-3 rounded-lg bg-emerald-50/50 border border-emerald-100">
                              <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block mb-1">
                                {isKn ? 'ಹೊಸ ಮೌಲ್ಯ (After - v' + (versionB?.version_number ?? 0) + ')' : 'After (v' + (versionB?.version_number ?? 0) + ')'}
                              </span>
                              <div className="font-sans text-gray-800 break-words whitespace-pre-wrap max-h-48 overflow-y-auto">
                                {data.after === null || data.after === undefined
                                  ? <em className="text-gray-400">{isKn ? 'ಖಾಲಿ' : 'Empty'}</em>
                                  : typeof data.after === 'boolean'
                                  ? (data.after ? 'ಹೌದು (Yes)' : 'ಇಲ್ಲ (No)')
                                  : String(data.after)}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })
                ) : (
                  <div className="p-12 text-center text-xs text-gray-400">
                    {isKn ? 'ಹೋಲಿಸಲು ಕನಿಷ್ಠ ಎರಡು ಆವೃತ್ತಿಗಳು ಬೇಕು' : 'At least two versions are needed for comparison.'}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-gray-100 flex items-center justify-between bg-gray-50">
          <div className="text-[11px] text-gray-500">
            {isKn ? 'ಕನ್ನಡ-ಮೊದಲು ಡಿಜಿಟಲ್ ಸಂಪಾದಕೀಯ ವೇದಿಕೆ • ವಾರ್ತಾ' : 'Kannada-first newsroom platform • Vartha'}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 text-xs font-bold rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
            {isKn ? 'ಮುಚ್ಚಿ (Close)' : 'Close'}
          </button>
        </div>
      </div>

      {/* RESTORE CONFIRMATION MODAL */}
      {restoreTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="restore-dialog-title"
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/70 p-4"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 bg-amber-500 rounded-full" />
              <h4 id="restore-dialog-title" className="text-base font-bold text-gray-900">
                {isKn ? 'ಆವೃತ್ತಿಯನ್ನು ಮರುಸ್ಥಾಪಿಸಿ' : 'Restore Article Version'}
              </h4>
            </div>

            <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 leading-relaxed">
              <strong>{isKn ? 'ಮುಖ್ಯ ಸೂಚನೆ:' : 'Important Notice:'}</strong>{' '}
              {isKn
                ? 'ಈ ಆವೃತ್ತಿಯನ್ನು ಮರುಸ್ಥಾಪಿಸಿದರೆ ಪ್ರಸ್ತುತ ಸಂಪಾದಕೀಯ ವಿಷಯವನ್ನು ಬದಲಾಯಿಸಲಾಗುತ್ತದೆ ಮತ್ತು ಹೊಸ ಆವೃತ್ತಿ ಸೃಷ್ಟಿಯಾಗುತ್ತದೆ. ಹಿಂದಿನ ಯಾವುದೇ ಆವೃತ್ತಿಗಳು ಅಳಿಸಲ್ಪಡುವುದಿಲ್ಲ.'
                : 'Restoring this version will replace current editorial content and create a new version. Historical versions will not be deleted.'}
            </div>

            <div className="text-xs text-gray-600">
              {isKn ? (
                <>
                  ಮರುಸ್ಥಾಪಿಸಲು ಆಯ್ಕೆಮಾಡಲಾದ ಆವೃತ್ತಿ:{' '}
                  <strong className="text-gray-900 font-mono">v{restoreTarget.version_number}</strong>
                </>
              ) : (
                <>
                  Target Version:{' '}
                  <strong className="text-gray-900 font-mono">v{restoreTarget.version_number}</strong>
                </>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                {isKn ? 'ಮರುಸ್ಥಾಪನೆಯ ಕಾರಣ (Reason for restoration) *' : 'Reason for Restoration *'}
              </label>
              <textarea
                rows={2}
                value={restoreReason}
                onChange={(e) => setRestoreReason(e.target.value)}
                placeholder={
                  isKn
                    ? 'ಉದಾ: ಹಿಂದಿನ ನಿಖರವಾದ ವರದಿಗೆ ಮರುಸ್ಥಾಪಿಸಲಾಗಿದೆ...'
                    : 'e.g. Reverted to accurate factual report...'
                }
                className="w-full p-2.5 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
                required
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                disabled={isRestoring}
                onClick={() => setRestoreTarget(null)}
                className="px-4 py-2 border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-lg text-xs font-semibold transition-colors"
              >
                {isKn ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
              </button>

              <button
                type="button"
                disabled={isRestoring || !restoreReason.trim()}
                onClick={handleConfirmRestore}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors shadow-xs flex items-center gap-1.5"
              >
                {isRestoring && <span className="animate-spin">⟳</span>}
                <span>{isKn ? 'ಹೌದು, ಮರುಸ್ಥಾಪಿಸಿ' : 'Confirm Restore'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
