'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CreateLiveStoryModal } from './CreateLiveStoryModal';
import type { LiveStory, Role } from '@vartha/shared';

interface CategoryOption {
  id: string;
  name_kn: string;
  name_en?: string | null;
  slug: string;
}

interface LiveStoriesDashboardProps {
  initialStories: LiveStory[];
  categories: CategoryOption[];
  role: Role;
  locale?: string;
}

type FilterStatus = 'all' | 'draft' | 'scheduled' | 'live' | 'closed' | 'archived';

function formatWesternDateTime(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '—';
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

const STATUS_BADGE_CONFIG: Record<
  string,
  { labelKn: string; labelEn: string; bg: string; text: string; dot?: boolean }
> = {
  live: {
    labelKn: '🔴 ಲೈವ್',
    labelEn: 'LIVE',
    bg: 'bg-red-50 border-red-200 text-red-700',
    text: 'text-red-700',
    dot: true,
  },
  draft: {
    labelKn: 'ಕರಡು',
    labelEn: 'Draft',
    bg: 'bg-gray-100 border-gray-200 text-gray-700',
    text: 'text-gray-700',
  },
  scheduled: {
    labelKn: 'ನಿಗದಿತ',
    labelEn: 'Scheduled',
    bg: 'bg-blue-50 border-blue-200 text-blue-700',
    text: 'text-blue-700',
  },
  closed: {
    labelKn: 'ಮುಕ್ತಾಯ',
    labelEn: 'Closed',
    bg: 'bg-amber-50 border-amber-200 text-amber-700',
    text: 'text-amber-700',
  },
  archived: {
    labelKn: 'ಸಂಗ್ರಹಿತ',
    labelEn: 'Archived',
    bg: 'bg-slate-100 border-slate-200 text-slate-700',
    text: 'text-slate-700',
  },
};

export function LiveStoriesDashboard({
  initialStories,
  categories,
  role,
  locale = 'kn',
}: LiveStoriesDashboardProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const isKn = locale !== 'en';
  const prefix = locale === 'en' ? '/en/admin' : '/admin';

  const [activeFilter, setActiveFilter] = useState<FilterStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filter stories based on active tab and search query
  const filteredStories = initialStories.filter((story) => {
    if (activeFilter !== 'all' && story.status !== activeFilter) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchKn = (story.title_kn || '').toLowerCase().includes(q);
      const matchEn = (story.title_en || '').toLowerCase().includes(q);
      const matchDesc = (story.description_kn || '').toLowerCase().includes(q);
      return matchKn || matchEn || matchDesc;
    }
    return true;
  });

  const filterTabs: Array<{ id: FilterStatus; labelKn: string; labelEn: string }> = [
    { id: 'all', labelKn: 'ಎಲ್ಲಾ', labelEn: 'All' },
    { id: 'live', labelKn: '🔴 ಲೈವ್', labelEn: 'Live' },
    { id: 'draft', labelKn: 'ಕರಡು', labelEn: 'Draft' },
    { id: 'scheduled', labelKn: 'ನಿಗದಿತ', labelEn: 'Scheduled' },
    { id: 'closed', labelKn: 'ಮುಕ್ತಾಯ', labelEn: 'Closed' },
    { id: 'archived', labelKn: 'ಸಂಗ್ರಹಿತ', labelEn: 'Archived' },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-gray-200">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-gray-900 font-serif-kn">
              {isKn ? 'ಲೈವ್ ಈವೆಂಟ್ ಕವರೇಜ್' : 'Live Event Coverage'}
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary-50 text-primary-700 border border-primary-200">
              {filteredStories.length} {isKn ? 'ಸ್ಟೋರಿಗಳು' : 'Stories'}
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            {isKn
              ? 'ಕ್ಷಣ ಕ್ಷಣದ ಲೈವ್ ಅಪ್ಡೇಟ್‌ಗಳು, ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿಗಳು ಮತ್ತು ಈವೆಂಟ್ ಕವರೇಜ್ ನಿರ್ವಹಿಸಿ'
              : 'Manage real-time live updates, breaking news streams, and special event coverage'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              startTransition(() => {
                router.refresh();
              });
            }}
            disabled={isPending}
            className="p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg border border-gray-200 transition-colors"
            title={isKn ? 'ನವೀಕರಿಸಿ' : 'Refresh'}
            aria-label="Refresh list"
          >
            <svg className={`w-4 h-4 ${isPending ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>

          <button
            type="button"
            onClick={() => setIsCreateModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
            </svg>
            <span>{isKn ? 'ಹೊಸ ಲೈವ್ ಸ್ಟೋರಿ ರಚಿಸಿ' : 'New Live Story'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center justify-between shadow-xs" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-red-900 font-bold p-1">✕</button>
        </div>
      )}

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Status Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none" role="tablist">
          {filterTabs.map((tab) => {
            const isActive = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-gray-900 text-white shadow-xs'
                    : 'bg-white text-gray-600 hover:bg-gray-100 border border-gray-200'
                }`}
              >
                {isKn ? tab.labelKn : tab.labelEn}
              </button>
            );
          })}
        </div>

        {/* Search Input */}
        <div className="relative w-full sm:w-64">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isKn ? 'ಸ್ಟೋರಿ ಹುಡುಕಿ...' : 'Search stories...'}
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-gray-200 text-xs focus:ring-2 focus:ring-primary-500 focus:border-primary-500 bg-white"
          />
          <svg className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>
      </div>

      {/* Live Stories List / Table */}
      {filteredStories.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-12 text-center shadow-xs">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-gray-100 text-gray-400 mb-3">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <h3 className="text-base font-bold text-gray-800 mb-1 font-serif-kn">
            {isKn ? 'ಯಾವುದೇ ಲೈವ್ ಸ್ಟೋರಿಗಳು ಕಂಡುಬಂದಿಲ್ಲ' : 'No Live Stories Found'}
          </h3>
          <p className="text-xs text-gray-500 max-w-sm mx-auto mb-5">
            {isKn
              ? 'ಆಯ್ಕೆಮಾಡಿದ ಫಿಲ್ಟರ್‌ನಲ್ಲಿ ಯಾವುದೇ ಲೈವ್ ಸ್ಟೋರಿಗಳು ಲಭ್ಯವಿಲ್ಲ. ಹೊಸ ಸ್ಟೋರಿ ರಚಿಸಲು ಮೇಲಿನ ಬಟನ್ ಕ್ಲಿಕ್ ಮಾಡಿ.'
              : 'There are no stories matching the current filter. Click "New Live Story" to create one.'}
          </p>
          <button
            type="button"
            onClick={() => setIsCreateModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold shadow-xs transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
            </svg>
            <span>{isKn ? 'ಹೊಸ ಲೈವ್ ಸ್ಟೋರಿ ರಚಿಸಿ' : 'New Live Story'}</span>
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                  <th className="py-3 px-4">{isKn ? 'ಶೀರ್ಷಿಕೆ / ವಿವರ' : 'Title & Summary'}</th>
                  <th className="py-3 px-3">{isKn ? 'ಸ್ಥಿತಿ' : 'Status'}</th>
                  <th className="py-3 px-3">{isKn ? 'ವರ್ಗ' : 'Category'}</th>
                  <th className="py-3 px-3 text-center">{isKn ? 'ಅಪ್ಡೇಟ್‌ಗಳು' : 'Updates'}</th>
                  <th className="py-3 px-3">{isKn ? 'ರಚಿಸಿದ ದಿನಾಂಕ' : 'Created'}</th>
                  <th className="py-3 px-4 text-right">{isKn ? 'ಕ್ರಿಯೆ' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-xs">
                {filteredStories.map((story) => {
                  const statusConf = STATUS_BADGE_CONFIG[story.status] || STATUS_BADGE_CONFIG.draft;
                  const categoryName = (story as any).category
                    ? isKn
                      ? (story as any).category.name_kn
                      : (story as any).category.name_en || (story as any).category.name_kn
                    : '—';
                  const updatesCount = (story as any).total_updates_count ?? 0;

                  return (
                    <tr
                      key={story.id}
                      className="hover:bg-gray-50/80 transition-colors group cursor-pointer"
                      onClick={() => router.push(`${prefix}/live-stories/${story.id}`)}
                    >
                      {/* Title & Dek */}
                      <td className="py-3.5 px-4 max-w-md">
                        <div className="flex items-start gap-2.5">
                          {story.status === 'live' && (
                            <span className="mt-1 flex h-2.5 w-2.5 relative shrink-0">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-600" />
                            </span>
                          )}
                          <div>
                            <Link
                              href={`${prefix}/live-stories/${story.id}`}
                              className="font-bold text-gray-900 group-hover:text-primary-600 transition-colors font-serif-kn text-sm line-clamp-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {story.title_kn}
                            </Link>
                            {story.title_en && (
                              <div className="text-[11px] text-gray-500 font-normal line-clamp-1">
                                {story.title_en}
                              </div>
                            )}
                            <div className="text-[11px] text-gray-400 line-clamp-1 mt-0.5">
                              {story.description_kn}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${statusConf.bg}`}
                        >
                          {statusConf.dot && (
                            <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-pulse" />
                          )}
                          <span>{isKn ? statusConf.labelKn : statusConf.labelEn}</span>
                        </span>
                      </td>

                      {/* Category */}
                      <td className="py-3.5 px-3 whitespace-nowrap text-gray-600">
                        <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 text-[11px] font-medium">
                          {categoryName}
                        </span>
                      </td>

                      {/* Updates Count */}
                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full bg-gray-100 text-gray-800 text-[11px] font-mono font-bold">
                          {updatesCount}
                        </span>
                      </td>

                      {/* Created Date */}
                      <td className="py-3.5 px-3 whitespace-nowrap text-gray-500 font-mono text-[11px]">
                        {formatWesternDateTime(story.created_at)}
                      </td>

                      {/* Action */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <Link
                          href={`${prefix}/live-stories/${story.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-primary-600 hover:text-primary-700 hover:bg-primary-50 text-xs font-semibold transition-colors"
                        >
                          <span>{isKn ? 'ನಿರ್ವಹಿಸಿ' : 'Manage'}</span>
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                          </svg>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Modal */}
      <CreateLiveStoryModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        categories={categories}
        locale={locale}
      />
    </div>
  );
}
