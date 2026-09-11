'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { transitionArticleStatusAction } from '@/lib/cms/articles';
import { ROLES, ARTICLE_STATUSES, type Role, type Article, type ArticleStatus } from '@vartha/shared';

interface ApprovalQueueListProps {
  articles: Article[];
  role: Role;
  locale?: string;
}

export function ApprovalQueueList({
  articles,
  role,
  locale = 'kn',
}: ApprovalQueueListProps) {
  const router = useRouter();
  const [activeModal, setActiveModal] = useState<{
    isOpen: boolean;
    articleId: string;
    targetStatus: ArticleStatus | null;
    title: string;
  }>({ isOpen: false, articleId: '', targetStatus: null, title: '' });

  const [reasonText, setReasonText] = useState('');
  const [loadingId, setLoadingId] = useState<string | null>(null);

  async function handleQuickApprove(articleId: string) {
    setLoadingId(articleId);
    try {
      await transitionArticleStatusAction(articleId, ARTICLE_STATUSES.APPROVED);
      alert(locale === 'kn' ? 'ಲೇಖನವನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಅನುಮೋದಿಸಲಾಗಿದೆ' : 'Article approved successfully');
      router.refresh();
    } catch (err: any) {
      alert(`Approval error: ${err.message}`);
    } finally {
      setLoadingId(null);
    }
  }

  async function handleQuickPublish(articleId: string) {
    setLoadingId(articleId);
    try {
      await transitionArticleStatusAction(articleId, ARTICLE_STATUSES.PUBLISHED);
      alert(locale === 'kn' ? 'ಲೇಖನವನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಪ್ರಕಟಿಸಲಾಗಿದೆ' : 'Article published successfully');
      router.refresh();
    } catch (err: any) {
      alert(`Publish error: ${err.message}`);
    } finally {
      setLoadingId(null);
    }
  }

  async function handleConfirmFeedback() {
    if (!reasonText.trim() || !activeModal.targetStatus || !activeModal.articleId) return;
    setLoadingId(activeModal.articleId);
    try {
      await transitionArticleStatusAction(activeModal.articleId, activeModal.targetStatus, {
        reason: reasonText.trim(),
      });
      setActiveModal({ isOpen: false, articleId: '', targetStatus: null, title: '' });
      setReasonText('');
      router.refresh();
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    } finally {
      setLoadingId(null);
    }
  }

  return (
    <div className="space-y-4">
      {articles.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-gray-200">
          <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-3">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h3 className="text-base font-bold text-gray-900 mb-1">
            {locale === 'kn' ? 'ಅನುಮೋದನೆ ಸಾಲು ಖಾಲಿಯಾಗಿದೆ' : 'Approval Queue is Empty'}
          </h3>
          <p className="text-xs text-gray-500 max-w-sm mx-auto">
            {locale === 'kn'
              ? 'ಪ್ರಸ್ತುತ ಪರಿಶೀಲನೆಗೆ ಯಾವುದೇ ಲೇಖನಗಳು ಬಾಕಿ ಉಳಿದಿಲ್ಲ. ಹೊಸ ಸಲ್ಲಿಕೆಗಳು ಬಂದಾಗ ಇಲ್ಲಿ ಗೋಚರಿಸುತ್ತವೆ.'
              : 'All submitted articles have been reviewed. New submissions will appear here.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {articles.map((article: any) => {
            const isProcessing = loadingId === article.id;
            return (
              <div
                key={article.id}
                className="bg-white rounded-2xl p-5 border border-gray-200 shadow-xs hover:border-gray-300 transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
              >
                {/* Article Info */}
                <div className="flex items-start gap-4 flex-1">
                  {article.thumbnail_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={article.thumbnail_url}
                      alt={article.title}
                      className="w-20 h-14 rounded-lg object-cover border border-gray-100 flex-shrink-0"
                    />
                  ) : (
                    <div className="w-20 h-14 rounded-lg bg-gray-100 flex items-center justify-center text-gray-400 text-xs flex-shrink-0">
                      No Photo
                    </div>
                  )}

                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      {article.category && (
                        <span className="text-[11px] font-bold text-primary-700 bg-primary-50 px-2 py-0.5 rounded">
                          {locale === 'kn' ? article.category.name_kn : article.category.name_en}
                        </span>
                      )}
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                          article.priority === 'breaking'
                            ? 'bg-red-100 text-red-800'
                            : article.priority === 'high'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {article.priority || 'normal'}
                      </span>
                    </div>

                    <Link
                      href={locale === 'en' ? `/en/admin/articles/${article.id}/edit` : `/admin/articles/${article.id}/edit`}
                      className="font-bold text-gray-900 text-base hover:text-primary-600 transition-colors line-clamp-1"
                    >
                      {article.title}
                    </Link>

                    <div className="text-xs text-gray-500 mt-1 flex items-center gap-3">
                      <span>
                        {locale === 'kn' ? 'ವರದಿಗಾರ:' : 'Reporter:'}{' '}
                        <strong>{article.author?.display_name_kn || article.author?.full_name || 'Staff'}</strong>
                      </span>
                      <span>•</span>
                      <span>
                        {locale === 'kn' ? 'ಸಲ್ಲಿಸಿದ ಸಮಯ:' : 'Submitted:'}{' '}
                        {new Date(article.updated_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Queue Actions */}
                <div className="flex items-center gap-2 w-full md:w-auto justify-end border-t md:border-t-0 pt-3 md:pt-0 border-gray-100">
                  <Link
                    href={locale === 'en' ? `/en/admin/articles/${article.id}/edit` : `/admin/articles/${article.id}/edit`}
                    className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-semibold transition-colors"
                  >
                    {locale === 'kn' ? 'ಪರಿಶೀಲಿಸಿ' : 'Review'}
                  </Link>

                  <button
                    type="button"
                    onClick={() =>
                      setActiveModal({
                        isOpen: true,
                        articleId: article.id,
                        targetStatus: 'changes_requested',
                        title: locale === 'kn' ? 'ಬದಲಾವಣೆಗಳನ್ನು ಕೋರಿ' : 'Request Revisions',
                      })
                    }
                    disabled={isProcessing}
                    className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold transition-colors"
                  >
                    {locale === 'kn' ? 'ಬದಲಾವಣೆ ಕೋರಿ' : 'Request Changes'}
                  </button>

                  {role === ROLES.CHIEF_EDITOR && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveModal({
                            isOpen: true,
                            articleId: article.id,
                            targetStatus: ARTICLE_STATUSES.DRAFT,
                            title: locale === 'kn' ? 'ಲೇಖನ ತಿರಸ್ಕರಿಸಿ / ಕರಡಿಗೆ ಮರಳಿ ಕಳುಹಿಸಿ' : 'Reject / Return to Draft',
                          })
                        }
                        disabled={isProcessing}
                        className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg text-xs font-semibold transition-colors"
                      >
                        {locale === 'kn' ? 'ತಿರಸ್ಕರಿಸಿ' : 'Reject'}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleQuickApprove(article.id)}
                        disabled={isProcessing}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-colors"
                      >
                        {locale === 'kn' ? 'ಅನುಮೋದಿಸಿ' : 'Approve'}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleQuickPublish(article.id)}
                        disabled={isProcessing}
                        className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-colors"
                      >
                        {locale === 'kn' ? 'ತಕ್ಷಣ ಪ್ರಕಟಿಸಿ' : 'Publish'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Mandatory Reason Feedback Modal */}
      {activeModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-100">
            <h4 className="text-base font-bold text-gray-900 mb-2">{activeModal.title}</h4>
            <p className="text-xs text-gray-500 mb-3">
              {locale === 'kn'
                ? 'ವರದಿಗಾರರಿಗೆ ಕಾರಣವನ್ನು ನಮೂದಿಸುವುದು ಕಡ್ಡಾಯವಾಗಿದೆ.'
                : 'Providing explanatory feedback to the reporter is mandatory.'}
            </p>
            <textarea
              rows={4}
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
              placeholder={locale === 'kn' ? 'ಕಾರಣ ಅಥವಾ ಬದಲಾವಣೆಯ ವಿವರ ಬರೆಯಿರಿ...' : 'Enter feedback or reason...'}
              className="w-full p-3 text-xs border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 mb-4"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveModal({ isOpen: false, articleId: '', targetStatus: null, title: '' })}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmFeedback}
                disabled={!reasonText.trim() || Boolean(loadingId)}
                className="px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold"
              >
                Submit Feedback
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
