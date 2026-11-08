'use client';

import React, { useState, useEffect } from 'react';
import { listMediaItems, uploadMediaItem } from '@/lib/cms/media';
import type { Media } from '@vartha/shared';

export interface InsertImageData {
  url: string;
  altText: string;
  caption: string;
  aspectRatio: 'original' | '16:9' | '4:3' | '1:1';
  width: '100%' | '75%' | '50%';
  mediaId?: string;
  articleId?: string;
  mimeType?: string;
}

interface EditorImageModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInsert: (data: InsertImageData) => void;
  locale?: string;
  initialData?: Partial<InsertImageData> | null;
}

export function EditorImageModal({
  isOpen,
  onClose,
  onInsert,
  locale = 'kn',
  initialData,
}: EditorImageModalProps) {
  const [activeTab, setActiveTab] = useState<'gallery' | 'upload'>('gallery');
  const [searchQuery, setSearchQuery] = useState('');
  const [mediaList, setMediaList] = useState<Media[]>([]);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Staging / Selected image configuration
  const [selectedUrl, setSelectedUrl] = useState<string | null>(null);
  const [altText, setAltText] = useState('');
  const [caption, setCaption] = useState('');
  const [aspectRatio, setAspectRatio] = useState<'original' | '16:9' | '4:3' | '1:1'>('original');
  const [width, setWidth] = useState<'100%' | '75%' | '50%'>('100%');

  // Load media items from library
  useEffect(() => {
    if (!isOpen) return;

    if (initialData) {
      setSelectedUrl(initialData.url || null);
      setAltText(initialData.altText || '');
      setCaption(initialData.caption || '');
      setAspectRatio(initialData.aspectRatio || 'original');
      setWidth(initialData.width || '100%');
    } else {
      // Reset staging state on modal open
      setSelectedUrl(null);
      setAltText('');
      setCaption('');
      setAspectRatio('original');
      setWidth('100%');
    }
    setUploadError(null);

    loadGalleryItems('');
  }, [isOpen, initialData]);

  async function loadGalleryItems(query: string) {
    setLoadingMedia(true);
    try {
      const res = await listMediaItems({
        mediaType: 'image',
        search: query.trim() || undefined,
        limit: 24,
      });
      setMediaList(res.media || []);
    } catch {
      setMediaList([]);
    } finally {
      setLoadingMedia(false);
    }
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    loadGalleryItems(searchQuery);
  }

  // Handle selecting an existing image from gallery
  function handleSelectGalleryImage(item: Media) {
    const url = item.storage_path_public || item.thumbnail_path || '';
    if (!url) return;
    setSelectedUrl(url);
    setAltText(item.alt_text_kn || item.alt_text_en || item.file_name || '');
    setCaption(item.caption_kn || item.caption_en || '');
  }

  // Handle file upload
  async function handleFileUpload(file: File) {
    // 1. Validate file format
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'];
    const allowedExts = ['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif'];
    const fileExt = (file.name.split('.').pop() || '').toLowerCase();
    const fileMime = (file.type || '').toLowerCase();

    if (!allowedTypes.includes(fileMime) || !allowedExts.includes(fileExt)) {
      setUploadError(
        locale === 'kn'
          ? 'ಅಮಾನ್ಯ ಚಿತ್ರ ಸ್ವರೂಪ. ಕೇವಲ JPEG, PNG, WebP, AVIF, GIF ಬೆಂಬಲಿತವಾಗಿದೆ.'
          : 'Unsupported image format. Allowed: JPEG, PNG, WebP, AVIF, GIF.'
      );
      return;
    }

    // 2. Validate file size (15MB max)
    const maxSize = 15 * 1024 * 1024;
    if (file.size > maxSize) {
      setUploadError(
        locale === 'kn'
          ? 'ಚಿತ್ರದ ಗಾತ್ರ 15MB ಗಿಂತ ಹೆಚ್ಚಿರಬಾರದು.'
          : 'Image file size exceeds maximum limit of 15MB.'
      );
      return;
    }

    setUploading(true);
    setUploadError(null);

    try {
      const defaultName = file.name.replace(/\.[^/.]+$/, '');
      const formData = new FormData();
      formData.append('file', file);
      formData.append('alt_text_kn', defaultName);
      formData.append('caption_kn', '');

      const mediaRecord = await uploadMediaItem(formData);
      const publicUrl = mediaRecord?.storage_path_public;

      if (!publicUrl) {
        throw new Error(
          locale === 'kn'
            ? 'ಚಿತ್ರದ URL ಪಡೆಯಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.'
            : 'Failed to retrieve uploaded image URL.'
        );
      }

      setSelectedUrl(publicUrl);
      setAltText(defaultName);
      setCaption('');
      // Reload gallery in background
      loadGalleryItems('');
    } catch (err: any) {
      setUploadError(err.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      handleFileUpload(file);
    }
  }

  function handleInsertSubmit() {
    if (!selectedUrl) return;
    onInsert({
      url: selectedUrl,
      altText: altText.trim(),
      caption: caption.trim(),
      aspectRatio,
      width,
    });
    onClose();
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-2xl border border-gray-100 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-gray-100 flex-shrink-0">
          <div>
            <h3 className="text-lg font-bold text-gray-900">
              {locale === 'kn' ? 'ಲೇಖನಕ್ಕೆ ಚಿತ್ರ ಸೇರಿಸಿ (Insert Image)' : 'Insert Article Image'}
            </h3>
            <p className="text-xs text-gray-500">
              {locale === 'kn'
                ? 'ಮೀಡಿಯಾ ಗ್ಯಾಲರಿಯಿಂದ ಆಯ್ಕೆಮಾಡಿ ಅಥವಾ ಹೊಸ ಚಿತ್ರ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ'
                : 'Select from Media Gallery or upload a new photo'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 p-1 text-lg font-bold"
          >
            ✕
          </button>
        </div>

        {/* Tab Selection */}
        <div className="flex border-b border-gray-200 mt-3 flex-shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('gallery')}
            className={`py-2 px-4 text-xs font-bold border-b-2 transition-colors ${
              activeTab === 'gallery'
                ? 'border-primary-600 text-primary-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            🖼️ {locale === 'kn' ? 'ಮೀಡಿಯಾ ಗ್ಯಾಲರಿ (Media Gallery)' : 'Media Gallery'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('upload')}
            className={`py-2 px-4 text-xs font-bold border-b-2 transition-colors ${
              activeTab === 'upload'
                ? 'border-primary-600 text-primary-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            📤 {locale === 'kn' ? 'ಹೊಸ ಚಿತ್ರ ಅಪ್‌ಲೋಡ್ (Upload New)' : 'Upload New'}
          </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto py-4 space-y-4">
          {/* TAB 1: Gallery */}
          {activeTab === 'gallery' && (
            <div className="space-y-3">
              {/* Search Bar */}
              <form onSubmit={handleSearchSubmit} className="flex gap-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    locale === 'kn' ? 'ಚಿತ್ರಗಳನ್ನು ಹುಡುಕಿ...' : 'Search media by filename/caption...'
                  }
                  className="flex-1 text-xs p-2 border border-gray-300 rounded-lg focus:ring-1 focus:ring-primary-500"
                />
                <button
                  type="submit"
                  className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-lg"
                >
                  {locale === 'kn' ? 'ಹುಡುಕಿ' : 'Search'}
                </button>
              </form>

              {/* Gallery Grid */}
              {loadingMedia ? (
                <div className="py-12 text-center text-xs text-gray-400">
                  <div className="inline-block animate-spin w-5 h-5 border-2 border-primary-600 border-t-transparent rounded-full mb-2" />
                  <p>{locale === 'kn' ? 'ಚಿತ್ರಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ...' : 'Loading media...'}</p>
                </div>
              ) : mediaList.length === 0 ? (
                <div className="py-12 text-center text-xs text-gray-400 border border-dashed border-gray-200 rounded-xl">
                  {locale === 'kn' ? 'ಯಾವುದೇ ಚಿತ್ರಗಳು ಕಂಡುಬಂದಿಲ್ಲ.' : 'No media items found.'}
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5 max-h-56 overflow-y-auto p-1">
                  {mediaList.map((item) => {
                    const url = item.storage_path_public || item.thumbnail_path || '';
                    const isCurrent = selectedUrl === url;
                    return (
                      <div
                        key={item.id}
                        onClick={() => handleSelectGalleryImage(item)}
                        className={`relative aspect-square rounded-lg overflow-hidden border-2 cursor-pointer transition-all group ${
                          isCurrent
                            ? 'border-primary-600 ring-2 ring-primary-500/30'
                            : 'border-gray-200 hover:border-gray-400'
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={url}
                          alt={item.file_name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                        {isCurrent && (
                          <div className="absolute top-1 right-1 bg-primary-600 text-white rounded-full p-0.5">
                            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
                            </svg>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Upload */}
          {activeTab === 'upload' && (
            <div className="space-y-3">
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleFileUpload(file);
                }}
                className="border-2 border-dashed border-gray-300 hover:border-primary-500 rounded-xl p-8 text-center bg-gray-50 flex flex-col items-center justify-center transition-colors cursor-pointer"
                onClick={() => document.getElementById('editor-modal-file-input')?.click()}
              >
                <input
                  id="editor-modal-file-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <svg className="w-10 h-10 text-gray-400 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                <p className="text-xs font-bold text-gray-700">
                  {uploading
                    ? (locale === 'kn' ? 'ಅಪ್‌ಲೋಡ್ ಆಗುತ್ತಿದೆ...' : 'Uploading...')
                    : (locale === 'kn' ? 'ಚಿತ್ರವನ್ನು ಇಲ್ಲಿ ಎಳೆಯಿರಿ ಅಥವಾ ಕ್ಲಿಕ್ ಮಾಡಿ' : 'Drop an image here or click to browse')}
                </p>
                <p className="text-[10px] text-gray-400 mt-1">
                  JPEG, PNG, WebP, AVIF, GIF (ಗರಿಷ್ಠ 15MB)
                </p>
              </div>

              {uploadError && (
                <div className="bg-red-50 border border-red-200 text-red-700 p-2.5 rounded-lg text-xs flex items-center justify-between">
                  <span>⚠️ {uploadError}</span>
                  <button type="button" onClick={() => setUploadError(null)} className="font-bold ml-2">×</button>
                </div>
              )}
            </div>
          )}

          {/* Staging / Customization Area (Visible once an image is chosen) */}
          {selectedUrl && (
            <div className="border-t border-gray-200 pt-4 space-y-4">
              <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider">
                {locale === 'kn' ? 'ಚಿತ್ರದ ಸಂಯೋಜನೆ ಮತ್ತು ವಿವರಣೆ (Staging & Details)' : 'Image Preview & Details'}
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                {/* Live Preview Box */}
                <div className="sm:col-span-5 bg-gray-50 border border-gray-200 rounded-xl p-3 flex flex-col items-center justify-center">
                  <div className="w-full text-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={selectedUrl}
                      alt={altText || 'Preview'}
                      className={`mx-auto rounded-lg shadow-xs object-cover max-h-40 ${
                        aspectRatio === '16:9'
                          ? 'aspect-video w-full'
                          : aspectRatio === '4:3'
                          ? 'aspect-[4/3] w-full'
                          : aspectRatio === '1:1'
                          ? 'aspect-square w-32'
                          : 'max-h-40 w-auto'
                      }`}
                    />
                    {caption && (
                      <p className="text-[10px] text-gray-500 italic mt-1.5 line-clamp-2">
                        {caption}
                      </p>
                    )}
                  </div>
                </div>

                {/* Controls */}
                <div className="sm:col-span-7 space-y-3 text-xs">
                  {/* Aspect Ratio Presets */}
                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 mb-1">
                      {locale === 'kn' ? 'ಅನುಪಾತ / ಕ್ರಾಪ್ (Aspect Ratio)' : 'Aspect Ratio'}
                    </label>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(
                        [
                          { id: 'original', label: 'ಮೂಲ (Auto)' },
                          { id: '16:9', label: '16:9' },
                          { id: '4:3', label: '4:3' },
                          { id: '1:1', label: '1:1' },
                        ] as const
                      ).map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setAspectRatio(preset.id)}
                          className={`py-1.5 px-2 rounded-lg font-semibold text-[11px] border transition-colors ${
                            aspectRatio === preset.id
                              ? 'bg-primary-50 border-primary-600 text-primary-700 font-bold'
                              : 'border-gray-200 text-gray-600 hover:bg-gray-100'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Width Presets */}
                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 mb-1">
                      {locale === 'kn' ? 'ಅಗಲ (Width)' : 'Width'}
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: '100%', label: '100% (ಪೂರ್ಣ)' },
                          { id: '75%', label: '75% (ದೊಡ್ಡ)' },
                          { id: '50%', label: '50% (ಮಧ್ಯಮ)' },
                        ] as const
                      ).map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setWidth(preset.id)}
                          className={`py-1.5 px-2 rounded-lg font-semibold text-[11px] border transition-colors ${
                            width === preset.id
                              ? 'bg-primary-50 border-primary-600 text-primary-700 font-bold'
                              : 'border-gray-200 text-gray-600 hover:bg-gray-100'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Alt Text */}
                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 mb-1">
                      {locale === 'kn' ? 'ಆಲ್ಟ್ ಟೆಕ್ಸ್ಟ್ (Alt Text for SEO)' : 'Alt Text (SEO & Accessibility)'}
                    </label>
                    <input
                      type="text"
                      value={altText}
                      onChange={(e) => setAltText(e.target.value)}
                      placeholder={locale === 'kn' ? 'ಚಿತ್ರದ ವಿವರಣೆ...' : 'Brief description of image...'}
                      className="w-full text-xs p-2 border border-gray-300 rounded-lg focus:ring-1 focus:ring-primary-500"
                    />
                  </div>

                  {/* Caption */}
                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 mb-1">
                      {locale === 'kn' ? 'ಶೀರ್ಷಿಕೆ / ವಿವರಣೆ (Caption)' : 'Caption (shown below image)'}
                    </label>
                    <input
                      type="text"
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      placeholder={locale === 'kn' ? 'ಚಿತ್ರದ ಕೆಳಗೆ ಕಾಣಿಸುವ ವಿವರಣೆ...' : 'Caption text...'}
                      className="w-full text-xs p-2 border border-gray-300 rounded-lg focus:ring-1 focus:ring-primary-500"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-gray-300 text-gray-700 hover:bg-gray-50 rounded-xl text-xs font-semibold"
          >
            {locale === 'kn' ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
          </button>
          <button
            type="button"
            disabled={!selectedUrl || uploading}
            onClick={handleInsertSubmit}
            className="px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs transition-colors"
          >
            {locale === 'kn' ? 'ಲೇಖನಕ್ಕೆ ಸೇರಿಸಿ' : 'Insert into Article'}
          </button>
        </div>
      </div>
    </div>
  );
}
