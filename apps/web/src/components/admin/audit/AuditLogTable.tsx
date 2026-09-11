'use client';

import React, { useState } from 'react';
import type { AuditLog } from '@vartha/shared';

interface AuditLogTableProps {
  logs: AuditLog[];
  total: number;
  locale?: string;
}

export function AuditLogTable({
  logs,
  total,
  locale = 'kn',
}: AuditLogTableProps) {
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const [filterEvent, setFilterEvent] = useState('all');

  const filtered = filterEvent === 'all'
    ? logs
    : logs.filter((l) => l.event_type.includes(filterEvent.toUpperCase()));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div>
          <h3 className="text-xl font-bold text-gray-900">
            {locale === 'kn' ? 'ಭದ್ರತೆ ಮತ್ತು ಆಡಿಟ್ ದಾಖಲೆಗಳು (Audit Logs)' : 'Security & Audit Logs'}
          </h3>
          <p className="text-xs text-gray-500">
            {locale === 'kn'
              ? `ಐತಿಹಾಸಿಕ ದಾಖಲೆಗಳನ್ನು ಬದಲಾಯಿಸಲಾಗುವುದಿಲ್ಲ • ಒಟ್ಟು ನಮೂದುಗಳು: ${total}`
              : `Historical audit records are completely immutable • Total entries: ${total}`}
          </p>
        </div>

        {/* Filter */}
        <div className="flex items-center gap-2 text-xs">
          <span className="text-gray-500 font-medium">{locale === 'kn' ? 'ಘಟನೆ ಪ್ರಕಾರ:' : 'Event:'}</span>
          <select
            value={filterEvent}
            onChange={(e) => setFilterEvent(e.target.value)}
            className="p-2 border border-gray-300 rounded-lg text-xs bg-white"
          >
            <option value="all">All Events</option>
            <option value="ARTICLE">Article Events</option>
            <option value="USER">User Events</option>
            <option value="ROLE">Role Changes</option>
            <option value="SETTINGS">Settings Changes</option>
          </select>
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-gray-600">
            <thead className="bg-gray-50 border-b border-gray-200 text-gray-700 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3 px-4">ಸಮಯ (Timestamp)</th>
                <th className="py-3 px-4">ಘಟನೆ (Event Type)</th>
                <th className="py-3 px-4">ವಿಷಯ (Entity)</th>
                <th className="py-3 px-4">ಕರ್ತೃ (Actor ID)</th>
                <th className="py-3 px-4 text-right">ವಿವರಗಳು (Payload)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 font-mono text-[11px]">
              {filtered.map((log) => (
                <tr key={log.id} className="hover:bg-gray-50 transition-colors">
                  <td className="py-3 px-4 text-gray-500 whitespace-nowrap">
                    {new Date(log.created_at).toLocaleString()}
                  </td>
                  <td className="py-3 px-4">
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
              ))}
            </tbody>
          </table>
        </div>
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
