'use client';

import React, { useState, useEffect, useCallback } from 'react';
import type { Role, ArticleCorrection, ArticleVersion } from '@vartha/shared';
import {
  listArticleCorrections,
  createArticleCorrectionAction,
  updateArticleCorrectionAction,
  publishArticleCorrectionAction,
  retractArticleCorrectionAction,
} from '@/lib/cms/corrections';

interface ExtendedCorrection extends ArticleCorrection {
  creator?: {
    full_name: string;
    display_name_kn?: string | null;
  } | null;
  publisher?: {
    full_name: string;
    display_name_kn?: string | null;
  } | null;
}

interface EditorialCorrectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  articleId?: string;
  articleTitle?: string;
  role?: Role;
  versions?: ArticleVersion[];
  locale?: string;
  onSave?: (notice: string, reason: string) => void;
  existingNotice?: string;
  existingReason?: string;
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

const AFFECTED_FIELDS = [
  { value: 'general', labelKn: 'ಸಾಮಾನ್ಯ (General)', labelEn: 'General' },
  { value: 'headline', labelKn: 'ಮುಖ್ಯ ಶೀರ್ಷಿಕೆ (Headline)', labelEn: 'Headline' },
  { value: 'subtitle', labelKn: 'ಉಪಶೀರ್ಷಿಕೆ (Subtitle)', labelEn: 'Subtitle' },
  { value: 'content', labelKn: 'ಲೇಖನದ ವಿಷಯ (Article Body)', labelEn: 'Content' },
  { value: 'facts', labelKn: 'ವಾಸ್ತವಾಂಶ / ಅಂಕಿಅಂಶ (Facts / Statistics)', labelEn: 'Facts / Data' },
  { value: 'date', labelKn: 'ದಿನಾಂಕ / ಸಮಯ (Date / Time)', labelEn: 'Date / Time' },
  { value: 'quote', labelKn: 'ಹೇಳಿಕೆ / ಉಲ್ಲೇಖ (Quote / Attribution)', labelEn: 'Quote' },
  { value: 'name', labelKn: 'ವ್ಯಕ್ತಿ / ಸ್ಥಳದ ಹೆಸರು (Person / Location Name)', labelEn: 'Name' },
];

