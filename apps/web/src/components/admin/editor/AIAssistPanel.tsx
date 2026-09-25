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
  EditorialReviewResult,
  EditorialAiProvenance,
  EditorialReviewItem,
  EditorialReviewField,
  ArticleQualityReport,
  QualitySeverity,
} from '@vartha/shared';
import {
  requestEditorialSuggestionsAction,
  getEditorialAIStatusAction,
} from '@/lib/cms/editorial-ai';
import {
  runArticleQualityCheckAction,
  evaluateDraftQualityAction,
} from '@/lib/cms/article-quality';
import { computeArticleContentHash, isSuggestionStale } from '@/lib/editorial/ai/hash';

export interface AIAssistPanelProps {
  articleId?: string;
  title: string;
  content: string;
  locale?: string;
  slug?: string;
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

type AssistTab = 'suggestions' | 'review' | 'quality';

export function AIAssistPanel({
  articleId,
  title,
  content,
  locale = 'kn',
  slug = '',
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
  // Panel expansion & Active tab
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<AssistTab>('suggestions');

  // Multi-operation concurrency states (isolated loading, results, errors, notices)
  const [isSuggestionsLoading, setIsSuggestionsLoading] = useState(false);
  const [isReviewLoading, setIsReviewLoading] = useState(false);
  const [isQualityLoading, setIsQualityLoading] = useState(false);

  const [activeOperation, setActiveOperation] = useState<string | null>(null);

  const [suggestionsError, setSuggestionsError] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [qualityError, setQualityError] = useState<string | null>(null);

  const [suggestionsNotice, setSuggestionsNotice] = useState<string | null>(null);
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);
  const [qualityNotice, setQualityNotice] = useState<string | null>(null);
  const isLoading = isSuggestionsLoading || isReviewLoading || isQualityLoading;

  // Phase 11.5 Step 2 suggestions state
  const [editorialResult, setEditorialResult] = useState<EditorialAiSuggestionsResult | null>(null);

  // Phase 11.5 Step 3 review state (isolated from suggestions)
  const [editorialReviewResult, setEditorialReviewResult] = useState<EditorialReviewResult | null>(null);

  // Phase 11.5 Step 4: Deterministic Article Quality check state
  const [qualityReport, setQualityReport] = useState<ArticleQualityReport | null>(null);

  // Phase 11.5 Step 3 & 4: Local session state for acknowledged review items (ephemeral human notice only - does not verify claim)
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

  // Isolated request sequence counters to prevent race conditions across concurrent operations and article switching
  const activeRequestIdRef = useRef(0);
  const suggestionsReqIdRef = useRef(0);
  const reviewReqIdRef = useRef(0);
  const qualityReqIdRef = useRef(0);

  // Cross-article isolation: Reset all ephemeral AI state when switching Article A -> Article B
  useEffect(() => {
    setEditorialResult(null);
    setEditorialReviewResult(null);
    setQualityReport(null);
    setAcknowledgedReviewIds(new Set());
    setLegacyResult(null);

    setSuggestionsError(null);
    setReviewError(null);
    setQualityError(null);

    setSuggestionsNotice(null);
    setReviewNotice(null);
    setQualityNotice(null);

    setIsSuggestionsLoading(false);
    setIsReviewLoading(false);
    setIsQualityLoading(false);
    setActiveOperation(null);

    activeRequestIdRef.current++;
    suggestionsReqIdRef.current++;
    reviewReqIdRef.current++;
    qualityReqIdRef.current++;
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
        fetch('/api/ai/status')
          .then((r) => r.json())
          .then((d) => setProviderStatus(d))
          .catch(() =>
            setProviderStatus({ mode: 'UNAVAILABLE', message: 'AI status check failed', isAvailable: false })
          );
      });
  }, []);

  // Compute live current source hash for suggestions (title, content, locale)
  const currentSuggestionsHash = useMemo(() => {
    return computeArticleContentHash(title, content, locale);
  }, [title, content, locale]);

  // Compute live current source hash for review (title, content, locale, subtitle, excerpt)
  const currentReviewHash = useMemo(() => {
    return computeArticleContentHash(title, content, locale, existingSubtitle, existingExcerpt);
  }, [title, content, locale, existingSubtitle, existingExcerpt]);

  // Stale detection for suggestions
  const isSuggestionsStale = useMemo(() => {
    if (!editorialResult || !editorialResult.sourceHash) return false;
    return isSuggestionStale(currentSuggestionsHash, editorialResult.sourceHash);
  }, [currentSuggestionsHash, editorialResult]);

  // Stale detection for review
  const isReviewStale = useMemo(() => {
    if (!editorialReviewResult || !editorialReviewResult.sourceHash) return false;
    return isSuggestionStale(currentReviewHash, editorialReviewResult.sourceHash);
  }, [currentReviewHash, editorialReviewResult]);

  // Combined stale flag for top-level header badge and backwards compatibility
  const isResultStale = isSuggestionsStale || isReviewStale;
  const isAnyResultStale = isResultStale;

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

  // Safe overwrite check (only for local input replacement)
  // Dynamically recalculates runtime SHA-256 hash at the exact instant of click
  // to protect against render lag, rapid typing, and out-of-order async completions.
  const confirmSafeApply = (existingText: string | undefined, fieldName: string): boolean => {
    // 1. Guard against missing or uninitialized suggestion state
    if (!editorialResult || !editorialResult.sourceHash) {
      return false;
    }

    // 2. Runtime hash recalculation at the exact moment the user presses [Use]
    // Suggestions depend strictly on title, content, and locale.
    const liveSuggestionsHash = computeArticleContentHash(title, content, locale);
    const isLiveStale = isSuggestionStale(liveSuggestionsHash, editorialResult.sourceHash);

    // Block if runtime recalculation is stale OR if rendered state detected staleness
    // Note: Never blocks on review staleness (which depends on subtitle/excerpt)
    if (isLiveStale || isSuggestionsStale) {
      setSuggestionsNotice(null);
      setSuggestionsError(
        'ಲೇಖನದ ವಿಷಯ ಬದಲಾಗಿದೆ. ದಯವಿಟ್ಟು ಹೊಸ ಸಲಹೆಗಳನ್ನು ಸೃಷ್ಟಿಸಿ (Article content has changed. Please regenerate suggestions).'
      );
      return false;
    }

    // 3. Prevent cross-article / cross-version pollution
    if (
      editorialResult.sourceVersion !== undefined &&
      sourceVersion !== undefined &&
      editorialResult.sourceVersion !== sourceVersion
    ) {
      return false;
    }

    // 4. Overwrite confirmation if target field contains existing content
    if (existingText && existingText.trim().length > 0) {
      return window.confirm(
        `${fieldName} ಕ್ಷೇತ್ರದಲ್ಲಿ ಈಗಾಗಲೇ ಮಾಹಿತಿಯಿದೆ. AI ಸಲಹೆಯೊಂದಿಗೆ ಬದಲಾಯಿಸಲು ನೀವು ಖಚಿತವಾಗಿದ್ದೀರಾ?\nThis field already contains unsaved content. Overwrite with AI suggestion?`
      );
    }

    return true;
  };

  // Toggle human acknowledgement of an editorial review item (ephemeral local state only; does NOT verify claim)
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

  // Run Phase 11.5 Step 2 Editorial Suggestion (Headlines, Summary, SEO, Social Copy)
  const runEditorialSuggestion = async (operation: EditorialAiOperation) => {
    const currentRequestId = ++suggestionsReqIdRef.current;
    // Clear any prior result immediately so a previous success never co-exists with a new error
    setEditorialResult(null);
    setIsSuggestionsLoading(true);
    setSuggestionsError(null);
    setSuggestionsNotice(null);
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
      if (currentRequestId !== suggestionsReqIdRef.current) return;

      if (res.error) {
        // Ensure no stale result cards remain visible alongside an error banner
        setEditorialResult(null);
        setSuggestionsError(res.error);
      } else if (res.data) {
        setEditorialResult(res.data);
        setSuggestionsNotice('ಸಲಹೆಗಳು ಯಶಸ್ವಿಯಾಗಿ ಸಿದ್ಧವಾಗಿವೆ (Suggestions ready for review)');
      }
    } catch (err: any) {
      if (currentRequestId === suggestionsReqIdRef.current) {
        // Ensure no stale result cards remain visible alongside an error banner
        setEditorialResult(null);
        setSuggestionsError(err?.message || 'Failed to generate editorial suggestions.');
      }
    } finally {
      if (currentRequestId === suggestionsReqIdRef.current) {
        setIsSuggestionsLoading(false);
      }
    }
  };

  // Run Phase 11.5 Step 3 Editorial Review (Advisory fact-safety warnings)
  const runEditorialReview = async () => {
    const currentRequestId = ++reviewReqIdRef.current;
    setIsReviewLoading(true);
    setReviewError(null);
    setReviewNotice(null);
    setActiveOperation('EDITORIAL_REVIEW');

    try {
      const res = await requestEditorialSuggestionsAction({
        operation: 'EDITORIAL_REVIEW',
        articleId,
        title,
        contentPlain: content,
        locale,
        subtitle: existingSubtitle,
        excerpt: existingExcerpt,
        sourceVersion,
      });

      if (currentRequestId !== reviewReqIdRef.current) return;

      if (res.error) {
        setReviewError(res.error);
      } else if (res.data?.review) {
        setEditorialReviewResult(res.data.review);
        setReviewNotice('ಸಂಪಾದಕೀಯ ವಿಮರ್ಶೆ ಸಿದ್ಧವಾಗಿದೆ (Editorial review ready for human inspection)');
      }
    } catch (err: any) {
      if (currentRequestId === reviewReqIdRef.current) {
        setReviewError(err?.message || 'Failed to generate editorial review.');
      }
    } finally {
      if (currentRequestId === reviewReqIdRef.current) {
        setIsReviewLoading(false);
      }
    }
  };

  // Run Phase 11.5 Step 4: Deterministic Article Quality Check (Local rule-based, no external AI)
  const runQualityCheck = async () => {
    const currentRequestId = ++qualityReqIdRef.current;
    setIsQualityLoading(true);
    setQualityError(null);
    setQualityNotice(null);

    try {
      let res: ArticleQualityReport;
      if (articleId) {
        res = await runArticleQualityCheckAction(articleId);
      } else {
        res = await evaluateDraftQualityAction({
          title,
          content_plain: content,
          excerpt: existingExcerpt,
          category_id: currentCategoryId,
          slug,
          locale,
        });
      }

      if (currentRequestId !== qualityReqIdRef.current) return;
      setQualityReport(res);
      setQualityNotice('ಗುಣಮಟ್ಟ ಪರಿಶೀಲನೆ ಪೂರ್ಣಗೊಂಡಿದೆ (Deterministic quality check completed)');
    } catch (err: any) {
      if (currentRequestId === qualityReqIdRef.current) {
        setQualityError(err?.message || 'Failed to run quality check.');
      }
    } finally {
      if (currentRequestId === qualityReqIdRef.current) {
        setIsQualityLoading(false);
      }
    }
  };

  // Legacy runner for Phase 5 tests (translation, tags, review warnings, etc.)
  const runLegacyAI = async (jobType: LegacyAIAction, extraData: Record<string, any> = {}) => {
    const currentRequestId = ++suggestionsReqIdRef.current;
    setLegacyAction(jobType);
    setActiveOperation(jobType);
    setIsSuggestionsLoading(true);
    setSuggestionsError(null);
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

      if (currentRequestId !== suggestionsReqIdRef.current) return;

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'AI generation failed');
      }

      setLegacyResult(data.output?.structured_output || null);
      setCurrentOutputId(data.output?.id || null);
      setReviewStatus(data.output?.review_status || 'PENDING_REVIEW');
    } catch (err: any) {
      if (currentRequestId === suggestionsReqIdRef.current) {
        setSuggestionsError(err.message || 'AI request error');
      }
    } finally {
      if (currentRequestId === suggestionsReqIdRef.current) {
        setIsSuggestionsLoading(false);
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

  const isAnyLoading = isSuggestionsLoading || isReviewLoading || isQualityLoading;

  return (
    <div
      role="region"
      aria-label="AI Editorial Assistant"
      className="border border-indigo-100 rounded-xl bg-indigo-50/40 p-4 my-4 shadow-xs"
    >
      {/* 1. Header & Badges */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xl" aria-hidden="true">✨</span>
          <div>
            <h3 className="font-semibold text-slate-800 text-sm md:text-base">
              AI ಸಂಪಾದಕೀಯ ಸಹಾಯಕ (AI Editorial Assistant)
            </h3>
            <p className="text-[11px] text-slate-500">
              AI ಸುದ್ದಿ ಸಹಾಯಕ — ಸಂಪಾದಕೀಯ ನೆರವು ಮಾತ್ರ (Assistive Only — Human Review Required)
            </p>
          </div>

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
          {isAnyResultStale && (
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

      {/* 2. Permanent Safety Notice Banner (Assistive Only) */}
      <div className="mt-3 p-3 bg-amber-50/90 border-l-4 border-amber-500 rounded-r-lg text-xs text-amber-900 space-y-0.5" role="note">
        <p className="font-bold flex items-center gap-1.5">
          <span>⚠️</span>
          <span>AI ಸಲಹೆಗಳು ಮತ್ತು ವಿಮರ್ಶೆಗಳು ಸಂಪಾದಕೀಯ ನೆರವಿಗಾಗಿ ಮಾತ್ರ. ಪ್ರಕಟಿಸುವ ಮೊದಲು ಪತ್ರಕರ್ತ/ಸಂಪಾದಕರು ಸ್ವತಂತ್ರವಾಗಿ ಪರಿಶೀಲಿಸಬೇಕು.</span>
        </p>
        <p className="text-[11px] text-amber-800">
          AI suggestions and reviews are assistive only. Journalists/editors must independently verify content before publication.
        </p>
      </div>

      {/* 3. Collapsible Main Panel */}
      {isOpen && (
        <div className="mt-4 space-y-4" aria-live="polite">
          {/* Metadata Bar */}
          <div className="text-xs text-slate-500 flex flex-wrap gap-4 border-b border-indigo-100 pb-2">
            <div>
              <span className="font-semibold text-slate-700">ಪ್ರೊವೈಡರ್ (Provider):</span>{' '}
              {providerStatus?.mode === 'LIVE_AI'
                ? 'LIVE AI'
                : providerStatus?.mode === 'MOCK'
                ? 'MOCK DEVELOPMENT'
                : 'AI UNAVAILABLE'}
            </div>
            <div>
              <span className="font-semibold text-slate-700">ಆವೃತ್ತಿ (Source):</span> Current article version (
              {locale === 'kn' ? 'ಕನ್ನಡ' : 'English'})
            </div>
          </div>

          {/* Provider Mode Alerts */}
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

          {/* Section 2: Unified Tabbed Navigation */}
          <div className="flex border-b border-indigo-200 gap-1" role="tablist" aria-label="AI Editorial Assistant Sections">
            <button
              type="button"
              role="tab"
              id="tab-suggestions"
              aria-selected={activeTab === 'suggestions'}
              aria-controls="panel-suggestions"
              onClick={() => setActiveTab('suggestions')}
              className={`px-3 py-2 text-xs font-bold rounded-t-lg transition flex items-center gap-1.5 ${
                activeTab === 'suggestions'
                  ? 'bg-white border-t-2 border-indigo-600 text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-indigo-600 hover:bg-white/60'
              }`}
            >
              <span>✨</span>
              <span>AI ಸಲಹೆಗಳು (AI Suggestions)</span>
            </button>

            <button
              type="button"
              role="tab"
              id="tab-review"
              aria-selected={activeTab === 'review'}
              aria-controls="panel-review"
              onClick={() => setActiveTab('review')}
              className={`px-3 py-2 text-xs font-bold rounded-t-lg transition flex items-center gap-1.5 ${
                activeTab === 'review'
                  ? 'bg-white border-t-2 border-indigo-600 text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-indigo-600 hover:bg-white/60'
              }`}
            >
              <span>🔎</span>
              <span>ಸಂಪಾದಕೀಯ ಪರಿಶೀಲನೆ (Editorial Review)</span>
              {editorialReviewResult && editorialReviewResult.items.length > 0 && (
                <span className="bg-amber-200 text-amber-900 text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold">
                  {editorialReviewResult.items.length}
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              id="tab-quality"
              aria-selected={activeTab === 'quality'}
              aria-controls="panel-quality"
              onClick={() => setActiveTab('quality')}
              className={`px-3 py-2 text-xs font-bold rounded-t-lg transition flex items-center gap-1.5 ${
                activeTab === 'quality'
                  ? 'bg-white border-t-2 border-indigo-600 text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-indigo-600 hover:bg-white/60'
              }`}
            >
              <span>⚠️</span>
              <span>ಗುಣಮಟ್ಟದ ಎಚ್ಚರಿಕೆಗಳು (Quality Warnings)</span>
              {qualityReport && qualityReport.warnings.length > 0 && (
                <span className="bg-rose-200 text-rose-900 text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold">
                  {qualityReport.warnings.length}
                </span>
              )}
            </button>
          </div>

          {/* ========================================================================= */}
          {/* TAB 1: AI SUGGESTIONS (Headlines, Summary, SEO, Social)                   */}
          {/* ========================================================================= */}
          {activeTab === 'suggestions' && (
            <div id="panel-suggestions" role="tabpanel" aria-labelledby="tab-suggestions" className="space-y-4">
              {/* Toolbar */}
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
                    disabled={isSuggestionsLoading || !content || providerStatus?.mode === 'UNAVAILABLE'}
                    onClick={() => runLegacyAI('translation', { sourceLocale: 'kn', targetLocale: 'en' })}
                    className="text-xs bg-white border border-slate-300 hover:border-indigo-500 hover:text-indigo-600 px-3 py-1.5 rounded-lg font-medium shadow-xs transition disabled:opacity-50"
                  >
                    🌐 ಇಂಗ್ಲಿಷ್ ಅನುವಾದ (Translate EN)
                  </button>

                  <button
                    type="button"
                    disabled={isSuggestionsLoading || !content || providerStatus?.mode === 'UNAVAILABLE'}
                    onClick={() => runLegacyAI('tags')}
                    className="text-xs bg-white border border-slate-300 hover:border-indigo-500 hover:text-indigo-600 px-3 py-1.5 rounded-lg font-medium shadow-xs transition disabled:opacity-50"
                  >
                    🏷️ ಟ್ಯಾಗ್ & ವರ್ಗ (Tags & Category)
                  </button>

                  <button
                    type="button"
                    disabled={isSuggestionsLoading || !title || providerStatus?.mode === 'UNAVAILABLE'}
                    onClick={() => runLegacyAI('duplicate_similarity')}
                    className="text-xs bg-white border border-slate-300 hover:border-indigo-500 hover:text-indigo-600 px-3 py-1.5 rounded-lg font-medium shadow-xs transition disabled:opacity-50"
                  >
                    🔎 ನಕಲು ಪತ್ತೆ (Duplicate Check)
                  </button>
                </div>
              </div>

              {/* Suggestions Loading */}
              {isSuggestionsLoading && (
                <div className="flex items-center gap-2 p-3 bg-white rounded-lg border border-indigo-100 text-sm text-indigo-700" aria-busy="true">
                  <div className="w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                  <span>AI ಸಲಹೆಗಳ ಪ್ರಕ್ರಿಯೆ ಪ್ರಗತಿಯಲ್ಲಿದೆ (Processing suggestions)...</span>
                </div>
              )}

              {/* Suggestions Error */}
              {suggestionsError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700" role="alert">
                  <strong>ದೋಷ:</strong> {suggestionsError}
                </div>
              )}

              {/* Suggestions Notice */}
              {suggestionsNotice && !isSuggestionsLoading && !suggestionsError && (
                <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800" role="status">
                  {suggestionsNotice}
                </div>
              )}

              {/* Suggestions Stale Alert */}
              {editorialResult && isSuggestionsStale && (
                <div className="p-2.5 bg-amber-100 border border-amber-300 rounded-lg text-xs text-amber-950 flex items-center gap-2 font-bold" role="alert">
                  <span className="text-base">⚠️</span>
                  <div>
                    <div>ಫಲಿತಾಂಶ ಹಳೆಯದಾಗಿದೆ — ಲೇಖನದ ಪಠ್ಯ ಬದಲಾಗಿದೆ.</div>
                    <div className="text-[11px] font-medium text-amber-900">Result is stale — article text has changed. [Use] buttons are disabled. Please regenerate suggestions.</div>
                  </div>
                </div>
              )}

              {/* Suggestions Result Container */}
              {editorialResult && !isSuggestionsLoading && !suggestionsError && (
                <div className="bg-white rounded-xl border border-indigo-200 p-4 shadow-xs space-y-4">
                  <div className="flex items-center justify-between border-b pb-2 flex-wrap gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                        ಸಲಹೆಗಳು ({editorialResult.operation})
                      </span>
                      {isSuggestionsStale && (
                        <span className="text-xs bg-amber-200 text-amber-950 border border-amber-400 px-2 py-0.5 rounded font-bold">
                          ⚠️ STALE / ಹಳೆಯ ಫಲಿತಾಂಶ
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
                      <h4 className="text-xs font-bold text-slate-700 uppercase">ಶೀರ್ಷಿಕೆ ಸಲಹೆಗಳು (Headlines)</h4>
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
                              disabled={isSuggestionsLoading || isSuggestionsStale}
                              title={
                                isSuggestionsStale
                                  ? 'ಫಲಿತಾಂಶ ಹಳೆಯದಾಗಿದೆ — ಲೇಖನದ ಪಠ್ಯ ಬದಲಾಗಿದೆ. ದಯವಿಟ್ಟು ಹೊಸದಾಗಿ ಸೃಷ್ಟಿಸಿ. (Result is stale — regenerate first)'
                                  : undefined
                              }
                              aria-label={`ಶೀರ್ಷಿಕೆ ಆಯ್ಕೆ ಬಳಸಿ (Use headline suggestion ${idx + 1})`}
                              onClick={() => {
                                if (!confirmSafeApply(title, 'ಶೀರ್ಷಿಕೆ (Title)')) return;
                                onApplyTitle(item.text);
                                recordProvenance('EDITORIAL_HEADLINE_SUGGESTIONS');
                                // Clear suggestions after applying a headline — the remaining alternatives
                                // were generated from the old title and must not be silently retained.
                                // The user can click "Suggest Headlines" again to generate fresh options.
                                setEditorialResult(null);
                                setSuggestionsNotice('ಶೀರ್ಷಿಕೆ ಅನ್ವಯಿಸಲಾಗಿದೆ. ಹೊಸ ಸಲಹೆಗಳಿಗಾಗಿ ಮತ್ತೆ ಸೃಷ್ಟಿಸಿ. (Headline applied. Generate again for fresh suggestions.)');
                              }}
                              className={`shrink-0 text-xs font-medium px-3 py-1.5 rounded-lg shadow-xs transition ${
                                isSuggestionsStale
                                  ? 'bg-slate-300 text-slate-500 cursor-not-allowed border border-slate-300'
                                  : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                              }`}
                            >
                              ಬಳಸಿ (Use)
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 2. Summary Suggestion */}
                  {editorialResult.summary && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-bold text-slate-700 uppercase">ಸಾರಾಂಶ (Summary / Deck)</h4>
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
                            disabled={isSuggestionsLoading || isSuggestionsStale}
                            title={
                              isSuggestionsStale
                                ? 'ಫಲಿತಾಂಶ ಹಳೆಯದಾಗಿದೆ — ಲೇಖನದ ಪಠ್ಯ ಬದಲಾಗಿದೆ. ದಯವಿಟ್ಟು ಹೊಸದಾಗಿ ಸೃಷ್ಟಿಸಿ. (Result is stale — regenerate first)'
                                : undefined
                            }
                            aria-label="ಸಾರಾಂಶ ಆಯ್ಕೆ ಬಳಸಿ (Use summary suggestion)"
                            onClick={() => {
                              if (!confirmSafeApply(existingSubtitle, 'ಸಾರಾಂಶ / ಮುಖ್ಯಾಂಶ (Subtitle / Summary)')) return;
                              onApplySummary(editorialResult.summary!.text, editorialResult.summary!.text);
                              recordProvenance('ARTICLE_SUMMARY');
                              // Clear result after applying — the session was tied to the article at generation time.
                              setEditorialResult(null);
                              setSuggestionsNotice('ಸಾರಾಂಶ ಅನ್ವಯಿಸಲಾಗಿದೆ. ಹೊಸ ಸಲಹೆಗಳಿಗಾಗಿ ಮತ್ತೆ ಸೃಷ್ಟಿಸಿ. (Summary applied. Generate again for fresh suggestions.)');
                            }}
                            className={`text-xs font-medium px-3 py-1.5 rounded-lg shadow-xs transition ${
                              isSuggestionsStale
                                ? 'bg-slate-300 text-slate-500 cursor-not-allowed border border-slate-300'
                                : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                            }`}
                          >
                            ಬಳಸಿ (Use)
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 3. SEO Metadata Suggestion */}
                  {editorialResult.seo && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-bold text-slate-700 uppercase">ಎಸ್ಇಒ (SEO Metadata)</h4>
                      <div className="p-3 border rounded-lg bg-slate-50/50 space-y-2 text-xs">
                        <div>
                          <span className="font-semibold text-slate-700">ಶೀರ್ಷಿಕೆ (Title):</span>{' '}
                          <span className="text-slate-900">{editorialResult.seo.title}</span>
                        </div>
                        <div>
                          <span className="font-semibold text-slate-700">ವಿವರಣೆ (Description):</span>{' '}
                          <span className="text-slate-900">{editorialResult.seo.description}</span>
                        </div>
                        {editorialResult.seo.keywords && editorialResult.seo.keywords.length > 0 && (
                          <div>
                            <span className="font-semibold text-slate-700">ಕೀವರ್ಡ್‌ಗಳು (Keywords):</span>{' '}
                            <span className="text-slate-600">{editorialResult.seo.keywords.join(', ')}</span>
                          </div>
                        )}
                        <div className="pt-2">
                          <button
                            type="button"
                            disabled={isSuggestionsLoading || isSuggestionsStale}
                            title={
                              isSuggestionsStale
                                ? 'ಫಲಿತಾಂಶ ಹಳೆಯದಾಗಿದೆ — ಲೇಖನದ ಪಠ್ಯ ಬದಲಾಗಿದೆ. ದಯವಿಟ್ಟು ಹೊಸದಾಗಿ ಸೃಷ್ಟಿಸಿ. (Result is stale — regenerate first)'
                                : undefined
                            }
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
                              // Clear result after applying — the session was tied to the article at generation time.
                              setEditorialResult(null);
                              setSuggestionsNotice('SEO ಮೆಟಾಡೇಟಾ ಅನ್ವಯಿಸಲಾಗಿದೆ. ಹೊಸ ಸಲಹೆಗಳಿಗಾಗಿ ಮತ್ತೆ ಸೃಷ್ಟಿಸಿ. (SEO applied. Generate again for fresh suggestions.)');
                            }}
                            className={`text-xs font-medium px-3 py-1.5 rounded-lg shadow-xs transition ${
                              isSuggestionsStale
                                ? 'bg-slate-300 text-slate-500 cursor-not-allowed border border-slate-300'
                                : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                            }`}
                          >
                            ಬಳಸಿ (Use)
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 4. Social Copy Suggestion */}
                  {editorialResult.social && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-bold text-slate-700 uppercase">ಸಾಮಾಜಿಕ ಜಾಲತಾಣ ಮುಖ್ಯಾಂಶ (Social Copy)</h4>
                      <div className="p-3 border rounded-lg bg-slate-50/50 space-y-2 text-xs">
                        <div>
                          <span className="font-semibold text-slate-700">ಕ್ಯಾಪ್ಷನ್ (Caption):</span>{' '}
                          <p className="text-slate-900 mt-1">{editorialResult.social.caption}</p>
                        </div>
                        {editorialResult.social.hashtags && editorialResult.social.hashtags.length > 0 && (
                          <div>
                            <span className="font-semibold text-slate-700">ಹ್ಯಾಶ್‌ಟ್ಯಾಗ್ಸ್ (Hashtags):</span>{' '}
                            <span className="text-indigo-600 font-medium">
                              {editorialResult.social.hashtags.join(' ')}
                            </span>
                          </div>
                        )}
                        <div className="pt-2 flex gap-2">
                          <button
                            type="button"
                            disabled={isSuggestionsLoading || isSuggestionsStale}
                            title={
                              isSuggestionsStale
                                ? 'ಫಲಿತಾಂಶ ಹಳೆಯದಾಗಿದೆ — ಲೇಖನದ ಪಠ್ಯ ಬದಲಾಗಿದೆ. ದಯವಿಟ್ಟು ಹೊಸದಾಗಿ ಸೃಷ್ಟಿಸಿ. (Result is stale — regenerate first)'
                                : undefined
                            }
                            aria-label="ಸಾಮಾಜಿಕ ಜಾಲತಾಣ ಮುಖ್ಯಾಂಶ ಬಳಸಿ (Use social copy suggestion)"
                            onClick={() => {
                              if (!confirmSafeApply(undefined, 'ಸಾಮಾಜಿಕ ಜಾಲತಾಣ ಮುಖ್ಯಾಂಶ (Social Copy)')) return;
                              if (onApplySocial) {
                                onApplySocial(
                                  editorialResult.social!.caption,
                                  editorialResult.social!.hashtags || []
                                );
                              } else {
                                navigator.clipboard?.writeText(
                                  `${editorialResult.social!.caption}\n\n${editorialResult.social!.hashtags?.join(' ') || ''}`
                                );
                                alert('ಸಾಮಾಜಿಕ ಜಾಲತಾಣ ಮುಖ್ಯಾಂಶವನ್ನು ಕ್ಲಿಪ್‌ಬೋರ್ಡ್‌ಗೆ ನಕಲಿಸಲಾಗಿದೆ (Copied to clipboard).');
                              }
                              recordProvenance('SOCIAL_COPY');
                              // Clear result after applying — the session was tied to the article at generation time.
                              setEditorialResult(null);
                              setSuggestionsNotice('ಸಾಮಾಜಿಕ ಜಾಲತಾಣ ಮುಖ್ಯಾಂಶ ಅನ್ವಯಿಸಲಾಗಿದೆ. ಹೊಸ ಸಲಹೆಗಳಿಗಾಗಿ ಮತ್ತೆ ಸೃಷ್ಟಿಸಿ. (Social copy applied. Generate again for fresh suggestions.)');
                            }}
                            className={`text-xs font-medium px-3 py-1.5 rounded-lg shadow-xs transition ${
                              isSuggestionsStale
                                ? 'bg-slate-300 text-slate-500 cursor-not-allowed border border-slate-300'
                                : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                            }`}
                          >
                            ಬಳಸಿ (Use)
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Legacy Result Rendering */}
              {legacyResult && !isSuggestionsLoading && (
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

                  {legacyAction === 'translation' && (
                    <div className="space-y-2 text-sm text-slate-700">
                      <p><strong>ಅನುವಾದಿತ ಶೀರ್ಷಿಕೆ:</strong> {legacyResult.title}</p>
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

                  {legacyAction === 'tags' && (
                    <div className="space-y-2 text-sm text-slate-700">
                      {legacyResult.suggestedCategoryId && (
                        <p>
                          <strong>ಸೂಚಿಸಲಾದ ವರ್ಗ:</strong>{' '}
                          <span className="font-semibold text-indigo-700">
                            {categories.find((c) => c.id === legacyResult.suggestedCategoryId)?.name_kn ||
                              legacyResult.suggestedCategorySlug}
                          </span>
                        </p>
                      )}
                      <p><strong>ಸೂಚಿಸಲಾದ ಟ್ಯಾಗ್‌ಗಳು:</strong> {legacyResult.tags?.join(', ')}</p>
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

          {/* ========================================================================= */}
          {/* TAB 2: EDITORIAL REVIEW & FACT-SAFETY (Advisory Warnings Only)           */}
          {/* ========================================================================= */}
          {activeTab === 'review' && (
            <div id="panel-review" role="tabpanel" aria-labelledby="tab-review" className="space-y-4">
              {/* Trust & Safety Notice */}
              <div className="p-3 bg-amber-50/80 border-l-4 border-amber-500 rounded-r text-xs text-amber-950 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <span>🔎</span>
                  <span>AI ವಿಮರ್ಶೆಯು / ಲೇಖನ ಪರಿಶೀಲನೆ ಸಂಪಾದಕೀಯ ನೆರವಿಗಾಗಿ ಮಾತ್ರ (AI Editorial & Article Review is Assistive Only)</span>
                </div>
                <p className="text-[11px] text-amber-900 font-semibold">
                  AI ವಿಮರ್ಶೆಯು ಸತ್ಯಾಸತ್ಯತೆಯನ್ನು ಪ್ರಮಾಣೀಕರಿಸುವುದಿಲ್ಲ.
                </p>
                <p className="text-[11px] text-amber-800">
                  AI review does not certify or verify factual accuracy. The newsroom editorial staff remains solely responsible for verifying facts and sources before publication.
                </p>
              </div>

              {/* Action Toolbar */}
              <div className="flex flex-wrap gap-2 items-center">
                <button
                  type="button"
                  disabled={isReviewLoading || (!title && !content) || providerStatus?.mode === 'UNAVAILABLE'}
                  onClick={runEditorialReview}
                  className="text-xs bg-amber-600 hover:bg-amber-700 text-white font-bold px-4 py-2 rounded-lg shadow-xs transition disabled:opacity-50 flex items-center gap-2"
                >
                  <span>🔎</span>
                  <span>ಸಂಪಾದಕೀಯ ಪರಿಶೀಲನೆ ಪ್ರಾರಂಭಿಸಿ (Run Editorial Review)</span>
                </button>
              </div>

              {/* Review Loading Indicator */}
              {isReviewLoading && (
                <div className="flex items-center gap-2 p-3 bg-white rounded-lg border border-amber-200 text-sm text-amber-900" aria-busy="true">
                  <div className="w-4 h-4 border-2 border-amber-600 border-t-transparent rounded-full animate-spin"></div>
                  <span>ಸಂಪಾದಕೀಯ ವಿಮರ್ಶೆ ಪ್ರಕ್ರಿಯೆ ಪ್ರಗತಿಯಲ್ಲಿದೆ (Analyzing draft for claim & attribution checks)...</span>
                </div>
              )}

              {/* Review Error */}
              {reviewError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700" role="alert">
                  <strong>ದೋಷ:</strong> {reviewError}
                </div>
              )}

              {/* Review Notice */}
              {reviewNotice && !isReviewLoading && !reviewError && (
                <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800" role="status">
                  {reviewNotice}
                </div>
              )}

              {/* Review Stale Alert */}
              {editorialReviewResult && isReviewStale && (
                <div className="p-2.5 bg-amber-100 border border-amber-300 rounded-lg text-xs text-amber-950 flex items-center gap-2 font-bold" role="alert">
                  <span className="text-base">⚠️</span>
                  <div>
                    <div>ಫಲಿತಾಂಶ ಹಳೆಯದಾಗಿದೆ — ಲೇಖನದ ಪಠ್ಯ ಬದಲಾಗಿದೆ.</div>
                    <div className="text-[11px] font-medium text-amber-900">Result is stale — article text has changed. Please re-run review.</div>
                  </div>
                </div>
              )}

              {/* Review Results Display */}
              {editorialReviewResult && !isReviewLoading && (
                <div className="space-y-3" role="region" aria-label="ಸಂಪಾದಕೀಯ ವಿಮರ್ಶೆ ವಿವರಗಳು">
                  {/* Results Subheader */}
                  <div className="flex items-center justify-between border-b pb-2 flex-wrap gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                        ಪರಿಶೀಲನಾ ವರದಿ (Review Report)
                      </span>
                      {editorialReviewResult.items.filter((i) => i.severity === 'HIGH').length > 0 && (
                        <span className="text-[10px] bg-rose-100 text-rose-800 font-bold px-2 py-0.5 rounded-full border border-rose-300">
                          {editorialReviewResult.items.filter((i) => i.severity === 'HIGH').length} ಗಂಭೀರ ಗಮನಾರ್ಹತೆ (High Priority)
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-500">
                      ಒಟ್ಟು ಎಚ್ಚರಿಕೆಗಳು: {editorialReviewResult.items.length}
                    </span>
                  </div>

                  {/* Summary Box */}
                  {editorialReviewResult.summary && (
                    <div className="p-2.5 bg-slate-50 border rounded-lg text-xs text-slate-700">
                      <p className="font-semibold text-slate-800 mb-0.5">ಸಾರಾಂಶ (Review Summary):</p>
                      <p>{editorialReviewResult.summary}</p>
                    </div>
                  )}

                  {/* Review Items List */}
                  {editorialReviewResult.items.length === 0 ? (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 font-medium">
                      ✅ ಯಾವುದೇ ತುರ್ತು ಸಂಪಾದಕೀಯ ಎಚ್ಚರಿಕೆಗಳು ಪತ್ತೆಯಾಗಿಲ್ಲ (No immediate editorial warnings identified in this draft. Independent human verification is still required before publication.)
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {editorialReviewResult.items.map((item: EditorialReviewItem, idx: number) => {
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
                                    ? '🔴 HIGH — ಮಾನವ ಪರಿಶೀಲನೆ ಶಿಫಾರಸು'
                                    : item.severity === 'WARNING'
                                    ? '⚠️ WARNING — ಪರಿಶೀಲಿಸಿ'
                                    : 'ℹ️ INFO — ಮಾಹಿತಿ'}
                                </span>

                                <span className="text-[10px] bg-white border border-slate-300 text-slate-700 px-2 py-0.5 rounded font-medium">
                                  {getCategoryLabel(item.category)}
                                </span>

                                <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                                  {getFieldLabel(item.field)}
                                </span>
                              </div>

                              {isAcknowledged && (
                                <span className="text-[10px] font-medium text-slate-500 bg-slate-200 px-2 py-0.5 rounded">
                                  ✓ ಪತ್ರಕರ್ತರಿಂದ ಗಮನಿಸಲಾಗಿದೆ (Noted for editorial follow-up — not verified — does not verify claim)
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

                            {/* Evidence Quote */}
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
                </div>
              )}
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 3: ARTICLE QUALITY WARNINGS (Deterministic Rule-Based Checks)        */}
          {/* ========================================================================= */}
          {activeTab === 'quality' && (
            <div id="panel-quality" role="tabpanel" aria-labelledby="tab-quality" className="space-y-4">
              {/* Quality Banner */}
              <div className="p-3 bg-blue-50/80 border-l-4 border-blue-500 rounded-r text-xs text-blue-900 space-y-0.5">
                <span className="font-bold block">
                  ನಿರ್ಣಾಯಕ ಗುಣಮಟ್ಟ ನಿಯಮಗಳು (Deterministic Quality Rules) — ಸ್ಥಳೀಯ ನಿಯಮಗಳು, ಯಾವುದೇ AI ಇಲ್ಲ
                </span>
                <span className="text-[11px] text-blue-800 block">
                  Local rule-based analysis only. No external AI, no predictive scoring, no factual verification.
                </span>
              </div>

              {/* Action Toolbar */}
              <div className="flex flex-wrap gap-2 items-center">
                <button
                  type="button"
                  disabled={isQualityLoading || (!title && !content)}
                  onClick={runQualityCheck}
                  className="text-xs bg-blue-600 hover:bg-blue-700 text-white font-bold px-4 py-2 rounded-lg shadow-xs transition disabled:opacity-50 flex items-center gap-2"
                >
                  <span>📊</span>
                  <span>ಗುಣಮಟ್ಟ ಪರಿಶೀಲನೆ ನಡೆಸಿ (Run Quality Check)</span>
                </button>
              </div>

              {/* Quality Loading Indicator */}
              {isQualityLoading && (
                <div className="flex items-center gap-2 p-3 bg-white rounded-lg border border-blue-200 text-sm text-blue-900" aria-busy="true">
                  <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                  <span>ಲೇಖನದ ಗುಣಮಟ್ಟ ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ (Evaluating article structure rules)...</span>
                </div>
              )}

              {/* Quality Error */}
              {qualityError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700" role="alert">
                  <strong>ದೋಷ:</strong> {qualityError}
                </div>
              )}

              {/* Quality Notice */}
              {qualityNotice && !isQualityLoading && !qualityError && (
                <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800" role="status">
                  {qualityNotice}
                </div>
              )}

              {/* Quality Report Results */}
              {qualityReport && !isQualityLoading && (
                <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-xs space-y-3">
                  <div className="flex items-center justify-between border-b pb-2 flex-wrap gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                        ಗುಣಮಟ್ಟ ಸ್ಕೋರ್: {qualityReport.score} / 100
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded font-bold bg-blue-100 text-blue-800">
                        ರೇಟಿಂಗ್: {qualityReport.rating}
                      </span>
                    </div>
                    <span className="text-[11px] text-gray-500">
                      ಒಟ್ಟು ಎಚ್ಚರಿಕೆಗಳು: {qualityReport.warnings.length}
                    </span>
                  </div>

                  {/* Severity Breakdown */}
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="p-2 bg-red-50 border border-red-200 rounded">
                      <span className="block font-bold text-red-800">🔴 ಗಂಭೀರ (High)</span>
                      <span className="text-base font-bold text-red-900">{qualityReport.severityCounts.high || 0}</span>
                    </div>
                    <div className="p-2 bg-amber-50 border border-amber-200 rounded">
                      <span className="block font-bold text-amber-800">⚠️ ಎಚ್ಚರಿಕೆ (Warning)</span>
                      <span className="text-base font-bold text-amber-900">{qualityReport.severityCounts.warning || 0}</span>
                    </div>
                    <div className="p-2 bg-blue-50 border border-blue-200 rounded">
                      <span className="block font-bold text-blue-800">ℹ️ ಮಾಹಿತಿ (Info)</span>
                      <span className="text-base font-bold text-blue-900">{qualityReport.severityCounts.info || 0}</span>
                    </div>
                  </div>

                  {/* Warnings List */}
                  {qualityReport.warnings.length === 0 ? (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 font-medium">
                      ✅ ಲೇಖನವು ಎಲ್ಲಾ ರಚನಾತ್ಮಕ ಗುಣಮಟ್ಟದ ಮಾನದಂಡಗಳನ್ನು ಪೂರೈಸಿದೆ (All structural quality criteria passed).
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {qualityReport.warnings.map((w, i) => (
                        <div key={i} className="p-2.5 border rounded-lg bg-gray-50 text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-gray-800 flex items-center gap-1">
                              <span>{w.severity === 'high' ? '🔴' : w.severity === 'warning' ? '⚠️' : 'ℹ️'}</span>
                              <span>{w.checkId}</span>
                            </span>
                            <span className="text-[10px] text-gray-500 font-mono">{w.field}</span>
                          </div>
                          <p className="text-gray-700">{w.message}</p>
                          {w.messageEn && w.messageEn !== w.message && (
                            <p className="text-[11px] text-gray-500">{w.messageEn}</p>
                          )}
                          {w.evidence && (
                            <p className="text-[11px] text-blue-700">
                              <strong>ಸಾಕ್ಷ್ಯ (Evidence):</strong> {w.evidence}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="pt-2 border-t text-[11px] text-gray-500 italic">
                    ಸೂಚನೆ: ಇದು ಕೇವಲ ನಿಯಮಾಧಾರಿತ ಗುಣಮಟ್ಟ ವಿಶ್ಲೇಷಣೆ. ಸತ್ಯಾಸತ್ಯತೆಯನ್ನು ಸಂಪಾದಕರು ಸ್ವತಃ ಪರಿಶೀಲಿಸಬೇಕು.
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
