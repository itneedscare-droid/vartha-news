import React from 'react';
import Link from 'next/link';
import { requireStaffUser } from '@/lib/cms/auth';
import { listAdminArticles } from '@/lib/cms/articles';
import { listAdminCategories } from '@/lib/cms/categories';
import {
  ROLES,
  ARTICLE_STATUSES,
  type ArticleStatus,
} from '@vartha/shared';
import { DeleteDraftListButton } from '@/components/admin/articles/DeleteDraftListButton';
import { BulkDeleteDraftsButton } from '@/components/admin/articles/BulkDeleteDraftsButton';
import { ToggleBreakingButton } from '@/components/admin/articles/ToggleBreakingButton';

interface ArticlesPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    status?: string;
    category?: string;
    q?: string;
    breaking?: string;
    sort?: string;
    page?: string;
  }>;
}

export default async function ArticlesPage({ params, searchParams }: ArticlesPageProps) {
  const { locale } = await params;
  const sParams = await searchParams;
  const staff = await requireStaffUser();

  const statusFilter = (sParams.status as ArticleStatus | 'all') || 'all';
  const categoryFilter = sParams.category || '';
  const search = sParams.q || '';
  const breakingParam = sParams.breaking;
  const breakingFilter = breakingParam === 'true' ? true : breakingParam === 'false' ? false : undefined;
  const sortParam = sParams.sort;
  const sortBy = sortParam === 'breaking' ? 'breaking' : 'updated_at';
  const page = parseInt(sParams.page || '1', 10);

  const [articlesRes, categories] = await Promise.all([
    listAdminArticles({
      status: statusFilter,
      categoryId: categoryFilter || undefined,
      isBreaking: breakingFilter,
      sortBy,
      search,
      page,
      limit: 15,
    }),
    listAdminCategories(),
  ]);

  const prefix = locale === 'en' ? '/en/admin' : '/admin';

  const statusTabs: Array<{ id: string; labelKn: string; labelEn: string }> = [
    { id: 'all', labelKn: 'ಎಲ್ಲವೂ', labelEn: 'All' },
    { id: ARTICLE_STATUSES.DRAFT, labelKn: 'ಕರಡುಗಳು', labelEn: 'Drafts' },
    { id: ARTICLE_STATUSES.SUBMITTED, labelKn: 'ಸಲ್ಲಿಸಿದವು', labelEn: 'Submitted' },
    { id: ARTICLE_STATUSES.CHANGES_REQUESTED, labelKn: 'ಬದಲಾವಣೆ ಕೋರಿದವು', labelEn: 'Changes Req.' },
    { id: ARTICLE_STATUSES.APPROVED, labelKn: 'ಅನುಮೋದಿತ', labelEn: 'Approved' },
    { id: ARTICLE_STATUSES.PUBLISHED, labelKn: 'ಪ್ರಕಟಿತ', labelEn: 'Published' },
    { id: ARTICLE_STATUSES.ARCHIVED, labelKn: 'ಸಂಗ್ರಹಿತ', labelEn: 'Archived' },
    { id: ARTICLE_STATUSES.DELETED, labelKn: 'ಕಸದಬುಟ್ಟಿ', labelEn: 'Trash' },
  ];

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div>
          <h2 className="text-2xl font-black text-gray-900 tracking-tight">
            {staff.role === ROLES.REPORTER
              ? locale === 'kn' ? 'ನನ್ನ ಲೇಖನಗಳು (My News Articles)' : 'My News Articles'
              : locale === 'kn' ? 'ಸುದ್ದಿ ಲೇಖನಗಳ ನಿರ್ವಹಣೆ (Articles)' : 'Newsroom Articles Management'}
          </h2>
          <p className="text-xs text-gray-500">
            {locale === 'kn'
              ? `ಒಟ್ಟು ಲೇಖನಗಳು: ${articlesRes.total}`
              : `Total articles found: ${articlesRes.total}`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {statusFilter === ARTICLE_STATUSES.DRAFT && (
            <BulkDeleteDraftsButton
              locale={locale}
              totalDrafts={articlesRes.total}
            />
          )}
          <Link
            href={`${prefix}/articles/new`}
            className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-bold rounded-xl transition-colors flex items-center gap-2 shadow-xs"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
            </svg>
            <span>{locale === 'kn' ? 'ಹೊಸ ಲೇಖನ ರಚಿಸಿ' : 'Create Article'}</span>
          </Link>
        </div>
      </div>

      {/* Status Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
        {statusTabs.map((tab) => {
          const isActive = statusFilter === tab.id && breakingFilter === undefined;
          const href = `${prefix}/articles?status=${tab.id}${categoryFilter ? `&category=${categoryFilter}` : ''}${search ? `&q=${search}` : ''}`;
          return (
            <Link
              key={tab.id}
              href={href}
              className={`px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap transition-colors ${
                isActive
                  ? 'bg-gray-900 text-white shadow-xs'
                  : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
              }`}
            >
              {locale === 'kn' ? tab.labelKn : tab.labelEn}
            </Link>
          );
        })}

        {/* Quick Breaking News Filter Tab */}
        <Link
          href={`${prefix}/articles?breaking=${breakingFilter === true ? '' : 'true'}${statusFilter !== 'all' ? `&status=${statusFilter}` : ''}${categoryFilter ? `&category=${categoryFilter}` : ''}`}
          data-testid="filter-breaking-tab"
          className={`px-3 py-1.5 rounded-lg font-bold whitespace-nowrap transition-colors flex items-center gap-1 shrink-0 ${
            breakingFilter === true
              ? 'bg-red-600 text-white shadow-xs'
              : 'bg-white border border-red-200 text-red-700 hover:bg-red-50'
          }`}
        >
          <span>🚨</span>
          <span>{locale === 'kn' ? 'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್ / BREAKING NEWS' : 'Breaking News'}</span>
          {breakingFilter === true && <span className="ml-1 text-xs">✕</span>}
        </Link>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <form method="GET" action={`${prefix}/articles`} className="flex-1 flex flex-wrap items-center gap-3">
          <input type="hidden" name="status" value={statusFilter} />
          {breakingParam && <input type="hidden" name="breaking" value={breakingParam} />}

          <div className="relative flex-1 min-w-[200px]">
            <input
              type="text"
              name="q"
              defaultValue={search}
              placeholder={locale === 'kn' ? 'ಶೀರ್ಷಿಕೆ ಮೂಲಕ ಹುಡುಕಿ...' : 'Search by headline...'}
              className="w-full pl-8 pr-3 py-2 border border-gray-300 rounded-lg text-xs"
            />
            <svg className="w-4 h-4 text-gray-400 absolute left-2.5 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>

          <select
            name="category"
            defaultValue={categoryFilter}
            className="p-2 border border-gray-300 rounded-lg text-xs bg-white"
          >
            <option value="">{locale === 'kn' ? 'ಎಲ್ಲಾ ವರ್ಗಗಳು' : 'All Categories'}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {locale === 'kn' ? c.name_kn : c.name_en}
              </option>
            ))}
          </select>

          <select
            name="sort"
            defaultValue={sortParam || ''}
            className="p-2 border border-gray-300 rounded-lg text-xs bg-white font-medium"
          >
            <option value="">{locale === 'kn' ? 'ಇತ್ತೀಚಿನ ನವೀಕರಣ' : 'Sort: Recently Updated'}</option>
            <option value="breaking">{locale === 'kn' ? 'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್ ಮೊದಲು' : 'Sort: Breaking First'}</option>
          </select>

          <button
            type="submit"
            className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-lg font-bold"
          >
            {locale === 'kn' ? 'ಫಿಲ್ಟರ್' : 'Filter'}
          </button>
        </form>
      </div>

      {/* Articles Table */}
      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-xs">
        {articlesRes.articles.length === 0 ? (
          <div className="p-12 text-center text-xs text-gray-400">
            {locale === 'kn' ? 'ಯಾವುದೇ ಲೇಖನಗಳು ಕಂಡುಬಂದಿಲ್ಲ.' : 'No articles match this criteria.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-gray-600">
              <thead className="bg-gray-50 border-b border-gray-200 text-gray-700 font-bold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3 px-4">ಶೀರ್ಷಿಕೆ (Headline)</th>
                  <th className="py-3 px-4">ವರ್ಗ (Category)</th>
                  <th className="py-3 px-4">ವರದಿಗಾರ (Author)</th>
                  <th className="py-3 px-4">ಸ್ಥಿತಿ (Status)</th>
                  <th className="py-3 px-4">ನವೀಕರಿಸಿದ ಸಮಯ (Updated)</th>
                  <th className="py-3 px-4 text-right">ಕ್ರಮಗಳು (Actions)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {articlesRes.articles.map((article: any) => (
                  <tr key={article.id} className="hover:bg-gray-50 transition-colors">
                    <td className="py-3 px-4 max-w-xs">
                      <div className="flex items-center gap-3">
                        {article.thumbnail_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={article.thumbnail_url}
                            alt=""
                            className="w-12 h-9 rounded object-cover border border-gray-200 flex-shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-9 rounded bg-gray-100 flex items-center justify-center text-[10px] text-gray-400 flex-shrink-0">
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
                              canManage={staff.role !== ROLES.REPORTER}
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
                          {locale === 'kn' ? article.category.name_kn : article.category.name_en}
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
                          {locale === 'kn' ? 'ಸಂಪಾದಿಸಿ' : 'Edit'}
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
                            title="View Public Page"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                            </svg>
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination */}
      {articlesRes.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs py-2">
          <span className="text-gray-500">
            Page {articlesRes.page} of {articlesRes.totalPages}
          </span>
          <div className="flex gap-2">
            {articlesRes.page > 1 && (
              <Link
                href={`${prefix}/articles?page=${articlesRes.page - 1}&status=${statusFilter}${categoryFilter ? `&category=${categoryFilter}` : ''}${breakingParam ? `&breaking=${breakingParam}` : ''}${sortParam ? `&sort=${sortParam}` : ''}${search ? `&q=${encodeURIComponent(search)}` : ''}`}
                className="px-3 py-1.5 bg-white border border-gray-300 rounded-lg font-semibold hover:bg-gray-50"
              >
                ← Previous
              </Link>
            )}
            {articlesRes.page < articlesRes.totalPages && (
              <Link
                href={`${prefix}/articles?page=${articlesRes.page + 1}&status=${statusFilter}${categoryFilter ? `&category=${categoryFilter}` : ''}${breakingParam ? `&breaking=${breakingParam}` : ''}${sortParam ? `&sort=${sortParam}` : ''}${search ? `&q=${encodeURIComponent(search)}` : ''}`}
                className="px-3 py-1.5 bg-white border border-gray-300 rounded-lg font-semibold hover:bg-gray-50"
              >
                Next →
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
