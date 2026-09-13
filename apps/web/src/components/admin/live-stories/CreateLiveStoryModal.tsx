'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createLiveStoryAction, type CreateLiveStoryInput } from '@/lib/cms/live-stories';
import { slugify } from '@vartha/shared';

interface CategoryOption {
  id: string;
  name_kn: string;
  name_en?: string | null;
  slug: string;
}

interface CreateLiveStoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories: CategoryOption[];
  locale?: string;
}

export function CreateLiveStoryModal({
  isOpen,
  onClose,
  categories,
  locale = 'kn',
}: CreateLiveStoryModalProps) {
  const router = useRouter();
  const isKn = locale !== 'en';

  const [titleKn, setTitleKn] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [slug, setSlug] = useState('');
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [descriptionKn, setDescriptionKn] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [articleId, setArticleId] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Auto-generate slug from title if not manually edited
  useEffect(() => {
    if (!slugManuallyEdited) {
      const source = titleEn.trim() || titleKn.trim();
      if (source) {
        setSlug(slugify(source));
      }
    }
  }, [titleEn, titleKn, slugManuallyEdited]);

  // Reset form when modal opens
  useEffect(() => {
    if (isOpen) {
      setTitleKn('');
      setTitleEn('');
      setSlug('');
      setSlugManuallyEdited(false);
      setDescriptionKn('');
      setDescriptionEn('');
      setCategoryId(categories[0]?.id || '');
      setArticleId('');
      setThumbnailUrl('');
      setIsFeatured(false);
      setError(null);
    }
  }, [isOpen, categories]);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanTitleKn = titleKn.trim();
    if (!cleanTitleKn) {
      setError(isKn ? 'ಕನ್ನಡ ಶೀರ್ಷಿಕೆ ಕಡ್ಡಾಯವಾಗಿದೆ' : 'Kannada title is required');
      return;
    }

    const cleanDescKn = descriptionKn.trim();
    if (!cleanDescKn) {
      setError(isKn ? 'ಕನ್ನಡ ವಿವರಣೆ ಕಡ್ಡಾಯವಾಗಿದೆ' : 'Kannada description is required');
      return;
    }

    setSubmitting(true);
    try {
      const input: CreateLiveStoryInput = {
        title_kn: cleanTitleKn,
        title_en: titleEn.trim() || null,
        slug: slug.trim() || null,
        description_kn: cleanDescKn,
        description_en: descriptionEn.trim() || null,
        category_id: categoryId || null,
        article_id: articleId.trim() || null,
        thumbnail_url: thumbnailUrl.trim() || null,
        is_featured: isFeatured,
      };

      const res = await createLiveStoryAction(input);

      if (!res.success || !res.id) {
        setError(res.error || (isKn ? 'ಲೈವ್ ಸ್ಟೋರಿ ರಚಿಸಲು ವಿಫಲವಾಗಿದೆ' : 'Failed to create live story'));
        setSubmitting(false);
        return;
      }

      onClose();
      const prefix = locale === 'en' ? '/en/admin' : '/admin';
      router.push(`${prefix}/live-stories/${res.id}`);
    } catch (err: any) {
      setError(err?.message || (isKn ? 'ಅನಿರೀಕ್ಷಿತ ದೋಷ ಸಂಭವಿಸಿದೆ' : 'An unexpected error occurred'));
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-live-story-title"
    >
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden border border-gray-200 animate-in fade-in zoom-in-95 duration-150 my-8">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-gray-200 bg-gray-50 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-3 h-3 rounded-full bg-red-600 animate-pulse" />
            <h2 id="create-live-story-title" className="text-lg font-bold text-gray-900 font-serif-kn">
              {isKn ? 'ಹೊಸ ಲೈವ್ ಸ್ಟೋರಿ ರಚಿಸಿ' : 'Create New Live Story'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg hover:bg-gray-100 transition-colors"
            aria-label="Close modal"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Modal Body / Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div
              className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-center gap-2"
              role="alert"
            >
              <svg className="w-4 h-4 shrink-0 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>{error}</span>
            </div>
          )}

          {/* Title Fields */}
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              {isKn ? 'ಶೀರ್ಷಿಕೆ (ಕನ್ನಡ) *' : 'Title (Kannada) *'}
            </label>
            <input
              type="text"
              value={titleKn}
              onChange={(e) => setTitleKn(e.target.value)}
              placeholder={isKn ? 'ಉದಾ: ಕೊಡಗು ಜಿಲ್ಲಾ ಸಾಹಿತ್ಯ ಸಮ್ಮೇಳನ 2026' : 'e.g. Kodagu District Sahitya Sammelana 2026'}
              required
              className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 font-serif-kn"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              {isKn ? 'ಶೀರ್ಷಿಕೆ (ಇಂಗ್ಲಿಷ್ - ಐಚ್ಛಿಕ)' : 'Title (English - Optional)'}
            </label>
            <input
              type="text"
              value={titleEn}
              onChange={(e) => setTitleEn(e.target.value)}
              placeholder="e.g. Kodagu District Literary Meet 2026"
              className="w-full px-3.5 py-2 rounded-lg border border-gray-300 text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
            />
          </div>

          {/* Slug Field */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              {isKn ? 'ಸ್ಲಗ್ (URL)' : 'Slug (URL)'}
            </label>
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-400 font-mono">/live/</span>
              <input
                type="text"
                value={slug}
                onChange={(e) => {
                  setSlug(e.target.value);
                  setSlugManuallyEdited(true);
                }}
                placeholder="kodagu-sahitya-sammelana-2026"
                className="flex-1 px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-mono focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              />
            </div>
            <p className="text-[11px] text-gray-500 mt-1">
              {isKn
                ? 'ಸ್ಲಗ್ ಇಂಗ್ಲಿಷ್ ಅಕ್ಷರಗಳು, ಅಂಕಿಗಳು ಮತ್ತು ಹೈಫನ್‌ಗಳನ್ನು ಮಾತ್ರ ಹೊಂದಿರಬೇಕು'
                : 'Slug should only contain lowercase letters, numbers, and hyphens'}
            </p>
          </div>

          {/* Category Selector */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              {isKn ? 'ವರ್ಗ (Category)' : 'Category'}
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg border border-gray-300 text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 bg-white"
            >
              <option value="">{isKn ? '-- ವರ್ಗ ಆಯ್ಕೆಮಾಡಿ --' : '-- Select Category --'}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {isKn ? c.name_kn : c.name_en || c.name_kn}
                </option>
              ))}
            </select>
          </div>

          {/* Description Fields */}
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              {isKn ? 'ಲೈವ್ ಈವೆಂಟ್ ವಿವರಣೆ (ಕನ್ನಡ) *' : 'Event Description (Kannada) *'}
            </label>
            <textarea
              rows={3}
              value={descriptionKn}
              onChange={(e) => setDescriptionKn(e.target.value)}
              placeholder={isKn ? 'ಈವೆಂಟ್‌ನ ಸಂಕ್ಷಿಪ್ತ ವಿವರಣೆ ಮತ್ತು ಹಿನ್ನೆಲೆ...' : 'Brief summary of the live event...'}
              required
              className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 font-serif-kn"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              {isKn ? 'ವಿವರಣೆ (ಇಂಗ್ಲಿಷ್ - ಐಚ್ಛಿಕ)' : 'Description (English - Optional)'}
            </label>
            <textarea
              rows={2}
              value={descriptionEn}
              onChange={(e) => setDescriptionEn(e.target.value)}
              placeholder="Brief summary in English..."
              className="w-full px-3.5 py-2 rounded-lg border border-gray-300 text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
            />
          </div>

          {/* Linked Article & Thumbnail */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">
                {isKn ? 'ಸಂಬಂಧಿತ ಲೇಖನ ID (ಐಚ್ಛಿಕ)' : 'Linked Article ID (Optional)'}
              </label>
              <input
                type="text"
                value={articleId}
                onChange={(e) => setArticleId(e.target.value)}
                placeholder="UUID"
                className="w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-mono focus:ring-2 focus:ring-primary-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">
                {isKn ? 'ಥಂಬ್‌ನೇಲ್ URL (ಐಚ್ಛಿಕ)' : 'Thumbnail URL (Optional)'}
              </label>
              <input
                type="url"
                value={thumbnailUrl}
                onChange={(e) => setThumbnailUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs focus:ring-2 focus:ring-primary-500"
              />
            </div>
          </div>

          {/* Featured Checkbox */}
          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="is_featured"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
              className="w-4 h-4 rounded text-primary-600 focus:ring-primary-500 border-gray-300"
            />
            <label htmlFor="is_featured" className="text-xs font-medium text-gray-700 select-none">
              {isKn ? 'ಮುಖ್ಯ ಲೈವ್ ಸ್ಟೋರಿಯಾಗಿ ಪ್ರದರ್ಶಿಸಿ (Featured Live Story)' : 'Feature as top Live Story'}
            </label>
          </div>

          {/* Action Buttons */}
          <div className="pt-4 border-t border-gray-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            >
              {isKn ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-xs font-bold text-white bg-primary-600 hover:bg-primary-700 disabled:opacity-50 rounded-lg shadow-sm transition-colors flex items-center gap-2"
            >
              {submitting ? (
                <>
                  <svg className="animate-spin w-4 h-4 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                  </svg>
                  <span>{isKn ? 'ರಚಿಸಲಾಗುತ್ತಿದೆ...' : 'Creating...'}</span>
                </>
              ) : (
                <span>{isKn ? 'ಲೈವ್ ಸ್ಟೋರಿ ರಚಿಸಿ' : 'Create Live Story'}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
