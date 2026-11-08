'use client';

import React, { useState, useEffect } from 'react';
import { validateAndCanonicalizeYouTubeInput } from '@/lib/live/validation';

export interface InsertVideoData {
  src: string;
  videoId: string;
  title: string;
  mediaId?: string;
  articleId?: string;
  mimeType?: string;
}

interface EditorVideoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInsert: (data: InsertVideoData) => void;
  locale?: string;
  initialData?: Partial<InsertVideoData> | null;
}

export function EditorVideoModal({
  isOpen,
  onClose,
  onInsert,
  locale = 'kn',
  initialData,
}: EditorVideoModalProps) {
  const [videoInput, setVideoInput] = useState('');
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (initialData) {
      setVideoInput(initialData.src || initialData.videoId || '');
      setTitle(initialData.title || '');
    } else {
      setVideoInput('');
      setTitle('');
    }
    setError(null);
  }, [isOpen, initialData]);

  if (!isOpen) return null;

  const validation = videoInput.trim()
    ? validateAndCanonicalizeYouTubeInput(videoInput.trim())
    : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoInput.trim()) {
      setError(locale === 'kn' ? 'ದಯವಿಟ್ಟು ಯೂಟ್ಯೂಬ್ ಲಿಂಕ್ ನಮೂದಿಸಿ' : 'Please enter a YouTube URL or Video ID');
      return;
    }

    if (!validation?.valid || !validation.videoId) {
      setError(validation?.error || (locale === 'kn' ? 'ಅಮಾನ್ಯ ಯೂಟ್ಯೂಬ್ URL' : 'Invalid YouTube URL'));
      return;
    }

    onInsert({
      src: validation.canonicalUrl || `https://www.youtube.com/watch?v=${validation.videoId}`,
      videoId: validation.videoId,
      title: title.trim(),
    });
    onClose();
  };

  const isKn = locale === 'kn';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-gray-200">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/80">
          <div className="flex items-center gap-2">
            <span className="p-1.5 bg-red-100 text-red-600 rounded-lg">
              <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
              </svg>
            </span>
            <h3 className="font-bold text-gray-900 text-base">
              {isKn ? 'ವೀಡಿಯೋ ಸೇರಿಸಿ (YouTube Video)' : 'Insert YouTube Video'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-lg font-bold p-1"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 text-xs bg-red-50 text-red-700 rounded-lg border border-red-200">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
              {isKn ? 'ಯೂಟ್ಯೂಬ್ URL ಅಥವಾ ವೀಡಿಯೋ ID *' : 'YouTube URL or Video ID *'}
            </label>
            <input
              type="text"
              value={videoInput}
              onChange={(e) => setVideoInput(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=... ಅಥವಾ 11 ಅಕ್ಷರಗಳ ID"
              className="w-full p-2.5 text-sm border border-gray-300 rounded-xl focus:ring-2 focus:ring-red-500/20 focus:border-red-500 outline-none font-mono text-xs"
              required
            />
            {validation && (
              <div className="mt-1.5 text-xs">
                {validation.valid ? (
                  <span className="text-green-600 font-medium">
                    ✓ {isKn ? 'ಮಾನ್ಯ ವೀಡಿಯೋ ID' : 'Valid Video ID'}: {validation.videoId}
                  </span>
                ) : (
                  <span className="text-red-600">✕ {validation.error}</span>
                )}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
              {isKn ? 'ವೀಡಿಯೋ ಶೀರ್ಷಿಕೆ (ಐಚ್ಛಿಕ)' : 'Video Caption / Title (Optional)'}
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isKn ? 'ವೀಡಿಯೋದ ಸಂಕ್ಷಿಪ್ತ ವಿವರಣೆ' : 'Brief video title or description'}
              className="w-full p-2.5 text-sm border border-gray-300 rounded-xl focus:ring-2 focus:ring-red-500/20 focus:border-red-500 outline-none"
            />
          </div>

          {/* Live Preview */}
          {validation?.valid && validation.videoId && (
            <div className="mt-3 pt-3 border-t border-gray-100">
              <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block mb-2">
                {isKn ? 'ಪೂರ್ವವೀಕ್ಷಣೆ (Preview)' : 'Preview'}
              </span>
              <div className="relative aspect-video rounded-xl overflow-hidden bg-black shadow-md border border-gray-200">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`https://img.youtube.com/vi/${validation.videoId}/hqdefault.jpg`}
                  alt="YouTube Preview"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="w-12 h-12 rounded-full bg-red-600/90 text-white flex items-center justify-center shadow-lg">
                    <svg className="w-6 h-6 fill-current ml-0.5" viewBox="0 0 24 24">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
            >
              {isKn ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={!validation?.valid}
              className="px-5 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl transition-colors shadow-xs disabled:opacity-50"
            >
              {isKn ? 'ವೀಡಿಯೋ ಸೇರಿಸಿ' : 'Insert Video'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
