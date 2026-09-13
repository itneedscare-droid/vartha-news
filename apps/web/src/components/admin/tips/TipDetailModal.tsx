'use client';

import React, { useState, useEffect } from 'react';
import {
  getAdminTipByIdAction,
  updateTipStatusAction,
  assignTipAction,
  convertTipToArticleDraftAction,
  type AdminTip,
  type TipStatus,
  type AssignableStaff,
} from '@/lib/cms/tips';
import Link from 'next/link';

interface TipDetailModalProps {
  tipId: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  staffList: AssignableStaff[];
  canReview: boolean;
  canAssign: boolean;
  locale: string;
}

export function TipDetailModal({
  tipId,
  isOpen,
  onClose,
  onSuccess,
  staffList,
  canReview,
  canAssign,
  locale,
}: TipDetailModalProps) {
  const isKn = locale !== 'en';

  const [tip, setTip] = useState<AdminTip | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Workflow form states
  const [status, setStatus] = useState<TipStatus>('submitted');
  const [reason, setReason] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [assignedTo, setAssignedTo] = useState<string>('');
  const [convertedArticleId, setConvertedArticleId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !tipId) return;

    let mounted = true;
    setLoading(true);
    setError(null);

    getAdminTipByIdAction(tipId)
      .then((res) => {
        if (mounted) {
          setTip(res);
          setStatus(res.status);
          setAdminNotes(res.admin_notes || '');
          setReason(res.rejection_reason || '');
          setAssignedTo(res.assigned_to || '');
          setConvertedArticleId(res.converted_article_id || null);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (mounted) {
          setError(err.message || 'Failed to load tip details');
          setLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [isOpen, tipId]);

  if (!isOpen) return null;

  const handleStatusUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tip) return;
    setError(null);

    if ((status === 'rejected' || status === 'needs_more_info') && !reason.trim()) {
      setError(
        isKn
          ? 'ಸ್ಥಿತಿಯನ್ನು ಬದಲಾಯಿಸಲು ಕಾರಣವನ್ನು ನಮೂದಿಸುವುದು ಕಡ್ಡಾಯವಾಗಿದೆ'
          : `A clear reason is required for status '${status}'`
      );
      return;
    }

    setActionLoading(true);
    try {
      const updated = await updateTipStatusAction(tip.id, status, reason, adminNotes);
      setTip(updated);
      onSuccess();
    } catch (err: any) {
      setError(err.message || 'Failed to update status');
    } finally {
      setActionLoading(false);
    }
  };

  const handleAssignmentChange = async (newAssignee: string) => {
    if (!tip) return;
    setError(null);
    setActionLoading(true);
    try {
      const updated = await assignTipAction(tip.id, newAssignee || null);
      setTip(updated);
      setAssignedTo(newAssignee || '');
      onSuccess();
    } catch (err: any) {
      setError(err.message || 'Failed to assign staff');
    } finally {
      setActionLoading(false);
    }
  };

  const handleConvertToDraft = async () => {
    if (!tip) return;
    if (
      !confirm(
        isKn
          ? 'ಈ ಸುಳಿವನ್ನು ಅಪ್ರಕಟಿತ ಕರಡು ಲೇಖನವಾಗಿ ಪರಿವರ್ತಿಸುವುದೇ? (ಇದು ನೇರವಾಗಿ ಪ್ರಕಟವಾಗುವುದಿಲ್ಲ)'
          : 'Convert this tip into an unpublished article draft? (Will not auto-publish)'
      )
    ) {
      return;
    }

    setActionLoading(true);
    setError(null);
    try {
      const res = await convertTipToArticleDraftAction(tip.id);
      setConvertedArticleId(res.articleId);
      // Reload tip data
      const updated = await getAdminTipByIdAction(tip.id);
      setTip(updated);
      onSuccess();
    } catch (err: any) {
      setError(err.message || 'Failed to convert tip');
    } finally {
      setActionLoading(false);
    }
  };

  const getUrgencyBadge = (urgency?: string | null) => {
    if (!urgency || urgency === 'normal') return null;
    if (urgency === 'urgent') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300 animate-pulse">
          <span className="w-2 h-2 rounded-full bg-red-600"></span>
          {isKn ? 'ಅತಿಮುಖ್ಯ (Urgent)' : 'Urgent'}
        </span>
      );
    }
    if (urgency === 'high') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
          {isKn ? 'ಹೆಚ್ಚಿನ ಆದ್ಯತೆ' : 'High Priority'}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
        {isKn ? 'ಸಾಮಾನ್ಯ' : 'Normal'}
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6">
      <div className="relative bg-white dark:bg-zinc-900 rounded-2xl max-w-4xl w-full p-6 shadow-2xl border border-zinc-200 dark:border-zinc-800 animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between pb-4 border-b border-zinc-100 dark:border-zinc-800">
          <div>
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <span className="font-mono font-bold text-xs px-2.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700">
                {tip?.reference_code || '...'}
              </span>
              {tip && getUrgencyBadge(tip.urgency)}
              {tip?.is_anonymous ? (
                <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                  {isKn ? 'ಅನಾಮಧೇಯ ಸಲ್ಲಿಕೆ' : 'Anonymous'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                  {isKn ? 'ಹೆಸರು ದಾಖಲಿತ' : 'Identified Submitter'}
                </span>
              )}
            </div>
            <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              {tip?.headline_kn || tip?.headline_en || (isKn ? 'ಸುದ್ದಿ ಸುಳಿವು ವಿವರ' : 'Citizen Tip Details')}
            </h3>
            {tip?.headline_en && tip?.headline_kn && (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                {tip.headline_en}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Modal Scrollable Content */}
        <div className="flex-1 overflow-y-auto py-6 space-y-6 pr-1">
          {loading && (
            <div className="flex flex-col items-center justify-center py-12 text-zinc-500">
              <div className="w-8 h-8 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mb-3"></div>
              <p className="text-sm">{isKn ? 'ವಿವರಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ...' : 'Loading tip details...'}</p>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-sm">
              <p className="font-semibold">{isKn ? 'ದೋಷ' : 'Error'}</p>
              <p className="text-xs mt-1">{error}</p>
            </div>
          )}

          {!loading && tip && (
            <>
              {/* Converted Banner if already converted */}
              {convertedArticleId && (
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between flex-wrap gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-emerald-600 text-lg">✓</span>
                    <span className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">
                      {isKn ? 'ಈ ಸುಳಿವನ್ನು ಕರಡು ಲೇಖನವಾಗಿ ಪರಿವರ್ತಿಸಲಾಗಿದೆ' : 'Converted to Article Draft'}
                    </span>
                  </div>
                  <Link
                    href={`/${locale}/admin/articles/${convertedArticleId}/edit`}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors"
                  >
                    {isKn ? 'ಕರಡು ಲೇಖನವನ್ನು ವೀಕ್ಷಿಸಿ / ಸಂಪಾದಿಸಿ →' : 'View / Edit Draft →'}
                  </Link>
                </div>
              )}

              {/* Main Content Layout (2 columns on md+) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Left Column: Description, Location, Attachments */}
                <div className="md:col-span-2 space-y-6">
                  {/* Tip Body */}
                  <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950/40 border border-zinc-200 dark:border-zinc-800 space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      {isKn ? 'ವಿವರಣೆ / ಮಾಹಿತಿ' : 'Description'}
                    </h4>
                    <p className="text-sm text-zinc-900 dark:text-zinc-100 whitespace-pre-wrap leading-relaxed">
                      {tip.description_kn || tip.description_en || (isKn ? 'ವಿವರಣೆ ಇಲ್ಲ' : 'No description')}
                    </p>
                    {tip.description_en && tip.description_kn && (
                      <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800">
                        <span className="text-xs text-zinc-400">{isKn ? 'ಇಂಗ್ಲಿಷ್ ಅನುವಾದ:' : 'English:'}</span>
                        <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-0.5 whitespace-pre-wrap">
                          {tip.description_en}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Location & Coordinates */}
                  {tip.location_text && (
                    <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 shrink-0">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                        </svg>
                      </div>
                      <div>
                        <span className="text-xs text-zinc-400">{isKn ? 'ಸ್ಥಳ' : 'Location'}</span>
                        <div className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                          {tip.location_text}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Private Attachments (Accessible via secure signed URLs) */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      {isKn ? 'ಲಗತ್ತುಗಳು / ಸಾಕ್ಷ್ಯಚಿತ್ರಗಳು' : 'Attachments & Evidence'}
                    </h4>

                    {(!tip.attachments || tip.attachments.length === 0) ? (
                      <p className="text-xs text-zinc-400 italic">
                        {isKn ? 'ಯಾವುದೇ ಮೀಡಿಯಾ ಲಗತ್ತಿಸಿಲ್ಲ' : 'No attachments uploaded'}
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {tip.attachments.map((att) => (
                          <div
                            key={att.id}
                            className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/40 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0 flex items-center gap-2.5">
                              <span className="text-xl">📎</span>
                              <div className="truncate">
                                <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                                  {att.file_name}
                                </p>
                                <p className="text-[11px] text-zinc-400">
                                  {att.file_size ? `${Math.round(att.file_size / 1024)} KB` : att.file_type}
                                </p>
                              </div>
                            </div>
                            {att.signed_url ? (
                              <a
                                href={att.signed_url}
                                target="_blank"
                                rel="noreferrer"
                                className="px-2.5 py-1 rounded-lg text-xs font-semibold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300 hover:bg-emerald-100 shrink-0"
                              >
                                {isKn ? 'ವೀಕ್ಷಿಸಿ' : 'View'}
                              </a>
                            ) : (
                              <span className="text-xs text-zinc-400 italic shrink-0">
                                {isKn ? 'ಅಲಭ್ಯ' : 'Expired'}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Column: Submitter info, Assignment, Workflow Actions */}
                <div className="space-y-6">
                  {/* Submitter Box */}
                  <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40 space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      {isKn ? 'ಸಲ್ಲಿಸಿದವರ ಮಾಹಿತಿ' : 'Submitter Info'}
                    </h4>
                    {tip.is_anonymous ? (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 italic">
                        {isKn
                          ? 'ಅನಾಮಧೇಯ ಸಲ್ಲಿಕೆ: ಗೌಪ್ಯತೆಯ ಕಾರಣಕ್ಕಾಗಿ ಗುರುತು ದಾಖಲಿಸಿಲ್ಲ.'
                          : 'Anonymous submission: Contact details withheld for privacy.'}
                      </p>
                    ) : (
                      <div className="space-y-1 text-xs">
                        {tip.submitter_name && (
                          <div>
                            <span className="text-zinc-400">{isKn ? 'ಹೆಸರು:' : 'Name:'}</span>{' '}
                            <span className="font-semibold text-zinc-800 dark:text-zinc-200">{tip.submitter_name}</span>
                          </div>
                        )}
                        {tip.submitter_phone && (
                          <div>
                            <span className="text-zinc-400">{isKn ? 'ದೂರವಾಣಿ:' : 'Phone:'}</span>{' '}
                            <span className="font-mono text-zinc-800 dark:text-zinc-200">{tip.submitter_phone}</span>
                          </div>
                        )}
                        {tip.submitter_email && (
                          <div>
                            <span className="text-zinc-400">{isKn ? 'ಇಮೇಲ್:' : 'Email:'}</span>{' '}
                            <span className="font-mono text-zinc-800 dark:text-zinc-200">{tip.submitter_email}</span>
                          </div>
                        )}
                      </div>
                    )}
                    <div className="text-[11px] text-zinc-400 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                      {isKn ? 'ಸಲ್ಲಿಸಿದ ಸಮಯ:' : 'Submitted:'} {new Date(tip.submitted_at).toLocaleString()}
                    </div>
                  </div>

                  {/* Staff Assignment */}
                  {canAssign && (
                    <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2">
                      <label className="block text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        {isKn ? 'ಸಿಬ್ಬಂದಿ ನಿಯೋಜನೆ' : 'Assign Staff'}
                      </label>
                      <select
                        value={assignedTo}
                        onChange={(e) => handleAssignmentChange(e.target.value)}
                        disabled={actionLoading}
                        className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      >
                        <option value="">{isKn ? '-- ಯಾರೂ ಇಲ್ಲ (Unassigned) --' : '-- Unassigned --'}</option>
                        {staffList.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.full_name} ({s.role})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Review & Status Action Form */}
                  {canReview && (
                    <form onSubmit={handleStatusUpdate} className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        {isKn ? 'ಪರಿಶೀಲನೆ & ಸ್ಥಿತಿ ನಿರ್ವಹಣೆ' : 'Triage Review'}
                      </h4>

                      <div>
                        <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          {isKn ? 'ಸ್ಥಿತಿ ಬದಲಾಯಿಸಿ' : 'Change Status'}
                        </label>
                        <select
                          value={status}
                          onChange={(e) => setStatus(e.target.value as TipStatus)}
                          disabled={actionLoading}
                          className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        >
                          <option value="submitted">{isKn ? 'ಸಲ್ಲಿಕೆಯಾಗಿದೆ (Submitted)' : 'Submitted'}</option>
                          <option value="under_review">{isKn ? 'ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ (Under Review)' : 'Under Review'}</option>
                          <option value="needs_more_info">{isKn ? 'ಹೆಚ್ಚಿನ ಮಾಹಿತಿ ಅಗತ್ಯವಿದೆ (Needs More Info)' : 'Needs More Info'}</option>
                          <option value="accepted">{isKn ? 'ಸ್ವೀಕರಿಸಲಾಗಿದೆ (Accepted)' : 'Accepted'}</option>
                          <option value="rejected">{isKn ? 'ತಿರಸ್ಕರಿಸಲಾಗಿದೆ (Rejected)' : 'Rejected'}</option>
                          <option value="archived">{isKn ? 'ಸಂಗ್ರಹಿತ (Archived)' : 'Archived'}</option>
                        </select>
                      </div>

                      {/* Reason required when rejected or needs_more_info */}
                      {(status === 'rejected' || status === 'needs_more_info') && (
                        <div>
                          <label className="block text-xs font-semibold text-red-600 dark:text-red-400 mb-1">
                            {isKn ? 'ಕಾರಣ (ಕಡ್ಡಾಯ) *' : 'Reason (Mandatory) *'}
                          </label>
                          <textarea
                            required
                            rows={2}
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder={isKn ? 'ತಿರಸ್ಕಾರ ಅಥವಾ ಹೆಚ್ಚಿನ ಮಾಹಿತಿಗೆ ಕಾರಣ ನಮೂದಿಸಿ' : 'Specify reason'}
                            className="w-full px-3 py-2 rounded-lg border border-red-200 dark:border-red-800 bg-red-50/50 dark:bg-red-950/30 text-zinc-900 dark:text-zinc-100 text-xs focus:outline-none focus:ring-2 focus:ring-red-500"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                          {isKn ? 'ಆಂತರಿಕ ಟಿಪ್ಪಣಿಗಳು (Editorial Notes)' : 'Internal Notes'}
                        </label>
                        <textarea
                          rows={2}
                          value={adminNotes}
                          onChange={(e) => setAdminNotes(e.target.value)}
                          placeholder={isKn ? 'ಸಂಪಾದಕೀಯ ಸಿಬ್ಬಂದಿಗೆ ಆಂತರಿಕ ಟಿಪ್ಪಣಿ' : 'Editorial notes'}
                          className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={actionLoading}
                        className="w-full py-2 rounded-lg text-xs font-semibold text-white bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 transition-colors disabled:opacity-50"
                      >
                        {actionLoading
                          ? isKn
                            ? 'ನವೀಕರಿಸಲಾಗುತ್ತಿದೆ...'
                            : 'Updating...'
                          : isKn
                          ? 'ಸ್ಥಿತಿ ನವೀಕರಿಸಿ'
                          : 'Update Status'}
                      </button>
                    </form>
                  )}

                  {/* Convert to Article Draft Action */}
                  {canReview && !convertedArticleId && (
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={handleConvertToDraft}
                        disabled={actionLoading}
                        className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 shadow-md shadow-emerald-600/20 transition-all flex items-center justify-center gap-2"
                      >
                        <span>✍️</span>
                        {isKn ? 'ಕರಡು ಲೇಖನವಾಗಿ ಪರಿವರ್ತಿಸಿ' : 'Convert to Article Draft'}
                      </button>
                      <p className="text-[11px] text-zinc-400 text-center mt-1.5">
                        {isKn
                          ? 'ಇದು ಕರಡನ್ನು ಮಾತ್ರ ರಚಿಸುತ್ತದೆ; ನೇರವಾಗಿ ಪ್ರಕಟವಾಗುವುದಿಲ್ಲ.'
                          : 'Creates an unpublished draft; never publishes automatically.'}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end pt-4 border-t border-zinc-100 dark:border-zinc-800">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-sm font-semibold text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
          >
            {isKn ? 'ಮುಚ್ಚಿ' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
