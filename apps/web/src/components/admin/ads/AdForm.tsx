'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  type AdItem,
  type AdPlacementItem,
  type CreateAdInput,
  createAdAction,
  updateAdAction,
  uploadAdBannerAction,
} from '@/lib/cms/ads';
import { validateDestinationUrl } from '@/lib/ads/validation';
import { AdMediaPickerModal } from './AdMediaPickerModal';

interface AdFormProps {
  initialAd?: AdItem;
  placements: AdPlacementItem[];
  locale?: string;
}

export function AdForm({ initialAd, placements, locale = 'kn' }: AdFormProps) {
  const router = useRouter();
  const prefix = locale === 'en' ? '/en/admin' : '/admin';

  const [title, setTitle] = useState(initialAd?.title || '');
  const [advertiserName, setAdvertiserName] = useState(initialAd?.advertiser_name || '');
  const [advertiserContact, setAdvertiserContact] = useState(initialAd?.advertiser_contact || '');
  const [placement, setPlacement] = useState(initialAd?.placement || placements[0]?.code || 'header_banner');
  const [sizeCode, setSizeCode] = useState(initialAd?.size_code || '');
  const [imageUrl, setImageUrl] = useState(initialAd?.image_url || '');
  const [imageMobileUrl, setImageMobileUrl] = useState(initialAd?.image_mobile_url || '');
  const [destinationUrl, setDestinationUrl] = useState(initialAd?.destination_url || '');
  const [altText, setAltText] = useState(initialAd?.alt_text || '');
  const [isActive, setIsActive] = useState(initialAd ? initialAd.is_active : true);
  const [priority, setPriority] = useState<number>(initialAd?.priority ?? 0);
  const [startDate, setStartDate] = useState(
    initialAd?.start_date ? initialAd.start_date.substring(0, 16) : ''
  );
  const [endDate, setEndDate] = useState(
    initialAd?.end_date ? initialAd.end_date.substring(0, 16) : ''
  );
  const [internalNotes, setInternalNotes] = useState(initialAd?.internal_notes || '');

  const [submitting, setSubmitting] = useState(false);
  const [uploadingDesktop, setUploadingDesktop] = useState(false);
  const [uploadingMobile, setUploadingMobile] = useState(false);
  const [mediaPickerTarget, setMediaPickerTarget] = useState<'desktop' | 'mobile' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedPlacement = placements.find((p) => p.code === placement) || placements[0];
  const desktopWidth = selectedPlacement?.width || 728;
  const desktopHeight = selectedPlacement?.height || 90;

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>, isMobile = false) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (isMobile) {
      setUploadingMobile(true);
    } else {
      setUploadingDesktop(true);
    }
    setError(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await uploadAdBannerAction(formData);
      if (res.success && res.url) {
        if (isMobile) {
          setImageMobileUrl(res.url);
        } else {
          setImageUrl(res.url);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Image upload failed');
    } finally {
      if (isMobile) {
        setUploadingMobile(false);
      } else {
        setUploadingDesktop(false);
      }
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const urlCheck = validateDestinationUrl(destinationUrl);
    if (!urlCheck.valid) {
      setError(urlCheck.error || 'Invalid destination URL');
      return;
    }

    setSubmitting(true);

    try {
      const payload: CreateAdInput = {
        title: title.trim(),
        advertiser_name: advertiserName.trim(),
        advertiser_contact: advertiserContact.trim() || null,
        placement,
        size_code: sizeCode.trim() || null,
        image_url: imageUrl.trim(),
        image_mobile_url: imageMobileUrl.trim() || null,
        destination_url: destinationUrl.trim(),
        alt_text: altText.trim() || null,
        is_active: isActive,
        priority: Number(priority) || 0,
        start_date: startDate ? new Date(startDate).toISOString() : null,
        end_date: endDate ? new Date(endDate).toISOString() : null,
        internal_notes: internalNotes.trim() || null,
      };

      if (initialAd) {
        await updateAdAction({ id: initialAd.id, ...payload });
      } else {
        await createAdAction(payload);
      }

      router.push(`${prefix}/ads`);
      router.refresh();
    } catch (err: any) {
      setError(err.message || 'Operation failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-gray-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {initialAd
              ? locale === 'kn' ? 'ಜಾಹೀರಾತು ಸಂಪಾದನೆ' : 'Edit Advertisement'
              : locale === 'kn' ? 'ಹೊಸ ಜಾಹೀರಾತು ರಚನೆ' : 'Create Advertisement'}
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            {locale === 'kn'
              ? 'ಜಾಹೀರಾತು ವಿವರಗಳು, ಚಿತ್ರಗಳು ಮತ್ತು ವೇಳಾಪಟ್ಟಿಯನ್ನು ಭರ್ತಿ ಮಾಡಿ'
              : 'Configure ad banner details, placement, and delivery schedule'}
          </p>
        </div>
        <Link
          href={`${prefix}/ads`}
          className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          {locale === 'kn' ? 'ಹಿಂತಿರುಗಿ' : 'Back to Ads'}
        </Link>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <svg className="w-5 h-5 shrink-0" fill="currentColor" viewBox="0 0 20 20">
            <path
              fillRule="evenodd"
              d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
              clipRule="evenodd"
            />
          </svg>
          <span>{error}</span>
        </div>
      )}

      {/* Form Card */}
      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs space-y-6">
        {/* Title & Advertiser */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              {locale === 'kn' ? 'ಶೀರ್ಷಿಕೆ / ಹೆಸರು *' : 'Ad Title *'}
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Kodagu Tourism Promotion 2026"
              className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-hidden text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              {locale === 'kn' ? 'ಜಾಹೀರಾತುದಾರರ ಹೆಸರು *' : 'Advertiser Name *'}
            </label>
            <input
              type="text"
              required
              value={advertiserName}
              onChange={(e) => setAdvertiserName(e.target.value)}
              placeholder="e.g. Karnataka Tourism Board"
              className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-hidden text-sm"
            />
          </div>
        </div>

        {/* Contact & Placement */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              {locale === 'kn' ? 'ಸಂಪರ್ಕ ಮಾಹಿತಿ (ಐಚ್ಛಿಕ)' : 'Advertiser Contact'}
            </label>
            <input
              type="text"
              value={advertiserContact}
              onChange={(e) => setAdvertiserContact(e.target.value)}
              placeholder="contact@example.com / +91 9876543210"
              className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-hidden text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              {locale === 'kn' ? 'ಸ್ಥಳ ನಿಯೋಜನೆ (Placement) *' : 'Placement Slot *'}
            </label>
            <select
              value={placement}
              onChange={(e) => {
                setPlacement(e.target.value);
                const found = placements.find((p) => p.code === e.target.value);
                if (found && found.width && found.height) {
                  setSizeCode(`${found.width}x${found.height}`);
                }
              }}
              className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-primary-500 outline-hidden text-sm"
            >
              {placements.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.code} — {locale === 'kn' ? p.label_kn : p.label_en} ({p.width}x{p.height})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Destination URL */}
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1">
            {locale === 'kn' ? 'ಗಮ್ಯಸ್ಥಾನ ಲಿಂಕ್ (ಐಚ್ಛಿಕ)' : 'Destination URL (Optional)'}
          </label>
          <input
            type="url"
            value={destinationUrl}
            onChange={(e) => setDestinationUrl(e.target.value)}
            placeholder="https://example.com/landing-page"
            className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-hidden text-sm"
          />
          <p className="text-xs text-gray-400 mt-1">
            {locale === 'kn'
              ? 'ಐಚ್ಛಿಕ. ಲಿಂಕ್ ನೀಡಿದರೆ ಕೇವಲ ಸುರಕ್ಷಿತ http:// ಅಥವಾ https:// ಲಿಂಕ್‌ಗಳನ್ನು ಮಾತ್ರ ನಮೂದಿಸಿ.'
              : 'Optional. If provided, must begin with http:// or https://.'}
          </p>
        </div>

        {/* Desktop Banner Image */}
        <div className="border border-gray-200 rounded-xl p-4 bg-gray-50/50 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-sm font-semibold text-gray-700">
              {locale === 'kn' ? 'ಡೆಸ್ಕ್‌ಟಾಪ್ ಬ್ಯಾನರ್ ಚಿತ್ರ *' : 'Desktop Banner Image *'}
            </label>
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-medium">
              {locale === 'kn' ? 'ಶಿಫಾರಸು ಗಾತ್ರ:' : 'Recommended size:'} {desktopWidth} × {desktopHeight} px (728 × 90 / 970 × 250)
            </span>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 items-center">
            <input
              type="text"
              required
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://... image URL or upload to bucket"
              className="flex-1 px-3.5 py-2.5 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-primary-500 outline-hidden text-sm"
            />
            <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-lg text-sm font-semibold shadow-2xs shrink-0">
              <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                />
              </svg>
              <span>{uploadingDesktop ? (locale === 'kn' ? 'ಅಪ್‌ಲೋಡ್ ಆಗುತ್ತಿದೆ...' : 'Uploading...') : (imageUrl ? (locale === 'kn' ? 'ಚಿತ್ರ ಬದಲಾಯಿಸಿ' : 'Replace Image') : (locale === 'kn' ? 'ಚಿತ್ರ ಅಪ್‌ಲೋಡ್' : 'Upload Image'))}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) => handleFileUpload(e, false)}
              />
            </label>
            <button
              type="button"
              data-testid="choose-media-desktop-btn"
              onClick={() => setMediaPickerTarget('desktop')}
              className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-sm font-semibold shrink-0 transition-colors"
            >
              <span>🖼️</span>
              <span>{locale === 'kn' ? 'ಲೈಬ್ರರಿಯಿಂದ ಆರಿಸಿ' : 'From Media Library'}</span>
            </button>
          </div>
          {imageUrl && (
            <div className="p-3 bg-white rounded-xl border border-gray-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imageUrl} alt="Desktop Banner Preview" className="max-h-24 object-contain rounded border border-gray-100" />
                <span className="text-xs text-gray-500 font-mono break-all line-clamp-1">{imageUrl}</span>
              </div>
              <button
                type="button"
                onClick={() => setImageUrl('')}
                className="text-xs text-red-600 hover:text-red-800 font-semibold px-2.5 py-1 rounded-md hover:bg-red-50 border border-red-200 transition-colors"
              >
                {locale === 'kn' ? 'ತೆಗೆದುಹಾಕಿ (Remove)' : 'Remove Image'}
              </button>
            </div>
          )}
        </div>

        {/* Mobile Banner Image */}
        <div className="border border-gray-200 rounded-xl p-4 bg-gray-50/50 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-sm font-semibold text-gray-700">
              {locale === 'kn' ? 'ಮೊಬೈಲ್ ಬ್ಯಾನರ್ ಚಿತ್ರ (ಐಚ್ಛಿಕ)' : 'Mobile Banner Image (Optional)'}
            </label>
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
              {locale === 'kn' ? 'ಶಿಫಾರಸು ಗಾತ್ರ: 320 × 100 px' : 'Recommended size: 320 × 100 px'}
            </span>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 items-center">
            <input
              type="text"
              value={imageMobileUrl}
              onChange={(e) => setImageMobileUrl(e.target.value)}
              placeholder="https://... mobile image URL or upload"
              className="flex-1 px-3.5 py-2.5 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-primary-500 outline-hidden text-sm"
            />
            <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-lg text-sm font-semibold shadow-2xs shrink-0">
              <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                />
              </svg>
              <span>{uploadingMobile ? (locale === 'kn' ? 'ಅಪ್‌ಲೋಡ್ ಆಗುತ್ತಿದೆ...' : 'Uploading...') : (imageMobileUrl ? (locale === 'kn' ? 'ಮೊಬೈಲ್ ಚಿತ್ರ ಬದಲಾಯಿಸಿ' : 'Replace Mobile') : (locale === 'kn' ? 'ಮೊಬೈಲ್ ಚಿತ್ರ ಅಪ್‌ಲೋಡ್' : 'Upload Mobile'))}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) => handleFileUpload(e, true)}
              />
            </label>
            <button
              type="button"
              data-testid="choose-media-mobile-btn"
              onClick={() => setMediaPickerTarget('mobile')}
              className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-sm font-semibold shrink-0 transition-colors"
            >
              <span>🖼️</span>
              <span>{locale === 'kn' ? 'ಲೈಬ್ರರಿಯಿಂದ ಆರಿಸಿ' : 'From Media Library'}</span>
            </button>
          </div>
          {imageMobileUrl && (
            <div className="p-3 bg-white rounded-xl border border-gray-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imageMobileUrl} alt="Mobile Banner Preview" className="max-h-24 object-contain rounded border border-gray-100" />
                <span className="text-xs text-gray-500 font-mono break-all line-clamp-1">{imageMobileUrl}</span>
              </div>
              <button
                type="button"
                onClick={() => setImageMobileUrl('')}
                className="text-xs text-red-600 hover:text-red-800 font-semibold px-2.5 py-1 rounded-md hover:bg-red-50 border border-red-200 transition-colors"
              >
                {locale === 'kn' ? 'ತೆಗೆದುಹಾಕಿ (Remove)' : 'Remove Mobile'}
              </button>
            </div>
          )}
        </div>

        {/* Alt Text & Priority */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              {locale === 'kn' ? 'ಆಲ್ಟ್ ಟೆಕ್ಸ್ಟ್' : 'Alt Text'}
            </label>
            <input
              type="text"
              value={altText}
              onChange={(e) => setAltText(e.target.value)}
              placeholder="Description of the banner advertisement"
              className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-hidden text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              {locale === 'kn' ? 'ಆದ್ಯತೆ (Priority: 0, 1, 2...)' : 'Priority (Higher runs first)'}
            </label>
            <input
              type="number"
              min="0"
              value={priority}
              onChange={(e) => setPriority(parseInt(e.target.value) || 0)}
              className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-hidden text-sm"
            />
          </div>
        </div>

        {/* Start Date & End Date */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              {locale === 'kn' ? 'ಪ್ರಾರಂಭ ದಿನಾಂಕ / ಸಮಯ' : 'Start Date / Time'}
            </label>
            <input
              type="datetime-local"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-hidden text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              {locale === 'kn' ? 'ಮುಕ್ತಾಯ ದಿನಾಂಕ / ಸಮಯ' : 'End Date / Time'}
            </label>
            <input
              type="datetime-local"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-hidden text-sm"
            />
          </div>
        </div>

        {/* Active Toggle */}
        <div className="flex items-center gap-2 pt-1">
          <input
            type="checkbox"
            id="adFormIsActive"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="w-4 h-4 text-primary-600 rounded border-gray-300 focus:ring-primary-500"
          />
          <label htmlFor="adFormIsActive" className="text-sm font-semibold text-gray-700 cursor-pointer">
            {locale === 'kn' ? 'ಸಕ್ರಿಯಗೊಳಿಸು (Is Active)' : 'Active (Eligible to serve)'}
          </label>
        </div>

        {/* Internal Notes */}
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1">
            {locale === 'kn' ? 'ಆಂತರಿಕ ಟಿಪ್ಪಣಿಗಳು' : 'Internal Notes'}
          </label>
          <textarea
            rows={3}
            value={internalNotes}
            onChange={(e) => setInternalNotes(e.target.value)}
            placeholder="Billing terms, insertion orders, advertiser agreements..."
            className="w-full px-3.5 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-hidden text-sm"
          />
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-200">
          <Link
            href={`${prefix}/ads`}
            className="px-5 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            {locale === 'kn' ? 'ರದ್ದುಗೊಳಿಸಿ' : 'Cancel'}
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-semibold shadow-xs disabled:opacity-50"
          >
            {submitting ? 'Saving...' : locale === 'kn' ? 'ಉಳಿಸಿ' : 'Save Advertisement'}
          </button>
        </div>
      </form>

      <AdMediaPickerModal
        isOpen={mediaPickerTarget !== null}
        onClose={() => setMediaPickerTarget(null)}
        onSelect={(url) => {
          if (mediaPickerTarget === 'desktop') {
            setImageUrl(url);
          } else if (mediaPickerTarget === 'mobile') {
            setImageMobileUrl(url);
          }
        }}
        locale={locale}
        title={
          mediaPickerTarget === 'desktop'
            ? locale === 'kn'
              ? 'ಡೆಸ್ಕ್‌ಟಾಪ್ ಬ್ಯಾನರ್ ಆಯ್ಕೆಮಾಡಿ'
              : 'Select Desktop Banner'
            : locale === 'kn'
            ? 'ಮೊಬೈಲ್ ಬ್ಯಾನರ್ ಆಯ್ಕೆಮಾಡಿ'
            : 'Select Mobile Banner'
        }
      />
    </div>
  );
}
