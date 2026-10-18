'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { isSafePublicImageUrl } from '@/lib/media/safety';
import { listMediaItems, uploadMediaItem } from '@/lib/cms/media';
import type { Media } from '@vartha/shared';

export interface InsertQuoteData {
  quote: string;
  author: string;
  designation: string;
  portraitUrl: string;
}

interface EditorQuoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInsert: (data: InsertQuoteData) => void;
  locale?: string;
  initialData?: Partial<InsertQuoteData> | null;
}

export function EditorQuoteModal({
  isOpen,
  onClose,
  onInsert,
  locale = 'kn',
  initialData,
}: EditorQuoteModalProps) {
  const [quote, setQuote] = useState('');
  const [author, setAuthor] = useState('');
  const [designation, setDesignation] = useState('');
  const [portraitUrl, setPortraitUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Portrait selection mode: 'url' | 'upload' | 'gallery'
  const [portraitTab, setPortraitTab] = useState<'url' | 'upload' | 'gallery'>('url');
  const [mediaList, setMediaList] = useState<Media[]>([]);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [gallerySearch, setGallerySearch] = useState('');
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

  useEffect(() => {
    if (!isOpen) return;

    // Body scroll lock
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Keyboard accessibility: Escape key to close
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    if (initialData) {
      setQuote(initialData.quote || '');
      setAuthor(initialData.author || '');
      setDesignation(initialData.designation || '');
      setPortraitUrl(initialData.portraitUrl || '');
    } else {
      setQuote('');
      setAuthor('');
      setDesignation('');
      setPortraitUrl('');
    }
    setError(null);
    setUploadError(null);
    setPortraitTab('url');
    loadGallery('');

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, initialData, loadGallery, onClose]);

  if (!isOpen) return null;

  // Handle direct file upload from device
  const handleFileUpload = async (file: File) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
    const allowedExts = ['jpg', 'jpeg', 'png', 'webp', 'avif'];
    const fileExt = (file.name.split('.').pop() || '').toLowerCase();
    const fileMime = (file.type || '').toLowerCase();

    if (!allowedTypes.includes(fileMime) || !allowedExts.includes(fileExt)) {
      setUploadError(
        isKn
          ? 'ಅಮಾನ್ಯ ಚಿತ್ರ ಸ್ವರೂಪ. JPEG, PNG, WebP ಅಥವಾ AVIF ಮಾತ್ರ ಬೆಂಬಲಿತವಾಗಿದೆ.'
          : 'Unsupported image format. Allowed: JPEG, PNG, WebP, AVIF.'
      );
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setUploadError(
        isKn ? 'ಭಾವಚಿತ್ರದ ಗಾತ್ರ 10MB ಗಿಂತ ಕಡಿಮೆಯಿರಬೇಕು.' : 'File size exceeds 10MB limit.'
      );
      return;
    }

    setUploading(true);
    setUploadError(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('alt_text_kn', author || 'Quote portrait');
      formData.append('caption_kn', designation || '');

      const mediaRecord = await uploadMediaItem(formData);
      const publicUrl = mediaRecord?.storage_path_public || mediaRecord?.thumbnail_path;

      if (!publicUrl) {
        throw new Error(isKn ? 'ಚಿತ್ರ ಅಪ್‌ಲೋಡ್ ವಿಫಲವಾಗಿದೆ.' : 'Failed to retrieve uploaded image URL.');
      }

      setPortraitUrl(publicUrl);
      setPortraitTab('url');
      loadGallery('');
    } catch (err: any) {
      setUploadError(err.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleSelectGalleryImage = (media: Media) => {
    const url = media.storage_path_public || media.thumbnail_path;
    if (url) {
      setPortraitUrl(url);
      setPortraitTab('url');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quote.trim()) {
      setError(isKn ? 'ದಯವಿಟ್ಟು ಹೇಳಿಕೆ / ಉಲ್ಲೇಖ ಪಠ್ಯ ನಮೂದಿಸಿ' : 'Please enter quote text');
      return;
    }
    if (portraitUrl.trim() && !isSafePublicImageUrl(portraitUrl.trim())) {
      setError(isKn ? 'ಭಾವಚಿತ್ರದ URL ಅಮಾನ್ಯವಾಗಿದೆ' : 'Invalid portrait image URL');
      return;
    }

    onInsert({
      quote: quote.trim(),
      author: author.trim(),
      designation: designation.trim(),
      portraitUrl: portraitUrl.trim(),
    });
    onClose();
  };

  const hasPortrait = portraitUrl.trim() && isSafePublicImageUrl(portraitUrl.trim());

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 sm:p-6 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-4rem)] flex flex-col overflow-hidden border border-gray-200">
        <div className="shrink-0 px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/80">
          <div className="flex items-center gap-2">
            <span className="p-1.5 bg-primary-100 text-primary-700 rounded-lg">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
            </span>
            <div>
              <h3 className="font-bold text-gray-900 text-base">
                {isKn ? 'ಉಲ್ಲೇಖ / ಹೇಳಿಕೆ ಸೇರಿಸಿ (Quote Block)' : 'Insert Quote with Person'}
              </h3>
              <p className="text-xs text-gray-500">
                {isKn ? 'ಭಾವಚಿತ್ರ, ಹೆಸರು, ಹುದ್ದೆ ಮತ್ತು ಹೇಳಿಕೆ ಸೇರಿಸಿ' : 'Include quote text, attribution, and optional portrait'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-lg font-bold p-1 cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-4">
            {error && (
            <div className="p-3 text-xs bg-red-50 text-red-700 rounded-lg border border-red-200">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
              {isKn ? 'ಹೇಳಿಕೆ / ಉಲ್ಲೇಖ ಪಠ್ಯ *' : 'Quote Text *'}
            </label>
            <textarea
              value={quote}
              onChange={(e) => setQuote(e.target.value)}
              rows={3}
              placeholder={isKn ? 'ವ್ಯಕ್ತಿಯ ಪ್ರಮುಖ ಹೇಳಿಕೆಯನ್ನು ಇಲ್ಲಿ ಬರೆಯಿರಿ...' : 'Enter the notable quote here...'}
              className="w-full p-3 text-sm border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                {isKn ? 'ವ್ಯಕ್ತಿಯ ಹೆಸರು' : 'Person Name'}
              </label>
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder={isKn ? 'ಉದಾ: ಸಿದ್ದರಾಮಯ್ಯ' : 'e.g. Siddaramaiah'}
                className="w-full p-2.5 text-sm border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                {isKn ? 'ಹುದ್ದೆ / ವಿವರ' : 'Designation / Title'}
              </label>
              <input
                type="text"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder={isKn ? 'ಉದಾ: ಮುಖ್ಯಮಂತ್ರಿ, ಕರ್ನಾಟಕ' : 'e.g. Chief Minister, Karnataka'}
                className="w-full p-2.5 text-sm border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none"
              />
            </div>
          </div>

          {/* Portrait Photo Section */}
          <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-3">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-gray-700 uppercase">
                {isKn ? 'ಪಾಸ್‌ಪೋರ್ಟ್ ಭಾವಚಿತ್ರ (Portrait Photo — Optional)' : 'Portrait Photo (Optional)'}
              </label>

              {/* Source tabs */}
              <div className="flex items-center gap-1 text-xs">
                <button
                  type="button"
                  data-testid="quote-tab-url"
                  onClick={() => setPortraitTab('url')}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                    portraitTab === 'url' ? 'bg-primary-600 text-white' : 'bg-white border text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {isKn ? 'URL' : 'URL Link'}
                </button>
                <button
                  type="button"
                  data-testid="quote-tab-upload"
                  onClick={() => setPortraitTab('upload')}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                    portraitTab === 'upload' ? 'bg-primary-600 text-white' : 'bg-white border text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {isKn ? 'ಅಪ್‌ಲೋಡ್' : 'Upload'}
                </button>
                <button
                  type="button"
                  data-testid="quote-tab-gallery"
                  onClick={() => {
                    setPortraitTab('gallery');
                    loadGallery('');
                  }}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                    portraitTab === 'gallery' ? 'bg-primary-600 text-white' : 'bg-white border text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {isKn ? 'ಗ್ಯಾಲರಿ' : 'Gallery'}
                </button>
              </div>
            </div>

            {/* TAB 1: Direct URL */}
            {portraitTab === 'url' && (
              <div>
                <input
                  type="url"
                  data-testid="quote-portrait-url-input"
                  value={portraitUrl}
                  onChange={(e) => setPortraitUrl(e.target.value)}
                  placeholder="https://... (ಚಿತ್ರದ ಲಿಂಕ್ ಅಥವಾ ಖಾಲಿ ಬಿಡಿ)"
                  className="w-full p-2.5 text-sm border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none font-mono text-xs bg-white"
                />
              </div>
            )}

            {/* TAB 2: Upload from Device */}
            {portraitTab === 'upload' && (
              <div className="space-y-2">
                <div className="border-2 border-dashed border-gray-300 rounded-xl p-4 text-center bg-white hover:border-primary-400 transition-colors">
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    id="quote-portrait-upload-input"
                    data-testid="quote-portrait-file-input"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleFileUpload(file);
                    }}
                    disabled={uploading}
                  />
                  <label
                    htmlFor="quote-portrait-upload-input"
                    className="cursor-pointer flex flex-col items-center gap-1.5"
                  >
                    <svg className="w-8 h-8 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    <span className="text-xs font-bold text-primary-700">
                      {uploading
                        ? (isKn ? 'ಅಪ್‌ಲೋಡ್ ಆಗುತ್ತಿದೆ...' : 'Uploading...')
                        : (isKn ? 'ಸಾಧನದಿಂದ ಭಾವಚಿತ್ರ ಆಯ್ಕೆಮಾಡಿ' : 'Choose portrait image from device')}
                    </span>
                    <span className="text-[10px] text-gray-400">
                      JPEG, PNG, WebP, AVIF (Max 10MB)
                    </span>
                  </label>
                </div>
                {uploadError && (
                  <p className="text-xs text-red-600">{uploadError}</p>
                )}
              </div>
            )}

            {/* TAB 3: Select from Media Gallery */}
            {portraitTab === 'gallery' && (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={gallerySearch}
                    onChange={(e) => setGallerySearch(e.target.value)}
                    placeholder={isKn ? 'ಗ್ಯಾಲರಿ ಹುಡುಕಿ...' : 'Search media...'}
                    className="flex-1 p-2 text-xs border border-gray-300 rounded-lg bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => loadGallery(gallerySearch)}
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
                          onClick={() => handleSelectGalleryImage(m)}
                          className={`aspect-square rounded border overflow-hidden hover:opacity-80 transition-opacity ${
                            portraitUrl === url ? 'ring-2 ring-primary-500' : ''
                          }`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={url}
                            alt={m.alt_text_kn || 'Media'}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* Selected Portrait Controls */}
            {hasPortrait && (
              <div className="flex items-center justify-between pt-2 border-t border-gray-200 text-xs">
                <span className="text-green-700 font-medium truncate max-w-xs text-[11px]">
                  ✓ {isKn ? 'ಭಾವಚಿತ್ರ ಆಯ್ಕೆಯಾಗಿದೆ' : 'Portrait selected'}: {portraitUrl.split('/').pop()}
                </span>
                <button
                  type="button"
                  data-testid="quote-remove-portrait-btn"
                  onClick={() => setPortraitUrl('')}
                  className="text-red-600 hover:text-red-800 font-bold text-[11px] underline"
                >
                  {isKn ? 'ಭಾವಚಿತ್ರ ತೆಗೆದುಹಾಕಿ' : 'Remove portrait'}
                </button>
              </div>
            )}

            <p className="text-[11px] text-gray-500">
              {isKn
                ? 'ಭಾವಚಿತ್ರವಿಲ್ಲದಿದ್ದರೆ ಸ್ವಯಂಚಾಲಿತ ಅವತಾರ್ ಐಕಾನ್ ಪ್ರದರ್ಶಿತವಾಗುತ್ತದೆ.'
                : 'If no portrait is provided, a default person avatar fallback will be displayed.'}
            </p>
          </div>

          {/* Live Preview Card */}
          <div className="mt-4 pt-4 border-t border-gray-100">
            <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block mb-2">
              {isKn ? 'ಪೂರ್ವವೀಕ್ಷಣೆ (Preview)' : 'Preview'}
            </span>
            <div className="p-4 bg-gray-50 border-l-4 border-primary-500 rounded-r-xl shadow-xs">
              <div className="flex items-start gap-3">
                <div className="shrink-0" data-testid="quote-portrait-preview-container">
                  {hasPortrait ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={portraitUrl.trim()}
                      alt="Portrait Preview"
                      data-testid="quote-portrait-image"
                      className="w-12 h-12 rounded-full object-cover border-2 border-primary-500/20 shadow-xs"
                      onError={() => setError(isKn ? 'ಭಾವಚಿತ್ರ ಲೋಡ್ ಆಗುತ್ತಿಲ್ಲ' : 'Portrait failed to load')}
                    />
                  ) : (
                    <div
                      data-testid="quote-avatar-fallback"
                      className="w-12 h-12 rounded-full bg-gray-200 border-2 border-gray-300 flex items-center justify-center text-gray-500 shadow-xs"
                    >
                      <svg className="w-7 h-7 fill-current text-gray-400" viewBox="0 0 24 24">
                        <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
                      </svg>
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <blockquote className="text-gray-800 text-sm italic font-serif leading-relaxed line-clamp-3">
                    &ldquo;{quote || (isKn ? 'ಹೇಳಿಕೆ ಪಠ್ಯ...' : 'Quote text will appear here...')}&rdquo;
                  </blockquote>
                  <div className="mt-1.5 text-xs">
                    <strong className="font-bold text-gray-900 block font-serif-kn">
                      {author || (isKn ? 'ವ್ಯಕ್ತಿಯ ಹೆಸರು' : 'Person Name')}
                    </strong>
                    <span className="text-gray-500 text-[11px] block">
                      {designation || (isKn ? 'ಹುದ್ದೆ / ವಿವರ' : 'Designation')}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="shrink-0 px-6 py-3 border-t border-gray-100 bg-gray-50/50 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer"
            >
              {isKn ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
            </button>
            <button
              type="submit"
              data-testid="quote-submit-btn"
              className="px-5 py-2 text-xs font-bold text-white bg-primary-600 hover:bg-primary-700 rounded-xl transition-colors shadow-xs cursor-pointer"
            >
              {isKn ? 'ಉಲ್ಲೇಖ ಸೇರಿಸಿ' : 'Insert Quote'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
