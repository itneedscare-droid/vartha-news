'use client';

import React, { useState, useEffect } from 'react';
import type { Category, Role } from '@vartha/shared';

interface AIAssistPanelProps {
  articleId?: string;
  title: string;
  content: string;
  categories: Category[];
  currentCategoryId?: string;
  role: Role;
  onApplyTitle: (newTitle: string) => void;
  onApplySummary: (dek: string, excerpt: string) => void;
  onApplySeo: (seoTitle: string, seoDesc: string, keywords: string[], slug: string) => void;
  onApplyCategory: (catId: string) => void;
  onApplyTranslation: (translatedTitle: string, translatedPlain: string) => void;
}

type AIAction =
  | 'headline'
  | 'summary'
  | 'translation'
  | 'seo_metadata'
  | 'tags'
  | 'review_warnings'
  | 'duplicate_similarity';

export function AIAssistPanel({
  articleId,
  title,
  content,
  categories,
  currentCategoryId,
  role,
  onApplyTitle,
  onApplySummary,
  onApplySeo,
  onApplyCategory,
  onApplyTranslation,
}: AIAssistPanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeAction, setActiveAction] = useState<AIAction | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [currentResult, setCurrentResult] = useState<any>(null);
  const [currentOutputId, setCurrentOutputId] = useState<string | null>(null);
  const [reviewStatus, setReviewStatus] = useState<string>('PENDING_REVIEW');
  const [isEditing, setIsEditing] = useState(false);
  const [editedText, setEditedText] = useState('');
  const [providerStatus, setProviderStatus] = useState<{
    mode: 'LIVE_AI' | 'MOCK' | 'UNAVAILABLE';
    model?: string;
    message?: string;
    isAvailable?: boolean;
  } | null>(null);

  useEffect(() => {
    fetch('/api/ai/status')
      .then((r) => r.json())
      .then((d) => setProviderStatus(d))
      .catch(() => setProviderStatus({ mode: 'UNAVAILABLE', message: 'AI status check failed' }));
  }, []);

  const runAI = async (jobType: AIAction, extraData: Record<string, any> = {}) => {
    setActiveAction(jobType);
    setIsLoading(true);
    setErrorMessage(null);
    setCurrentResult(null);
    setCurrentOutputId(null);
    setIsEditing(false);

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

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'AI generation failed');
      }

      setCurrentResult(data.output?.structured_output || null);
      setCurrentOutputId(data.output?.id || null);
      setReviewStatus(data.output?.review_status || 'PENDING_REVIEW');
    } catch (err: any) {
      setErrorMessage(err.message || 'AI request error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleReview = async (action: 'ACCEPTED' | 'REJECTED') => {
    if (!currentOutputId) return;

    try {
      const res = await fetch(`/api/ai/outputs/${currentOutputId}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });

      if (res.ok) {
        setReviewStatus(action);
        if (action === 'REJECTED') {
          setCurrentResult(null);
        }
      }
    } catch (err) {
      console.error('Failed to submit review:', err);
    }
  };

  return (
    <div className="border border-indigo-100 rounded-lg bg-indigo-50/40 p-4 my-4">
      {/* Header with Toggle & Explicit Provider State Badges */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xl">✨</span>
          <h3 className="font-semibold text-slate-800">AI ಸುದ್ದಿ ಸಹಾಯಕ (AI Newsroom Assist)</h3>
          <span className="text-xs bg-indigo-100 text-indigo-800 font-medium px-2 py-0.5 rounded-full">
            ಮಾನವ ಮೇಲ್ವಿಚಾರಣೆ ಕಡ್ಡಾಯ
          </span>

          {/* Distinct Provider State Badges */}
          {providerStatus?.mode === 'LIVE_AI' && (
            <span className="text-xs bg-emerald-100 text-emerald-800 font-semibold px-2 py-0.5 rounded-full border border-emerald-300">
              🟢 LIVE AI ({providerStatus.model || 'Gemini'})
            </span>
          )}
          {providerStatus?.mode === 'MOCK' && (
            <span className="text-xs bg-amber-100 text-amber-900 font-semibold px-2 py-0.5 rounded-full border border-amber-300" title="Deterministic test fixtures only - not real AI">
              🧪 MOCK / DEVELOPMENT (ಪರೀಕ್ಷಾ ಮಾದರಿ)
            </span>
          )}
          {providerStatus?.mode === 'UNAVAILABLE' && (
            <span className="text-xs bg-rose-100 text-rose-900 font-semibold px-2 py-0.5 rounded-full border border-rose-300">
              🔴 AI ಲಭ್ಯವಿಲ್ಲ (AI UNAVAILABLE)
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 bg-white border border-indigo-200 px-3 py-1 rounded shadow-sm"
        >
          {isOpen ? 'ಮುಚ್ಚಿ (Hide)' : 'ತೆರೆಯಿರಿ (Open)'}
        </button>
      </div>

      {isOpen && (
        <div className="mt-4 space-y-4">
          {/* Prominent Environmental Warning Banner */}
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

          {/* Action Buttons Toolbar */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isLoading || !title || providerStatus?.mode === 'UNAVAILABLE'}
              onClick={() => runAI('headline')}
              className="text-xs bg-white border border-slate-300 hover:border-indigo-500 hover:text-indigo-600 px-3 py-1.5 rounded-md font-medium shadow-sm transition disabled:opacity-50"
            >
              📝 ಶೀರ್ಷಿಕೆ ಸಲಹೆಗಳು (Headlines)
            </button>

            <button
              type="button"
              disabled={isLoading || !content || providerStatus?.mode === 'UNAVAILABLE'}
              onClick={() => runAI('summary')}
              className="text-xs bg-white border border-slate-300 hover:border-indigo-500 hover:text-indigo-600 px-3 py-1.5 rounded-md font-medium shadow-sm transition disabled:opacity-50"
            >
              📋 ಸಾರಾಂಶ (Summary)
            </button>

            <button
              type="button"
              disabled={isLoading || !content || providerStatus?.mode === 'UNAVAILABLE'}
              onClick={() => runAI('translation', { sourceLocale: 'kn', targetLocale: 'en' })}
              className="text-xs bg-white border border-slate-300 hover:border-indigo-500 hover:text-indigo-600 px-3 py-1.5 rounded-md font-medium shadow-sm transition disabled:opacity-50"
            >
              🌐 ಇಂಗ್ಲಿಷ್ ಅನುವಾದ (Translate EN)
            </button>

            <button
              type="button"
              disabled={isLoading || !title || providerStatus?.mode === 'UNAVAILABLE'}
              onClick={() => runAI('seo_metadata')}
              className="text-xs bg-white border border-slate-300 hover:border-indigo-500 hover:text-indigo-600 px-3 py-1.5 rounded-md font-medium shadow-sm transition disabled:opacity-50"
            >
              🔍 ಎಸ್ಇಒ (SEO Assist)
            </button>

            <button
              type="button"
              disabled={isLoading || !content || providerStatus?.mode === 'UNAVAILABLE'}
              onClick={() => runAI('tags')}
              className="text-xs bg-white border border-slate-300 hover:border-indigo-500 hover:text-indigo-600 px-3 py-1.5 rounded-md font-medium shadow-sm transition disabled:opacity-50"
            >
              🏷️ ಟ್ಯಾಗ್ & ವರ್ಗ (Tags & Category)
            </button>

            <button
              type="button"
              disabled={isLoading || !content || providerStatus?.mode === 'UNAVAILABLE'}
              onClick={() => runAI('review_warnings')}
              className="text-xs bg-white border border-amber-300 hover:border-amber-500 text-amber-900 px-3 py-1.5 rounded-md font-medium shadow-sm transition disabled:opacity-50"
            >
              ⚠️ ಲೇಖನ ಪರಿಶೀಲನೆ (Review Warnings)
            </button>

            <button
              type="button"
              disabled={isLoading || !title || providerStatus?.mode === 'UNAVAILABLE'}
              onClick={() => runAI('duplicate_similarity')}
              className="text-xs bg-white border border-slate-300 hover:border-indigo-500 hover:text-indigo-600 px-3 py-1.5 rounded-md font-medium shadow-sm transition disabled:opacity-50"
            >
              🔎 ನಕಲು ಪತ್ತೆ (Duplicate Check)
            </button>
          </div>

          {/* Loading Indicator */}
          {isLoading && (
            <div className="flex items-center gap-2 p-3 bg-white rounded border border-indigo-100 text-sm text-indigo-700">
              <div className="w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
              <span>AI ವಿಶ್ಲೇಷಣೆ ಪ್ರಕ್ರಿಯೆಯಲ್ಲಿದೆ (Processing AI job)...</span>
            </div>
          )}

          {/* Error Banner */}
          {errorMessage && (
            <div className="p-3 bg-red-50 border border-red-200 rounded text-sm text-red-700">
              <strong>ದೋಷ:</strong> {errorMessage}
            </div>
          )}

          {/* AI Result Review Card */}
          {currentResult && !isLoading && (
            <div className="bg-white rounded-lg border border-indigo-200 p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between border-b pb-2 flex-wrap gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    AI ಫಲಿತಾಂಶ ({activeAction})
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
                  {providerStatus?.mode === 'MOCK' ? (
                    <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-semibold border border-amber-300">
                      🧪 ಪರೀಕ್ಷಾ ಡೇಟಾ (Mock Fixture - Not Real AI)
                    </span>
                  ) : (
                    <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-semibold border border-emerald-300">
                      🟢 ಲೈವ್ AI
                    </span>
                  )}
                </div>
                <span className="text-xs text-slate-400">ವಿಶ್ವಾಸಾರ್ಹತೆ: ಉನ್ನತ (HIGH)</span>
              </div>

              {/* Headlines Rendering */}
              {activeAction === 'headline' && currentResult.options && (
                <div className="space-y-2">
                  {currentResult.options.map((opt: any, idx: number) => (
                    <div
                      key={idx}
                      className="p-2 border rounded hover:bg-slate-50 flex items-center justify-between gap-2"
                    >
                      <div>
                        <span className="text-[10px] font-bold uppercase bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded mr-2">
                          {opt.type}
                        </span>
                        <span className="text-sm font-medium text-slate-800">{opt.headline_kn}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onApplyTitle(opt.headline_kn);
                          handleReview('ACCEPTED');
                        }}
                        className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-2.5 py-1 rounded"
                      >
                        ಬಳಸಿ (Use)
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Summary Rendering */}
              {activeAction === 'summary' && (
                <div className="space-y-2 text-sm text-slate-700">
                  <p>
                    <strong>ಡೆಕ್ / ಮುಖ್ಯಾಂಶ:</strong> {currentResult.dek_kn}
                  </p>
                  <p>
                    <strong>ಸಂಕ್ಷಿಪ್ತ ಸಾರಾಂಶ:</strong> {currentResult.short_summary_kn}
                  </p>
                  {currentResult.key_points_kn && (
                    <ul className="list-disc pl-5 space-y-1">
                      {currentResult.key_points_kn.map((pt: string, idx: number) => (
                        <li key={idx}>{pt}</li>
                      ))}
                    </ul>
                  )}
                  <div className="pt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onApplySummary(currentResult.dek_kn, currentResult.short_summary_kn);
                        handleReview('ACCEPTED');
                      }}
                      className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-3 py-1.5 rounded"
                    >
                      ಸಾರಾಂಶ ಅನ್ವಯಿಸಿ (Apply Summary)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReview('REJECTED')}
                      className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-600 font-medium px-3 py-1.5 rounded"
                    >
                      ತಿರಸ್ಕರಿಸಿ (Reject)
                    </button>
                  </div>
                </div>
              )}

              {/* Translation Rendering */}
              {activeAction === 'translation' && (
                <div className="space-y-2 text-sm text-slate-700">
                  <p>
                    <strong>ಅನುವಾದಿತ ಶೀರ್ಷಿಕೆ:</strong> {currentResult.title}
                  </p>
                  <p className="bg-slate-50 p-2 rounded text-xs">{currentResult.content_plain}</p>
                  <div className="pt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onApplyTranslation(currentResult.title, currentResult.content_plain);
                        handleReview('ACCEPTED');
                      }}
                      className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-3 py-1.5 rounded"
                    >
                      ಅನುವಾದ ಬಳಸಿ (Use Translation)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReview('REJECTED')}
                      className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-600 font-medium px-3 py-1.5 rounded"
                    >
                      ತಿರಸ್ಕರಿಸಿ (Reject)
                    </button>
                  </div>
                </div>
              )}

              {/* SEO Rendering */}
              {activeAction === 'seo_metadata' && (
                <div className="space-y-2 text-sm text-slate-700">
                  <p>
                    <strong>ಎಸ್ಇಒ ಶೀರ್ಷಿಕೆ:</strong> {currentResult.seo_title_kn}
                  </p>
                  <p>
                    <strong>ಮೆಟಾ ವಿವರಣೆ:</strong> {currentResult.seo_description_kn}
                  </p>
                  <p>
                    <strong>ಸ್ಲಗ್ (URL):</strong> <code>{currentResult.slug_suggestion}</code>
                  </p>
                  <div className="pt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onApplySeo(
                          currentResult.seo_title_kn,
                          currentResult.seo_description_kn,
                          currentResult.keywords || [],
                          currentResult.slug_suggestion
                        );
                        handleReview('ACCEPTED');
                      }}
                      className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-3 py-1.5 rounded"
                    >
                      ಎಸ್ಇಒ ಅನ್ವಯಿಸಿ (Apply SEO)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReview('REJECTED')}
                      className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-600 font-medium px-3 py-1.5 rounded"
                    >
                      ತಿರಸ್ಕರಿಸಿ (Reject)
                    </button>
                  </div>
                </div>
              )}

              {/* Tags & Category Rendering */}
              {activeAction === 'tags' && (
                <div className="space-y-2 text-sm text-slate-700">
                  {currentResult.suggestedCategoryId && (
                    <p>
                      <strong>ಸೂಚಿಸಲಾದ ವರ್ಗ (Approved Category):</strong>{' '}
                      <span className="font-semibold text-indigo-700">
                        {categories.find((c) => c.id === currentResult.suggestedCategoryId)?.name_kn ||
                          currentResult.suggestedCategorySlug}
                      </span>
                    </p>
                  )}
                  <p>
                    <strong>ಸೂಚಿಸಲಾದ ಟ್ಯಾಗ್‌ಗಳು:</strong> {currentResult.tags?.join(', ')}
                  </p>
                  <div className="pt-2 flex gap-2">
                    {currentResult.suggestedCategoryId && (
                      <button
                        type="button"
                        onClick={() => {
                          onApplyCategory(currentResult.suggestedCategoryId);
                          handleReview('ACCEPTED');
                        }}
                        className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-3 py-1.5 rounded"
                      >
                        ವರ್ಗ ಅನ್ವಯಿಸಿ (Apply Category)
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleReview('REJECTED')}
                      className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-600 font-medium px-3 py-1.5 rounded"
                    >
                      ತಿರಸ್ಕರಿಸಿ (Reject)
                    </button>
                  </div>
                </div>
              )}

              {/* Review Warnings Rendering */}
              {activeAction === 'review_warnings' && (
                <div className="space-y-2">
                  {currentResult.warnings?.length === 0 ? (
                    <p className="text-xs text-green-700 font-medium bg-green-50 p-2 rounded">
                      ✅ ಯಾವುದೇ ಗಂಭೀರ ವ್ಯತ್ಯಾಸಗಳು ಅಥವಾ ಅಸಂಗತತೆಗಳು ಕಂಡುಬಂದಿಲ್ಲ (No editorial warnings found).
                    </p>
                  ) : (
                    currentResult.warnings?.map((w: any, idx: number) => (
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
              {activeAction === 'duplicate_similarity' && (
                <div className="space-y-2 text-xs">
                  <p className="font-semibold text-slate-800">
                    ಸ್ಥಿತಿ:{' '}
                    <span
                      className={`px-2 py-0.5 rounded ${
                        currentResult.category === 'LIKELY_DUPLICATE'
                          ? 'bg-red-100 text-red-800 font-bold'
                          : currentResult.category === 'POSSIBLY_RELATED'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-green-100 text-green-800'
                      }`}
                    >
                      {currentResult.category}
                    </span>
                  </p>
                  {currentResult.matched_articles?.length > 0 ? (
                    <div className="space-y-1 mt-2">
                      <p className="font-medium text-slate-600">ಹೊಂದಾಣಿಕೆಯಾದ ಇತ್ತೀಚಿನ ಲೇಖನಗಳು:</p>
                      {currentResult.matched_articles.map((m: any, idx: number) => (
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
