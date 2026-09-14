'use client';

import React, { useState } from 'react';
import type { Role, ArticleQualityReport, QualitySeverity } from '@vartha/shared';
import {
  runArticleQualityCheckAction,
  evaluateDraftQualityAction,
} from '@/lib/cms/article-quality';

interface ArticleQualityPanelProps {
  articleId?: string;
  role: Role;
  locale?: string;
  title: string;
  contentPlain?: string;
  excerpt?: string;
  categoryId?: string;
  slug?: string;
  onReportChange?: (report: ArticleQualityReport | null) => void;
}

function formatWesternDateTime(date: Date | string | null | undefined): string {
  if (!date) return '';
  const d = date instanceof Date ? date : new Date(date);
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

function getRatingColor(rating: string) {
  switch (rating) {
    case 'excellent':
      return {
        bg: 'bg-emerald-50',
        border: 'border-emerald-200',
        text: 'text-emerald-800',
        badge: 'bg-emerald-600 text-white',
        bar: 'bg-emerald-500',
      };
    case 'good':
      return {
        bg: 'bg-blue-50',
        border: 'border-blue-200',
        text: 'text-blue-800',
        badge: 'bg-blue-600 text-white',
        bar: 'bg-blue-500',
      };
    case 'needs_review':
      return {
        bg: 'bg-amber-50',
        border: 'border-amber-200',
        text: 'text-amber-800',
        badge: 'bg-amber-600 text-white',
        bar: 'bg-amber-500',
      };
    case 'poor':
    default:
      return {
        bg: 'bg-red-50',
        border: 'border-red-200',
        text: 'text-red-800',
        badge: 'bg-red-600 text-white',
        bar: 'bg-red-500',
      };
  }
}

function getSeverityBadge(severity: QualitySeverity) {
  switch (severity) {
    case 'high':
      return {
        icon: '🔴',
        labelKn: 'ಗಂಭೀರ (High)',
        border: 'border-red-300',
        bg: 'bg-red-50',
        text: 'text-red-800',
      };
    case 'warning':
      return {
        icon: '⚠️',
        labelKn: 'ಎಚ್ಚರಿಕೆ (Warning)',
        border: 'border-amber-300',
        bg: 'bg-amber-50',
        text: 'text-amber-800',
      };
    case 'info':
    default:
      return {
        icon: 'ℹ️',
        labelKn: 'ಮಾಹಿತಿ (Info)',
        border: 'border-blue-200',
        bg: 'bg-blue-50',
        text: 'text-blue-800',
      };
  }
}

function getFieldLabel(field: string, locale: string) {
  switch (field) {
    case 'title':
      return locale === 'kn' ? 'ಮುಖ್ಯಾಂಶ (Headline)' : 'Headline';
    case 'content':
      return locale === 'kn' ? 'ವಿವರ ಪಠ್ಯ (Body)' : 'Body Content';
    case 'excerpt':
      return locale === 'kn' ? 'ಸಂಕ್ಷಿಪ್ತ (Excerpt)' : 'Excerpt';
    case 'category_id':
      return locale === 'kn' ? 'ವರ್ಗ (Category)' : 'Category';
    case 'slug':
      return locale === 'kn' ? 'ಸ್ಲಗ್ (Slug)' : 'URL Slug';
    default:
      return locale === 'kn' ? 'ಸಾಮಾನ್ಯ (General)' : 'General';
  }
}

/**
 * Editorial Quality Panel component for ArticleForm.
 *
 * Guarantees:
 * - Assistive only: never automatically mutates fields, workflow status, or content.
 * - 100% Western numerals (0-9).
 * - Kannada-first language presentation.
 * - Accessible with ARIA attributes and semantic structure.
 */
export function ArticleQualityPanel({
  articleId,
  locale = 'kn',
  title,
  contentPlain,
  excerpt,
  categoryId,
  slug,
  onReportChange,
}: ArticleQualityPanelProps) {
  const [report, setReport] = useState<ArticleQualityReport | null>(null);
  const [status, setStatus] = useState<'idle' | 'checking' | 'completed' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(true);

  const handleRunQualityCheck = async () => {
    setStatus('checking');
    setErrorMessage(null);

    try {
      let res: ArticleQualityReport;
      if (articleId) {
        // Persisted article check
        res = await runArticleQualityCheckAction(articleId);
      } else {
        // In-memory draft check
        res = await evaluateDraftQualityAction({
          title,
          content_plain: contentPlain,
          excerpt,
          category_id: categoryId,
          slug,
          locale,
        });
      }

      setReport(res);
      setStatus('completed');
      onReportChange?.(res);
    } catch (err: any) {
      console.error('Failed to run quality check:', err);
      setStatus('error');
      setErrorMessage(
        err?.message ||
          (locale === 'kn'
            ? 'ಗುಣಮಟ್ಟ ಪರಿಶೀಲನೆ ನಡೆಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.'
            : 'Failed to run quality check.')
      );
    }
  };

  const ratingColors = report ? getRatingColor(report.rating) : null;

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden transition">
      {/* Panel Header */}
      <div className="p-4 bg-gray-50/80 border-b border-gray-200/80 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="text-lg" aria-hidden="true">
            📊
          </span>
          <div>
            <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
              {locale === 'kn' ? 'ಲೇಖನ ಗುಣಮಟ್ಟ ಪರಿಶೀಲನೆ' : 'Article Quality'}
            </h3>
            <p className="text-[10px] text-gray-500">
              {locale === 'kn'
                ? 'ಸಂಪಾದಕೀಯ ಮಾರ್ಗದರ್ಶನ (Editorial Intelligence)'
                : 'Assistive Quality Analysis'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {report && (
            <span
              className={`text-[11px] font-bold px-2 py-0.5 rounded-full font-mono ${ratingColors?.badge}`}
            >
              {report.score} / 100
            </span>
          )}

          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            aria-expanded={isExpanded}
            aria-label={isExpanded ? 'Collapse panel' : 'Expand panel'}
            className="text-gray-400 hover:text-gray-600 p-1 rounded-md hover:bg-gray-200/50 transition focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
            <svg
              className={`w-4 h-4 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
        </div>
      </div>

      {/* Panel Body */}
      {isExpanded && (
        <div className="p-4 space-y-4">
          {/* Idle State */}
          {status === 'idle' && (
            <div className="space-y-3 text-center py-2">
              <p className="text-xs text-gray-600">
                {locale === 'kn'
                  ? 'ಲೇಖನದ ಮುಖ್ಯಾಂಶ, ವಿವರ, ರಚನೆ ಮತ್ತು ಭಾಷಾ ನಿಖರತೆಯನ್ನು ಪರಿಶೀಲಿಸಲು ಬಟನ್ ಒತ್ತಿರಿ.'
                  : 'Run an offline deterministic check on headline, body, structure, and language.'}
              </p>
              <button
                type="button"
                onClick={handleRunQualityCheck}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-primary-600 hover:bg-primary-700 rounded-xl transition shadow-xs focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-1"
              >
                <span>📊</span>
                <span>{locale === 'kn' ? 'ಗುಣಮಟ್ಟ ಪರಿಶೀಲಿಸಿ' : 'Run Quality Check'}</span>
              </button>
            </div>
          )}

          {/* Checking / Loading State */}
          {status === 'checking' && (
            <div
              role="status"
              aria-live="polite"
              className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-xs flex items-center gap-3 animate-pulse"
            >
              <span className="inline-block w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
              <div>
                <p className="font-bold">
                  {locale === 'kn' ? 'ಗುಣಮಟ್ಟ ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ...' : 'Analyzing Quality...'}
                </p>
                <p className="text-[11px] text-blue-600">
                  {locale === 'kn'
                    ? 'ಮುಖ್ಯಾಂಶ, ರಚನೆ ಹಾಗೂ ಪಠ್ಯ ನಿಯಮಗಳನ್ನು ಪರೀಕ್ಷಿಸಲಾಗುತ್ತಿದೆ'
                    : 'Evaluating headline, body, and structure consistency'}
                </p>
              </div>
            </div>
          )}

          {/* Error State */}
          {status === 'error' && errorMessage && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2.5"
            >
              <span className="text-sm">⚠️</span>
              <div>
                <p className="font-bold">{locale === 'kn' ? 'ಪರಿಶೀಲನಾ ದೋಷ' : 'Analysis Error'}</p>
                <p className="text-[11px] mt-0.5 text-red-700">{errorMessage}</p>
                <button
                  type="button"
                  onClick={handleRunQualityCheck}
                  className="mt-2 text-[11px] font-semibold text-red-800 underline hover:text-red-900"
                >
                  {locale === 'kn' ? 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ' : 'Try again'}
                </button>
              </div>
            </div>
          )}

          {/* Completed State */}
          {status === 'completed' && report && (
            <div className="space-y-4">
              {/* Score & Rating Overview Card */}
              <div className={`p-4 rounded-xl border ${ratingColors?.border} ${ratingColors?.bg} space-y-3`}>
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider font-bold text-gray-500 block">
                      {locale === 'kn' ? 'ಗುಣಮಟ್ಟ ಸೂಚ್ಯಂಕ' : 'Quality Score'}
                    </span>
                    <span className="text-2xl font-black font-mono text-gray-900">
                      {report.score}{' '}
                      <span className="text-xs font-normal text-gray-500">/ 100</span>
                    </span>
                  </div>

                  <div className="text-right">
                    <span className={`inline-block text-xs font-bold px-2.5 py-1 rounded-lg ${ratingColors?.badge}`}>
                      {locale === 'kn' ? report.ratingLabelKn : report.ratingLabelEn}
                    </span>
                  </div>
                </div>

                {/* Score Progress Bar */}
                <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-500 ${ratingColors?.bar}`}
                    style={{ width: `${report.score}%` }}
                  />
                </div>

                {/* Severity Breakdown Pills */}
                <div className="flex items-center gap-2 pt-1 text-[11px] font-mono">
                  <span className="px-2 py-0.5 rounded bg-red-100 text-red-800 font-semibold">
                    {report.severityCounts.high} {locale === 'kn' ? 'ಗಂಭೀರ' : 'High'}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                    {report.severityCounts.warning} {locale === 'kn' ? 'ಎಚ್ಚರಿಕೆ' : 'Warning'}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-semibold">
                    {report.severityCounts.info} {locale === 'kn' ? 'ಮಾಹಿತಿ' : 'Info'}
                  </span>
                </div>
              </div>

              {/* No Warnings State */}
              {report.warnings.length === 0 && (
                <div
                  role="status"
                  aria-live="polite"
                  className="p-5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-emerald-900 text-xs text-center space-y-1"
                >
                  <div className="text-base" aria-hidden="true">
                    ✅
                  </div>
                  <p className="font-bold text-sm text-emerald-900">
                    {locale === 'kn'
                      ? 'ಉತ್ತಮ ಗುಣಮಟ್ಟದ ಲೇಖನ!'
                      : 'Excellent Quality!'}
                  </p>
                  <p className="text-[11px] text-emerald-700">
                    {locale === 'kn'
                      ? 'ಯಾವುದೇ ದೋಷಗಳು ಅಥವಾ ಎಚ್ಚರಿಕೆಗಳು ಕಂಡುಬಂದಿಲ್ಲ.'
                      : 'No quality warnings found. Article structure is clean.'}
                  </p>
                </div>
              )}

              {/* Warnings List */}
              {report.warnings.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-[11px] font-bold text-gray-700 uppercase tracking-wider">
                    {locale === 'kn'
                      ? `ಸೂಚನೆಗಳು ಮತ್ತು ಎಚ್ಚರಿಕೆಗಳು (${report.warnings.length})`
                      : `Warnings & Suggestions (${report.warnings.length})`}
                  </h4>

                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {report.warnings.map((w, idx) => {
                      const sev = getSeverityBadge(w.severity);
                      return (
                        <div
                          key={`${w.checkId}-${idx}`}
                          className={`p-3 rounded-xl border ${sev.border} ${sev.bg} space-y-1.5 transition`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-gray-900">
                              <span>{sev.icon}</span>
                              <span>{locale === 'kn' ? w.message : w.messageEn}</span>
                            </span>
                            <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-white/80 border border-gray-200 text-gray-600 shrink-0">
                              {getFieldLabel(w.field, locale)}
                            </span>
                          </div>

                          {w.evidence && (
                            <div className="text-[10px] text-gray-600 bg-white/70 p-1.5 rounded border border-gray-200/60 font-mono">
                              <span className="font-bold text-gray-500 mr-1">
                                {locale === 'kn' ? 'ಸಾಕ್ಷಿ:' : 'Evidence:'}
                              </span>
                              {w.evidence}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Footer Meta & Re-run Action */}
              <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-[11px] text-gray-500">
                <span className="font-mono text-[10px]">
                  {formatWesternDateTime(report.timestamp)}
                </span>
                <button
                  type="button"
                  onClick={handleRunQualityCheck}
                  className="font-semibold text-primary-600 hover:text-primary-800 transition focus:outline-none"
                >
                  🔄 {locale === 'kn' ? 'ಪುನಃ ಪರಿಶೀಲಿಸಿ' : 'Re-check'}
                </button>
              </div>

              {/* Assistive Notice */}
              <p className="text-[10px] text-gray-400 text-center italic">
                {locale === 'kn'
                  ? 'ಸಂಪಾದಕೀಯ ಮಾರ್ಗದರ್ಶನ ಮಾತ್ರ • ಯಾವುದೇ ಸ್ವಯಂಚಾಲಿತ ಬದಲಾವಣೆ ಆಗುವುದಿಲ್ಲ'
                  : 'Editorial guidance only • No automatic content changes'}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
