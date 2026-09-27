'use client';

import React, { useState, useEffect } from 'react';
import { isSafePublicImageUrl } from '@/lib/media/safety';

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

  useEffect(() => {
    if (!isOpen) return;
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
  }, [isOpen, initialData]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quote.trim()) {
      setError(locale === 'kn' ? 'ದಯವಿಟ್ಟು ಹೇಳಿಕೆ / ಉಲ್ಲೇಖ ಪಠ್ಯ ನಮೂದಿಸಿ' : 'Please enter quote text');
      return;
    }
    if (portraitUrl.trim() && !isSafePublicImageUrl(portraitUrl.trim())) {
      setError(locale === 'kn' ? 'ಭಾವಚಿತ್ರದ URL ಅಮಾನ್ಯವಾಗಿದೆ' : 'Invalid portrait image URL');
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

  const isKn = locale === 'kn';
  const hasPortrait = portraitUrl.trim() && isSafePublicImageUrl(portraitUrl.trim());

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-gray-200">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/80">
          <div className="flex items-center gap-2">
            <span className="p-1.5 bg-primary-100 text-primary-700 rounded-lg">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
            </span>
            <h3 className="font-bold text-gray-900 text-base">
              {isKn ? 'ಉಲ್ಲೇಖ / ಹೇಳಿಕೆ ಸೇರಿಸಿ (Quote Block)' : 'Insert Quote with Person'}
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

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
              {isKn ? 'ಪಾಸ್‌ಪೋರ್ಟ್ ಭಾವಚಿತ್ರ URL (ಐಚ್ಛಿಕ)' : 'Portrait Photo URL (Optional)'}
            </label>
            <input
              type="url"
              value={portraitUrl}
              onChange={(e) => setPortraitUrl(e.target.value)}
              placeholder="https://... (ಚಿತ್ರದ ಲಿಂಕ್ ಅಥವಾ ಖಾಲಿ ಬಿಡಿ)"
              className="w-full p-2.5 text-sm border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none font-mono text-xs"
            />
            <p className="text-[11px] text-gray-400 mt-1">
              {isKn ? 'ಭಾವಚಿತ್ರವಿಲ್ಲದಿದ್ದರೆ ಸ್ವಯಂಚಾಲಿತ ಅವತಾರ್ ಐಕಾನ್ ಪ್ರದರ್ಶಿತವಾಗುತ್ತದೆ.' : 'If left empty, a default person avatar fallback will be displayed.'}
            </p>
          </div>

          {/* Live Preview Card */}
          <div className="mt-4 pt-4 border-t border-gray-100">
            <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block mb-2">
              {isKn ? 'ಪೂರ್ವವೀಕ್ಷಣೆ (Preview)' : 'Preview'}
            </span>
            <div className="p-4 bg-gray-50 border-l-4 border-primary-500 rounded-r-xl shadow-xs">
              <div className="flex items-start gap-3">
                <div className="shrink-0">
                  {hasPortrait ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={portraitUrl.trim()}
                      alt="Portrait Preview"
                      className="w-12 h-12 rounded-full object-cover border-2 border-primary-500/20 shadow-xs"
                      onError={() => setError(isKn ? 'ಭಾವಚಿತ್ರ ಲೋಡ್ ಆಗುತ್ತಿಲ್ಲ' : 'Portrait failed to load')}
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-gray-200 border-2 border-gray-300 flex items-center justify-center text-gray-500 shadow-xs">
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
              className="px-5 py-2 text-xs font-bold text-white bg-primary-600 hover:bg-primary-700 rounded-xl transition-colors shadow-xs"
            >
              {isKn ? 'ಉಲ್ಲೇಖ ಸೇರಿಸಿ' : 'Insert Quote'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
