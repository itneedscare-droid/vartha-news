'use client';

import React, { useState, useEffect } from 'react';
import { listMediaItems, uploadMediaItem } from '@/lib/cms/media';
import type { Media, AiCreativeVariant } from '@vartha/shared';

interface ThumbnailSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (url: string, mediaId?: string, isAiGenerated?: boolean, prompt?: string) => void;
  currentThumbnailUrl?: string;
  categorySlug?: string;
  articleHeadline?: string;
  locale?: string;
}

type ModalStep = 'CHOICE' | 'AI_GENERATION' | 'UPLOAD' | 'MEDIA_LIBRARY';

// Sensitive news topics where synthetic AI realism is hazardous
const SENSITIVE_CATEGORIES = ['crime', 'accidents', 'disasters', 'politics', 'tragedies', 'allegations'];

export function ThumbnailSelectorModal({
  isOpen,
  onClose,
  onSelect,
  currentThumbnailUrl,
  categorySlug = '',
  articleHeadline = '',
  locale = 'kn',
}: ThumbnailSelectorModalProps) {
  const [step, setStep] = useState<ModalStep>('CHOICE');

  // AI Generation State
  const [aiPrompt, setAiPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '1:1' | '4:5' | '9:16'>('16:9');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [generatedVariants, setGeneratedVariants] = useState<AiCreativeVariant[]>([]);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [creativeId, setCreativeId] = useState<string | null>(null);
  const [sensitiveWarning, setSensitiveWarning] = useState<string | null>(null);
  const [sensitiveConfirmed, setSensitiveConfirmed] = useState(false);
  const [showTextOverlayPreview, setShowTextOverlayPreview] = useState(false);

  // Upload State
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadPreview, setUploadPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [credit, setCredit] = useState('');

  // Media Library State
  const [mediaList, setMediaList] = useState<Media[]>([]);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [selectedMediaItem, setSelectedMediaItem] = useState<Media | null>(null);

  const isSensitive = SENSITIVE_CATEGORIES.includes(categorySlug.toLowerCase());

  useEffect(() => {
    if (isOpen) {
      setStep('CHOICE');
      setGeneratedVariants([]);
      setSelectedVariantId(null);
      setCreativeId(null);
      setGenerationError(null);
      setSensitiveWarning(null);
      setUploadFile(null);
      setUploadPreview(null);
      setSelectedMediaItem(null);
      setSensitiveConfirmed(false);
      setShowTextOverlayPreview(false);
      setAiPrompt(
        articleHeadline
          ? `Editorial news visual concept for: ${articleHeadline}`
          : 'Karnataka Kodagu coffee plantation misty landscape illustration'
      );
    }
  }, [isOpen, articleHeadline]);

  // Load media library items when entering step
  useEffect(() => {
    if (step === 'MEDIA_LIBRARY') {
      setLoadingMedia(true);
      listMediaItems({ mediaType: 'image', limit: 20 })
        .then((res) => {
          setMediaList(res.media);
        })
        .catch(() => {})
        .finally(() => setLoadingMedia(false));
    }
  }, [step]);

  if (!isOpen) return null;

  // Handle Real AI Generation via Phase 6 API
  async function handleGenerateAiImage(skipIdempotency = false) {
    if (isGenerating || !aiPrompt.trim()) return;
    setIsGenerating(true);
    setGenerationError(null);

    try {
      const res = await fetch('/api/ai/creatives', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: aiPrompt.trim(),
          aspectRatio,
          variantCount: 1,
          creativeType: 'ARTICLE_THUMBNAIL',
          categorySlug,
          skipIdempotency,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to generate AI creative assets');
      }

      const creative = data.creative;
      setCreativeId(creative.id);
      const variants = creative.ai_creative_variants || [];
      setGeneratedVariants(variants);

      if (variants.length > 0) {
        setSelectedVariantId(variants[0].id);
      }

      if (creative.generation_metadata?.sensitive_warning) {
        setSensitiveWarning(creative.generation_metadata.sensitive_warning);
      }
    } catch (err: any) {
      const msg = err?.message || '';
      if (
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.toLowerCase().includes('rate limit') ||
        msg.toLowerCase().includes('quota')
      ) {
        setGenerationError('AI image generation is temporarily rate-limited. Please try again later.');
      } else {
        setGenerationError(msg || 'An error occurred during image generation.');
      }
    } finally {
      setIsGenerating(false);
    }
  }

  // Handle selecting variant
  async function handleSelectVariant(variantId: string) {
    setSelectedVariantId(variantId);
    if (creativeId) {
      try {
        await fetch(`/api/ai/creatives/${creativeId}/select`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ variantId }),
        });
      } catch (err) {
        console.error('Failed to register variant selection:', err);
      }
    }
  }

  // Handle Confirming and using AI variant
  async function handleUseSelectedVariant() {
    const selectedVariant = generatedVariants.find((v) => v.id === selectedVariantId);
    if (!selectedVariant) return;

    if (creativeId) {
      try {
        await fetch(`/api/ai/creatives/${creativeId}/select`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ variantId: selectedVariant.id }),
        });
      } catch (err) {
        console.error('Failed to register variant selection:', err);
      }
    }

    const is_ai_thumbnail = true;
    const imageUrl =
      (selectedVariant.generation_metadata as any)?.public_url ||
      (selectedVariant as any).image_url ||
      selectedVariant.storage_path;
    onSelect(imageUrl, undefined, is_ai_thumbnail, aiPrompt);
    onClose();
  }



  // Handle Upload
  async function handleExecuteUpload() {
    if (!uploadFile) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', uploadFile);
      formData.append('credit', credit.trim() || 'ವಾರ್ತಾ ಬ್ಯೂರೋ');
      const record = (await uploadMediaItem(formData)) as any;
      if (record?.storage_path_public) {
        onSelect(record.storage_path_public, record.id, false);
        onClose();
      }
    } catch (err: any) {
      alert(`Upload error: ${err.message}`);
    } finally {
      setUploading(false);
    }
  }

  const selectedVariant = generatedVariants.find((v) => v.id === selectedVariantId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl border border-gray-100 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50">
          <div>
            <h3 className="text-lg font-bold text-gray-900">
              {locale === 'kn' ? 'ಲೇಖನದ ಥಂಬ್‌ನೇಲ್ ಆಯ್ಕೆ' : 'Select Article Thumbnail'}
            </h3>
            <p className="text-xs text-gray-500">
              {locale === 'kn'
                ? 'ಮುಖ್ಯ ಚಿತ್ರವನ್ನು ಹೇಗೆ ಆಯ್ಕೆ ಮಾಡಲು ಬಯಸುತ್ತೀರಿ?'
                : 'How would you like to select the article thumbnail?'}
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

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1">
          {/* STEP 1: EXPLICIT CHOICE DIALOG */}
          {step === 'CHOICE' && (
            <div className="space-y-6">
              <div className="text-center py-2">
                <span className="text-xs font-bold text-primary-600 uppercase tracking-widest">
                  {locale === 'kn' ? 'ಆಯ್ಕೆಯ ವಿಧಾನ' : 'Selection Method'}
                </span>
                <h4 className="text-xl font-black text-gray-900 mt-1">
                  HOW WOULD YOU LIKE TO SELECT THE ARTICLE THUMBNAIL?
                </h4>
              </div>

              {/* Sensitive topic notice */}
              {isSensitive && (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
                  <svg className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  <div className="text-xs text-amber-800">
                    <strong className="font-bold block mb-1">
                      {locale === 'kn' ? 'ಸೂಕ್ಷ್ಮ ವಿಷಯ ಎಚ್ಚರಿಕೆ (Sensitive Editorial Warning)' : 'Sensitive Category Notice'}
                    </strong>
                    {locale === 'kn'
                      ? 'ಈ ಲೇಖನವು ಅಪರಾಧ, ಅಪಘಾತ, ರಾಜಕೀಯ ಅಥವಾ ಸೂಕ್ಷ್ಮ ವಿಷಯಕ್ಕೆ ಸಂಬಂಧಿಸಿದೆ. ವಾಸ್ತವಿಕತೆಗೆ ಪ್ರಾಧಾನ್ಯತೆ ನೀಡಲು ನೈಜ ಛಾಯಾಚಿತ್ರ ಅಥವಾ ಮೀಡಿಯಾ ಲೈಬ್ರರಿ ಬಳಸುವುದು ಸೂಕ್ತ.'
                      : 'This article is in a sensitive category (crime, disaster, politics). Verified editorial photographs are strongly recommended over AI synthetic visuals.'}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* OPTION 1: GENERATE WITH AI */}
                <button
                  onClick={() => setStep('AI_GENERATION')}
                  className="p-5 rounded-xl border-2 border-primary-100 hover:border-primary-500 bg-primary-50/40 hover:bg-primary-50 text-left transition-all group flex flex-col justify-between"
                >
                  <div className="w-10 h-10 rounded-lg bg-primary-500 text-white flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
                    </svg>
                  </div>
                  <div>
                    <h5 className="font-bold text-gray-900 text-sm mb-1">
                      1. GENERATE WITH AI
                    </h5>
                    <p className="text-xs text-gray-500">
                      {locale === 'kn' ? 'AI ಮೂಲಕ ಸೃಜನಾತ್ಮಕ ಚಿತ್ರ ರಚಿಸಿ' : 'Generate conceptual visual in studio'}
                    </p>
                  </div>
                </button>

                {/* OPTION 2: USE UPLOADED IMAGE */}
                <button
                  onClick={() => setStep('UPLOAD')}
                  className="p-5 rounded-xl border-2 border-gray-200 hover:border-primary-500 bg-white hover:bg-gray-50 text-left transition-all group flex flex-col justify-between"
                >
                  <div className="w-10 h-10 rounded-lg bg-gray-800 text-white flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                    </svg>
                  </div>
                  <div>
                    <h5 className="font-bold text-gray-900 text-sm mb-1">
                      2. USE UPLOADED IMAGE
                    </h5>
                    <p className="text-xs text-gray-500">
                      {locale === 'kn' ? 'ಸಾಧನದಿಂದ ಹೊಸ ಚಿತ್ರ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ' : 'Upload photo from your device'}
                    </p>
                  </div>
                </button>

                {/* OPTION 3: CHOOSE FROM MEDIA LIBRARY */}
                <button
                  onClick={() => setStep('MEDIA_LIBRARY')}
                  className="p-5 rounded-xl border-2 border-gray-200 hover:border-primary-500 bg-white hover:bg-gray-50 text-left transition-all group flex flex-col justify-between"
                >
                  <div className="w-10 h-10 rounded-lg bg-gray-800 text-white flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  </div>
                  <div>
                    <h5 className="font-bold text-gray-900 text-sm mb-1">
                      3. MEDIA LIBRARY
                    </h5>
                    <p className="text-xs text-gray-500">
                      {locale === 'kn' ? 'ಸಂಗ್ರಹದಲ್ಲಿರುವ ಫೋಟೋ ಆಯ್ಕೆಮಾಡಿ' : 'Select from newsroom library'}
                    </p>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: AI GENERATION PREVIEW */}
          {step === 'AI_GENERATION' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                <h4 className="font-bold text-gray-900 text-base flex items-center gap-2">
                  <span className="w-2.5 h-2.5 bg-primary-600 rounded-full" />
                  <span>{locale === 'kn' ? 'AI ಕ್ರಿಯೇಟಿವ್ ಸ್ಟುಡಿಯೋ' : 'AI Thumbnail Studio'}</span>
                </h4>
                <button
                  onClick={() => setStep('CHOICE')}
                  className="text-xs font-semibold text-primary-600 hover:underline"
                >
                  ← {locale === 'kn' ? 'ವಿಧಾನ ಬದಲಿಸಿ' : 'Back to options'}
                </button>
              </div>

              {/* Sensitive topic override warning */}
              {(isSensitive || sensitiveWarning) && (
                <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                  <strong className="block font-bold mb-1">
                    {locale === 'kn' ? 'ಎಚ್ಚರಿಕೆ: ಸೂಕ್ಷ್ಮ ವರದಿಗಳಿಗೆ ಕೃತಕ ಚಿತ್ರ ನಿಷಿದ್ಧ' : 'Policy Notice: Sensitive Category'}
                  </strong>
                  <p className="mb-2">
                    {sensitiveWarning ||
                      (locale === 'kn'
                        ? 'ಅಪರಾಧ ಅಥವಾ ಅಪಘಾತ ವರದಿಗಳಿಗೆ ನೈಜವೆಂದು ಭಾಸವಾಗುವ ಕೃತಕ ಛಾಯಾಚಿತ್ರಗಳನ್ನು ಬಳಸಬಾರದು. ಮುಂದುವರಿಯಲು ದೃಢೀಕರಿಸಿ.'
                        : 'Do not generate synthetic realistic photos that could be mistaken for real documentary events.')}
                  </p>
                  <label className="flex items-center gap-2 font-medium text-gray-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sensitiveConfirmed}
                      onChange={(e) => setSensitiveConfirmed(e.target.checked)}
                      className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                    />
                    <span>{locale === 'kn' ? 'ಇದು ಸಾಂಕೇತಿಕ ಚಿತ್ರಣವೆಂದು ದೃಢೀಕರಿಸುತ್ತೇನೆ' : 'I confirm this is an illustrative conceptual asset'}</span>
                  </label>
                </div>
              )}

              {/* Prompt & Aspect Ratio Controls */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-gray-700 uppercase">
                    {locale === 'kn' ? 'ಚಿತ್ರ ರಚನೆ ಪ್ರಾಂಪ್ಟ್ (AI Prompt)' : 'Creative Visual Prompt'}
                  </label>
                  {/* Aspect Ratio Selector */}
                  <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-lg text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setAspectRatio('16:9')}
                      className={`px-2.5 py-1 rounded-md transition-colors ${
                        aspectRatio === '16:9' ? 'bg-white shadow-xs text-primary-700 font-bold' : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      16:9 Landscape
                    </button>
                    <button
                      type="button"
                      onClick={() => setAspectRatio('1:1')}
                      className={`px-2.5 py-1 rounded-md transition-colors ${
                        aspectRatio === '1:1' ? 'bg-white shadow-xs text-primary-700 font-bold' : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      1:1 Square
                    </button>
                    <button
                      type="button"
                      onClick={() => setAspectRatio('4:5')}
                      className={`px-2.5 py-1 rounded-md transition-colors ${
                        aspectRatio === '4:5' ? 'bg-white shadow-xs text-primary-700 font-bold' : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      4:5 Portrait
                    </button>
                    <button
                      type="button"
                      onClick={() => setAspectRatio('9:16')}
                      className={`px-2.5 py-1 rounded-md transition-colors ${
                        aspectRatio === '9:16' ? 'bg-white shadow-xs text-primary-700 font-bold' : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      9:16 Story
                    </button>
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    placeholder="Enter visual composition prompt..."
                    className="flex-1 px-3.5 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleGenerateAiImage(false)}
                    disabled={isGenerating || (isSensitive && !sensitiveConfirmed)}
                    className="px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white font-bold text-xs rounded-lg transition-colors flex items-center gap-2"
                  >
                    {isGenerating ? (
                      <span>{locale === 'kn' ? 'ರಚಿಸಲಾಗುತ್ತಿದೆ...' : 'Generating Image...'}</span>
                    ) : (
                      <span>{locale === 'kn' ? 'ಚಿತ್ರ ರಚಿಸಿ' : 'Generate Image'}</span>
                    )}
                  </button>
                </div>
              </div>

              {/* Error Alert */}
              {generationError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs rounded-lg">
                  {generationError}
                </div>
              )}

              {/* Single Image Preview */}
              {generatedVariants.length > 0 && selectedVariant && (
                <div className="space-y-4 pt-2 border-t border-gray-100">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-800 uppercase tracking-wide">
                      {locale === 'kn' ? 'ರಚಿಸಲಾದ ಚಿತ್ರ' : 'Generated Image'}
                    </span>
                    <label className="flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showTextOverlayPreview}
                        onChange={(e) => setShowTextOverlayPreview(e.target.checked)}
                        className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                      />
                      <span>{locale === 'kn' ? 'ಪಠ್ಯ ಪ್ರಿವ್ಯೂ' : 'Preview Non-Destructive Text Overlay'}</span>
                    </label>
                  </div>

                  {/* Single Image Card */}
                  {(() => {
                    const variantImgUrl =
                      (selectedVariant.generation_metadata as any)?.public_url ||
                      (selectedVariant as any).image_url ||
                      selectedVariant.storage_path;

                    const aspectClass =
                      aspectRatio === '1:1'
                        ? 'aspect-square max-w-sm'
                        : aspectRatio === '4:5'
                        ? 'aspect-[4/5] max-w-sm'
                        : aspectRatio === '9:16'
                        ? 'aspect-[9/16] max-w-xs'
                        : 'aspect-[16/9] max-w-xl';

                    return (
                      <div className="flex flex-col items-center">
                        <div
                          className={`relative w-full ${aspectClass} rounded-2xl overflow-hidden border-2 border-primary-500 shadow-md bg-gray-950`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={variantImgUrl}
                            alt="Generated AI Thumbnail"
                            className="w-full h-full object-contain"
                          />

                          {/* Non-destructive text overlay preview */}
                          {showTextOverlayPreview && (
                            <div className="absolute inset-0 p-4 flex flex-col justify-between bg-black/30 pointer-events-none">
                              <span className="self-start px-2.5 py-1 rounded text-xs font-bold bg-primary-600 text-white shadow-xs">
                                {categorySlug.toUpperCase() || 'NEWS'}
                              </span>
                              <div className="bg-black/75 backdrop-blur-xs p-2.5 rounded-lg text-white text-sm font-bold leading-snug line-clamp-2 shadow-sm">
                                {articleHeadline || 'ಮುಖ್ಯ ಲೇಖನದ ಮುಖ್ಯಾಂಶ'}
                              </div>
                            </div>
                          )}

                          {/* Badge */}
                          <div className="absolute top-2 right-2 bg-black/75 backdrop-blur-xs text-white text-[11px] font-semibold px-2 py-0.5 rounded-md">
                            {selectedVariant.width} × {selectedVariant.height}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Actions Footer */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={handleUseSelectedVariant}
                      disabled={!selectedVariant}
                      className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors shadow-xs flex items-center gap-1.5"
                    >
                      <span>✓</span>
                      <span>{locale === 'kn' ? 'ಈ ಚಿತ್ರವನ್ನು ಬಳಸಿ' : 'USE THIS IMAGE'}</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleGenerateAiImage(true)}
                        disabled={isGenerating}
                        className="px-3 py-2 bg-white border border-gray-300 hover:bg-gray-50 disabled:opacity-50 text-gray-700 rounded-lg text-xs font-semibold flex items-center gap-1.5"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                        </svg>
                        <span>{locale === 'kn' ? 'ಮತ್ತೊಂದು ಚಿತ್ರ ರಚಿಸಿ' : 'GENERATE ANOTHER'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setStep('UPLOAD')}
                        className="px-3 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-lg text-xs font-semibold"
                      >
                        USE UPLOADED IMAGE
                      </button>
                      <button
                        type="button"
                        onClick={() => setStep('MEDIA_LIBRARY')}
                        className="px-3 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-lg text-xs font-semibold"
                      >
                        MEDIA LIBRARY
                      </button>
                      <button
                        type="button"
                        onClick={onClose}
                        className="px-3 py-2 text-gray-500 hover:text-gray-800 text-xs font-medium"
                      >
                        CANCEL
                      </button>
                    </div>
                  </div>

                </div>
              )}
            </div>
          )}

          {/* STEP 3: USE UPLOADED IMAGE */}
          {step === 'UPLOAD' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                <h4 className="font-bold text-gray-900 text-base">
                  {locale === 'kn' ? 'ಹೊಸ ಚಿತ್ರ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ' : 'Upload New Editorial Photo'}
                </h4>
                <button
                  onClick={() => setStep('CHOICE')}
                  className="text-xs font-semibold text-primary-600 hover:underline"
                >
                  ← {locale === 'kn' ? 'ಹಿಂದಕ್ಕೆ' : 'Back'}
                </button>
              </div>

              <div className="border-2 border-dashed border-gray-300 rounded-xl p-6 text-center hover:bg-gray-50 transition-colors">
                {uploadPreview ? (
                  <div className="relative aspect-[16/9] max-w-sm mx-auto rounded-lg overflow-hidden shadow-sm mb-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={uploadPreview} alt="Preview" className="w-full h-full object-cover" />
                  </div>
                ) : (
                  <div className="py-6">
                    <svg className="w-10 h-10 text-gray-400 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    <p className="text-xs text-gray-500 mb-2">PNG, JPG, WEBP up to 10MB</p>
                  </div>
                )}

                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setUploadFile(file);
                      setUploadPreview(URL.createObjectURL(file));
                    }
                  }}
                  className="text-xs text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-primary-50 file:text-primary-700 hover:file:bg-primary-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {locale === 'kn' ? 'ಚಿತ್ರ ಕೃಪೆ / Photographer Credit' : 'Photo Credit / Source'}
                </label>
                <input
                  type="text"
                  value={credit}
                  onChange={(e) => setCredit(e.target.value)}
                  placeholder="e.g. ವಾರ್ತಾ / ವಿಶೇಷ ವರದಿಗಾರ"
                  className="w-full px-3.5 py-2 text-xs border border-gray-300 rounded-lg focus:ring-primary-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setStep('CHOICE')}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleExecuteUpload}
                  disabled={!uploadFile || uploading}
                  className="px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors"
                >
                  {uploading ? 'Uploading...' : 'Upload & Use as Thumbnail'}
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: CHOOSE FROM MEDIA LIBRARY */}
          {step === 'MEDIA_LIBRARY' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                <h4 className="font-bold text-gray-900 text-base">
                  {locale === 'kn' ? 'ಮೀಡಿಯಾ ಲೈಬ್ರರಿಯಿಂದ ಆರಿಸಿ' : 'Select from Media Library'}
                </h4>
                <button
                  onClick={() => setStep('CHOICE')}
                  className="text-xs font-semibold text-primary-600 hover:underline"
                >
                  ← {locale === 'kn' ? 'ಹಿಂದಕ್ಕೆ' : 'Back'}
                </button>
              </div>

              {loadingMedia ? (
                <div className="py-12 text-center text-xs text-gray-400">Loading library assets...</div>
              ) : mediaList.length === 0 ? (
                <div className="py-12 text-center text-xs text-gray-500">
                  {locale === 'kn' ? 'ಮೀಡಿಯಾ ಲೈಬ್ರರಿಯಲ್ಲಿ ಯಾವುದೇ ಚಿತ್ರಗಳಿಲ್ಲ' : 'No media items found.'}
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 max-h-80 overflow-y-auto p-1">
                  {mediaList.map((item) => {
                    const isSelected = selectedMediaItem?.id === item.id;
                    return (
                      <div
                        key={item.id}
                        onClick={() => setSelectedMediaItem(item)}
                        className={`cursor-pointer rounded-lg overflow-hidden border-2 transition-all relative aspect-video bg-gray-100 ${
                          isSelected
                            ? 'border-primary-600 ring-2 ring-primary-500/30'
                            : 'border-transparent hover:border-gray-300'
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.storage_path_public || ''}
                          alt={item.file_name}
                          className="w-full h-full object-cover"
                        />
                        {isSelected && (
                          <div className="absolute top-1.5 right-1.5 w-5 h-5 bg-primary-600 text-white rounded-full flex items-center justify-center text-[10px] font-bold">
                            ✓
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setStep('CHOICE')}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (selectedMediaItem?.storage_path_public) {
                      onSelect(selectedMediaItem.storage_path_public, selectedMediaItem.id, false);
                      onClose();
                    }
                  }}
                  disabled={!selectedMediaItem}
                  className="px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors"
                >
                  Confirm Selection
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
