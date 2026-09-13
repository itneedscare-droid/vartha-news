'use client';

import React, { useState } from 'react';
import {
  type AdminTip,
  type TipStatus,
  type AssignableStaff,
  listAdminTipsAction,
} from '@/lib/cms/tips';
import { TipDetailModal } from './TipDetailModal';

interface TipsDashboardProps {
  initialTips: AdminTip[];
  totalTips: number;
  staffList: AssignableStaff[];
  canReview: boolean;
  canAssign: boolean;
  locale: string;
}

export function TipsDashboard({
  initialTips,
  totalTips: initialTotal,
  staffList,
  canReview,
  canAssign,
  locale,
}: TipsDashboardProps) {
  const isKn = locale !== 'en';

  const [tips, setTips] = useState<AdminTip[]>(initialTips);
  const [total, setTotal] = useState(initialTotal);
  const [loading, setLoading] = useState(false);

  // Filters
  const [statusFilter, setStatusFilter] = useState<TipStatus | 'all'>('all');
  const [urgencyFilter, setUrgencyFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Selected tip modal state
  const [selectedTipId, setSelectedTipId] = useState<string | null>(null);

  const refreshTips = async (
    status = statusFilter,
    urgency = urgencyFilter,
    search = searchTerm
  ) => {
    setLoading(true);
    try {
      const res = await listAdminTipsAction({
        status,
        urgency: urgency === 'all' ? undefined : urgency,
        search,
      });
      setTips(res.tips);
      setTotal(res.total);
    } catch (err) {
      console.error('Failed to refresh citizen tips', err);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusFilterChange = (newStatus: TipStatus | 'all') => {
    setStatusFilter(newStatus);
    refreshTips(newStatus, urgencyFilter, searchTerm);
  };

  const handleUrgencyFilterChange = (newUrgency: string) => {
    setUrgencyFilter(newUrgency);
    refreshTips(statusFilter, newUrgency, searchTerm);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    refreshTips(statusFilter, urgencyFilter, searchTerm);
  };

  const getStatusBadge = (status: TipStatus) => {
    switch (status) {
      case 'received':
      case 'submitted':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
            {isKn ? 'ಹೊಸ ಸಲ್ಲಿಕೆ' : 'New'}
          </span>
        );
      case 'under_review':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            {isKn ? 'ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ' : 'Under Review'}
          </span>
        );
      case 'needs_more_info':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
            {isKn ? 'ಹೆಚ್ಚಿನ ಮಾಹಿತಿ' : 'Needs Info'}
          </span>
        );
      case 'accepted':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            {isKn ? 'ಸ್ವೀಕೃತ' : 'Accepted'}
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300">
            {isKn ? 'ತಿರಸ್ಕೃತ' : 'Rejected'}
          </span>
        );
      case 'converted':
      case 'converted_to_draft':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
            {isKn ? 'ಕರಡು ಲೇಖನ' : 'Converted'}
          </span>
        );
      case 'archived':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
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

  const getUrgencyBadge = (urgency?: string | null) => {
    if (!urgency || urgency === 'normal') return null;
    if (urgency === 'urgent') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300">
          <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-pulse"></span>
          {isKn ? 'ಅತಿಮುಖ್ಯ' : 'Urgent'}
        </span>
      );
    }
    if (urgency === 'high') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
          {isKn ? 'ಹೆಚ್ಚಿನದು' : 'High'}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium text-zinc-500">
        {isKn ? 'ಸಾಮಾನ್ಯ' : 'Normal'}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Banner Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-zinc-200 dark:border-zinc-800">
        <div>
          <h1 className="text-2xl font-black text-zinc-900 dark:text-zinc-50 tracking-tight flex items-center gap-2">
            <span>📢</span>
            {isKn ? 'ಸಾರ್ವಜನಿಕ ಸುದ್ದಿ ಸುಳಿವುಗಳು' : 'Citizen News Tip Triage'}
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            {isKn
              ? 'ಸಾರ್ವಜನಿಕರು ಸಲ್ಲಿಸಿದ ಸುದ್ದಿ ಸುಳಿವುಗಳ ಗೌಪ್ಯ ಪರಿಶೀಲನೆ ಮತ್ತು ನಿಯೋಜನೆ ಕೇಂದ್ರ'
              : 'Confidential citizen tip triage, verification workflow, and editorial assignments'}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right">
            <span className="text-xs text-zinc-400">{isKn ? 'ಒಟ್ಟು ಸಲ್ಲಿಕೆಗಳು' : 'Total Submissions'}</span>
            <div className="text-xl font-black text-zinc-900 dark:text-zinc-100">{total}</div>
          </div>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Status Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-2 lg:pb-0 scrollbar-none">
          {[
            { id: 'all', labelKn: 'ಎಲ್ಲಾ', labelEn: 'All' },
            { id: 'submitted', labelKn: 'ಹೊಸತು', labelEn: 'New' },
            { id: 'under_review', labelKn: 'ಪರಿಶೀಲನೆಯಲ್ಲಿ', labelEn: 'In Review' },
            { id: 'needs_more_info', labelKn: 'ಹೆಚ್ಚಿನ ಮಾಹಿತಿ', labelEn: 'Needs Info' },
            { id: 'accepted', labelKn: 'ಸ್ವೀಕೃತ', labelEn: 'Accepted' },
            { id: 'rejected', labelKn: 'ತಿರಸ್ಕೃತ', labelEn: 'Rejected' },
            { id: 'converted', labelKn: 'ಕರಡು ಲೇಖನ', labelEn: 'Converted' },
            { id: 'archived', labelKn: 'ಸಂಗ್ರಹಿತ', labelEn: 'Archived' },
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

        {/* Urgency & Search */}
        <div className="flex items-center gap-2.5">
          <select
            value={urgencyFilter}
            onChange={(e) => handleUrgencyFilterChange(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="all">{isKn ? 'ಎಲ್ಲಾ ಆದ್ಯತೆಗಳು' : 'All Priorities'}</option>
            <option value="urgent">{isKn ? 'ತುರ್ತು (Urgent)' : 'Urgent'}</option>
            <option value="high">{isKn ? 'ಹೆಚ್ಚಿನದು (High)' : 'High'}</option>
            <option value="normal">{isKn ? 'ಸಾಮಾನ್ಯ (Normal)' : 'Normal'}</option>
          </select>

          <form onSubmit={handleSearchSubmit} className="relative">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={isKn ? 'ಕೋಡ್ / ಶೀರ್ಷಿಕೆ ಹುಡುಕಿ...' : 'Search ref code...'}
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

      {loading && (
        <div className="text-center py-4 text-xs font-medium text-emerald-600 dark:text-emerald-400 animate-pulse">
          {isKn ? 'ಸುಳಿವುಗಳನ್ನು ನವೀಕರಿಸಲಾಗುತ್ತಿದೆ...' : 'Refreshing tip inbox...'}
        </div>
      )}

      {/* Desktop Table (md+) */}
      <div className="hidden md:block rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/50 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                <th className="py-3.5 px-4">{isKn ? 'ರೆಫರೆನ್ಸ್ ಕೋಡ್' : 'Ref Code'}</th>
                <th className="py-3.5 px-4">{isKn ? 'ಸುದ್ದಿಯ ಶೀರ್ಷಿಕೆ / ವಿವರ' : 'Headline / Context'}</th>
                <th className="py-3.5 px-3 text-center">{isKn ? 'ಸ್ಥಿತಿ' : 'Status'}</th>
                <th className="py-3.5 px-3 text-center">{isKn ? 'ಆದ್ಯತೆ' : 'Urgency'}</th>
                <th className="py-3.5 px-3">{isKn ? 'ಸ್ಥಳ' : 'Location'}</th>
                <th className="py-3.5 px-3">{isKn ? 'ನಿಯೋಜನೆ' : 'Assigned Staff'}</th>
                <th className="py-3.5 px-3 text-right">{isKn ? 'ಸಲ್ಲಿಕೆಯಾದ ದಿನಾಂಕ' : 'Submitted'}</th>
                <th className="py-3.5 px-4 text-right">{isKn ? 'ಕ್ರಮ' : 'Action'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {tips.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-zinc-500 dark:text-zinc-400">
                    <p className="font-semibold text-base mb-1">
                      {isKn ? 'ಯಾವುದೇ ಸುದ್ದಿ ಸುಳಿವುಗಳು ಕಂಡುಬಂದಿಲ್ಲ' : 'No citizen tips found'}
                    </p>
                    <p className="text-xs">
                      {isKn ? 'ಬೇರೆ ಫಿಲ್ಟರ್ ಆಯ್ಕೆಮಾಡಿ' : 'Try adjusting the active filters'}
                    </p>
                  </td>
                </tr>
              ) : (
                tips.map((tip) => (
                  <tr
                    key={tip.id}
                    onClick={() => setSelectedTipId(tip.id)}
                    className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40 transition-colors cursor-pointer"
                  >
                    {/* Ref code */}
                    <td className="py-3.5 px-4 font-mono font-bold text-xs text-zinc-800 dark:text-zinc-200">
                      {tip.reference_code}
                    </td>

                    {/* Headline */}
                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-1">
                        {tip.headline_kn || tip.headline_en || (isKn ? 'ಶೀರ್ಷಿಕೆ ಇಲ್ಲ' : 'Untitled')}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1 mt-0.5">
                        {tip.description_kn || tip.description_en || ''}
                      </div>
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-3 text-center">
                      {getStatusBadge(tip.status)}
                    </td>

                    {/* Urgency */}
                    <td className="py-3.5 px-3 text-center">
                      {getUrgencyBadge(tip.urgency)}
                    </td>

                    {/* Location */}
                    <td className="py-3.5 px-3 text-xs text-zinc-600 dark:text-zinc-400">
                      {tip.location_text || '—'}
                    </td>

                    {/* Assigned User */}
                    <td className="py-3.5 px-3 text-xs text-zinc-700 dark:text-zinc-300">
                      {tip.assigned_user ? (
                        <span className="font-medium text-emerald-700 dark:text-emerald-400">
                          {tip.assigned_user.full_name}
                        </span>
                      ) : (
                        <span className="text-zinc-400 italic">{isKn ? 'ನಿಯೋಜಿಸಿಲ್ಲ' : 'Unassigned'}</span>
                      )}
                    </td>

                    {/* Submitted Date */}
                    <td className="py-3.5 px-3 text-right text-xs text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                      {new Date(tip.submitted_at).toLocaleDateString()}
                    </td>

                    {/* Action */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedTipId(tip.id);
                        }}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 transition-colors"
                      >
                        {isKn ? 'ಪರಿಶೀಲಿಸಿ' : 'Review'}
                      </button>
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
        {tips.length === 0 ? (
          <div className="py-12 text-center text-zinc-500 dark:text-zinc-400 bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-6">
            <p className="font-semibold text-base mb-1">
              {isKn ? 'ಯಾವುದೇ ಸುದ್ದಿ ಸುಳಿವುಗಳು ಕಂಡುಬಂದಿಲ್ಲ' : 'No citizen tips found'}
            </p>
          </div>
        ) : (
          tips.map((tip) => (
            <div
              key={tip.id}
              onClick={() => setSelectedTipId(tip.id)}
              className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm space-y-3 cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 mb-1">
                    <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                      {tip.reference_code}
                    </span>
                    {getStatusBadge(tip.status)}
                    {getUrgencyBadge(tip.urgency)}
                  </div>
                  <h3 className="font-bold text-zinc-900 dark:text-zinc-100 text-sm">
                    {tip.headline_kn || tip.headline_en || (isKn ? 'ಶೀರ್ಷಿಕೆ ಇಲ್ಲ' : 'Untitled')}
                  </h3>
                </div>
              </div>

              <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-2">
                {tip.description_kn || tip.description_en}
              </p>

              <div className="flex items-center justify-between pt-2 border-t border-zinc-100 dark:border-zinc-800 text-xs text-zinc-400">
                <span>{new Date(tip.submitted_at).toLocaleDateString()}</span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  {isKn ? 'ಪರಿಶೀಲನೆ →' : 'Review →'}
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Tip Detail Modal */}
      {selectedTipId && (
        <TipDetailModal
          tipId={selectedTipId}
          isOpen={Boolean(selectedTipId)}
          onClose={() => setSelectedTipId(null)}
          onSuccess={() => refreshTips()}
          staffList={staffList}
          canReview={canReview}
          canAssign={canAssign}
          locale={locale}
        />
      )}
    </div>
  );
}