export function EditorialCorrectionModal({
  isOpen,
  onClose,
  articleId,
  articleTitle = '',
  role = 'reporter',
  versions = [],
  locale = 'kn',
}: EditorialCorrectionModalProps) {
  const isKn = locale !== 'en';

  const [corrections, setCorrections] = useState<ExtendedCorrection[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Form modal state (for create / edit)
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCorrection, setEditingCorrection] = useState<ExtendedCorrection | null>(null);
  const [formTitleKn, setFormTitleKn] = useState('ತಿದ್ದುಪಡಿ');
  const [formTitleEn, setFormTitleEn] = useState('');
  const [formTextKn, setFormTextKn] = useState('');
  const [formTextEn, setFormTextEn] = useState('');
  const [formAffectedField, setFormAffectedField] = useState('general');
  const [formVersionNumber, setFormVersionNumber] = useState<number | ''>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Confirmation dialogs
  const [publishTarget, setPublishTarget] = useState<ExtendedCorrection | null>(null);
  const [retractTarget, setRetractTarget] = useState<ExtendedCorrection | null>(null);
  const [retractReason, setRetractReason] = useState('');
  const [isPublishing, setIsPublishing] = useState(false);
  const [isRetracting, setIsRetracting] = useState(false);

  // Permission checks
  const canPublish = role === 'chief_editor';

  const loadCorrections = useCallback(async () => {
    if (!articleId) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      const data = await listArticleCorrections(articleId);
      setCorrections(data as ExtendedCorrection[]);
    } catch {
      // Keep existing list if fetch fails
    } finally {
      setLoading(false);
    }
  }, [articleId]);

  useEffect(() => {
    if (isOpen && articleId) {
      loadCorrections();
      setSuccessMessage(null);
      setErrorMessage(null);
    }
  }, [isOpen, articleId, loadCorrections]);

  // Keyboard navigation: Close on Escape
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (isFormOpen) {
          setIsFormOpen(false);
        } else if (publishTarget) {
          setPublishTarget(null);
        } else if (retractTarget) {
          setRetractTarget(null);
        } else {
          onClose();
        }
      }
    }
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isFormOpen, publishTarget, retractTarget, onClose]);

  function openCreateForm() {
    setEditingCorrection(null);
    setFormTitleKn('ತಿದ್ದುಪಡಿ');
    setFormTitleEn('Correction');
    setFormTextKn('');
    setFormTextEn('');
    setFormAffectedField('general');
    setFormVersionNumber(versions[0]?.version_number || '');
    setIsFormOpen(true);
    setErrorMessage(null);
  }

  function openEditForm(c: ExtendedCorrection) {
    if (c.status === 'published' || c.status === 'retracted') {
      setErrorMessage(
        isKn
          ? 'ಪ್ರಕಟಿತ ಅಥವಾ ಹಿಂಪಡೆದ ತಿದ್ದುಪಡಿಯನ್ನು ನೇರವಾಗಿ ಬದಲಾಯಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ. ಹೊಸ ತಿದ್ದುಪಡಿ ಸೇರಿಸಿ.'
          : 'Cannot edit published or retracted correction directly. Create a new one.'
      );
      return;
    }
    setEditingCorrection(c);
    setFormTitleKn(c.title_kn || 'ತಿದ್ದುಪಡಿ');
    setFormTitleEn(c.title_en || '');
    setFormTextKn(c.correction_text_kn || '');
    setFormTextEn(c.correction_text_en || '');
    setFormAffectedField(c.affected_field || 'general');
    setFormVersionNumber(c.version_number ?? '');
    setIsFormOpen(true);
    setErrorMessage(null);
  }

  async function handleSaveForm(e: React.FormEvent) {
    e.preventDefault();
    if (!formTextKn.trim()) {
      setErrorMessage(isKn ? 'ಕನ್ನಡ ತಿದ್ದುಪಡಿ ವಿವರ ಕಡ್ಡಾಯವಾಗಿದೆ.' : 'Kannada correction text is required.');
      return;
    }
    if (!formTitleKn.trim()) {
      setErrorMessage(isKn ? 'ಕನ್ನಡ ಶೀರ್ಷಿಕೆ ಕಡ್ಡಾಯವಾಗಿದೆ.' : 'Kannada title is required.');
      return;
    }
    if (!articleId) return;

    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      if (editingCorrection) {
        // Update existing draft
        const res = await updateArticleCorrectionAction({
          correctionId: editingCorrection.id,
          titleKn: formTitleKn.trim(),
          titleEn: formTextEn ? formTitleEn.trim() : undefined,
          correctionTextKn: formTextKn.trim(),
          correctionTextEn: formTextEn.trim() || undefined,
          affectedField: formAffectedField,
        });

        if (!res.success) {
          setErrorMessage(res.error || (isKn ? 'ತಿದ್ದುಪಡಿ ನವೀಕರಣ ವಿಫಲವಾಗಿದೆ.' : 'Update failed.'));
          setIsSubmitting(false);
          return;
        }

        setSuccessMessage(isKn ? 'ತಿದ್ದುಪಡಿ ಕರಡನ್ನು ಯಶಸ್ವಿಯಾಗಿ ನವೀಕರಿಸಲಾಗಿದೆ.' : 'Correction draft updated.');
      } else {
        // Create new draft
        const res = await createArticleCorrectionAction({
          articleId,
          titleKn: formTitleKn.trim(),
          titleEn: formTitleEn.trim() || undefined,
          correctionTextKn: formTextKn.trim(),
          correctionTextEn: formTextEn.trim() || undefined,
          affectedField: formAffectedField,
          versionNumber: typeof formVersionNumber === 'number' ? formVersionNumber : undefined,
        });

        if (!res.success) {
          setErrorMessage(res.error || (isKn ? 'ತಿದ್ದುಪಡಿ ರಚನೆ ವಿಫಲವಾಗಿದೆ.' : 'Creation failed.'));
          setIsSubmitting(false);
          return;
        }

        setSuccessMessage(isKn ? 'ಹೊಸ ತಿದ್ದುಪಡಿ ಕರಡನ್ನು ಯಶಸ್ವಿಯಾಗಿ ರಚಿಸಲಾಗಿದೆ.' : 'New correction draft created.');
      }

      setIsFormOpen(false);
      await loadCorrections();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Error saving correction');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handlePublishCorrection() {
    if (!publishTarget) return;
    setIsPublishing(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await publishArticleCorrectionAction(publishTarget.id);
      if (!res.success) {
        setErrorMessage(res.error || (isKn ? 'ಪ್ರಕಟಣೆ ವಿಫಲವಾಗಿದೆ.' : 'Publishing failed.'));
        setIsPublishing(false);
        return;
      }

      setSuccessMessage(
        isKn
          ? 'ತಿದ್ದುಪಡಿಯನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಪ್ರಕಟಿಸಲಾಗಿದೆ. ಇದು ಸಾರ್ವಜನಿಕ ಲೇಖನ ಪುಟದಲ್ಲಿ ಗೋಚರಿಸುತ್ತದೆ.'
          : 'Correction published. It is now publicly visible.'
      );
      setPublishTarget(null);
      await loadCorrections();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Error publishing correction');
    } finally {
      setIsPublishing(false);
    }
  }

  async function handleRetractCorrection() {
    if (!retractTarget) return;
    setIsRetracting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await retractArticleCorrectionAction(
        retractTarget.id,
        retractReason.trim() || (isKn ? 'ಸಂಪಾದಕೀಯ ನಿರ್ಧಾರದಂತೆ ಹಿಂಪಡೆಯಲಾಗಿದೆ' : 'Retracted by editorial decision')
      );
      if (!res.success) {
        setErrorMessage(res.error || (isKn ? 'ಹಿಂಪಡೆಯುವಿಕೆ ವಿಫಲವಾಗಿದೆ.' : 'Retraction failed.'));
        setIsRetracting(false);
        return;
      }

      setSuccessMessage(
        isKn
          ? 'ತಿದ್ದುಪಡಿಯನ್ನು ಸಾರ್ವಜನಿಕ ಪ್ರದರ್ಶನದಿಂದ ಯಶಸ್ವಿಯಾಗಿ ಹಿಂಪಡೆಯಲಾಗಿದೆ.'
          : 'Correction retracted from public display.'
      );
      setRetractTarget(null);
      setRetractReason('');
      await loadCorrections();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Error retracting correction');
    } finally {
      setIsRetracting(false);
    }
  }

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="corrections-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
    >
      <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl border border-gray-200 flex flex-col max-h-[90vh] overflow-hidden my-auto">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/80">
          <div className="flex items-center gap-2.5">
            <span className="w-3 h-3 bg-amber-500 rounded-full" />
            <div>
              <h3 id="corrections-modal-title" className="text-base sm:text-lg font-bold text-gray-900">
                {isKn ? 'ಸಂಪಾದಕೀಯ ತಿದ್ದುಪಡಿಗಳು' : 'Editorial Corrections'}
              </h3>
              <p className="text-xs text-gray-500">
                {articleTitle ? `"${articleTitle.slice(0, 45)}..." • ` : ''}
                {isKn ? `ಒಟ್ಟು ದಾಖಲಾದ ತಿದ್ದುಪಡಿಗಳು: ${corrections.length}` : `Total Corrections: ${corrections.length}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openCreateForm}
              className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold transition-colors flex items-center gap-1 shadow-xs"
            >
              <span>+</span>
              <span>{isKn ? 'ತಿದ್ದುಪಡಿ ಸೇರಿಸಿ' : 'Add Correction'}</span>
            </button>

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
        {successMessage && (
          <div className="px-6 py-2.5 bg-emerald-50 border-b border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between">
            <span>✅ {successMessage}</span>
            <button
              type="button"
              onClick={() => setSuccessMessage(null)}
              className="text-emerald-700 hover:text-emerald-900 ml-2"
            >
              ✕
            </button>
          </div>
        )}
        {errorMessage && (
          <div className="px-6 py-2.5 bg-red-50 border-b border-red-200 text-red-800 text-xs font-semibold flex items-center justify-between">
            <span>⚠️ {errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-red-700 hover:text-red-900 ml-2"
            >
              ✕
            </button>
          </div>
        )}

        {/* Informational Guidance */}
        <div className="px-6 py-2 bg-amber-50/50 border-b border-amber-100 text-[11px] text-amber-900 flex items-center justify-between">
          <span>
            ℹ️ {isKn
              ? 'ಪ್ರಕಟಿತ ಲೇಖನದಲ್ಲಿನ ಪ್ರಮುಖ ತಿದ್ದುಪಡಿಗಳನ್ನು ಸಾರ್ವಜನಿಕ ಪಾರದರ್ಶಕತೆಗಾಗಿ ದಾಖಲಿಸಲಾಗುತ್ತದೆ. ಮುಖ್ಯ ಸಂಪಾದಕರ ಅನುಮೋದನೆಯ ನಂತರವೇ ಸಾರ್ವಜನಿಕ ಪುಟದಲ್ಲಿ ಕಾಣಿಸುತ್ತದೆ.'
              : 'Formal corrections ensure journalistic transparency. Visible publicly only after Chief Editor approval.'}
          </span>
          {loading && <span className="animate-spin text-amber-600">⟳</span>}
        </div>

        {/* List of Corrections */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3 bg-gray-50/40">
          {corrections.length === 0 ? (
            <div className="py-12 text-center text-xs text-gray-400 space-y-2">
              <p>{isKn ? 'ಈ ಲೇಖನಕ್ಕೆ ಯಾವುದೇ ತಿದ್ದುಪಡಿಗಳು ದಾಖಲಾಗಿಲ್ಲ.' : 'No formal corrections recorded for this article.'}</p>
              <button
                type="button"
                onClick={openCreateForm}
                className="text-amber-700 font-bold hover:underline"
              >
                {isKn ? 'ಮೊದಲ ತಿದ್ದುಪಡಿ ಕರಡನ್ನು ರಚಿಸಿ' : 'Create the first correction draft'}
              </button>
            </div>
          ) : (
            corrections.map((corr) => {
              const isPublished = corr.status === 'published';
              const isRetracted = corr.status === 'retracted';
              const isDraft = corr.status === 'draft';
              const isApproved = corr.status === 'approved';

              return (
                <div
                  key={corr.id}
                  className={`bg-white rounded-xl border p-4 shadow-xs space-y-3 transition-all ${
                    isPublished
                      ? 'border-emerald-200 ring-1 ring-emerald-500/10'
                      : isRetracted
                      ? 'border-gray-200 opacity-60'
                      : 'border-amber-200'
                  }`}
                >
                  {/* Card Header: Title & Badges */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-gray-100">
                    <div>
                      <h4 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                        <span>{corr.title_kn || (isKn ? 'ತಿದ್ದುಪಡಿ' : 'Correction')}</span>
                        {corr.title_en && (
                          <span className="text-xs text-gray-400 font-normal">
                            ({corr.title_en})
                          </span>
                        )}
                      </h4>
                      <div className="flex flex-wrap items-center gap-2 text-[10px] text-gray-500 mt-0.5">
                        {corr.affected_field && (
                          <span className="font-semibold text-gray-700">
                            {isKn ? 'ಕ್ಷೇತ್ರ:' : 'Field:'} {corr.affected_field}
                          </span>
                        )}
                        {corr.version_number && (
                          <span>• v{corr.version_number} ಗೆ ಸಂಬಂಧಿಸಿದಂತೆ</span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-center">
                      {/* Status Badge */}
                      {isDraft && (
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-gray-100 text-gray-700 rounded-md">
                          {isKn ? 'ಕರಡು (Draft)' : 'Draft'}
                        </span>
                      )}
                      {isApproved && (
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-blue-100 text-blue-800 rounded-md">
                          {isKn ? 'ಅನುಮೋದಿತ (Approved)' : 'Approved'}
                        </span>
                      )}
                      {isPublished && (
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 rounded-md">
                          ✅ {isKn ? 'ಪ್ರಕಟಿತ (Published)' : 'Published'}
                        </span>
                      )}
                      {isRetracted && (
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-red-100 text-red-800 rounded-md">
                          ❌ {isKn ? 'ಹಿಂಪಡೆಯಲಾಗಿದೆ (Retracted)' : 'Retracted'}
                        </span>
                      )}

                      {/* Public Visibility Badge */}
                      {corr.is_public && isPublished ? (
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-50 text-emerald-700 rounded-md border border-emerald-200">
                          🌐 {isKn ? 'ಸಾರ್ವಜನಿಕ ಲೇಖನದಲ್ಲಿದೆ' : 'Public'}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 text-[10px] font-semibold bg-gray-50 text-gray-500 rounded-md border border-gray-200">
                          🔒 {isKn ? 'ಆಂತರಿಕ ಮಾತ್ರ' : 'Internal Staff Only'}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Correction Content */}
                  <div className="space-y-1.5 text-xs text-gray-800">
                    <p className="font-sans leading-relaxed whitespace-pre-wrap bg-amber-50/40 p-2.5 rounded-lg border border-amber-100/60">
                      {corr.correction_text_kn}
                    </p>
                    {corr.correction_text_en && (
                      <p className="text-gray-500 italic text-[11px] px-1">
                        {corr.correction_text_en}
                      </p>
                    )}
                  </div>

                  {/* Footer metadata & actions */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-gray-100 text-[10px] text-gray-500">
                    <div className="space-y-0.5">
                      <div>
                        {isKn ? 'ದಾಖಲಿಸಿದವರು:' : 'Created by:'}{' '}
                        <strong>{corr.creator?.full_name || 'ಸಿಬ್ಬಂದಿ'}</strong> •{' '}
                        {formatWesternDateTime(corr.created_at)}
                      </div>
                      {isPublished && (
                        <div className="text-emerald-700">
                          {isKn ? 'ಪ್ರಕಟಿಸಿದವರು:' : 'Published by:'}{' '}
                          <strong>{corr.publisher?.full_name || 'ಮುಖ್ಯ ಸಂಪಾದಕರು'}</strong> •{' '}
                          {formatWesternDateTime(corr.published_at)}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 self-end sm:self-center">
                      {(isDraft || isApproved) && (
                        <button
                          type="button"
                          onClick={() => openEditForm(corr)}
                          className="px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-md border border-gray-200 transition-colors"
                        >
                          {isKn ? 'ಸಂಪಾದಿಸಿ' : 'Edit'}
                        </button>
                      )}

                      {!isPublished && !isRetracted && (
                        <button
                          type="button"
                          disabled={!canPublish}
                          onClick={() => setPublishTarget(corr)}
                          className="px-2.5 py-1 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 rounded-md shadow-xs transition-colors"
                          title={
                            !canPublish
                              ? isKn
                                ? 'ತಿದ್ದುಪಡಿ ಪ್ರಕಟಿಸಲು ಮುಖ್ಯ ಸಂಪಾದಕರ ಅನುಮತಿ ಅಗತ್ಯ'
                                : 'Requires Chief Editor / article.publish permission'
                              : undefined
                          }
                        >
                          📢 {isKn ? 'ತಿದ್ದುಪಡಿ ಪ್ರಕಟಿಸಿ' : 'Publish'}
                        </button>
                      )}

                      {isPublished && (
                        <button
                          type="button"
                          disabled={!canPublish}
                          onClick={() => {
                            setRetractTarget(corr);
                            setRetractReason('');
                          }}
                          className="px-2.5 py-1 text-xs font-bold text-red-700 hover:bg-red-50 border border-red-200 disabled:opacity-40 rounded-md transition-colors"
                          title={
                            !canPublish
                              ? isKn
                                ? 'ಹಿಂಪಡೆಯಲು ಮುಖ್ಯ ಸಂಪಾದಕರ ಅನುಮತಿ ಅಗತ್ಯ'
                                : 'Requires Chief Editor permission'
                              : undefined
                          }
                        >
                          🚫 {isKn ? 'ಹಿಂಪಡೆಯಿರಿ' : 'Retract'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-gray-100 flex items-center justify-between bg-gray-50">
          <div className="text-[11px] text-gray-500">
            {isKn ? 'ವಾರ್ತಾ ಸಂಪಾದಕೀಯ ಪಾರದರ್ಶಕತೆ ನೀತಿ' : 'Vartha Editorial Transparency Policy'}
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

      {/* CREATE / EDIT FORM MODAL */}
      {isFormOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="form-dialog-title"
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/70 p-4 overflow-y-auto"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-100 space-y-4 my-auto">
            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
              <h4 id="form-dialog-title" className="text-base font-bold text-gray-900">
                {editingCorrection
                  ? isKn
                    ? 'ತಿದ್ದುಪಡಿ ಕರಡನ್ನು ಸಂಪಾದಿಸಿ'
                    : 'Edit Correction Draft'
                  : isKn
                  ? 'ಹೊಸ ತಿದ್ದುಪಡಿ ಸೇರಿಸಿ'
                  : 'Add New Editorial Correction'}
              </h4>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="text-gray-400 hover:text-gray-700"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  {isKn ? 'ತಿದ್ದುಪಡಿ ಶೀರ್ಷಿಕೆ (Kannada Title) *' : 'Title (Kannada) *'}
                </label>
                <input
                  type="text"
                  value={formTitleKn}
                  onChange={(e) => setFormTitleKn(e.target.value)}
                  placeholder="ತಿದ್ದುಪಡಿ"
                  className="w-full p-2.5 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 font-sans"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  {isKn ? 'ತಿದ್ದುಪಡಿಯ ವಿವರಣೆ (Kannada Correction Notice) *' : 'Correction Notice (Kannada) *'}
                </label>
                <textarea
                  rows={4}
                  value={formTextKn}
                  onChange={(e) => setFormTextKn(e.target.value)}
                  placeholder={
                    isKn
                      ? 'ಉದಾಹರಣೆಗೆ: ಈ ಲೇಖನದ ಹಿಂದಿನ ಆವೃತ್ತಿಯಲ್ಲಿ ದಿನಾಂಕವನ್ನು ತಪ್ಪಾಗಿ ನಮೂದಿಸಲಾಗಿತ್ತು. ಕಾರ್ಯಕ್ರಮವು ಸೆಪ್ಟೆಂಬರ್ 15 ರಂದು ನಡೆಯಲಿದೆ...'
                      : 'e.g. An earlier version incorrectly reported the event date. The event will take place on September 15...'
                  }
                  className="w-full p-3 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 font-sans leading-relaxed"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    {isKn ? 'ಬಾಧಿತ ಕ್ಷೇತ್ರ (Affected Field)' : 'Affected Field'}
                  </label>
                  <select
                    value={formAffectedField}
                    onChange={(e) => setFormAffectedField(e.target.value)}
                    className="w-full p-2 text-xs border border-gray-300 rounded-lg bg-white"
                  >
                    {AFFECTED_FIELDS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {isKn ? f.labelKn : f.labelEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    {isKn ? 'ಸಂಬಂಧಿತ ಆವೃತ್ತಿ (Version)' : 'Related Version'}
                  </label>
                  <select
                    value={formVersionNumber}
                    onChange={(e) =>
                      setFormVersionNumber(e.target.value ? Number(e.target.value) : '')
                    }
                    className="w-full p-2 text-xs border border-gray-300 rounded-lg bg-white font-mono"
                  >
                    <option value="">{isKn ? '-- ಸಾಮಾನ್ಯ / ಪ್ರಸ್ತುತ --' : '-- General / Current --'}</option>
                    {versions.map((v) => (
                      <option key={v.id} value={v.version_number}>
                        v{v.version_number}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">
                  {isKn ? 'ಇಂಗ್ಲಿಷ್ ವಿವರಣೆ (ಐಚ್ಛಿಕ - English Translation)' : 'English Notice (Optional)'}
                </label>
                <textarea
                  rows={2}
                  value={formTextEn}
                  onChange={(e) => setFormTextEn(e.target.value)}
                  placeholder="Optional English correction text..."
                  className="w-full p-2 text-xs border border-gray-300 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold hover:bg-gray-50"
                >
                  {isKn ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !formTextKn.trim()}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors shadow-xs flex items-center gap-1.5"
                >
                  {isSubmitting && <span className="animate-spin">⟳</span>}
                  <span>
                    {editingCorrection
                      ? isKn
                        ? 'ಕರಡು ನವೀಕರಿಸಿ'
                        : 'Update Draft'
                      : isKn
                      ? 'ಕರಡು ಉಳಿಸಿ'
                      : 'Save Draft'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PUBLISH CONFIRMATION DIALOG */}
      {publishTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="publish-dialog-title"
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/70 p-4"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 bg-emerald-500 rounded-full" />
              <h4 id="publish-dialog-title" className="text-base font-bold text-gray-900">
                {isKn ? 'ತಿದ್ದುಪಡಿಯನ್ನು ಪ್ರಕಟಿಸಿ' : 'Publish Editorial Correction'}
              </h4>
            </div>

            <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs text-emerald-900 leading-relaxed">
              <strong>{isKn ? 'ಸಾರ್ವಜನಿಕ ಪ್ರದರ್ಶನ ಸೂಚನೆ:' : 'Public Display Notice:'}</strong>{' '}
              {isKn
                ? 'ಈ ತಿದ್ದುಪಡಿಯನ್ನು ಪ್ರಕಟಿಸಿದರೆ, ಸಾರ್ವಜನಿಕ ಲೇಖನ ಪುಟದಲ್ಲಿ ಇದು ತಕ್ಷಣವೇ ಓದುಗರಿಗೆ ಗೋಚರಿಸುತ್ತದೆ.'
                : 'Publishing this correction will immediately make it visible to readers on the live article page.'}
            </div>

            <div className="text-xs text-gray-700 bg-gray-50 p-2.5 rounded-lg border border-gray-200">
              <span className="font-bold block mb-1">{publishTarget.title_kn}:</span>
              <p className="italic">{publishTarget.correction_text_kn}</p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                disabled={isPublishing}
                onClick={() => setPublishTarget(null)}
                className="px-4 py-2 border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-lg text-xs font-semibold"
              >
                {isKn ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
              </button>

              <button
                type="button"
                disabled={isPublishing}
                onClick={handlePublishCorrection}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors shadow-xs flex items-center gap-1.5"
              >
                {isPublishing && <span className="animate-spin">⟳</span>}
                <span>{isKn ? 'ಹೌದು, ಪ್ರಕಟಿಸಿ' : 'Confirm & Publish'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RETRACT CONFIRMATION DIALOG */}
      {retractTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="retract-dialog-title"
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/70 p-4"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 bg-red-500 rounded-full" />
              <h4 id="retract-dialog-title" className="text-base font-bold text-gray-900">
                {isKn ? 'ತಿದ್ದುಪಡಿಯನ್ನು ಹಿಂಪಡೆಯಿರಿ' : 'Retract Editorial Correction'}
              </h4>
            </div>

            <div className="p-3 bg-red-50 rounded-xl border border-red-200 text-xs text-red-900 leading-relaxed">
              <strong>{isKn ? 'ಮುಖ್ಯ ಸೂಚನೆ:' : 'Notice:'}</strong>{' '}
              {isKn
                ? 'ಈ ತಿದ್ದುಪಡಿಯನ್ನು ಹಿಂಪಡೆದರೆ, ಇದು ಸಾರ್ವಜನಿಕ ಲೇಖನ ಪುಟದಿಂದ ತಕ್ಷಣವೇ ತೆಗೆದುಹಾಕಲ್ಪಡುತ್ತದೆ ಮತ್ತು ಆಂತರಿಕವಾಗಿ ಹಿಂಪಡೆಯಲಾದ ಸ್ಥಿತಿಗೆ ವರ್ಗಾಯಿಸಲ್ಪಡುತ್ತದೆ.'
                : 'This will remove the correction notice from the public article page and mark it as retracted internally.'}
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                {isKn ? 'ಹಿಂಪಡೆಯುವಿಕೆಯ ಕಾರಣ (Retraction Reason)' : 'Retraction Reason'}
              </label>
              <textarea
                rows={2}
                value={retractReason}
                onChange={(e) => setRetractReason(e.target.value)}
                placeholder={
                  isKn
                    ? 'ಹಿಂಪಡೆಯುವಿಕೆಯ ಆಂತರಿಕ ಕಾರಣ...'
                    : 'Reason for retracting this correction notice...'
                }
                className="w-full p-2.5 text-xs border border-gray-300 rounded-lg"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                disabled={isRetracting}
                onClick={() => setRetractTarget(null)}
                className="px-4 py-2 border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-lg text-xs font-semibold"
              >
                {isKn ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
              </button>

              <button
                type="button"
                disabled={isRetracting}
                onClick={handleRetractCorrection}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors shadow-xs flex items-center gap-1.5"
              >
                {isRetracting && <span className="animate-spin">⟳</span>}
                <span>{isKn ? 'ಹಿಂಪಡೆಯಿರಿ' : 'Confirm Retraction'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

