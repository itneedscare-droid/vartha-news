'use client';

import React, { useState, useEffect } from 'react';
import {
  savePollAction,
  type AdminPoll,
  type SavePollInput,
  type PollStatus,
} from '@/lib/cms/polls';

interface PollFormModalProps {
  poll: AdminPoll | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  locale: string;
}

export function PollFormModal({
  poll,
  isOpen,
  onClose,
  onSuccess,
  locale,
}: PollFormModalProps) {
  const isKn = locale !== 'en';

  const [questionKn, setQuestionKn] = useState('');
  const [questionEn, setQuestionEn] = useState('');
  const [descKn, setDescKn] = useState('');
  const [descEn, setDescEn] = useState('');
  const [status, setStatus] = useState<PollStatus>('draft');
  const [isActive, setIsActive] = useState(false);
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [showResultsBefore, setShowResultsBefore] = useState(false);
  const [showResultsAfter, setShowResultsAfter] = useState(true);
  const [options, setOptions] = useState<
    Array<{ id?: string; label_kn: string; label_en: string; sort_order: number; is_active: boolean }>
  >([
    { label_kn: '', label_en: '', sort_order: 0, is_active: true },
    { label_kn: '', label_en: '', sort_order: 1, is_active: true },
  ]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Initialize or reset form values
  useEffect(() => {
    if (!isOpen) return;

    if (poll) {
      setQuestionKn(poll.question_kn || '');
      setQuestionEn(poll.question_en || '');
      setDescKn(poll.description_kn || '');
      setDescEn(poll.description_en || '');
      setStatus(poll.status || 'draft');
      setIsActive(Boolean(poll.is_active));
      setStartsAt(poll.starts_at ? new Date(poll.starts_at).toISOString().slice(0, 16) : '');
      setEndsAt(poll.ends_at ? new Date(poll.ends_at).toISOString().slice(0, 16) : '');
      setShowResultsBefore(Boolean(poll.show_results_before_vote));
      setShowResultsAfter(poll.show_results_after_vote !== false);

      if (poll.options && poll.options.length > 0) {
        setOptions(
          poll.options.map((o, idx) => ({
            id: o.id,
            label_kn: o.label_kn || '',
            label_en: o.label_en || '',
            sort_order: o.sort_order ?? idx,
            is_active: o.is_active !== false,
          }))
        );
      } else {
        setOptions([
          { label_kn: '', label_en: '', sort_order: 0, is_active: true },
          { label_kn: '', label_en: '', sort_order: 1, is_active: true },
        ]);
      }
    } else {
      // New Poll Defaults
      setQuestionKn('');
      setQuestionEn('');
      setDescKn('');
      setDescEn('');
      setStatus('draft');
      setIsActive(false);
      setStartsAt('');
      setEndsAt('');
      setShowResultsBefore(false);
      setShowResultsAfter(true);
      setOptions([
        { label_kn: '', label_en: '', sort_order: 0, is_active: true },
        { label_kn: '', label_en: '', sort_order: 1, is_active: true },
      ]);
    }
    setError(null);
  }, [isOpen, poll]);

  if (!isOpen) return null;

  const handleAddOption = () => {
    setOptions((prev) => [
      ...prev,
      { label_kn: '', label_en: '', sort_order: prev.length, is_active: true },
    ]);
  };

  const handleRemoveOption = (index: number) => {
    if (options.length <= 2) {
      setError(isKn ? 'ಕನಿಷ್ಠ 2 ಆಯ್ಕೆಗಳು ಕಡ್ಡಾಯವಾಗಿರಬೇಕು' : 'A minimum of 2 options is required');
      return;
    }
    setOptions((prev) => prev.filter((_, i) => i !== index));
  };

  const handleMoveOption = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= options.length) return;

    setOptions((prev) => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[targetIndex];
      copy[targetIndex] = temp;
      return copy.map((o, i) => ({ ...o, sort_order: i }));
    });
  };

  const handleOptionChange = (
    index: number,
    field: 'label_kn' | 'label_en' | 'is_active',
    value: any
  ) => {
    setOptions((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Validate Kannada question
    if (!questionKn.trim()) {
      setError(isKn ? 'ಕನ್ನಡದಲ್ಲಿ ಪ್ರಶ್ನೆಯನ್ನು ನಮೂದಿಸುವುದು ಕಡ್ಡಾಯವಾಗಿದೆ' : 'Poll question in Kannada is required');
      return;
    }

    // Validate options count and labels
    if (options.length < 2) {
      setError(isKn ? 'ಕನಿಷ್ಠ 2 ಆಯ್ಕೆಗಳು ಅಗತ್ಯವಾಗಿವೆ' : 'At least 2 options are required');
      return;
    }

    for (let i = 0; i < options.length; i++) {
      if (!options[i].label_kn.trim()) {
        setError(
          isKn
            ? `ಆಯ್ಕೆ ${i + 1} ಕ್ಕೆ ಕನ್ನಡ ಲೇಬಲ್ ಕಡ್ಡಾಯವಾಗಿದೆ`
            : `Option ${i + 1} requires a Kannada label`
        );
        return;
      }
    }

    // Date validation
    if (startsAt && endsAt) {
      const startMs = new Date(startsAt).getTime();
      const endMs = new Date(endsAt).getTime();
      if (endMs <= startMs) {
        setError(isKn ? 'ಅಂತ್ಯ ದಿನಾಂಕವು ಪ್ರಾರಂಭ ದಿನಾಂಕಕ್ಕಿಂತ ನಂತರದ್ದಾಗಿರಬೇಕು' : 'End date must be after start date');
        return;
      }
    }

    setSaving(true);
    try {
      const payload: SavePollInput = {
        id: poll?.id,
        question_kn: questionKn.trim(),
        question_en: questionEn.trim() || null,
        description_kn: descKn.trim() || null,
        description_en: descEn.trim() || null,
        status,
        is_active: isActive,
        starts_at: startsAt ? new Date(startsAt).toISOString() : null,
        ends_at: endsAt ? new Date(endsAt).toISOString() : null,
        show_results_before_vote: showResultsBefore,
        show_results_after_vote: showResultsAfter,
        options: options.map((o, idx) => ({
          id: o.id,
          label_kn: o.label_kn.trim(),
          label_en: o.label_en?.trim() || null,
          sort_order: idx,
          is_active: o.is_active,
        })),
      };

      await savePollAction(payload);
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save poll');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6">
      <div className="relative bg-white dark:bg-zinc-900 rounded-2xl max-w-3xl w-full p-6 shadow-2xl border border-zinc-200 dark:border-zinc-800 animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-zinc-100 dark:border-zinc-800">
          <div>
            <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              {poll
                ? isKn
                  ? 'ಸಮೀಕ್ಷೆ ಸಂಪಾದಿಸಿ'
                  : 'Edit Poll'
                : isKn
                ? 'ಹೊಸ ಸಮೀಕ್ಷೆ ರಚಿಸಿ'
                : 'Create New Poll'}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              {isKn ? 'ಜನಮತ ಸಮೀಕ್ಷೆಯ ವಿವರಗಳು ಮತ್ತು ಆಯ್ಕೆಗಳನ್ನು ಹೊಂದಿಸಿ' : 'Configure poll questions and options'}
            </p>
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

        {/* Scrollable Form Body */}
        <form id="poll-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto py-6 space-y-6 pr-1">
          {error && (
            <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-sm">
              <p className="font-semibold">{isKn ? 'ದೋಷ ಸಂಭವಿಸಿದೆ' : 'Validation Error'}</p>
              <p className="text-xs mt-1">{error}</p>
            </div>
          )}

          {/* Section 1: Questions */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              {isKn ? '1. ಸಮೀಕ್ಷೆಯ ಪ್ರಶ್ನೆ' : '1. Poll Questions'}
            </h4>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {isKn ? 'ಪ್ರಶ್ನೆ (ಕನ್ನಡ) *' : 'Question (Kannada) *'}
              </label>
              <input
                type="text"
                required
                value={questionKn}
                onChange={(e) => setQuestionKn(e.target.value)}
                placeholder={isKn ? 'ಉದಾಹರಣೆ: ಮಡಿಕೇರಿ ಪ್ರವಾಸೋದ್ಯಮ ಅಭಿವೃದ್ಧಿಗೆ ನಿಮ್ಮ ಆದ್ಯತೆ ಏನು?' : 'e.g. Question in Kannada'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {isKn ? 'ಪ್ರಶ್ನೆ (ಇಂಗ್ಲಿಷ್) - ಐಚ್ಛಿಕ' : 'Question (English) - Optional'}
              </label>
              <input
                type="text"
                value={questionEn}
                onChange={(e) => setQuestionEn(e.target.value)}
                placeholder="e.g. What is your top priority for Madikeri tourism development?"
                className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  {isKn ? 'ವಿವರಣೆ (ಕನ್ನಡ)' : 'Description (Kannada)'}
                </label>
                <textarea
                  rows={2}
                  value={descKn}
                  onChange={(e) => setDescKn(e.target.value)}
                  placeholder={isKn ? 'ಹೆಚ್ಚುವರಿ ಮಾಹಿತಿ ಅಥವಾ ಸೂಚನೆಗಳು' : 'Additional context'}
                  className="w-full px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  {isKn ? 'ವಿವರಣೆ (ಇಂಗ್ಲಿಷ್)' : 'Description (English)'}
                </label>
                <textarea
                  rows={2}
                  value={descEn}
                  onChange={(e) => setDescEn(e.target.value)}
                  placeholder="Additional context in English"
                  className="w-full px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Poll Options */}
          <div className="space-y-4 pt-2 border-t border-zinc-100 dark:border-zinc-800">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                {isKn ? '2. ಮತದಾನದ ಆಯ್ಕೆಗಳು (ಕನಿಷ್ಠ 2)' : '2. Poll Options (Min 2)'}
              </h4>
              <button
                type="button"
                onClick={handleAddOption}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-900 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
                </svg>
                {isKn ? 'ಆಯ್ಕೆ ಸೇರಿಸಿ' : 'Add Option'}
              </button>
            </div>

            <div className="space-y-3">
              {options.map((opt, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40 flex flex-col sm:flex-row items-start sm:items-center gap-3"
                >
                  <span className="w-6 h-6 flex items-center justify-center rounded-full bg-zinc-200 dark:bg-zinc-800 text-xs font-bold text-zinc-700 dark:text-zinc-300 shrink-0">
                    {idx + 1}
                  </span>

                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2 w-full">
                    <input
                      type="text"
                      required
                      value={opt.label_kn}
                      onChange={(e) => handleOptionChange(idx, 'label_kn', e.target.value)}
                      placeholder={isKn ? `ಆಯ್ಕೆ ${idx + 1} (ಕನ್ನಡ) *` : `Option ${idx + 1} (Kannada) *`}
                      className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <input
                      type="text"
                      value={opt.label_en}
                      onChange={(e) => handleOptionChange(idx, 'label_en', e.target.value)}
                      placeholder={`Option ${idx + 1} (English)`}
                      className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  {/* Ordering and remove actions */}
                  <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveOption(idx, 'up')}
                      className="p-1 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 disabled:opacity-30"
                      title={isKn ? 'ಮೇಲಕ್ಕೆ ಸರಿಸಿ' : 'Move Up'}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 15l7-7 7 7" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      disabled={idx === options.length - 1}
                      onClick={() => handleMoveOption(idx, 'down')}
                      className="p-1 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 disabled:opacity-30"
                      title={isKn ? 'ಕೆಳಕ್ಕೆ ಸರಿಸಿ' : 'Move Down'}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      disabled={options.length <= 2}
                      onClick={() => handleRemoveOption(idx)}
                      className="p-1 rounded text-red-500 hover:text-red-700 dark:hover:text-red-400 disabled:opacity-30 ml-1"
                      title={isKn ? 'ಆಯ್ಕೆ ತೆಗೆದುಹಾಕಿ' : 'Remove Option'}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Section 3: Configuration & Scheduling */}
          <div className="space-y-4 pt-2 border-t border-zinc-100 dark:border-zinc-800">
            <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              {isKn ? '3. ವೇಳಾಪಟ್ಟಿ ಮತ್ತು ಸೆಟ್ಟಿಂಗ್‌ಗಳು' : '3. Schedule & Settings'}
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  {isKn ? 'ಪ್ರಾರಂಭ ದಿನಾಂಕ / ಸಮಯ' : 'Starts At'}
                </label>
                <input
                  type="datetime-local"
                  value={startsAt}
                  onChange={(e) => setStartsAt(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  {isKn ? 'ಮುಕ್ತಾಯ ದಿನಾಂಕ / ಸಮಯ' : 'Ends At'}
                </label>
                <input
                  type="datetime-local"
                  value={endsAt}
                  onChange={(e) => setEndsAt(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  {isKn ? 'ಸ್ಥಿತಿ' : 'Status'}
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as PollStatus)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="draft">{isKn ? 'ಕರಡು (Draft)' : 'Draft'}</option>
                  <option value="scheduled">{isKn ? 'ನಿಗದಿತ (Scheduled)' : 'Scheduled'}</option>
                  <option value="active">{isKn ? 'ಸಕ್ರಿಯ (Active)' : 'Active'}</option>
                  <option value="closed">{isKn ? 'ಮುಕ್ತಾಯ (Closed)' : 'Closed'}</option>
                  <option value="archived">{isKn ? 'ಸಂಗ್ರಹಿತ (Archived)' : 'Archived'}</option>
                </select>
              </div>

              <div className="flex items-center gap-3 pt-5">
                <input
                  type="checkbox"
                  id="is-active-toggle"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-zinc-300"
                />
                <label htmlFor="is-active-toggle" className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 cursor-pointer">
                  {isKn ? 'ತಕ್ಷಣ ಸಕ್ರಿಯಗೊಳಿಸಿ (Active)' : 'Activate Poll'}
                </label>
              </div>
            </div>

            {/* Visibility Toggles */}
            <div className="space-y-2 pt-2">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showResultsBefore}
                  onChange={(e) => setShowResultsBefore(e.target.checked)}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-zinc-300"
                />
                <span className="text-xs text-zinc-700 dark:text-zinc-300">
                  {isKn
                    ? 'ಮತದಾನ ಮಾಡುವ ಮುನ್ನ ಫಲಿತಾಂಶ ತೋರಿಸಿ (Show results before vote)'
                    : 'Show results before user casts vote'}
                </span>
              </label>

              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showResultsAfter}
                  onChange={(e) => setShowResultsAfter(e.target.checked)}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-zinc-300"
                />
                <span className="text-xs text-zinc-700 dark:text-zinc-300">
                  {isKn
                    ? 'ಮತದಾನದ ನಂತರ ಫಲಿತಾಂಶ ತೋರಿಸಿ (Show results after vote)'
                    : 'Show results after user casts vote'}
                </span>
              </label>
            </div>
          </div>
        </form>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-zinc-100 dark:border-zinc-800">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-5 py-2.5 rounded-xl text-sm font-semibold text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors disabled:opacity-50"
          >
            {isKn ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
          </button>
          <button
            type="submit"
            form="poll-form"
            disabled={saving}
            className="px-6 py-2.5 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 shadow-md shadow-emerald-600/20 transition-all disabled:opacity-50 flex items-center gap-2"
          >
            {saving && <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />}
            {saving
              ? isKn
                ? 'ಉಳಿಸಲಾಗುತ್ತಿದೆ...'
                : 'Saving...'
              : poll
              ? isKn
                ? 'ಬದಲಾವಣೆಗಳನ್ನು ಉಳಿಸಿ'
                : 'Save Changes'
              : isKn
              ? 'ಸಮೀಕ್ಷೆ ರಚಿಸಿ'
              : 'Create Poll'}
          </button>
        </div>
      </div>
    </div>
  );
}
