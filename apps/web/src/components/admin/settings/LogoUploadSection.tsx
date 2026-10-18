'use client';

import React, { useState, useCallback } from 'react';
import type { LogoDimensionSpec, Media } from '@vartha/shared';
import { isSafePublicImageUrl } from '@/lib/media/safety';
import { listMediaItems, uploadMediaItem } from '@/lib/cms/media';

interface LogoUploadSectionProps {
  label: string;
  dimensionSpec: LogoDimensionSpec;
  value: string;
  onChange: (url: string) => void;
  locale?: string;
  testIdPrefix: string;
}

export function LogoUploadSection({
  label,
  dimensionSpec,
  value,
  onChange,
  locale = 'kn',
  testIdPrefix,
}: LogoUploadSectionProps) {
  const [activeTab, setActiveTab] = useState<'url' | 'upload' | 'gallery'>('url');
  const [mediaList, setMediaList] = useState<Media[]>([]);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const isKn = locale === 'kn';

  const loadGallery = useCallback(async (query: string = '') => {
    setLoadingMedia(true);
    try {
      const res = await listMediaItems({
        mediaType: 'image',
        search: query.trim() || undefined,
        limit: 18,
      });
      setMediaList(res.media || []);
    } catch {
      setMediaList([]);
    } finally {
      setLoadingMedia(false);
    }
  }, []);

  const handleFileUpload = async (file: File) => {
    // 1. Format validation
    const allowedTypes = ['image/png', 'image/svg+xml', 'image/webp', 'image/jpeg'];
    const allowedExts = ['png', 'svg', 'webp', 'jpg', 'jpeg'];
    const fileExt = (file.name.split('.').pop() || '').toLowerCase();
    const fileMime = (file.type || '').toLowerCase();

    if (!allowedTypes.includes(fileMime) || !allowedExts.includes(fileExt)) {
      setUploadError(
        isKn
          ? 'ಅಮಾನ್ಯ ಚಿತ್ರ ಸ್ವರೂಪ. PNG, SVG, WebP ಅಥವಾ JPEG ಮಾತ್ರ ಬೆಂಬಲಿತವಾಗಿದೆ.'
          : 'Unsupported format. Allowed: PNG, SVG, WebP, JPEG.'
      );
      return;
    }

    // 2. Max size validation (2MB)
    const maxBytes = dimensionSpec.maxFileSizeMb * 1024 * 1024;
    if (file.size > maxBytes) {
      setUploadError(
        isKn
          ? `ಲೋಗೋ ಕಡತದ ಗಾತ್ರ ${dimensionSpec.maxFileSizeMb}MB ಮೀರಬಾರದು.`
          : `File size exceeds maximum limit of ${dimensionSpec.maxFileSizeMb}MB.`
      );
      return;
    }

    setUploading(true);
    setUploadError(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('alt_text_kn', label);
      formData.append('caption_kn', `Vartha Logo ${dimensionSpec.aspectRatio}`);

      const record = await uploadMediaItem(formData);
      const publicUrl = record?.storage_path_public || record?.thumbnail_path;

      if (!publicUrl) {
        throw new Error(isKn ? 'ಲೋಗೋ ಅಪ್‌ಲೋಡ್ ವಿಫಲವಾಗಿದೆ.' : 'Failed to retrieve uploaded logo URL.');
      }

      onChange(publicUrl);
      setActiveTab('url');
    } catch (err: any) {
      setUploadError(err.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const hasSafeLogo = value.trim() && isSafePublicImageUrl(value.trim());

  return (
    <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-3">
      {/* Label and Recommended Dimensions Pill */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <label className="block text-xs font-bold text-gray-800 uppercase">
            {label}
          </label>
          <span
            data-testid={`${testIdPrefix}-dimension-spec`}
            className="text-[10px] font-mono text-primary-700 bg-primary-50 px-2 py-0.5 rounded border border-primary-200 inline-block mt-0.5"
          >
            {dimensionSpec.width} × {dimensionSpec.height} px ({dimensionSpec.aspectRatio}) • Max {dimensionSpec.maxFileSizeMb}MB
          </span>
        </div>

        {/* Source selection tabs */}
        <div className="flex items-center gap-1 text-xs">
          <button
            type="button"
            data-testid={`${testIdPrefix}-tab-url`}
            onClick={() => setActiveTab('url')}
            className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
              activeTab === 'url' ? 'bg-primary-600 text-white' : 'bg-white border text-gray-600 hover:bg-gray-100'
            }`}
          >
            {isKn ? 'URL' : 'URL Link'}
          </button>
          <button
            type="button"
            data-testid={`${testIdPrefix}-tab-upload`}
            onClick={() => setActiveTab('upload')}
            className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
              activeTab === 'upload' ? 'bg-primary-600 text-white' : 'bg-white border text-gray-600 hover:bg-gray-100'
            }`}
          >
            {isKn ? 'ಅಪ್‌ಲೋಡ್' : 'Upload'}
          </button>
          <button
            type="button"
            data-testid={`${testIdPrefix}-tab-gallery`}
            onClick={() => {
              setActiveTab('gallery');
              loadGallery('');
            }}
            className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
              activeTab === 'gallery' ? 'bg-primary-600 text-white' : 'bg-white border text-gray-600 hover:bg-gray-100'
            }`}
          >
            {isKn ? 'ಗ್ಯಾಲರಿ' : 'Gallery'}
          </button>
        </div>
      </div>

      <p className="text-[11px] text-gray-500">
        {isKn ? dimensionSpec.descriptionKn : dimensionSpec.descriptionEn}
      </p>

      {/* TAB 1: Direct URL Input */}
      {activeTab === 'url' && (
        <div>
          <input
            type="url"
            data-testid={`${testIdPrefix}-input`}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="https://... (PNG/SVG/WebP logo URL)"
            className="w-full p-2.5 text-sm border border-gray-300 rounded-xl font-mono text-xs bg-white focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none"
          />
        </div>
      )}

      {/* TAB 2: Device Upload */}
      {activeTab === 'upload' && (
        <div className="space-y-2">
          <div className="border-2 border-dashed border-gray-300 rounded-xl p-4 text-center bg-white hover:border-primary-400 transition-colors">
            <input
              type="file"
              id={`${testIdPrefix}-file-upload`}
              data-testid={`${testIdPrefix}-file-input`}
              accept="image/png,image/svg+xml,image/webp,image/jpeg"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileUpload(file);
              }}
              disabled={uploading}
            />
            <label
              htmlFor={`${testIdPrefix}-file-upload`}
              className="cursor-pointer flex flex-col items-center gap-1.5"
            >
              <svg className="w-8 h-8 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              <span className="text-xs font-bold text-primary-700">
                {uploading
                  ? (isKn ? 'ಲೋಗೋ ಅಪ್‌ಲೋಡ್ ಆಗುತ್ತಿದೆ...' : 'Uploading logo...')
                  : (isKn ? 'ಸಾಧನದಿಂದ ಲೋಗೋ ಆಯ್ಕೆಮಾಡಿ' : 'Choose logo from device')}
              </span>
              <span className="text-[10px] text-gray-400 font-mono">
                {dimensionSpec.width} × {dimensionSpec.height} px • Max {dimensionSpec.maxFileSizeMb}MB
              </span>
            </label>
          </div>
          {uploadError && <p className="text-xs text-red-600">{uploadError}</p>}
        </div>
      )}

      {/* TAB 3: Media Gallery Selection */}
      {activeTab === 'gallery' && (
        <div className="space-y-2">
          <div className="flex gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isKn ? 'ಗ್ಯಾಲರಿ ಹುಡುಕಿ...' : 'Search media...'}
              className="flex-1 p-2 text-xs border border-gray-300 rounded-lg bg-white"
            />
            <button
              type="button"
              onClick={() => loadGallery(searchQuery)}
              className="px-3 py-1 bg-gray-200 hover:bg-gray-300 text-xs font-semibold rounded-lg"
            >
              {isKn ? 'ಹುಡುಕಿ' : 'Search'}
            </button>
          </div>

          <div className="max-h-40 overflow-y-auto grid grid-cols-4 sm:grid-cols-6 gap-2 p-2 bg-white rounded-lg border border-gray-200">
            {loadingMedia ? (
              <div className="col-span-full py-6 text-center text-xs text-gray-400">
                {isKn ? 'ಲೋಡ್ ಆಗುತ್ತಿದೆ...' : 'Loading media...'}
              </div>
            ) : mediaList.length === 0 ? (
              <div className="col-span-full py-6 text-center text-xs text-gray-400">
                {isKn ? 'ಯಾವುದೇ ಚಿತ್ರಗಳು ಕಂಡುಬಂದಿಲ್ಲ' : 'No images found'}
              </div>
            ) : (
              mediaList.map((m) => {
                const url = m.storage_path_public || m.thumbnail_path || '';
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onChange(url);
                      setActiveTab('url');
                    }}
                    className={`aspect-video rounded border overflow-hidden hover:opacity-80 transition-opacity bg-gray-100 flex items-center justify-center p-1 ${
                      value === url ? 'ring-2 ring-primary-500' : ''
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt={m.alt_text_kn || 'Logo candidate'}
                      className="max-h-full max-w-full object-contain"
                    />
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Live Preview Container & Controls */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-gray-200">
        <div className="flex items-center gap-3">
          <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
            {isKn ? 'ಪೂರ್ವವೀಕ್ಷಣೆ' : 'Preview'}:
          </span>
          <div
            data-testid={`${testIdPrefix}-preview`}
            className="h-12 w-44 bg-slate-100 border border-gray-300 rounded-lg flex items-center justify-center p-1.5 overflow-hidden shadow-2xs"
          >
            {hasSafeLogo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={value.trim()}
                alt={`${label} Preview`}
                data-testid={`${testIdPrefix}-preview-image`}
                className="max-h-full max-w-full object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
            ) : (
              <span className="text-[10px] text-gray-400 font-bold uppercase">
                {isKn ? 'ಲೋಗೋ ಇಲ್ಲ' : 'No Logo'}
              </span>
            )}
          </div>
        </div>

        {/* Clear / Remove Logo Button */}
        {hasSafeLogo && (
          <button
            type="button"
            data-testid={`${testIdPrefix}-remove-btn`}
            onClick={() => onChange('')}
            className="text-xs font-semibold text-red-600 hover:text-red-800 underline cursor-pointer"
          >
            {isKn ? 'ಲೋಗೋ ತೆಗೆದುಹಾಕಿ' : 'Remove logo'}
          </button>
        )}
      </div>
    </div>
  );
}
