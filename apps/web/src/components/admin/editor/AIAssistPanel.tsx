'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import type {
  Category,
  Role,
  HeadlineSuggestion,
  SummarySuggestion,
  SEOMetadataSuggestion,
  SocialCopySuggestion,
  EditorialAiOperation,
  EditorialAiProviderMode,
  EditorialAiSuggestionsResult,
  EditorialAiProvenance,
  EditorialReviewItem,
  EditorialReviewField,
} from '@vartha/shared';
import {
  requestEditorialSuggestionsAction,
  getEditorialAIStatusAction,
} from '@/lib/cms/editorial-ai';
import { computeArticleContentHash, isSuggestionStale } from '@/lib/editorial/ai/hash';

export interface AIAssistPanelProps {
  articleId?: string;
  title: string;
  content: string;
  locale?: string;
  sourceVersion?: number;
  categories: Category[];
  currentCategoryId?: string;
  role: Role;
  existingSubtitle?: string;
  existingExcerpt?: string;
  existingSeoTitle?: string;
  existingSeoDescription?: string;
  onApplyTitle: (newTitle: string) => void;
  onApplySummary: (dek: string, excerpt: string) => void;
  onApplySeo: (seoTitle: string, seoDesc: string, keywords: string[], slug: string) => void;
  onApplySocial?: (caption: string, hashtags: string[]) => void;
  onApplyCategory?: (catId: string) => void;
  onApplyTranslation?: (translatedTitle: string, translatedPlain: string) => void;
  onAiAssisted?: (provenance: EditorialAiProvenance) => void;
}

type LegacyAIAction =
  | 'translation'
  | 'summary'
  | 'headlines'
  | 'seo'
  | 'tags'
  | 'review_warnings'
  | 'duplicate_similarity';

