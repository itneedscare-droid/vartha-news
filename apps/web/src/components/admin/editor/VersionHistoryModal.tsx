'use client';

import React, { useState } from 'react';
import type { ArticleVersion } from '@vartha/shared';

interface VersionHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  versions: ArticleVersion[];
  currentVersion: number;
  locale?: string;
}

export function VersionHistoryModal({
  isOpen,
  onClose,
  versions,
  currentVersion,
  locale = 'kn',
}: VersionHistoryModalProps) {
  const [selectedVersion, setSelectedVersion] = useState<ArticleVersion | null>(
    versions[0] || null
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl border border-gray-100 flex flex-col max-h-[85vh] overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50">
          <div>
            <h3 className="text-lg font-bold text-gray-900">
              {locale === 'kn' ? 'ಲೇಖನದ ಆವೃತ್ತಿ ಇತಿಹಾಸ (Version History)' : 'Article Version History'}
            </h3>
            <p className="text-xs text-gray-500">
              {locale === 'kn'
                ? `ಪ್ರಸ್ತುತ ಆವೃತ್ತಿ: v${currentVersion} • ಒಟ್ಟು ಸಂಗ್ರಹಿತ ಆವೃತ್ತಿಗಳು: ${versions.length}`
                : `Current Version: v${currentVersion} • Total Archived Revisions: ${versions.length}`}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-200 rounded-lg transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Content Body: Sidebar list + Detail Preview */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          {/* Version List Sidebar */}
          <div className="w-full md:w-64 border-r border-gray-100 overflow-y-auto p-3 space-y-1 bg-gray-50/50">
            {versions.length === 0 ? (
              <p className="text-xs text-gray-400 p-4 text-center">
                {locale === 'kn' ? 'ಹಿಂದಿನ ಆವೃತ್ತಿಗಳು ಲಭ್ಯವಿಲ್ಲ' : 'No prior versions archived yet.'}
              </p>
            ) : (
              versions.map((ver) => {
                const isSelected = selectedVersion?.id === ver.id;
                return (
                  <button
                    key={ver.id}
                    onClick={() => setSelectedVersion(ver)}
                    className={`w-full text-left p-3 rounded-xl transition-all ${
                      isSelected
                        ? 'bg-white border-2 border-primary-500 shadow-xs'
                        : 'hover:bg-gray-100 border border-transparent text-gray-600'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-bold text-gray-900">v{ver.version_number}</span>
                      <span className="text-[10px] text-gray-400 font-mono">
                        {new Date(ver.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="text-xs text-gray-500 truncate">{ver.title || 'Untitled'}</div>
                    <div className="text-[10px] text-gray-400 mt-1">
                      {new Date(ver.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Version Detail View */}
          <div className="flex-1 p-6 overflow-y-auto">
            {selectedVersion ? (
              <div className="space-y-4">
                <div className="pb-3 border-b border-gray-100 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-primary-600">
                      Version {selectedVersion.version_number} Snapshot
                    </span>
                    <h4 className="text-xl font-black text-gray-900 mt-1">
                      {selectedVersion.title}
                    </h4>
                  </div>
                  <div className="text-xs text-gray-400">
                    {new Date(selectedVersion.created_at).toLocaleString()}
                  </div>
                </div>

                {selectedVersion.excerpt && (
                  <div className="p-3 bg-gray-50 rounded-lg text-sm text-gray-600 italic">
                    {selectedVersion.excerpt}
                  </div>
                )}

                <div className="prose prose-sm max-w-none text-gray-800">
                  <div className="whitespace-pre-wrap leading-relaxed font-sans">
                    {selectedVersion.content_plain || 'No plain text snapshot stored.'}
                  </div>
                </div>
              </div>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-gray-400">
                {locale === 'kn' ? 'ಆವೃತ್ತಿಯನ್ನು ಆಯ್ಕೆಮಾಡಿ' : 'Select a revision from the left.'}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-gray-100 flex justify-end bg-gray-50">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 text-xs font-bold rounded-lg transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
