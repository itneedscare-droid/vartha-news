'use client';

import React, { useState } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import type { AuditLog } from '@vartha/shared';

interface AuditLogTableProps {
  logs: AuditLog[];
  total: number;
  page?: number;
  totalPages?: number;
  locale?: string;
}

export function AuditLogTable({
  logs,
  total,
  page = 1,
  totalPages = 1,
  locale = 'kn',
}: AuditLogTableProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);

  // Filter state
  const [filterEvent, setFilterEvent] = useState(searchParams.get('event') || 'all');
  const [filterEntity, setFilterEntity] = useState(searchParams.get('entity') || 'all');
  const [filterActor, setFilterActor] = useState(searchParams.get('actor') || '');
  const [filterStartDate, setFilterStartDate] = useState(searchParams.get('startDate') || '');
  const [filterEndDate, setFilterEndDate] = useState(searchParams.get('endDate') || '');

  const applyFilters = () => {
    const params = new URLSearchParams();
    if (filterEvent && filterEvent !== 'all') params.set('event', filterEvent);
    if (filterEntity && filterEntity !== 'all') params.set('entity', filterEntity);
    if (filterActor.trim()) params.set('actor', filterActor.trim());
    if (filterStartDate) params.set('startDate', filterStartDate);
    if (filterEndDate) params.set('endDate', filterEndDate);
    params.set('page', '1');
    router.push(`${pathname}?${params.toString()}`);
  };

  const handlePageChange = (newPage: number) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('page', newPage.toString());
    router.push(`${pathname}?${params.toString()}`);
  };

  const handleResetFilters = () => {
    setFilterEvent('all');
    setFilterEntity('all');
    setFilterActor('');
    setFilterStartDate('');
    setFilterEndDate('');
    router.push(pathname);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div>
          <h3 className="text-xl font-bold text-gray-900">
            {locale === 'kn'
              ? 'ಭದ್ರತೆ ಮತ್ತು ಸಂಪಾದಕೀಯ ಆಡಿಟ್ ದಾಖಲೆಗಳು (Audit Trail)'
              : 'Security & Editorial Audit Trail'}
          </h3>
          <p className="text-xs text-gray-500 mt-1">
            {locale === 'kn'
              ? `ಐತಿಹಾಸಿಕ ದಾಖಲೆಗಳು ಬದಲಾಯಿಸಲಾಗದವು (Append-only) • ಒಟ್ಟು ನಮೂದುಗಳು: ${total} (ಪುಟ ${page}/${totalPages || 1})`
              : `Historical records are immutable (Append-only) • Total entries: ${total} (Page ${page} of ${totalPages || 1})`}
          </p>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
          <div>
            <label className="block text-gray-600 font-medium mb-1">
              {locale === 'kn' ? 'ಘಟನೆ ಪ್ರಕಾರ (Event):' : 'Event Type:'}
            </label>
            <select
              value={filterEvent}
              onChange={(e) => setFilterEvent(e.target.value)}
              className="w-full p-2 border border-gray-300 rounded-lg bg-white text-xs"
            >
              <option value="all">{locale === 'kn' ? 'ಎಲ್ಲಾ ಘಟನೆಗಳು' : 'All Events'}</option>
              <option value="ARTICLE">Article Events</option>
              <option value="USER">User Events</option>
              <option value="ROLE">Role Changes</option>
              <option value="MEDIA">Media Events</option>
              <option value="SOCIAL">Social Posts</option>
              <option value="AD">Ad Events</option>
              <option value="POLL">Poll Events</option>
              <option value="TIP">Citizen Tip Events</option>
              <option value="LIVE">Live Stream Events</option>
              <option value="SETTINGS">Settings Changes</option>
            </select>
          </div>

          <div>
            <label className="block text-gray-600 font-medium mb-1">
              {locale === 'kn' ? 'ವಿಷಯ ಪ್ರಕಾರ (Entity):' : 'Entity Type:'}
            </label>
            <select
              value={filterEntity}
              onChange={(e) => setFilterEntity(e.target.value)}
              className="w-full p-2 border border-gray-300 rounded-lg bg-white text-xs"
            >
              <option value="all">{locale === 'kn' ? 'ಎಲ್ಲಾ ವಿಷಯಗಳು' : 'All Entities'}</option>
              <option value="articles">articles</option>
              <option value="profiles">profiles</option>
              <option value="media">media</option>
              <option value="social_posts">social_posts</option>
              <option value="advertisements">advertisements</option>
              <option value="polls">polls</option>
              <option value="tips">tips</option>
              <option value="site_settings">site_settings</option>
            </select>
          </div>

          <div>
            <label className="block text-gray-600 font-medium mb-1">
              {locale === 'kn' ? 'ಕರ್ತೃ ID (Actor):' : 'Actor User ID:'}
            </label>
            <input
              type="text"
              placeholder="UUID prefix..."
              value={filterActor}
              onChange={(e) => setFilterActor(e.target.value)}
              className="w-full p-2 border border-gray-300 rounded-lg bg-white text-xs font-mono"
            />
          </div>

          <div>
            <label className="block text-gray-600 font-medium mb-1">
              {locale === 'kn' ? 'ಆರಂಭ ದಿನಾಂಕ:' : 'Start Date:'}
            </label>
            <input
              type="date"
              value={filterStartDate}
              onChange={(e) => setFilterStartDate(e.target.value)}
              className="w-full p-2 border border-gray-300 rounded-lg bg-white text-xs"
            />
          </div>

          <div>
            <label className="block text-gray-600 font-medium mb-1">
              {locale === 'kn' ? 'ಅಂತ್ಯ ದಿನಾಂಕ:' : 'End Date:'}
            </label>
            <input
              type="date"
              value={filterEndDate}
              onChange={(e) => setFilterEndDate(e.target.value)}
              className="w-full p-2 border border-gray-300 rounded-lg bg-white text-xs"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 mt-3 pt-3 border-t border-gray-200">
          <button
            type="button"
            onClick={handleResetFilters}
            className="px-3 py-1.5 bg-gray-200 hover:bg-gray-300 text-gray-700 font-semibold rounded-lg text-xs transition"
          >
            {locale === 'kn' ? 'ಮರುಹೊಂದಿಸಿ (Reset)' : 'Reset'}
          </button>
          <button
            type="button"
            onClick={applyFilters}
            className="px-4 py-1.5 bg-primary-600 hover:bg-primary-700 text-white font-bold rounded-lg text-xs shadow-xs transition"
          >
            {locale === 'kn' ? 'ಫಿಲ್ಟರ್ ಅನ್ವಯಿಸಿ (Filter)' : 'Apply Filters'}
          </button>
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-gray-600">
            <thead className="bg-gray-50 border-b border-gray-200 text-gray-700 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3 px-4">ಸಮಯ (Timestamp)</th>
                <th className="py-3 px-4">ಘಟನೆ (Action)</th>
                <th className="py-3 px-4">ವಿಷಯ (Entity)</th>
                <th className="py-3 px-4">ಕರ್ತೃ (Actor)</th>
                <th className="py-3 px-4">ಪಾತ್ರ (Role)</th>
                <th className="py-3 px-4">ಸ್ಥಿತಿ (Status)</th>
                <th className="py-3 px-4 text-right">ವಿವರಗಳು (Payload)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 font-mono text-[11px]">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-gray-400 font-sans">
                    {locale === 'kn' ? 'ಯಾವುದೇ ಆಡಿಟ್ ದಾಖಲೆಗಳು ಕಂಡುಬಂದಿಲ್ಲ.' : 'No audit log records found.'}
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50 transition-colors">
                    <td className="py-3 px-4 text-gray-500 whitespace-nowrap">
                      {new Date(log.created_at).toISOString().replace('T', ' ').slice(0, 19)}
                    </td>
                    <td className="py-3 px-4 font-sans">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wider ${
                          log.event_type.includes('DELETED') || log.event_type.includes('DISABLED')
                            ? 'bg-red-100 text-red-800'
                            : log.event_type.includes('PUBLISHED') || log.event_type.includes('APPROVED')
                            ? 'bg-emerald-100 text-emerald-800'
                            : log.event_type.includes('ROLE')
                            ? 'bg-purple-100 text-purple-800'
                            : 'bg-gray-100 text-gray-800'
                        }`}
                      >
                        {log.event_type}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-gray-800 font-medium">
                      {log.entity_type} {log.entity_id ? `(${log.entity_id.slice(0, 8)}...)` : ''}
                    </td>
                    <td className="py-3 px-4 text-gray-500">
                      {log.actor_id ? `${log.actor_id.slice(0, 8)}...` : 'System'}
                    </td>
                    <td className="py-3 px-4 text-gray-600 font-sans text-[10px] uppercase font-bold">
                      {log.actor_role || '-'}
                    </td>
                    <td className="py-3 px-4 font-sans">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                          log.status === 'failure'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-green-100 text-green-700'
                        }`}
                      >
                        {log.status || 'success'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedLog(log)}
                        className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded font-sans font-semibold text-[11px]"
                      >
                        View Diff
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 bg-gray-50 border-t border-gray-200 text-xs font-sans">
            <span className="text-gray-500">
              {locale === 'kn'
                ? `ಪುಟ ${page} / ${totalPages}`
                : `Page ${page} of ${totalPages}`}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => handlePageChange(page - 1)}
                className="px-3 py-1 bg-white border border-gray-300 rounded text-gray-700 disabled:opacity-40"
              >
                {locale === 'kn' ? 'ಹಿಂದಿನ (Prev)' : 'Previous'}
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => handlePageChange(page + 1)}
                className="px-3 py-1 bg-white border border-gray-300 rounded text-gray-700 disabled:opacity-40"
              >
                {locale === 'kn' ? 'ಮುಂದಿನ (Next)' : 'Next'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Diff Inspector Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-gray-100 flex flex-col max-h-[85vh]">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-gray-100">
              <div>
                <span className="text-xs font-bold text-primary-600">{selectedLog.event_type}</span>
                <h4 className="text-base font-bold text-gray-900 mt-0.5">
                  Audit Snapshot Payload
                </h4>
              </div>
              <button
                onClick={() => setSelectedLog(null)}
                className="p-1 text-gray-400 hover:text-gray-700 rounded"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto flex-1 font-mono text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <h5 className="font-bold text-gray-700 mb-1 font-sans">Old State (ಹಿಂದಿನ ಸ್ಥಿತಿ):</h5>
                  <pre className="p-3 bg-rose-50 border border-rose-200 text-rose-900 rounded-lg overflow-x-auto text-[11px]">
                    {selectedLog.old_data
                      ? JSON.stringify(selectedLog.old_data, null, 2)
                      : 'null'}
                  </pre>
                </div>
                <div>
                  <h5 className="font-bold text-gray-700 mb-1 font-sans">New State (ಹೊಸ ಸ್ಥಿತಿ):</h5>
                  <pre className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg overflow-x-auto text-[11px]">
                    {selectedLog.new_data
                      ? JSON.stringify(selectedLog.new_data, null, 2)
                      : 'null'}
                  </pre>
                </div>
              </div>

              {selectedLog.metadata && Object.keys(selectedLog.metadata).length > 0 && (
                <div>
                  <h5 className="font-bold text-gray-700 mb-1 font-sans">Context Metadata:</h5>
                  <pre className="p-3 bg-gray-50 border border-gray-200 text-gray-800 rounded-lg overflow-x-auto text-[11px]">
                    {JSON.stringify(selectedLog.metadata, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-gray-100 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 bg-gray-200 text-gray-800 text-xs font-bold rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