export function AIAssistPanel({
  articleId,
  title,
  content,
  locale = 'kn',
  sourceVersion = 1,
  categories,
  currentCategoryId,
  role,
  existingSubtitle = '',
  existingExcerpt = '',
  existingSeoTitle = '',
  existingSeoDescription = '',
  onApplyTitle,
  onApplySummary,
  onApplySeo,
  onApplySocial,
  onApplyCategory,
  onApplyTranslation,
  onAiAssisted,
}: AIAssistPanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [activeOperation, setActiveOperation] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Phase 11.5 Step 2 suggestions state
  const [editorialResult, setEditorialResult] = useState<EditorialAiSuggestionsResult | null>(null);

  // Phase 11.5 Step 3: Local session state for acknowledged review items (ephemeral human notice)
  const [acknowledgedReviewIds, setAcknowledgedReviewIds] = useState<Set<string>>(new Set());

  // Legacy Phase 5 state (kept for backward compatibility & test suites)
  const [legacyResult, setLegacyResult] = useState<any>(null);
  const [legacyAction, setLegacyAction] = useState<LegacyAIAction | null>(null);
  const [currentOutputId, setCurrentOutputId] = useState<string | null>(null);
  const [reviewStatus, setReviewStatus] = useState<string>('PENDING_REVIEW');

  // Provider status state
  const [providerStatus, setProviderStatus] = useState<{
    mode: EditorialAiProviderMode;
    model?: string;
    message?: string;
    isAvailable?: boolean;
  } | null>(null);

  // Reset all suggestions, reviews, acknowledgements, and error states when articleId changes (concurrency guard)
  useEffect(() => {
    setEditorialResult(null);
    setAcknowledgedReviewIds(new Set());
    setLegacyResult(null);
    setErrorMessage(null);
    setStatusNotice(null);
    activeRequestIdRef.current++;
  }, [articleId]);

  // Fetch provider status on mount
  useEffect(() => {
    getEditorialAIStatusAction()
      .then((status) => {
        setProviderStatus({
          mode: status.providerMode,
          model: status.model,
          isAvailable: status.isAvailable,
        });
      })
      .catch(() => {
        // Fallback to API route if server action fails
        fetch('/api/ai/status')
          .then((r) => r.json())
          .then((d) => setProviderStatus(d))
          .catch(() =>
            setProviderStatus({ mode: 'UNAVAILABLE', message: 'AI status check failed', isAvailable: false })
          );
      });
  }, []);

  // Compute live current source hash to detect stale suggestions
  const currentContentHash = useMemo(() => {
    return computeArticleContentHash(title, content, locale, existingSubtitle, existingExcerpt);
  }, [title, content, locale, existingSubtitle, existingExcerpt]);

  // Check if current editorial result is stale compared to user changes
  const isResultStale = useMemo(() => {
    if (!editorialResult || !editorialResult.sourceHash) return false;
    return isSuggestionStale(currentContentHash, editorialResult.sourceHash);
  }, [currentContentHash, editorialResult]);

  // Record AI Provenance
  const recordProvenance = (operation: EditorialAiOperation) => {
    if (onAiAssisted && editorialResult) {
      onAiAssisted({
        aiAssisted: true,
        aiOperation: operation,
        aiSourceHash: editorialResult.sourceHash,
        aiSourceVersion: editorialResult.sourceVersion,
        aiProvider: editorialResult.providerMode,
        aiModel: editorialResult.model,
        aiGeneratedAt: editorialResult.generatedAt,
      });
    }
  };

  // Safe overwrite check
  const confirmSafeApply = (existingText: string | undefined, fieldName: string): boolean => {
    if (isResultStale) {
      const proceedStale = window.confirm(
        `ಗಮನಿಸಿ: ಈ ಸಲಹೆಯನ್ನು ಲೇಖನದ ಹಿಂದಿನ ಆವೃತ್ತಿಯಿಂದ ರಚಿಸಲಾಗಿದೆ.\nWarning: This suggestion is STALE (generated from an older version of the article). Do you still want to apply it?`
      );
      if (!proceedStale) return false;
    }

    if (existingText && existingText.trim().length > 0) {
      return window.confirm(
        `${fieldName} ಕ್ಷೇತ್ರದಲ್ಲಿ ಈಗಾಗಲೇ ಮಾಹಿತಿಯಿದೆ. AI ಸಲಹೆಯೊಂದಿಗೆ ಬದಲಾಯಿಸಲು ನೀವು ಖಚಿತವಾಗಿದ್ದೀರಾ?\nThis field already contains unsaved content. Overwrite with AI suggestion?`
      );
    }

    return true;
  };

  // Toggle human acknowledgement of an editorial review item (ephemeral local state only)
  const toggleAcknowledgeReviewItem = (itemId: string) => {
    setAcknowledgedReviewIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) {
        next.delete(itemId);
      } else {
        next.add(itemId);
      }
      return next;
    });
  };

  // Focus relevant editor input without modifying any article content
  const handleFocusField = (field?: EditorialReviewField) => {
    let targetId = '';
    if (field === 'title') targetId = 'article-title-input';
    else if (field === 'subtitle' || field === 'excerpt') targetId = 'article-subtitle-input';
    else if (field === 'content') targetId = 'article-body-editor';

    if (targetId) {
      const el = document.getElementById(targetId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus?.();
      }
    }
  };

  // Category labels in Kannada and English
  const getCategoryLabel = (category: string) => {
    switch (category) {
      case 'CLAIM_VERIFICATION':
        return 'ಹಕ್ಕು / ಹೇಳಿಕೆ ಪರಿಶೀಲನೆ (Claim Verification)';
      case 'ATTRIBUTION':
        return 'ಮೂಲ ಉಲ್ಲೇಖ (Attribution)';
      case 'QUOTE':
        return 'ಉಲ್ಲೇಖ (Quote)';
      case 'NUMBER':
        return 'ಸಂಖ್ಯೆ / ಅಂಕಿ-ಅಂಶ (Number / Statistics)';
      case 'DATE_TIME':
        return 'ದಿನಾಂಕ / ಸಮಯ (Date / Time)';
      case 'NAME_ENTITY':
        return 'ವ್ಯಕ್ತಿ / ಸಂಸ್ಥೆ ಹೆಸರು (Name / Entity)';
      case 'CONTRADICTION':
        return 'ವಿರೋಧಾಭಾಸ (Contradiction)';
      case 'HEADLINE_SUPPORT':
        return 'ಶೀರ್ಷಿಕೆ ಹೊಂದಾಣಿಕೆ (Headline Support)';
      case 'LANGUAGE_CERTAINTY':
        return 'ಭಾಷಾ ನಿಖರತೆ (Language Certainty)';
      case 'CONTEXT':
        return 'ಸಂದರ್ಭ ವಿವರಣೆ (Context)';
      default:
        return category;
    }
  };

  // Field labels in Kannada and English
  const getFieldLabel = (field: string) => {
    switch (field) {
      case 'title':
        return 'ಶೀರ್ಷಿಕೆ (Title)';
      case 'content':
        return 'ಲೇಖನ (Body)';
      case 'subtitle':
        return 'ಉಪಶೀರ್ಷಿಕೆ (Subtitle)';
      case 'excerpt':
        return 'ಸಾರಾಂಶ (Excerpt)';
      default:
        return 'ಸಾಮಾನ್ಯ (General)';
    }
  };

  // Request sequence guard to prevent race conditions and out-of-order response overwrites
  const activeRequestIdRef = useRef(0);

  // Run Phase 11.5 Step 2 Editorial Suggestion
  const runEditorialSuggestion = async (operation: EditorialAiOperation) => {
    const currentRequestId = ++activeRequestIdRef.current;
    setIsLoading(true);
    setErrorMessage(null);
    setStatusNotice(null);
    setActiveOperation(operation);
    setLegacyResult(null);

    try {
      const res = await requestEditorialSuggestionsAction({
        operation,
        articleId,
        title,
        contentPlain: content,
        locale,
        subtitle: existingSubtitle,
        excerpt: existingExcerpt,
        sourceVersion,
      });

      // Discard out-of-order or stale response if another request has started
      if (currentRequestId !== activeRequestIdRef.current) return;

      if (res.error) {
        setErrorMessage(res.error);
      } else if (res.data) {
        setEditorialResult(res.data);
        setStatusNotice('ಸಲಹೆಗಳು ಯಶಸ್ವಿಯಾಗಿ ಸಿದ್ಧವಾಗಿವೆ (Suggestions ready for review)');
      }
    } catch (err: any) {
      if (currentRequestId === activeRequestIdRef.current) {
        setErrorMessage(err?.message || 'Failed to generate editorial suggestions.');
      }
    } finally {
      if (currentRequestId === activeRequestIdRef.current) {
        setIsLoading(false);
      }
    }
  };

  // Legacy runner for Phase 5 tests (translation, tags, review warnings, etc.)
  const runLegacyAI = async (jobType: LegacyAIAction, extraData: Record<string, any> = {}) => {
    const currentRequestId = ++activeRequestIdRef.current;
    setLegacyAction(jobType);
    setActiveOperation(jobType);
    setIsLoading(true);
    setErrorMessage(null);
    setEditorialResult(null);
    setCurrentOutputId(null);

    try {
      const res = await fetch('/api/ai/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobType,
          articleId,
          inputData: {
            title,
            content,
            categorySlug: categories.find((c) => c.id === currentCategoryId)?.slug,
            ...extraData,
          },
        }),
      });

      // Discard out-of-order response if another request has started
      if (currentRequestId !== activeRequestIdRef.current) return;

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'AI generation failed');
      }

      setLegacyResult(data.output?.structured_output || null);
      setCurrentOutputId(data.output?.id || null);
      setReviewStatus(data.output?.review_status || 'PENDING_REVIEW');
    } catch (err: any) {
      if (currentRequestId === activeRequestIdRef.current) {
        setErrorMessage(err.message || 'AI request error');
      }
    } finally {
      if (currentRequestId === activeRequestIdRef.current) {
        setIsLoading(false);
      }
    }
  };

  const handleLegacyReview = async (action: 'ACCEPTED' | 'REJECTED') => {
    if (!currentOutputId) return;
    try {
      const res = await fetch(`/api/ai/outputs/${currentOutputId}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        setReviewStatus(action);
        if (action === 'REJECTED') setLegacyResult(null);
      }
    } catch {
      // silent
    }
  };

  return (
    <div
      role="region"
      aria-label="AI Editorial Assistant"
      className="border border-indigo-100 rounded-xl bg-indigo-50/40 p-4 my-4 shadow-xs"
    >
      {/* Header & Badges */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xl" aria-hidden="true">✨</span>
          <h3 className="font-semibold text-slate-800 text-sm md:text-base">
            AI ಸುದ್ದಿ ಸಹಾಯಕ (AI Editorial Assistant)
          </h3>

          <span className="text-xs bg-indigo-100 text-indigo-800 font-medium px-2 py-0.5 rounded-full">
            ಮಾನವ ಮೇಲ್ವಿಚಾರಣೆ ಕಡ್ಡಾಯ
          </span>

          {/* Provider State Badges */}
          {providerStatus?.mode === 'LIVE_AI' && (
            <span className="text-xs bg-emerald-100 text-emerald-800 font-semibold px-2 py-0.5 rounded-full border border-emerald-300">
              🟢 LIVE AI ({providerStatus.model || 'Gemini'})
            </span>
          )}
          {providerStatus?.mode === 'MOCK' && (
            <span
              className="text-xs bg-amber-100 text-amber-900 font-semibold px-2 py-0.5 rounded-full border border-amber-300"
              title="Deterministic test fixtures only - not real AI"
            >
              🧪 MOCK / DEVELOPMENT (ಪರೀಕ್ಷಾ ಮಾದರಿ)
            </span>
          )}
          {providerStatus?.mode === 'UNAVAILABLE' && (
            <span className="text-xs bg-rose-100 text-rose-900 font-semibold px-2 py-0.5 rounded-full border border-rose-300">
              🔴 AI ಲಭ್ಯವಿಲ್ಲ (AI UNAVAILABLE)
            </span>
          )}

          {/* Stale Badge */}
          {isResultStale && (
            <span className="text-xs bg-amber-200 text-amber-950 font-bold px-2 py-0.5 rounded-full border border-amber-400 animate-pulse">
              ⚠️ STALE (ಲೇಖನ ಬದಲಾಗಿದೆ - ಹೊಸದಾಗಿ ಸೃಷ್ಟಿಸಿ)
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          aria-expanded={isOpen}
          className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 bg-white border border-indigo-200 px-3 py-1.5 rounded-lg shadow-xs transition"
        >
          {isOpen ? 'ಮುಚ್ಚಿ (Hide)' : 'ತೆರೆಯಿರಿ (Open)'}
        </button>
      </div>

      {/* Collapsible Panel Content */}
      {isOpen && (
        <div className="mt-4 space-y-4" aria-live="polite">
          {/* Metadata Subheader */}
          <div className="text-xs text-slate-500 flex flex-wrap gap-4 border-b border-indigo-100 pb-2">
            <div>
              <span className="font-semibold text-slate-700">Provider:</span>{' '}
              {providerStatus?.mode === 'LIVE_AI'
                ? 'LIVE AI'
                : providerStatus?.mode === 'MOCK'
                ? 'MOCK DEVELOPMENT'
                : 'AI UNAVAILABLE'}
            </div>
            <div>
              <span className="font-semibold text-slate-700">Source:</span> Current article version (
              {locale === 'kn' ? 'ಕನ್ನಡ' : 'English'})
            </div>
          </div>

          {/* Provider Warning Banners */}
          {providerStatus?.mode === 'MOCK' && (
            <div className="bg-amber-50 border-l-4 border-amber-400 p-2.5 rounded text-xs text-amber-800">
              <span className="font-bold">⚠️ ಗಮನಿಸಿ (Local Mock Mode):</span> ಪ್ರಸ್ತುತ ಸ್ಥಳೀಯ ಪರೀಕ್ಷಾ ಡೇಟಾ (Deterministic Test Fixtures) ಬಳಸಲಾಗುತ್ತಿದೆ. ಇದು ನೈಜ AI ಉತ್ಪಾದನೆಯಲ್ಲ.
            </div>
          )}

          {providerStatus?.mode === 'UNAVAILABLE' && (
            <div className="bg-rose-50 border-l-4 border-rose-400 p-2.5 rounded text-xs text-rose-800">
              <span className="font-bold">🛑 AI ಸೇವೆ ಲಭ್ಯವಿಲ್ಲ:</span> ಸರ್ವರ್‌ನಲ್ಲಿ ಲೈವ್ AI ಪ್ರೊವೈಡರ್ ಕಾನ್ಫಿಗರ್ ಆಗಿಲ್ಲ. ಸೃಷ್ಟಿತ ಊಹಾತ್ಮಕ ವಿಷಯಗಳನ್ನು ತಡೆಯಲು AI ಸೇವೆಯನ್ನು ಸುರಕ್ಷಿತವಾಗಿ ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಲಾಗಿದೆ.
            </div>
          )}

          {/* Primary Operations Toolbar */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-900 block">
              ಸಂಪಾದಕೀಯ AI ಸಲಹೆಗಳು (Editorial AI Suggestions)
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isLoading || (!title && !content) || providerStatus?.mode === 'UNAVAILABLE'}
                onClick={() => runEditorialSuggestion('EDITORIAL_HEADLINE_SUGGESTIONS')}
                className="text-xs bg-white border border-slate-300 hover:border-indigo-500 hover:text-indigo-600 px-3 py-1.5 rounded-lg font-medium shadow-xs transition disabled:opacity-50"
              >
                📝 ಶೀರ್ಷಿಕೆ ಸಲಹೆಗಳು (Suggest Headlines)
              </button>

              <button
                type="button"
                disabled={isLoading || (!title && !content) || providerStatus?.mode === 'UNAVAILABLE'}
                onClick={() => runEditorialSuggestion('ARTICLE_SUMMARY')}
                className="text-xs bg-white border border-slate-300 hover:border-indigo-500 hover:text-indigo-600 px-3 py-1.5 rounded-lg font-medium shadow-xs transition disabled:opacity-50"
              >
                📋 ಸಾರಾಂಶ (Generate Summary)
              </button>

              <button
                type="button"
                disabled={isLoading || (!title && !content) || providerStatus?.mode === 'UNAVAILABLE'}
                onClick={() => runEditorialSuggestion('SEO_METADATA')}
                className="text-xs bg-white border border-slate-300 hover:border-indigo-500 hover:text-indigo-600 px-3 py-1.5 rounded-lg font-medium shadow-xs transition disabled:opacity-50"
              >
                🔍 ಎಸ್ಇಒ (Generate SEO)
              </button>

              <button
                type="button"
                disabled={isLoading || (!title && !content) || providerStatus?.mode === 'UNAVAILABLE'}
                onClick={() => runEditorialSuggestion('SOCIAL_COPY')}
                className="text-xs bg-white border border-slate-300 hover:border-indigo-500 hover:text-indigo-600 px-3 py-1.5 rounded-lg font-medium shadow-xs transition disabled:opacity-50"
              >
                📱 ಸಾಮಾಜಿಕ ಜಾಲತಾಣ ಮುಖ್ಯಾಂಶ (Generate Social Copy)
              </button>

              <button
                type="button"
                disabled={isLoading || (!title && !content) || providerStatus?.mode === 'UNAVAILABLE'}
                onClick={() => runEditorialSuggestion('EDITORIAL_REVIEW')}
                className="text-xs bg-white border border-amber-300 hover:border-amber-500 text-amber-900 px-3 py-1.5 rounded-lg font-medium shadow-xs transition disabled:opacity-50"
              >
                🔎 ಸಂಪಾದಕೀಯ ಪರಿಶೀಲನೆ (Editorial Review)
              </button>
            </div>
          </div>

          {/* Secondary Tools (Legacy Phase 5 Actions) */}
          <div className="space-y-1.5 pt-1 border-t border-indigo-100">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
              ಇತರ ಸಂಪಾದಕೀಯ ಪರಿಕರಗಳು (Other Editorial Tools)
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isLoading || !content || providerStatus?.mode === 'UNAVAILABLE'}
                onClick={() => runLegacyAI('translation', { sourceLocale: 'kn', targetLocale: 'en' })}
                className="text-xs bg-white border border-slate-300 hover:border-indigo-500 hover:text-indigo-600 px-3 py-1.5 rounded-lg font-medium shadow-xs transition disabled:opacity-50"
              >
                🌐 ಇಂಗ್ಲಿಷ್ ಅನುವಾದ (Translate EN)
              </button>

              <button
                type="button"
                disabled={isLoading || !content || providerStatus?.mode === 'UNAVAILABLE'}
                onClick={() => runLegacyAI('tags')}
                className="text-xs bg-white border border-slate-300 hover:border-indigo-500 hover:text-indigo-600 px-3 py-1.5 rounded-lg font-medium shadow-xs transition disabled:opacity-50"
              >
                🏷️ ಟ್ಯಾಗ್ & ವರ್ಗ (Tags & Category)
              </button>

              <button
                type="button"
                disabled={isLoading || !content || providerStatus?.mode === 'UNAVAILABLE'}
                onClick={() => runLegacyAI('review_warnings')}
                className="text-xs bg-white border border-amber-300 hover:border-amber-500 text-amber-900 px-3 py-1.5 rounded-lg font-medium shadow-xs transition disabled:opacity-50"
              >
                ⚠️ ಲೇಖನ ಪರಿಶೀಲನೆ (Review Warnings)
              </button>

              <button
                type="button"
                disabled={isLoading || !title || providerStatus?.mode === 'UNAVAILABLE'}
                onClick={() => runLegacyAI('duplicate_similarity')}
                className="text-xs bg-white border border-slate-300 hover:border-indigo-500 hover:text-indigo-600 px-3 py-1.5 rounded-lg font-medium shadow-xs transition disabled:opacity-50"
              >
                🔎 ನಕಲು ಪತ್ತೆ (Duplicate Check)
              </button>
            </div>
          </div>

          {/* Loading Indicator */}
          {isLoading && (
            <div className="flex items-center gap-2 p-3 bg-white rounded-lg border border-indigo-100 text-sm text-indigo-700">
              <div className="w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
              <span>AI ವಿಶ್ಲೇಷಣೆ ಪ್ರಕ್ರಿಯೆಯಲ್ಲಿದೆ (Processing AI suggestions)...</span>
            </div>
          )}

          {/* Status / Error Notices */}
          {errorMessage && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              <strong>ದೋಷ:</strong> {errorMessage}
            </div>
          )}
          {statusNotice && !isLoading && !errorMessage && (
            <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
              {statusNotice}
            </div>
          )}

          {/* ========================================================= */}
          {/* PHASE 11.5 STEP 2: EDITORIAL SUGGESTIONS DISPLAY          */}
          {/* ========================================================= */}
          {editorialResult && !isLoading && (
            <div className="bg-white rounded-xl border border-indigo-200 p-4 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b pb-2 flex-wrap gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Suggestions ({editorialResult.operation})
                  </span>
                  {isResultStale && (
                    <span className="text-xs bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 rounded font-bold">
                      ⚠️ STALE / ಹಳೆಯ ಆವೃತ್ತಿ
                    </span>
                  )}
                  <span className="text-[10px] text-slate-400 font-mono">
                    Model: {editorialResult.model}
                  </span>
                </div>
                <span className="text-xs text-slate-500">
                  {new Date(editorialResult.generatedAt).toLocaleTimeString()}
                </span>
              </div>

              {/* 1. Headline Suggestions */}
              {editorialResult.headlines && editorialResult.headlines.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-700 uppercase">Headline</h4>
                  <div className="space-y-2">
                    {editorialResult.headlines.map((item: HeadlineSuggestion, idx: number) => (
                      <div
                        key={idx}
                        className="p-2.5 border rounded-lg hover:bg-slate-50 flex items-center justify-between gap-3"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-500">{idx + 1}.</span>
                            <span className="text-sm font-medium text-slate-900">{item.text}</span>
                          </div>
                          {item.rationale && (
                            <p className="text-[11px] text-slate-500 pl-4">{item.rationale}</p>
                          )}
                        </div>
                        <button
                          type="button"
                          aria-label={`ಶೀರ್ಷಿಕೆ ಆಯ್ಕೆ ಬಳಸಿ (Use headline suggestion ${idx + 1})`}
                          onClick={() => {
                            if (!confirmSafeApply(title, 'ಶೀರ್ಷಿಕೆ (Title)')) return;
                            onApplyTitle(item.text);
                            recordProvenance('EDITORIAL_HEADLINE_SUGGESTIONS');
                          }}
                          className="shrink-0 text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-3 py-1.5 rounded-lg shadow-xs transition"
                        >
                          Use
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 2. Summary Suggestion */}
              {editorialResult.summary && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-700 uppercase">Summary</h4>
                  <div className="p-3 border rounded-lg bg-slate-50/50 space-y-2">
                    <p className="text-sm text-slate-800">{editorialResult.summary.text}</p>
                    {editorialResult.summary.keyPoints && editorialResult.summary.keyPoints.length > 0 && (
                      <div className="pt-2 border-t border-slate-200">
                        <span className="text-xs font-semibold text-slate-600 block mb-1">
                          ಪ್ರಮುಖಾಂಶಗಳು (Key Points):
                        </span>
                        <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600">
                          {editorialResult.summary.keyPoints.map((pt, i) => (
                            <li key={i}>{pt}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <div className="pt-2">
                      <button
                        type="button"
                        aria-label="ಸಾರಾಂಶ ಆಯ್ಕೆ ಬಳಸಿ (Use summary suggestion)"
                        onClick={() => {
                          if (!confirmSafeApply(existingSubtitle, 'ಸಾರಾಂಶ / ಮುಖ್ಯಾಂಶ (Subtitle / Summary)')) return;
                          onApplySummary(editorialResult.summary!.text, editorialResult.summary!.text);
                          recordProvenance('ARTICLE_SUMMARY');
                        }}
                        className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-3 py-1.5 rounded-lg shadow-xs transition"
                      >
                        Use
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* 3. SEO Metadata Suggestion */}
              {editorialResult.seo && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-700 uppercase">SEO</h4>
                  <div className="p-3 border rounded-lg bg-slate-50/50 space-y-2 text-xs">
                    <div>
                      <span className="font-semibold text-slate-700">Title:</span>{' '}
                      <span className="text-slate-900">{editorialResult.seo.title}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-700">Description:</span>{' '}
                      <span className="text-slate-900">{editorialResult.seo.description}</span>
                    </div>
                    {editorialResult.seo.keywords && editorialResult.seo.keywords.length > 0 && (
                      <div>
                        <span className="font-semibold text-slate-700">Keywords:</span>{' '}
                        <span className="text-slate-600">{editorialResult.seo.keywords.join(', ')}</span>
                      </div>
                    )}
                    <div className="pt-2">
                      <button
                        type="button"
                        aria-label="ಎಸ್ಇಒ ಮೆಟಾಡೇಟಾ ಬಳಸಿ (Use SEO suggestion)"
                        onClick={() => {
                          if (
                            !confirmSafeApply(
                              existingSeoTitle || existingSeoDescription,
                              'ಎಸ್ಇಒ (SEO Metadata)'
                            )
                          ) {
                            return;
                          }
                          onApplySeo(
                            editorialResult.seo!.title,
                            editorialResult.seo!.description,
                            editorialResult.seo!.keywords || [],
                            ''
                          );
                          recordProvenance('SEO_METADATA');
                        }}
                        className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-3 py-1.5 rounded-lg shadow-xs transition"
                      >
                        Use
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* 4. Social Copy Suggestion */}
              {editorialResult.social && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-700 uppercase">Social</h4>
                  <div className="p-3 border rounded-lg bg-slate-50/50 space-y-2 text-xs">
                    <div>
                      <span className="font-semibold text-slate-700">Caption:</span>{' '}
                      <p className="text-slate-900 mt-1">{editorialResult.social.caption}</p>
                    </div>
                    {editorialResult.social.hashtags && editorialResult.social.hashtags.length > 0 && (
                      <div>
                        <span className="font-semibold text-slate-700">Hashtags:</span>{' '}
                        <span className="text-indigo-600 font-medium">
                          {editorialResult.social.hashtags.join(' ')}
                        </span>
                      </div>
                    )}
                    <div className="pt-2 flex gap-2">
                      <button
                        type="button"
                        aria-label="ಸಾಮಾಜಿಕ ಜಾಲತಾಣ ಮುಖ್ಯಾಂಶ ಬಳಸಿ (Use social copy suggestion)"
                        onClick={() => {
                          if (onApplySocial) {
                            onApplySocial(
                              editorialResult.social!.caption,
                              editorialResult.social!.hashtags || []
                            );
                          } else {
                            // Copy to clipboard fallback if no social callback
                            navigator.clipboard?.writeText(
                              `${editorialResult.social!.caption}\n\n${editorialResult.social!.hashtags?.join(' ') || ''}`
                            );
                            alert('ಸಾಮಾಜಿಕ ಜಾಲತಾಣ ಮುಖ್ಯಾಂಶವನ್ನು ಕ್ಲಿಪ್‌ಬೋರ್ಡ್‌ಗೆ ನಕಲಿಸಲಾಗಿದೆ (Copied to clipboard).');
                          }
                          recordProvenance('SOCIAL_COPY');
                        }}
                        className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-3 py-1.5 rounded-lg shadow-xs transition"
                      >
                        Use
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* 5. Editorial Review & Fact-Safety Items */}
              {editorialResult.review && (
                <div
                  className="space-y-3 pt-2 border-t border-indigo-100"
                  role="region"
                  aria-label="ಸಂಪಾದಕೀಯ ವಿಮರ್ಶೆ ಮತ್ತು ಎಚ್ಚರಿಕೆಗಳು (Editorial Review & Warnings - Assistive Only)"
                >
                  <div className="flex items-center justify-between border-b pb-2 flex-wrap gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                        ಸಂಪಾದಕೀಯ ವಿಮರ್ಶೆ (Editorial Review & Warnings)
                      </h4>
                      {editorialResult.review.items.filter((i) => i.severity === 'HIGH').length > 0 && (
                        <span className="text-[10px] bg-rose-100 text-rose-800 font-bold px-2 py-0.5 rounded-full border border-rose-300">
                          {editorialResult.review.items.filter((i) => i.severity === 'HIGH').length} ಗಂಭೀರ ಗಮನಾರ್ಹತೆ (High Priority)
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-500">
                      ಒಟ್ಟು ಎಚ್ಚರಿಕೆಗಳು: {editorialResult.review.items.length}
                    </span>
                  </div>

                  {/* Review Summary */}
                  {editorialResult.review.summary && (
                    <div className="p-2.5 bg-slate-50 border rounded-lg text-xs text-slate-700">
                      <p className="font-semibold text-slate-800 mb-0.5">ಸಾರಾಂಶ (Review Summary):</p>
                      <p>{editorialResult.review.summary}</p>
                    </div>
                  )}

                  {/* Review Items */}
                  {editorialResult.review.items.length === 0 ? (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 font-medium">
                      ✅ ಯಾವುದೇ ತುರ್ತು ಸಂಪಾದಕೀಯ ಎಚ್ಚರಿಕೆಗಳು ಪತ್ತೆಯಾಗಿಲ್ಲ (No immediate editorial warnings identified in this draft. Human verification is still required before publication.)
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {editorialResult.review.items.map((item: EditorialReviewItem, idx: number) => {
                        const isAcknowledged = acknowledgedReviewIds.has(item.id);
                        return (
                          <div
                            key={item.id || idx}
                            className={`p-3 border rounded-xl space-y-2 transition ${
                              isAcknowledged
                                ? 'bg-slate-50/60 border-slate-200 opacity-80'
                                : item.severity === 'HIGH'
                                ? 'bg-rose-50/40 border-rose-200 shadow-2xs'
                                : item.severity === 'WARNING'
                                ? 'bg-amber-50/40 border-amber-200 shadow-2xs'
                                : 'bg-sky-50/40 border-sky-200 shadow-2xs'
                            }`}
                          >
                            {/* Badges Header */}
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {/* Severity Badge */}
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                                    item.severity === 'HIGH'
                                      ? 'bg-rose-100 text-rose-800 border-rose-300'
                                      : item.severity === 'WARNING'
                                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                                      : 'bg-sky-100 text-sky-800 border-sky-300'
                                  }`}
                                >
                                  {item.severity === 'HIGH'
                                    ? 'HIGH — ಮಾನವ ಪರಿಶೀಲನೆ ಶಿಫಾರಸು'
                                    : item.severity === 'WARNING'
                                    ? 'WARNING — ಪರಿಶೀಲಿಸಿ'
                                    : 'INFO — ಮಾಹಿತಿ'}
                                </span>

                                {/* Category Badge */}
                                <span className="text-[10px] bg-white border border-slate-300 text-slate-700 px-2 py-0.5 rounded font-medium">
                                  {getCategoryLabel(item.category)}
                                </span>

                                {/* Field Target Badge */}
                                <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                                  {getFieldLabel(item.field)}
                                </span>
                              </div>

                              {/* Acknowledged Status */}
                              {isAcknowledged && (
                                <span className="text-[10px] font-medium text-slate-500 bg-slate-200 px-2 py-0.5 rounded">
                                  ✓ ಪತ್ರಕರ್ತರಿಂದ ಗಮನಿಸಲಾಗಿದೆ (Noted for editorial follow-up — not verified)
                                </span>
                              )}
                            </div>

                            {/* Message */}
                            <div className="text-xs space-y-1">
                              <p className="font-semibold text-slate-900">{item.message}</p>
                              {item.messageEn && item.messageEn !== item.message && (
                                <p className="text-slate-600 text-[11px]">{item.messageEn}</p>
                              )}
                            </div>

                            {/* Evidence Quote (Bounded to 300 chars) */}
                            {item.evidence && (
                              <div className="bg-white/80 border-l-2 border-slate-400 p-2 text-xs text-slate-700 rounded-r">
                                <span className="font-semibold text-slate-600">ಸಾಕ್ಷ್ಯ (Evidence): </span>
                                <span className="italic">&ldquo;{item.evidence}&rdquo;</span>
                              </div>
                            )}

                            {/* Suggested Action */}
                            {item.suggestedAction && (
                              <p className="text-[11px] text-slate-600">
                                <span className="font-semibold text-slate-700">ಶಿಫಾರಸು:</span>{' '}
                                {item.suggestedAction}
                              </p>
                            )}

                            {/* Actions Toolbar */}
                            <div className="pt-2 flex items-center justify-between border-t border-slate-200/60 gap-2 flex-wrap">
                              <button
                                type="button"
                                onClick={() => handleFocusField(item.field)}
                                className="text-[11px] bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 px-2.5 py-1 rounded-md font-medium transition shadow-2xs"
                              >
                                🎯 ಕ್ಷೇತ್ರಕ್ಕೆ ಹೋಗಿ (Focus Field)
                              </button>

                              <button
                                type="button"
                                onClick={() => toggleAcknowledgeReviewItem(item.id)}
                                aria-label={
                                  isAcknowledged
                                    ? 'ಎಚ್ಚರಿಕೆಯ ಗಮನಿಸುವಿಕೆಯನ್ನು ರದ್ದುಮಾಡಿ (Unmark warning)'
                                    : 'ಎಚ್ಚರಿಕೆಯನ್ನು ಪತ್ರಕರ್ತರಿಂದ ಗಮನಿಸಲಾಗಿದೆ ಎಂದು ಗುರುತಿಸಿ (Mark warning as noted for editorial follow-up — does not verify claim)'
                                }
                                className={`text-[11px] px-2.5 py-1 rounded-md font-medium transition shadow-2xs ${
                                  isAcknowledged
                                    ? 'bg-slate-200 hover:bg-slate-300 text-slate-700 border border-slate-300'
                                    : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200'
                                }`}
                              >
                                {isAcknowledged ? 'ಗುರುತು ತೆಗೆಯಿರಿ (Unmark)' : 'ಗಮನಿಸಲಾಗಿದೆ (Acknowledge)'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Mandatory Assistive Disclaimer */}
                  <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-lg text-xs text-amber-900 space-y-1">
                    <div className="font-bold flex items-center gap-1.5">
                      <span>⚠️</span>
                      <span>AI ವಿಮರ್ಶೆಯು ಸಂಪಾದಕೀಯ ಸಹಾಯಕ್ಕಾಗಿ ಮಾತ್ರ (AI review is assistive only).</span>
                    </div>
                    <p className="text-[11px] text-amber-800">
                      ಇದು ಲೇಖನದ ಸತ್ಯತೆಯ ಪ್ರಮಾಣೀಕರಣವಲ್ಲ. ಪ್ರಕಟಿಸುವ ಮೊದಲು ಎಲ್ಲಾ ಅಂಶಗಳು ಮತ್ತು ಮೂಲಗಳನ್ನು ಪರಿಶೀಲಿಸುವುದು ಸಂಪಾದಕರು ಮತ್ತು ಪತ್ರಕರ್ತರ ಕಡ್ಡಾಯ ಜವಾಬ್ದಾರಿಯಾಗಿದೆ.
                    </p>
                    <p className="text-[10px] text-amber-700 italic">
                      AI review does not certify or verify factual accuracy. The newsroom editorial staff remains solely responsible for verifying facts and sources before publication.
                    </p>
                  </div>
                </div>
              )}

              {/* Editorial Review Requirement Warning Footer */}
              <div className="pt-2 border-t text-xs text-amber-800 bg-amber-50/70 p-2.5 rounded-lg border border-amber-200">
                ⚠ AI suggestions require editorial review. (AI ಸಲಹೆಗಳಿಗೆ ಸಂಪಾದಕೀಯ ಪರಿಶೀಲನೆ ಕಡ್ಡಾಯ).
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* LEGACY RESULT RENDERING (Phase 5 compatibility)           */}
          {/* ========================================================= */}
          {legacyResult && !isLoading && (
            <div className="bg-white rounded-lg border border-indigo-200 p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between border-b pb-2 flex-wrap gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    AI ಫಲಿತಾಂಶ ({legacyAction})
                  </span>
                  <span
                    className={`text-xs px-2 py-0.5 rounded font-medium ${
                      reviewStatus === 'ACCEPTED'
                        ? 'bg-green-100 text-green-800'
                        : reviewStatus === 'REJECTED'
                        ? 'bg-red-100 text-red-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {reviewStatus}
                  </span>
                </div>
                <span className="text-xs text-slate-400">ವಿಶ್ವಾಸಾರ್ಹತೆ: ಉನ್ನತ (HIGH)</span>
              </div>

              {/* Translation Rendering */}
              {legacyAction === 'translation' && (
                <div className="space-y-2 text-sm text-slate-700">
                  <p>
                    <strong>ಅನುವಾದಿತ ಶೀರ್ಷಿಕೆ:</strong> {legacyResult.title}
                  </p>
                  <p className="bg-slate-50 p-2 rounded text-xs">{legacyResult.content_plain}</p>
                  <div className="pt-2 flex gap-2">
                    {onApplyTranslation && (
                      <button
                        type="button"
                        onClick={() => {
                          onApplyTranslation(legacyResult.title, legacyResult.content_plain);
                          handleLegacyReview('ACCEPTED');
                        }}
                        className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-3 py-1.5 rounded"
                      >
                        ಅನುವಾದ ಬಳಸಿ (Use Translation)
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleLegacyReview('REJECTED')}
                      className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-600 font-medium px-3 py-1.5 rounded"
                    >
                      ತಿರಸ್ಕರಿಸಿ (Reject)
                    </button>
                  </div>
                </div>
              )}

              {/* Tags Rendering */}
              {legacyAction === 'tags' && (
                <div className="space-y-2 text-sm text-slate-700">
                  {legacyResult.suggestedCategoryId && (
                    <p>
                      <strong>ಸೂಚಿಸಲಾದ ವರ್ಗ (Approved Category):</strong>{' '}
                      <span className="font-semibold text-indigo-700">
                        {categories.find((c) => c.id === legacyResult.suggestedCategoryId)?.name_kn ||
                          legacyResult.suggestedCategorySlug}
                      </span>
                    </p>
                  )}
                  <p>
                    <strong>ಸೂಚಿಸಲಾದ ಟ್ಯಾಗ್‌ಗಳು:</strong> {legacyResult.tags?.join(', ')}
                  </p>
                  <div className="pt-2 flex gap-2">
                    {legacyResult.suggestedCategoryId && onApplyCategory && (
                      <button
                        type="button"
                        onClick={() => {
                          onApplyCategory(legacyResult.suggestedCategoryId);
                          handleLegacyReview('ACCEPTED');
                        }}
                        className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-3 py-1.5 rounded"
                      >
                        ವರ್ಗ ಅನ್ವಯಿಸಿ (Apply Category)
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleLegacyReview('REJECTED')}
                      className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-600 font-medium px-3 py-1.5 rounded"
                    >
                      ತಿರಸ್ಕರಿಸಿ (Reject)
                    </button>
                  </div>
                </div>
              )}

              {/* Review Warnings Rendering */}
              {legacyAction === 'review_warnings' && (
                <div className="space-y-2">
                  {legacyResult.warnings?.length === 0 ? (
                    <p className="text-xs text-green-700 font-medium bg-green-50 p-2 rounded">
                      ✅ ಯಾವುದೇ ಗಂಭೀರ ವ್ಯತ್ಯಾಸಗಳು ಅಥವಾ ಅಸಂಗತತೆಗಳು ಕಂಡುಬಂದಿಲ್ಲ (No editorial warnings found).
                    </p>
                  ) : (
                    legacyResult.warnings?.map((w: any, idx: number) => (
                      <div key={idx} className="p-2 border-l-4 border-amber-500 bg-amber-50 text-xs rounded">
                        <p className="font-bold text-amber-900">{w.title}</p>
                        <p className="text-amber-800">{w.description}</p>
                        <p className="text-amber-700 italic mt-1">ಸೂಚನೆ: {w.suggested_action}</p>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* Duplicate Detection Rendering */}
              {legacyAction === 'duplicate_similarity' && (
                <div className="space-y-2 text-xs">
                  <p className="font-semibold text-slate-800">
                    ಸ್ಥಿತಿ:{' '}
                    <span
                      className={`px-2 py-0.5 rounded ${
                        legacyResult.category === 'LIKELY_DUPLICATE'
                          ? 'bg-red-100 text-red-800 font-bold'
                          : legacyResult.category === 'POSSIBLY_RELATED'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-green-100 text-green-800'
                      }`}
                    >
                      {legacyResult.category}
                    </span>
                  </p>
                  {legacyResult.matched_articles?.length > 0 ? (
                    <div className="space-y-1 mt-2">
                      <p className="font-medium text-slate-600">ಹೊಂದಾಣಿಕೆಯಾದ ಇತ್ತೀಚಿನ ಲೇಖನಗಳು:</p>
                      {legacyResult.matched_articles.map((m: any, idx: number) => (
                        <div key={idx} className="p-1.5 bg-slate-50 border rounded flex justify-between">
                          <span>{m.title}</span>
                          <span className="font-mono text-indigo-600">
                            {Math.round(m.similarity_score * 100)}% ಹೊಂದಾಣಿಕೆ
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-green-700">ಇತ್ತೀಚಿನ ಲೇಖನಗಳೊಂದಿಗೆ ಯಾವುದೇ ಗಮನಾರ್ಹ ಹೋಲಿಕೆ ಇಲ್ಲ.</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
