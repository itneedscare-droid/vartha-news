'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ToggleBreakingButton } from './ToggleBreakingButton';
import { DeleteDraftListButton } from './DeleteDraftListButton';
import {
  bulkUnpublishArticlesAction,
  bulkTrashArticlesAction,
} from '@/lib/cms/articles';

interface ArticleItem {
  id: string;
  title: string;
  slug: string;
  status: string;
  thumbnail_url?: string | null;
  is_breaking?: boolean | null;
  is_featured?: boolean | null;
  version?: number | null;
  updated_at: string;
  category?: {
    id: string;
    name_kn: string;
    name_en?: string | null;
  } | null;
  author?: {
    full_name?: string | null;
    display_name_kn?: string | null;
  } | null;
}

interface ArticlesTableWithBulkActionsProps {
  articles: ArticleItem[];
  locale: string;
  prefix: string;
  canManageBreaking: boolean;
  canUnpublish: boolean;
  canTrash: boolean;
}

export function ArticlesTableWithBulkActions({
  articles,
  locale,
  prefix,
  canManageBreaking,
  canUnpublish,
  canTrash,
}: ArticlesTableWithBulkActionsProps) {
  const router = useRouter();
  const isKn = locale === 'kn';

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmModal, setConfirmModal] = useState<{
    type: 'unpublish' | 'trash';
    count: number;
    titles: string[];
  } | null>(null);
  const [processing, setProcessing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const allVisibleIds = articles.map((a) => a.id);
  const allSelected = allVisibleIds.length > 0 && allVisibleIds.every((id) => selectedIds.includes(id));

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(allVisibleIds);
    }
  }

  function toggleSelectRow(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function handleOpenUnpublishConfirm() {
    const selectedArticles = articles.filter((a) => selectedIds.includes(a.id));
    const publishedSelected = selectedArticles.filter((a) => a.status === 'published');

    if (publishedSelected.length === 0) {
      setFeedback({
        type: 'error',
        message: isKn
          ? 'ಆಯ್ಕೆಮಾಡಿದ ಲೇಖನಗಳಲ್ಲಿ ಯಾವುದೂ ಪ್ರಕಟಿತವಾಗಿಲ್ಲ (No published articles selected).'
          : 'None of the selected articles are currently published.',
      });
      return;
    }

    setConfirmModal({
      type: 'unpublish',
      count: publishedSelected.length,
      titles: publishedSelected.map((a) => a.title),
    });
  }

  function handleOpenTrashConfirm() {
    const selectedArticles = articles.filter((a) => selectedIds.includes(a.id));
    if (selectedArticles.length === 0) return;

    setConfirmModal({
      type: 'trash',
      count: selectedArticles.length,
      titles: selectedArticles.map((a) => a.title),
    });
  }

  async function handleConfirmAction() {
    if (!confirmModal) return;
    setProcessing(true);
    setFeedback(null);

    try {
      if (confirmModal.type === 'unpublish') {
        const res = await bulkUnpublishArticlesAction(selectedIds);
        setFeedback({
          type: 'success',
          message: isKn
            ? `${res.count} ಲೇಖನಗಳನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಹಿಂಪಡೆಯಲಾಗಿದೆ (Unpublished).`
            : `Successfully unpublished ${res.count} article(s).`,
        });
      } else {
        const res = await bulkTrashArticlesAction(selectedIds);
        setFeedback({
          type: 'success',
          message: isKn
            ? `${res.count} ಲೇಖನಗಳನ್ನು ಕಸದಬುಟ್ಟಿಗೆ ಸರಿಸಲಾಗಿದೆ (Moved to Trash).`
            : `Successfully moved ${res.count} article(s) to trash.`,
        });
      }

      setSelectedIds([]);
      setConfirmModal(null);
      router.refresh();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: isKn ? `ದೋಷ ಸಂಭವಿಸಿದೆ: ${err.message}` : `Error: ${err.message}`,
      });
    } finally {
      setProcessing(false);
    }
  }

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className={`p-4 rounded-xl text-xs font-semibold flex items-center justify-between border ${
            feedback.type === 'success'
              ? 'bg-green-50 text-green-800 border-green-200'
              : 'bg-red-50 text-red-800 border-red-200'
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-gray-400 hover:text-gray-600 font-bold ml-4 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-xs">
        {articles.length === 0 ? (
          <div className="p-12 text-center text-xs text-gray-400">
            {isKn ? 'ಯಾವುದೇ ಲೇಖನಗಳು ಕಂಡುಬಂದಿಲ್ಲ.' : 'No articles match this criteria.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-gray-600">
              <thead className="bg-gray-50 border-b border-gray-200 text-gray-700 font-bold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3 px-3 w-10 text-center">
                    <input
                      type="checkbox"
                      data-testid="articles-select-all"
                      checked={allSelected}
                      onChange={toggleSelectAll}
                      className="h-3.5 w-3.5 rounded text-primary-600 focus:ring-primary-500 cursor-pointer"
                      title={isKn ? 'ಎಲ್ಲವನ್ನೂ ಆಯ್ಕೆಮಾಡಿ' : 'Select all visible'}
                    />
                  </th>
                  <th className="py-3 px-4">{isKn ? 'ಶೀರ್ಷಿಕೆ (Headline)' : 'Headline'}</th>
                  <th className="py-3 px-4">{isKn ? 'ವರ್ಗ (Category)' : 'Category'}</th>
                  <th className="py-3 px-4">{isKn ? 'ವರದಿಗಾರ (Author)' : 'Author'}</th>
                  <th className="py-3 px-4">{isKn ? 'ಸ್ಥಿತಿ (Status)' : 'Status'}</th>
                  <th className="py-3 px-4">{isKn ? 'ನವೀಕರಿಸಿದ ಸಮಯ (Updated)' : 'Updated'}</th>
                  <th className="py-3 px-4 text-right">{isKn ? 'ಕ್ರಮಗಳು (Actions)' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {articles.map((article) => {
                  const isSelected = selectedIds.includes(article.id);
                  return (
                    <tr
                      key={article.id}
                      className={`transition-colors ${
                        isSelected ? 'bg-primary-50/50 hover:bg-primary-50' : 'hover:bg-gray-50'
                      }`}
                    >
                      <td className="py-3 px-3 text-center">
                        <input
                          type="checkbox"
                          data-testid={`article-select-${article.id}`}
                          checked={isSelected}
                          onChange={() => toggleSelectRow(article.id)}
                          className="h-3.5 w-3.5 rounded text-primary-600 focus:ring-primary-500 cursor-pointer"
                        />
                      </td>

                      <td className="py-3 px-4 max-w-xs">
                        <div className="flex items-center gap-3">
                          {article.thumbnail_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={article.thumbnail_url}
                              alt=""
                              className="w-12 h-9 rounded object-cover border border-gray-200 shrink-0"
                            />
                          ) : (
                            <div className="w-12 h-9 rounded bg-gray-100 flex items-center justify-center text-[10px] text-gray-400 shrink-0">
                              No Img
                            </div>
                          )}
                          <div className="truncate">
                            <Link
                              href={`${prefix}/articles/${article.id}/edit`}
                              className="font-bold text-gray-900 text-sm hover:text-primary-600 truncate block"
                            >
                              {article.title}
                            </Link>
                            <div className="flex items-center gap-2 mt-1">
                              <ToggleBreakingButton
                                articleId={article.id}
                                isBreaking={Boolean(article.is_breaking)}
                                articleTitle={article.title}
                                locale={locale}
                                canManage={canManageBreaking}
                              />
                              {article.is_featured && (
                                <span className="text-[10px] text-primary-700 font-bold">⭐ Featured</span>
                              )}
                              <span className="text-[10px] text-gray-400 font-mono">v{article.version || 1}</span>
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        {article.category ? (
                          <span className="bg-gray-100 px-2 py-0.5 rounded text-[11px] font-semibold text-gray-700">
                            {isKn ? article.category.name_kn : (article.category.name_en || article.category.name_kn)}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>

                      <td className="py-3 px-4 text-gray-700 font-medium">
                        {article.author?.display_name_kn || article.author?.full_name || 'Staff'}
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                            article.status === 'published'
                              ? 'bg-emerald-100 text-emerald-800'
                              : article.status === 'submitted' || article.status === 'in_review'
                              ? 'bg-amber-100 text-amber-800'
                              : article.status === 'changes_requested'
                              ? 'bg-rose-100 text-rose-800'
                              : article.status === 'approved'
                              ? 'bg-blue-100 text-blue-800'
                              : article.status === 'unpublished'
                              ? 'bg-orange-100 text-orange-800'
                              : 'bg-gray-100 text-gray-800'
                          }`}
                        >
                          {article.status}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-gray-500 whitespace-nowrap">
                        {new Date(article.updated_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          <Link
                            href={`${prefix}/articles/${article.id}/edit`}
                            className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded font-bold transition-colors text-[11px]"
                          >
                            {isKn ? 'ಸಂಪಾದಿಸಿ' : 'Edit'}
                          </Link>
                          {(article.status === 'draft' || article.status === 'changes_requested') && (
                            <DeleteDraftListButton
                              articleId={article.id}
                              articleTitle={article.title}
                              locale={locale}
                            />
                          )}
                          {article.status === 'published' && (
                            <Link
                              href={`/news/${article.slug}`}
                              target="_blank"
                              className="p-1 text-gray-400 hover:text-primary-600"
                              title={isKn ? 'ಸಾರ್ವಜನಿಕ ಪುಟ ವೀಕ್ಷಿಸಿ' : 'View Public Page'}
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                              </svg>
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Floating Sticky Bulk Actions Bar */}
      {selectedIds.length > 0 && (
        <div className="fixed bottom-6 inset-x-0 z-40 flex justify-center px-4 pointer-events-none">
          <div className="bg-gray-900 text-white px-5 py-3 rounded-2xl shadow-2xl flex flex-wrap items-center gap-4 border border-gray-800 pointer-events-auto">
            <span className="text-xs font-bold text-gray-200" data-testid="bulk-selected-count">
              {isKn
                ? `${selectedIds.length} ಲೇಖನಗಳು ಆಯ್ಕೆಯಾಗಿವೆ`
                : `${selectedIds.length} article(s) selected`}
            </span>

            <div className="h-4 w-px bg-gray-700 hidden sm:block" />

            <button
              type="button"
              data-testid="bulk-clear-selection-btn"
              onClick={() => setSelectedIds([])}
              className="text-xs text-gray-400 hover:text-white transition-colors cursor-pointer"
            >
              {isKn ? 'ಆಯ್ಕೆ ರದ್ದು' : 'Clear selection'}
            </button>

            <div className="flex items-center gap-2">
              {canUnpublish && (
                <button
                  type="button"
                  data-testid="bulk-unpublish-btn"
                  onClick={handleOpenUnpublishConfirm}
                  className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                  </svg>
                  <span>{isKn ? 'ಪ್ರಕಟಣೆ ಹಿಂಪಡೆಯಿರಿ' : 'Unpublish'}</span>
                </button>
              )}

              {canTrash && (
                <button
                  type="button"
                  data-testid="bulk-trash-btn"
                  onClick={handleOpenTrashConfirm}
                  className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                  <span>{isKn ? 'ಕಸದಬುಟ್ಟಿಗೆ ಸರಿಸಿ' : 'Move to Trash'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-100 my-8 space-y-4">
            <h4 className="text-base font-bold text-gray-900">
              {confirmModal.type === 'unpublish'
                ? isKn
                  ? `ಆಯ್ಕೆಮಾಡಿದ ${confirmModal.count} ಲೇಖನಗಳ ಪ್ರಕಟಣೆ ಹಿಂಪಡೆಯಲು ದೃಢೀಕರಿಸಿ`
                  : `Confirm Unpublishing ${confirmModal.count} Article(s)`
                : isKn
                ? `ಆಯ್ಕೆಮಾಡಿದ ${confirmModal.count} ಲೇಖನಗಳನ್ನು ಕಸದಬುಟ್ಟಿಗೆ ಸರಿಸಲು ದೃಢೀಕರಿಸಿ`
                : `Confirm Moving ${confirmModal.count} Article(s) to Trash`}
            </h4>

            <p className="text-xs text-gray-600 leading-relaxed">
              {confirmModal.type === 'unpublish'
                ? isKn
                  ? 'ಈ ಲೇಖನಗಳು ಸಾರ್ವಜನಿಕ ವೆಬ್‌ಸೈಟ್‌ನಿಂದ ತಕ್ಷಣವೇ ತೆಗೆದುಹಾಕಲ್ಪಡುತ್ತವೆ ಮತ್ತು ಕರಡು / ಹಿಂಪಡೆದ ಸ್ಥಿತಿಗೆ ಬದಲಾಗುತ್ತವೆ.'
                  : 'These articles will be removed from the public website immediately and transitioned to unpublished status.'
                : isKn
                ? 'ಈ ಲೇಖನಗಳನ್ನು ಕಸದಬುಟ್ಟಿಗೆ (Trash) ಸರಿಸಲಾಗುತ್ತದೆ. ಅಗತ್ಯವಿದ್ದರೆ ನಂತರ ಮುಖ್ಯ ಸಂಪಾದಕರು ಮರುಸ್ಥಾಪಿಸಬಹುದು.'
                : 'These articles will be moved to Trash. They can be reviewed or restored later by editorial staff.'}
            </p>

            <div className="p-3 bg-gray-50 rounded-xl max-h-36 overflow-y-auto space-y-1">
              <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block mb-1">
                {isKn ? 'ಆಯ್ಕೆಯಾದ ಲೇಖನಗಳು:' : 'Selected Articles:'}
              </span>
              <ul className="list-disc list-inside space-y-1 text-xs text-gray-800 font-medium">
                {confirmModal.titles.map((title, idx) => (
                  <li key={idx} className="truncate">
                    {title}
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold hover:bg-gray-50 cursor-pointer"
              >
                {isKn ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
              </button>
              <button
                type="button"
                data-testid="bulk-action-confirm-submit"
                disabled={processing}
                onClick={handleConfirmAction}
                className={`px-4 py-2 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                  confirmModal.type === 'unpublish'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {processing
                  ? isKn
                    ? 'ಪ್ರಕ್ರಿಯೆಗೊಳಿಸಲಾಗುತ್ತಿದೆ...'
                    : 'Processing...'
                  : isKn
                  ? 'ದೃಢೀಕರಿಸಿ ಮತ್ತು ಮುಂದುವರಿಯಿರಿ'
                  : 'Confirm & Proceed'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
