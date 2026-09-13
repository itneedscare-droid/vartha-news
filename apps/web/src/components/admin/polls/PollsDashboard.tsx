'use client';

import React, { useState } from 'react';
import {
  type AdminPoll,
  type PollStatus,
  listAdminPollsAction,
  updatePollStatusAction,
  deletePollAction,
} from '@/lib/cms/polls';
import { PollFormModal } from './PollFormModal';
import { PollResultsModal } from './PollResultsModal';

interface PollsDashboardProps {
  initialPolls: AdminPoll[];
  totalPolls: number;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canActivate: boolean;
  canClose: boolean;
  canViewResults: boolean;
  locale: string;
}

export function PollsDashboard({
  initialPolls,
  totalPolls: initialTotal,
  canCreate,
  canEdit,
  canDelete,
  canActivate,
  canClose,
  canViewResults,
  locale,
}: PollsDashboardProps) {
  const isKn = locale !== 'en';

  const [polls, setPolls] = useState<AdminPoll[]>(initialPolls);
  const [total, setTotal] = useState(initialTotal);
  const [loading, setLoading] = useState(false);

  // Filters
  const [statusFilter, setStatusFilter] = useState<PollStatus | 'all'>('all');
  const [activeFilter, setActiveFilter] = useState<boolean | 'all'>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Modals state
  const [selectedPoll, setSelectedPoll] = useState<AdminPoll | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [resultsPollId, setResultsPollId] = useState<string | null>(null);

  // Confirmation dialog state
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    action: () => Promise<void>;
  }>({
    isOpen: false,
    title: '',
    message: '',
    action: async () => {},
  });

  const refreshPolls = async (
    status = statusFilter,
    active = activeFilter,
    search = searchTerm
  ) => {
    setLoading(true);
    try {
      const res = await listAdminPollsAction({
        status,
        isActive: active,
        search,
      });
      setPolls(res.polls);
      setTotal(res.total);
    } catch (err) {
      console.error('Failed to refresh polls', err);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusFilterChange = (newStatus: PollStatus | 'all') => {
    setStatusFilter(newStatus);
    refreshPolls(newStatus, activeFilter, searchTerm);
  };

  const handleActiveFilterChange = (newActive: boolean | 'all') => {
    setActiveFilter(newActive);
    refreshPolls(statusFilter, newActive, searchTerm);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    refreshPolls(statusFilter, activeFilter, searchTerm);
  };

  const handleCreateNew = () => {
    setSelectedPoll(null);
    setIsFormOpen(true);
  };

  const handleEdit = (poll: AdminPoll) => {
    setSelectedPoll(poll);
    setIsFormOpen(true);
  };

  const handleViewResults = (pollId: string) => {
    setResultsPollId(pollId);
  };

  const handleActivate = (poll: AdminPoll) => {
    setConfirmDialog({
      isOpen: true,
      title: isKn ? 'ಸಮೀಕ್ಷೆಯನ್ನು ಸಕ್ರಿಯಗೊಳಿಸುವುದೇ?' : 'Activate Poll?',
      message: isKn
        ? `"${poll.question_kn}" ಸಮೀಕ್ಷೆಯನ್ನು ಸಕ್ರಿಯಗೊಳಿಸಲಾಗುತ್ತದೆ ಮತ್ತು ಬಳಕೆದಾರರಿಗೆ ಮತದಾನ ಲಭ್ಯವಾಗುತ್ತದೆ.`
        : `Are you sure you want to activate "${poll.question_kn}"?`,
      action: async () => {
        await updatePollStatusAction(poll.id, 'active');
        await refreshPolls();
      },
    });
  };

  const handleClose = (poll: AdminPoll) => {
    setConfirmDialog({
      isOpen: true,
      title: isKn ? 'ಸಮೀಕ್ಷೆ ಮುಕ್ತಾಯಗೊಳಿಸುವುದೇ?' : 'Close Poll?',
      message: isKn
        ? `"${poll.question_kn}" ಸಮೀಕ್ಷೆಯನ್ನು ಮುಕ್ತಾಯಗೊಳಿಸಲಾಗುತ್ತದೆ. ನಂತರ ಯಾವುದೇ ಹೊಸ ಮತಗಳನ್ನು ಸ್ವೀಕರಿಸಲಾಗುವುದಿಲ್ಲ.`
        : `Are you sure you want to close "${poll.question_kn}"? No further votes will be accepted.`,
      action: async () => {
        await updatePollStatusAction(poll.id, 'closed');
        await refreshPolls();
      },
    });
  };

  const handleDelete = (poll: AdminPoll) => {
    setConfirmDialog({
      isOpen: true,
      title: isKn ? 'ಸಮೀಕ್ಷೆ ಅಳಿಸುವುದೇ?' : 'Delete Poll?',
      message: isKn
        ? `"${poll.question_kn}" ಸಮೀಕ್ಷೆಯನ್ನು ಅಳಿಸಲಾಗುತ್ತದೆ. ಇದನ್ನು ನಂತರ ಮರುಸ್ಥಾಪಿಸಬಹುದು.`
        : `Are you sure you want to soft-delete "${poll.question_kn}"?`,
      action: async () => {
        await deletePollAction(poll.id);
        await refreshPolls();
      },
    });
  };

  const getStatusBadge = (status: PollStatus, is_active: boolean) => {
    if (status === 'deleted') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300">
          {isKn ? 'ಅಳಿಸಲಾಗಿದೆ' : 'Deleted'}
        </span>
      );
    }
    if (is_active) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
          {isKn ? 'ಸಕ್ರಿಯ' : 'Active'}
        </span>
      );
    }
    switch (status) {
      case 'draft':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-300">
            {isKn ? 'ಕರಡು' : 'Draft'}
          </span>
        );
      case 'scheduled':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
            {isKn ? 'ನಿಗದಿತ' : 'Scheduled'}
          </span>
        );
      case 'closed':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            {isKn ? 'ಮುಕ್ತಾಯ' : 'Closed'}
          </span>
        );
      case 'archived':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
            {isKn ? 'ಸಂಗ್ರಹಿತ' : 'Archived'}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-zinc-100 text-zinc-700">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-zinc-200 dark:border-zinc-800">
        <div>
          <h1 className="text-2xl font-black text-zinc-900 dark:text-zinc-50 tracking-tight flex items-center gap-2">
            <span>🗳️</span>
            {isKn ? 'ಜನಮತ ಸಮೀಕ್ಷೆಗಳ ನಿರ್ವಹಣೆ' : 'Polls Management'}
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            {isKn
              ? 'ಸಾರ್ವಜನಿಕ ಸಮೀಕ್ಷೆಗಳು, ಮತದಾನ ನಿಯಮಗಳು ಹಾಗೂ ನೈಜ-ಸಮಯದ ಫಲಿತಾಂಶಗಳ ನಿಯಂತ್ರಣ ಕೇಂದ್ರ'
              : 'Control center for public opinion polls, voting schedules, and aggregated results'}
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={handleCreateNew}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 shadow-md shadow-emerald-600/20 transition-all shrink-0"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
            </svg>
            {isKn ? 'ಹೊಸ ಸಮೀಕ್ಷೆ ರಚಿಸಿ' : 'Create New Poll'}
          </button>
        )}
      </div>

      {/* Filter Tabs & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Status Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-2 lg:pb-0 scrollbar-none">
          {[
            { id: 'all', labelKn: 'ಎಲ್ಲಾ', labelEn: 'All' },
            { id: 'draft', labelKn: 'ಕರಡು', labelEn: 'Draft' },
            { id: 'scheduled', labelKn: 'ನಿಗದಿತ', labelEn: 'Scheduled' },
            { id: 'active', labelKn: 'ಸಕ್ರಿಯ', labelEn: 'Active' },
            { id: 'closed', labelKn: 'ಮುಕ್ತಾಯ', labelEn: 'Closed' },
            { id: 'archived', labelKn: 'ಸಂಗ್ರಹಿತ', labelEn: 'Archived' },
            { id: 'deleted', labelKn: 'ಅಳಿಸಲಾಗಿದೆ', labelEn: 'Deleted' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => handleStatusFilterChange(tab.id as any)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                statusFilter === tab.id
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
              }`}
            >
              {isKn ? tab.labelKn : tab.labelEn}
            </button>
          ))}
        </div>

        {/* Search & Active Dropdown */}
        <div className="flex items-center gap-2.5">
          <select
            value={activeFilter === 'all' ? 'all' : activeFilter ? 'true' : 'false'}
            onChange={(e) => {
              const val = e.target.value;
              handleActiveFilterChange(val === 'all' ? 'all' : val === 'true');
            }}
            className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="all">{isKn ? 'ಎಲ್ಲಾ ಸ್ಥಿತಿಗಳು' : 'All States'}</option>
            <option value="true">{isKn ? 'ಸಕ್ರಿಯ ಮಾತ್ರ' : 'Active Only'}</option>
            <option value="false">{isKn ? 'ಅಸಕ್ರಿಯ ಮಾತ್ರ' : 'Inactive Only'}</option>
          </select>

          <form onSubmit={handleSearchSubmit} className="relative">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={isKn ? 'ಪ್ರಶ್ನೆ ಹುಡುಕಿ...' : 'Search questions...'}
              className="w-48 sm:w-64 pl-8 pr-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <svg
              className="w-4 h-4 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </form>
        </div>
      </div>

      {/* Loading overlay indicator */}
      {loading && (
        <div className="text-center py-4 text-xs font-medium text-emerald-600 dark:text-emerald-400 animate-pulse">
          {isKn ? 'ನವೀಕರಿಸಲಾಗುತ್ತಿದೆ...' : 'Refreshing poll data...'}
        </div>
      )}

      {/* Polls Table (Desktop: md+) */}
      <div className="hidden md:block rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/50 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                <th className="py-3.5 px-4">{isKn ? 'ಸಮೀಕ್ಷೆಯ ಪ್ರಶ್ನೆ' : 'Question'}</th>
                <th className="py-3.5 px-3 text-center">{isKn ? 'ಸ್ಥಿತಿ' : 'Status'}</th>
                <th className="py-3.5 px-3 text-center">{isKn ? 'ಮತಗಳು' : 'Votes'}</th>
                <th className="py-3.5 px-3">{isKn ? 'ಸಮಯಾವಧಿ' : 'Time Window'}</th>
                <th className="py-3.5 px-3">{isKn ? 'ಫಲಿತಾಂಶ ಗೋಚರತೆ' : 'Results Display'}</th>
                <th className="py-3.5 px-4 text-right">{isKn ? 'ಕ್ರಮಗಳು' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {polls.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-zinc-500 dark:text-zinc-400">
                    <p className="font-semibold text-base mb-1">
                      {isKn ? 'ಯಾವುದೇ ಸಮೀಕ್ಷೆಗಳು ಕಂಡುಬಂದಿಲ್ಲ' : 'No polls found'}
                    </p>
                    <p className="text-xs">
                      {isKn ? 'ಬೇರೆ ಫಿಲ್ಟರ್ ಆಯ್ಕೆಮಾಡಿ ಅಥವಾ ಹೊಸ ಸಮೀಕ್ಷೆಯನ್ನು ರಚಿಸಿ' : 'Try another filter or create a new poll'}
                    </p>
                  </td>
                </tr>
              ) : (
                polls.map((poll) => (
                  <tr key={poll.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40 transition-colors">
                    {/* Question */}
                    <td className="py-3.5 px-4 max-w-sm">
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-2">
                        {poll.question_kn}
                      </div>
                      {poll.question_en && (
                        <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 line-clamp-1">
                          {poll.question_en}
                        </div>
                      )}
                      <div className="text-xs text-zinc-400 dark:text-zinc-500 mt-1">
                        {poll.options?.length || 0} {isKn ? 'ಆಯ್ಕೆಗಳು' : 'options'}
                      </div>
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-3 text-center">
                      {getStatusBadge(poll.status, poll.is_active)}
                    </td>

                    {/* Votes Count */}
                    <td className="py-3.5 px-3 text-center font-bold text-zinc-800 dark:text-zinc-200">
                      {poll.total_votes}
                    </td>

                    {/* Time Window */}
                    <td className="py-3.5 px-3 text-xs text-zinc-600 dark:text-zinc-400">
                      {poll.starts_at && (
                        <div>
                          <span className="text-zinc-400">{isKn ? 'ಪ್ರಾರಂಭ:' : 'Start:'}</span>{' '}
                          {new Date(poll.starts_at).toLocaleDateString()}
                        </div>
                      )}
                      {poll.ends_at && (
                        <div>
                          <span className="text-zinc-400">{isKn ? 'ಅಂತ್ಯ:' : 'End:'}</span>{' '}
                          {new Date(poll.ends_at).toLocaleDateString()}
                        </div>
                      )}
                      {!poll.starts_at && !poll.ends_at && (
                        <span className="text-zinc-400">{isKn ? 'ಅನಿಯಮಿತ' : 'Open'}</span>
                      )}
                    </td>

                    {/* Results Display flags */}
                    <td className="py-3.5 px-3 text-xs text-zinc-500 dark:text-zinc-400">
                      <div className="flex flex-col gap-0.5">
                        <span className={poll.show_results_before_vote ? 'text-emerald-600' : 'text-zinc-400'}>
                          • {isKn ? 'ಮತದಾನಕ್ಕೆ ಮುನ್ನ' : 'Pre-vote'}: {poll.show_results_before_vote ? '✓' : '✗'}
                        </span>
                        <span className={poll.show_results_after_vote ? 'text-emerald-600' : 'text-zinc-400'}>
                          • {isKn ? 'ಮತದಾನದ ನಂತರ' : 'Post-vote'}: {poll.show_results_after_vote ? '✓' : '✗'}
                        </span>
                      </div>
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {/* Results button */}
                        {canViewResults && (
                          <button
                            type="button"
                            onClick={() => handleViewResults(poll.id)}
                            className="p-1.5 rounded-lg text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 transition-colors"
                            title={isKn ? 'ಫಲಿತಾಂಶಗಳು' : 'View Results'}
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                            </svg>
                          </button>
                        )}

                        {/* Edit button */}
                        {canEdit && !poll.deleted_at && (
                          <button
                            type="button"
                            onClick={() => handleEdit(poll)}
                            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                            title={isKn ? 'ಸಂಪಾದಿಸಿ' : 'Edit'}
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                            </svg>
                          </button>
                        )}

                        {/* Lifecycle buttons */}
                        {canActivate && !poll.is_active && !poll.deleted_at && (
                          <button
                            type="button"
                            onClick={() => handleActivate(poll)}
                            className="px-2 py-1 rounded text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 transition-colors"
                          >
                            {isKn ? 'ಸಕ್ರಿಯಗೊಳಿಸಿ' : 'Activate'}
                          </button>
                        )}

                        {canClose && poll.is_active && !poll.deleted_at && (
                          <button
                            type="button"
                            onClick={() => handleClose(poll)}
                            className="px-2 py-1 rounded text-xs font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300 transition-colors"
                          >
                            {isKn ? 'ಮುಕ್ತಾಯ' : 'Close'}
                          </button>
                        )}

                        {/* Soft Delete / Restore */}
                        {canDelete && !poll.deleted_at && (
                          <button
                            type="button"
                            onClick={() => handleDelete(poll)}
                            className="p-1.5 rounded-lg text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/60 transition-colors"
                            title={isKn ? 'ಅಳಿಸಿ' : 'Delete'}
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        )}


                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Card Layout (< md) */}
      <div className="block md:hidden space-y-3">
        {polls.length === 0 ? (
          <div className="py-12 text-center text-zinc-500 dark:text-zinc-400 bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-6">
            <p className="font-semibold text-base mb-1">
              {isKn ? 'ಯಾವುದೇ ಸಮೀಕ್ಷೆಗಳು ಕಂಡುಬಂದಿಲ್ಲ' : 'No polls found'}
            </p>
          </div>
        ) : (
          polls.map((poll) => (
            <div
              key={poll.id}
              className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  {getStatusBadge(poll.status, poll.is_active)}
                  <h3 className="font-bold text-zinc-900 dark:text-zinc-100 text-sm mt-1.5">
                    {poll.question_kn}
                  </h3>
                  {poll.question_en && (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {poll.question_en}
                    </p>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <span className="text-xs text-zinc-400">{isKn ? 'ಮತಗಳು' : 'Votes'}</span>
                  <div className="text-lg font-black text-zinc-900 dark:text-zinc-100">
                    {poll.total_votes}
                  </div>
                </div>
              </div>

              {/* Mobile Actions Bar */}
              <div className="flex items-center justify-between pt-2 border-t border-zinc-100 dark:border-zinc-800">
                <div className="text-xs text-zinc-400">
                  {poll.options?.length || 0} {isKn ? 'ಆಯ್ಕೆಗಳು' : 'options'}
                </div>
                <div className="flex items-center gap-1.5">
                  {canViewResults && (
                    <button
                      type="button"
                      onClick={() => handleViewResults(poll.id)}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300"
                    >
                      {isKn ? 'ಫಲಿತಾಂಶ' : 'Results'}
                    </button>
                  )}
                  {canEdit && !poll.deleted_at && (
                    <button
                      type="button"
                      onClick={() => handleEdit(poll)}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold text-zinc-700 bg-zinc-100 dark:bg-zinc-800 dark:text-zinc-300"
                    >
                      {isKn ? 'ಸಂಪಾದಿಸಿ' : 'Edit'}
                    </button>
                  )}
                  {canActivate && !poll.is_active && !poll.deleted_at && (
                    <button
                      type="button"
                      onClick={() => handleActivate(poll)}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold text-white bg-emerald-600"
                    >
                      {isKn ? 'ಸಕ್ರಿಯ' : 'Activate'}
                    </button>
                  )}
                  {canClose && poll.is_active && !poll.deleted_at && (
                    <button
                      type="button"
                      onClick={() => handleClose(poll)}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold text-white bg-amber-600"
                    >
                      {isKn ? 'ಮುಕ್ತಾಯ' : 'Close'}
                    </button>
                  )}
                  {canDelete && !poll.deleted_at && (
                    <button
                      type="button"
                      onClick={() => handleDelete(poll)}
                      className="p-1.5 text-red-500 rounded-lg hover:bg-red-50"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Confirmation Modal */}
      {confirmDialog.isOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-zinc-200 dark:border-zinc-800 animate-in fade-in zoom-in-95 duration-200">
            <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 mb-2">
              {confirmDialog.title}
            </h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mb-6">
              {confirmDialog.message}
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDialog({ ...confirmDialog, isOpen: false })}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
              >
                {isKn ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await confirmDialog.action();
                  setConfirmDialog({ ...confirmDialog, isOpen: false });
                }}
                className="px-5 py-2 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 shadow-md transition-colors"
              >
                {isKn ? 'ದೃಢೀಕರಿಸಿ' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <PollFormModal
        poll={selectedPoll}
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        onSuccess={() => refreshPolls()}
        locale={locale}
      />

      {resultsPollId && (
        <PollResultsModal
          pollId={resultsPollId}
          isOpen={Boolean(resultsPollId)}
          onClose={() => setResultsPollId(null)}
          locale={locale}
        />
      )}
    </div>
  );
}
