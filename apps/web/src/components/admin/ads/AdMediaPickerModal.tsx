'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { listMediaItems } from '@/lib/cms/media';
import type { Media } from '@vartha/shared';

interface AdMediaPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (url: string) => void;
  locale?: string;
  title?: string;
}

export function AdMediaPickerModal({
  isOpen,
  onClose,
  onSelect,
  locale = 'kn',
  title,
}: AdMediaPickerModalProps) {
  const isKn = locale === 'kn';
  const [mediaList, setMediaList] = useState<Media[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [adOnlyFilter, setAdOnlyFilter] = useState(true);

  const fetchMedia = useCallback(async (query: string = '') => {
    setLoading(true);
    try {
      const res = await listMediaItems({
        mediaType: 'image',
        search: query.trim() || undefined,
        limit: 36,
      });
      setMediaList(res.media || []);
    } catch {
      setMediaList([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    // Body scroll lock
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);

    fetchMedia('');

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, fetchMedia, onClose]);

  if (!isOpen) return null;

  function isAdAsset(m: Media): boolean {
    const credit = (m.credit || '').toLowerCase();
    const captionEn = (m.caption_en || '').toLowerCase();
    const captionKn = m.caption_kn || '';
    const publicUrl = m.storage_path_public || '';
    const origPath = m.storage_path_original || '';
    return (
      credit === 'advertisement' ||
      captionEn.includes('advertisement') ||
      captionKn.includes('ಜಾಹೀರಾತು') ||
      publicUrl.includes('/ads/') ||
      origPath.startsWith('banners/')
    );
  }

  const displayedList = mediaList.filter((m) => {
    if (adOnlyFilter) return isAdAsset(m);
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 sm:p-6 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-4rem)] flex flex-col overflow-hidden border border-gray-200">
        {/* Header */}
        <div className="shrink-0 px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/80">
          <div>
            <h3 className="font-bold text-gray-900 text-base">
              {title || (isKn ? 'ಮೀಡಿಯಾ ಲೈಬ್ರರಿಯಿಂದ ಬ್ಯಾನರ್ ಆಯ್ಕೆಮಾಡಿ' : 'Select Banner from Media Library')}
            </h3>
            <p className="text-xs text-gray-500">
              {isKn
                ? 'ಈಗಾಗಲೇ ಅಪ್‌ಲೋಡ್ ಮಾಡಲಾದ ಜಾಹೀರಾತು ಕಲಾಕೃತಿಗಳಿಂದ ಆಯ್ಕೆಮಾಡಿ'
                : 'Choose from previously uploaded advertisement creatives'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-lg font-bold p-1 cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Filter bar */}
        <div className="shrink-0 p-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAdOnlyFilter(true)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                adOnlyFilter
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              📢 {isKn ? 'ಜಾಹೀರಾತುಗಳು ಮಾತ್ರ' : 'Ad Creatives Only'}
            </button>
            <button
              type="button"
              onClick={() => setAdOnlyFilter(false)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                !adOnlyFilter
                  ? 'bg-gray-900 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              🖼️ {isKn ? 'ಎಲ್ಲಾ ಚಿತ್ರಗಳು' : 'All Images'}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  fetchMedia(search);
                }
              }}
              placeholder={isKn ? 'ಚಿತ್ರ ಹುಡುಕಿ...' : 'Search media...'}
              className="px-3 py-1.5 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none w-48"
            />
            <button
              type="button"
              onClick={() => fetchMedia(search)}
              className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold rounded-lg cursor-pointer"
            >
              {isKn ? 'ಹುಡುಕಿ' : 'Search'}
            </button>
          </div>
        </div>

        {/* Scrollable grid */}
        <div className="flex-1 min-h-0 overflow-y-auto p-6">
          {loading ? (
            <div className="py-12 text-center text-xs text-gray-400">
              {isKn ? 'ಮೀಡಿಯಾ ಲೋಡ್ ಆಗುತ್ತಿದೆ...' : 'Loading media assets...'}
            </div>
          ) : displayedList.length === 0 ? (
            <div className="py-12 text-center text-xs text-gray-400">
              {isKn
                ? 'ಯಾವುದೇ ಹೊಂದಾಣಿಕೆಯ ಮೀಡಿಯಾ ಕಂಡುಬಂದಿಲ್ಲ.'
                : 'No media assets found matching the filter.'}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {displayedList.map((item) => {
                const imgUrl = item.storage_path_public || item.thumbnail_path || '';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (imgUrl) {
                        onSelect(imgUrl);
                        onClose();
                      }
                    }}
                    className="group border border-gray-200 rounded-xl overflow-hidden text-left hover:border-primary-500 hover:shadow-md transition-all flex flex-col bg-white cursor-pointer"
                  >
                    <div className="aspect-video bg-gray-100 relative overflow-hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imgUrl}
                        alt={item.caption_kn || item.file_name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                      {isAdAsset(item) && (
                        <span className="absolute top-1.5 right-1.5 bg-blue-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow-xs uppercase">
                          AD
                        </span>
                      )}
                    </div>
                    <div className="p-2 flex-1 flex flex-col justify-between">
                      <span className="text-xs font-semibold text-gray-800 line-clamp-1 block">
                        {item.caption_kn || item.caption_en || item.file_name}
                      </span>
                      <div className="text-[10px] text-gray-400 mt-1 flex items-center justify-between">
                        <span>{item.credit || 'Ad'}</span>
                        {item.width && item.height && (
                          <span className="font-mono font-bold text-gray-600 bg-gray-100 px-1 rounded">
                            {item.width}×{item.height}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-6 py-3 border-t border-gray-100 bg-gray-50/50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer"
          >
            {isKn ? 'ಮುಚ್ಚಿ' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
