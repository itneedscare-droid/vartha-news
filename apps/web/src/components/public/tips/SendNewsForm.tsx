'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import Script from 'next/script';
import { createClient } from '@/lib/supabase/client';
import { submitCitizenTipPublicAction } from '@/lib/public/tips';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: string | HTMLElement,
        options: {
          sitekey: string;
          action?: string;
          theme?: 'light' | 'dark' | 'auto';
          callback?: (token: string) => void;
          'error-callback'?: (error?: unknown) => void;
          'expired-callback'?: () => void;
        }
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
      getResponse: (widgetId?: string) => string | undefined;
    };
    onTurnstileLoaded?: () => void;
  }
}

export interface SendNewsFormProps {
  locale?: string;
  nonce?: string;
}

interface AttachedFile {
  file: File;
  id: string;
  name: string;
  size: number;
  type: string;
  status: 'pending' | 'uploading' | 'success' | 'error';
  errorMessage?: string;
}

const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'video/mp4',
  'video/quicktime',
  'audio/mpeg',
  'audio/wav',
  'audio/aac',
  'audio/m4a',
  'audio/ogg',
  'application/pdf',
];

const MAX_FILE_SIZE_BYTES = 52428800; // 50 MB

export function SendNewsForm({ locale = 'kn', nonce }: SendNewsFormProps) {
  const isKn = locale === 'kn';

  // Form Fields
  const [headline, setHeadline] = useState('');
  const [description, setDescription] = useState('');
  const [locationText, setLocationText] = useState('');
  const [taluk, setTaluk] = useState('');
  const [submitterName, setSubmitterName] = useState('');
  const [submitterPhone, setSubmitterPhone] = useState('');
  const [submitterEmail, setSubmitterEmail] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [consentGiven, setConsentGiven] = useState(false);

  // Attachments
  const [files, setFiles] = useState<AttachedFile[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Honeypot (Anti-Spam)
  const [honeypot, setHoneypot] = useState('');

  // Turnstile State
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileError, setTurnstileError] = useState<string | null>(null);
  const turnstileContainerRef = useRef<HTMLDivElement>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

  const resetTurnstile = () => {
    if (turnstileWidgetIdRef.current && typeof window !== 'undefined' && window.turnstile) {
      try {
        window.turnstile.reset(turnstileWidgetIdRef.current);
      } catch {
        // ignore
      }
    }
    setTurnstileToken(null);
  };

  const renderTurnstile = useCallback(() => {
    if (
      !turnstileContainerRef.current ||
      typeof window === 'undefined' ||
      !window.turnstile ||
      turnstileWidgetIdRef.current ||
      !siteKey
    ) {
      return;
    }

    try {
      const id = window.turnstile.render(turnstileContainerRef.current, {
        sitekey: siteKey,
        action: 'citizen_tip',
        theme: 'light',
        callback: (token: string) => {
          setTurnstileToken(token);
          setTurnstileError(null);
          setErrorMessage((prev) =>
            prev && (prev.includes('Turnstile') || prev.includes('ಪರಿಶೀಲನೆ')) ? null : prev
          );
        },
        'expired-callback': () => {
          setTurnstileToken(null);
          setTurnstileError(
            isKn
              ? 'ಭದ್ರತಾ ಪರಿಶೀಲನೆಯ ಸಮಯ ಮುಗಿದಿದೆ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.'
              : 'Security verification expired. Please verify again.'
          );
          if (turnstileWidgetIdRef.current && window.turnstile) {
            try {
              window.turnstile.reset(turnstileWidgetIdRef.current);
            } catch {
              // ignore
            }
          }
        },
        'error-callback': () => {
          setTurnstileToken(null);
          setTurnstileError(
            isKn
              ? 'ಭದ್ರತಾ ಪರಿಶೀಲನೆ ವಿಫಲವಾಗಿದೆ. ದಯವಿಟ್ಟು ಪುಟವನ್ನು ರಿಫ್ರೆಶ್ ಮಾಡಿ ಅಥವಾ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.'
              : 'Security verification failed. Please refresh or try again.'
          );
        },
      });
      turnstileWidgetIdRef.current = id;
    } catch (e) {
      console.error('[Turnstile] Render error:', e);
    }
  }, [siteKey, isKn]);

  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (typeof window !== 'undefined') {
      window.onTurnstileLoaded = () => {
        renderTurnstile();
      };
      if (window.turnstile) {
        renderTurnstile();
      } else {
        interval = setInterval(() => {
          if (window.turnstile) {
            renderTurnstile();
            if (interval) clearInterval(interval);
          }
        }, 300);
      }
    }

    return () => {
      if (interval) clearInterval(interval);
      if (turnstileWidgetIdRef.current && typeof window !== 'undefined' && window.turnstile) {
        try {
          window.turnstile.remove(turnstileWidgetIdRef.current);
        } catch {
          // ignore
        }
        turnstileWidgetIdRef.current = null;
      }
    };
  }, [siteKey, renderTurnstile]);

  // Flow State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Success State
  const [submittedRefCode, setSubmittedRefCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const copyTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current) {
        clearTimeout(copyTimeoutRef.current);
      }
    };
  }, []);

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1048576).toFixed(1)} MB`;
  };

  const handleFileSelection = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const newFiles: AttachedFile[] = [];
    const rejectedFiles: string[] = [];

    Array.from(e.target.files).forEach((file) => {
      // Validate MIME type
      const isMimeAllowed = ALLOWED_MIME_TYPES.includes(file.type.toLowerCase()) ||
        // Fallback for some browsers on heic or video
        file.name.toLowerCase().endsWith('.heic') ||
        file.name.toLowerCase().endsWith('.mov');

      if (!isMimeAllowed) {
        rejectedFiles.push(`${file.name} (ಅನಧಿಕೃತ ಕಡತ ಪ್ರಕಾರ / Unsupported file type)`);
        return;
      }

      // Validate size
      if (file.size > MAX_FILE_SIZE_BYTES) {
        rejectedFiles.push(`${file.name} (ಗರಿಷ್ಠ 50MB ಮೀರಿದೆ / Exceeds 50MB)`);
        return;
      }

      newFiles.push({
        file,
        id: `${file.name}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        name: file.name,
        size: file.size,
        type: file.type,
        status: 'pending',
      });
    });

    if (rejectedFiles.length > 0) {
      setErrorMessage(rejectedFiles.join('\n'));
    } else {
      setErrorMessage(null);
    }

    setFiles((prev) => [...prev, ...newFiles].slice(0, 5)); // Cap at 5 files
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleRemoveFile = (fileId: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== fileId));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    // Validation
    if (!headline.trim()) {
      setErrorMessage(isKn ? 'ದಯವಿಟ್ಟು ಶೀರ್ಷಿಕೆಯನ್ನು ನಮೂದಿಸಿ' : 'Please provide a headline or subject');
      return;
    }

    if (description.trim().length < 5) {
      setErrorMessage(
        isKn
          ? 'ವಿವರಣೆಯು ಕನಿಷ್ಠ 5 ಅಕ್ಷರಗಳನ್ನು ಹೊಂದಿರಬೇಕು'
          : 'Description must be at least 5 characters long'
      );
      return;
    }

    if (!consentGiven) {
      setErrorMessage(
        isKn
          ? 'ಮುಂದುವರಿಯಲು ನಿಯಮಗಳಿಗೆ ಒಪ್ಪಿಗೆ ನೀಡುವುದು ಕಡ್ಡಾಯ'
          : 'Consent to terms is mandatory to proceed'
      );
      return;
    }

    if (!turnstileToken) {
      setErrorMessage(
        isKn
          ? 'ದಯವಿಟ್ಟು ಭದ್ರತಾ ಪರಿಶೀಲನೆ (Turnstile) ಪೂರ್ಣಗೊಳಿಸಿ'
          : 'Please complete the Turnstile security verification'
      );
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setUploadProgressText(isKn ? 'ಸುದ್ದಿ ಸಲ್ಲಿಸಲಾಗುತ್ತಿದೆ...' : 'Submitting news tip...');

    try {
      const fullLocation = [locationText.trim(), taluk.trim()].filter(Boolean).join(', ');

      // Step 1: Submit Tip to Database RPC
      const tipResult = await submitCitizenTipPublicAction({
        headline_kn: headline.trim(),
        headline_en: headline.trim(),
        description_kn: description.trim(),
        description_en: description.trim(),
        location_text: fullLocation || null,
        submitter_name: isAnonymous ? null : submitterName.trim() || null,
        submitter_phone: isAnonymous ? null : submitterPhone.trim() || null,
        submitter_email: isAnonymous ? null : submitterEmail.trim() || null,
        is_anonymous: isAnonymous,
        consent_given: true,
        captcha_token: turnstileToken,
        honeypot: honeypot.trim() || null,
      });

      if (!tipResult.success || !tipResult.id || !tipResult.reference_code) {
        resetTurnstile();
        setErrorMessage(
          tipResult.errorMessage ||
            (isKn
              ? 'ಕ್ಷಮಿಸಿ, ನಿಮ್ಮ ಸುದ್ದಿ ಕಳುಹಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.'
              : 'Failed to submit news tip. Please try again.')
        );
        setIsSubmitting(false);
        setUploadProgressText(null);
        return;
      }

      const tipId = tipResult.id;
      const refCode = tipResult.reference_code;

      // Step 2: Upload Attachments if any
      if (files.length > 0) {
        const supabase = createClient();
        let uploadErrors = 0;

        for (let i = 0; i < files.length; i++) {
          const item = files[i];
          setUploadProgressText(
            isKn
              ? `ದಾಖಲೆಗಳನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ (${i + 1}/${files.length})...`
              : `Uploading attachments (${i + 1}/${files.length})...`
          );

          const sanitizedName = item.file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
          const storagePath = `${tipId}/${Date.now()}_${sanitizedName}`;

          const { error: uploadErr } = await supabase.storage
            .from('tip-attachments')
            .upload(storagePath, item.file, {
              cacheControl: '3600',
              upsert: false,
            });

          if (uploadErr) {
            console.error('Attachment upload failed:', uploadErr);
            uploadErrors++;
          }
        }

        if (uploadErrors > 0) {
          console.warn(`Tip ${refCode} submitted, but ${uploadErrors} attachments failed to upload.`);
        }
      }

      // Step 3: Transition to Success
      setSubmittedRefCode(refCode);
    } catch (err) {
      console.error('Submission error:', err);
      resetTurnstile();
      setErrorMessage(
        isKn
          ? 'ಕ್ಷಮಿಸಿ, ನಿಮ್ಮ ಸುದ್ದಿ ಕಳುಹಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.'
          : 'An unexpected error occurred while submitting your tip. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
      setUploadProgressText(null);
    }
  };

  const handleReset = () => {
    setHeadline('');
    setDescription('');
    setLocationText('');
    setTaluk('');
    setSubmitterName('');
    setSubmitterPhone('');
    setSubmitterEmail('');
    setIsAnonymous(false);
    setConsentGiven(false);
    setFiles([]);
    setHoneypot('');
    resetTurnstile();
    setErrorMessage(null);
    setSubmittedRefCode(null);
    setCopied(false);
  };

  const copyToClipboard = () => {
    if (!submittedRefCode) return;
    navigator.clipboard.writeText(submittedRefCode);
    setCopied(true);
    if (copyTimeoutRef.current) {
      clearTimeout(copyTimeoutRef.current);
    }
    copyTimeoutRef.current = setTimeout(() => setCopied(false), 2500);
  };

  // SUCCESS SCREEN
  if (submittedRefCode) {
    return (
      <div className="bg-white rounded-xs border border-[#e5e2df] p-6 sm:p-10 shadow-xs text-center max-w-2xl mx-auto animate-in fade-in duration-300">
        <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-5">
          <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
          </svg>
        </div>

        <h2 className="font-serif-kn text-2xl sm:text-3xl font-bold text-[#1a1a1a]">
          {isKn ? 'ಸುದ್ದಿ ಸುಳಿವು ಯಶಸ್ವಿಯಾಗಿ ಸ್ವೀಕರಿಸಲಾಗಿದೆ' : 'News Tip Submitted Successfully'}
        </h2>

        <p className="text-sm text-[#5c5b59] font-serif-kn mt-2 leading-relaxed">
          {isKn
            ? 'ವಾರ್ತಾ ಸಂಪಾದಕೀಯ ಮಂಡಳಿಗೆ ಮಾಹಿತಿ ತಲುಪಿದೆ. ನಮ್ಮ ವರದಿಗಾರರ ತಂಡ ಇದನ್ನು ಪರಿಶೀಲಿಸಲಿದೆ.'
            : 'Your information has reached the Vartha editorial desk and will be verified by our reporters.'}
        </p>

        {/* Reference Code Box */}
        <div className="my-6 p-5 bg-[#f5f3f1] rounded-xs border border-[#e5e2df] inline-block w-full max-w-md">
          <span className="text-[11px] font-bold uppercase tracking-widest text-[#5c5b59] block font-sans">
            {isKn ? 'ನಿಮ್ಮ ಉಲ್ಲೇಖ ಸಂಖ್ಯೆ' : 'YOUR REFERENCE NUMBER'}
          </span>
          <div className="flex items-center justify-center gap-3 mt-2">
            <span className="font-mono text-2xl sm:text-3xl font-bold text-[#a1000c] tracking-wider">
              {submittedRefCode}
            </span>
            <button
              type="button"
              onClick={copyToClipboard}
              className="p-2 rounded-xs bg-white hover:bg-gray-100 border border-[#e5e2df] text-[#5c5b59] transition-colors"
              title={isKn ? 'ಪ್ರತಿಮಾಡಿ' : 'Copy reference code'}
              aria-label="Copy reference code"
            >
              {copied ? (
                <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
                  />
                </svg>
              )}
            </button>
          </div>
          <p className="text-[11px] text-[#8c8985] mt-2 font-serif-kn">
            {isKn ? 'ಈ ಸಂಖ್ಯೆಯನ್ನು ಸುರಕ್ಷಿತವಾಗಿ ಉಳಿಸಿಕೊಳ್ಳಿ.' : 'Save this number for your records.'}
          </p>
        </div>

        {/* Editorial Policy Disclaimer */}
        <div className="p-4 bg-amber-50/60 rounded-xs border border-amber-200/80 text-left max-w-md mx-auto mb-6">
          <div className="flex items-start gap-2.5">
            <svg className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <p className="text-xs text-amber-900 leading-relaxed font-serif-kn">
              {isKn
                ? 'ಗಮನಿಸಿ: ಸುದ್ದಿ ಸುಳಿವು ಕಳುಹಿಸಿರುವುದು ಪ್ರಕಟಣೆಯ ಖಾತರಿಯಲ್ಲ. ಸತ್ಯಾಸತ್ಯತೆ ಮತ್ತು ಸಂಪಾದಕೀಯ ನೀತಿಗಳ ಆಧಾರದ ಮೇಲೆ ಪ್ರಕಟಣೆ ನಿರ್ಧರಿಸಲಾಗುತ್ತದೆ.'
                : 'Note: Submission of a news tip does not guarantee publication. Stories are published following independent journalistic verification.'}
            </p>
          </div>
        </div>

        {/* Reset Button */}
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#a1000c] text-white text-xs font-bold uppercase tracking-wider rounded-xs hover:bg-[#c81e1e] transition-colors shadow-xs"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
          </svg>
          <span>{isKn ? 'ಮತ್ತೊಂದು ಸುದ್ದಿ ಕಳುಹಿಸಿ' : 'Send Another News Tip'}</span>
        </button>
      </div>
    );
  }

  // SUBMISSION FORM
  return (
    <div className="bg-white rounded-xs border border-[#e5e2df] p-5 sm:p-8 shadow-xs max-w-3xl mx-auto">
      {/* Form Header */}
      <div className="pb-5 border-b border-[#e5e2df] mb-6">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#a1000c] animate-pulse" />
          <span className="text-xs font-bold uppercase tracking-widest text-[#a1000c] font-sans">
            {isKn ? 'ನಾಗರಿಕ ಪತ್ರಿಕೋದ್ಯಮ' : 'CITIZEN JOURNALISM DESK'}
          </span>
        </div>
        <h1 className="font-serif-kn text-2xl sm:text-3xl font-bold text-[#1a1a1a] mt-1">
          {isKn ? 'ನಮಗೆ ಸುದ್ದಿ ಕಳುಹಿಸಿ' : 'Send Us News'}
        </h1>
        <p className="text-sm text-[#5c5b59] font-serif-kn mt-2 leading-relaxed">
          {isKn
            ? 'ನಿಮ್ಮ ಪರಿಸರದ ಸಮಸ್ಯೆಗಳು, ಘಟನೆಗಳು, ವಿಶೇಷ ಸುದ್ದಿಗಳು ಅಥವಾ ತನಿಖಾ ಸುಳಿವುಗಳನ್ನು ನಮ್ಮ ಸಂಪಾದಕೀಯ ಮಂಡಳಿಗೆ ನೇರವಾಗಿ ರವಾನಿಸಿ.'
            : 'Send local issues, incidents, community events, or investigative tips directly to our newsroom.'}
        </p>
      </div>

      {/* Error Alert */}
      {errorMessage && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-xs bg-red-50 text-red-800 border border-red-200 text-xs font-medium flex items-start gap-2.5 whitespace-pre-line"
        >
          <svg className="w-5 h-5 shrink-0 text-red-600 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
            <path
              fillRule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
              clipRule="evenodd"
            />
          </svg>
          <div className="flex-1">{errorMessage}</div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Story Details */}
        <div className="space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#a1000c] pb-1 border-b border-[#f5f3f1]">
            1. {isKn ? 'ಸುದ್ದಿಯ ವಿವರಗಳು' : 'News Details'}
          </h2>

          <div>
            <label htmlFor="headline" className="block text-xs font-semibold text-[#1a1a1a] mb-1.5">
              {isKn ? 'ಶೀರ್ಷಿಕೆ / ವಿಷಯ' : 'Headline / Subject'} <span className="text-[#a1000c]">*</span>
            </label>
            <input
              id="headline"
              type="text"
              required
              disabled={isSubmitting}
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder={isKn ? 'ಘಟನೆ ಅಥವಾ ಸುದ್ದಿಯ ಮುಖ್ಯ ವಿಷಯ...' : 'Brief subject of the story...'}
              className="w-full px-3.5 py-2.5 text-sm border border-[#e5e2df] rounded-xs focus:ring-2 focus:ring-[#a1000c] focus:border-transparent outline-none transition-all"
            />
          </div>

          <div>
            <label htmlFor="description" className="block text-xs font-semibold text-[#1a1a1a] mb-1.5">
              {isKn ? 'ಸಂಪೂರ್ಣ ವಿವರಣೆ' : 'Full Description'} <span className="text-[#a1000c]">*</span>
            </label>
            <textarea
              id="description"
              required
              rows={5}
              disabled={isSubmitting}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                isKn
                  ? 'ಏನು ಸಂಭವಿಸಿದೆ? ಯಾವಾಗ? ಎಲ್ಲಿ? ಯಾರು ಭಾಗಿಯಾಗಿದ್ದಾರೆ? ಸಮಗ್ರ ವಿವರಗಳನ್ನು ನಮೂದಿಸಿ...'
                  : 'What happened? When? Where? Who was involved? Provide complete details...'
              }
              className="w-full px-3.5 py-2.5 text-sm border border-[#e5e2df] rounded-xs focus:ring-2 focus:ring-[#a1000c] focus:border-transparent outline-none transition-all font-serif-kn leading-relaxed"
            />
          </div>

          {/* Location details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="locationText" className="block text-xs font-semibold text-[#1a1a1a] mb-1.5">
                {isKn ? 'ಸ್ಥಳ / ಗ್ರಾಮ / ಪಟ್ಟಣ' : 'Location / Village / Town'}
              </label>
              <input
                id="locationText"
                type="text"
                disabled={isSubmitting}
                value={locationText}
                onChange={(e) => setLocationText(e.target.value)}
                placeholder={isKn ? 'ಉದಾ: ಭಾಗಮಂಡಲ, ಗೋಣಿಕೊಪ್ಪಲ್' : 'e.g. Bhagamandala, Gonikoppal'}
                className="w-full px-3.5 py-2 text-sm border border-[#e5e2df] rounded-xs focus:ring-2 focus:ring-[#a1000c] focus:border-transparent outline-none transition-all"
              />
            </div>

            <div>
              <label htmlFor="taluk" className="block text-xs font-semibold text-[#1a1a1a] mb-1.5">
                {isKn ? 'ತಾಲೂಕು' : 'Taluk'}
              </label>
              <select
                id="taluk"
                disabled={isSubmitting}
                value={taluk}
                onChange={(e) => setTaluk(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-[#e5e2df] rounded-xs focus:ring-2 focus:ring-[#a1000c] focus:border-transparent outline-none transition-all bg-white"
              >
                <option value="">{isKn ? 'ತಾಲೂಕು ಆಯ್ಕೆಮಾಡಿ (ಐಚ್ಛಿಕ)' : 'Select Taluk (Optional)'}</option>
                <option value="ಮಡಿಕೇರಿ">{isKn ? 'ಮಡಿಕೇರಿ' : 'Madikeri'}</option>
                <option value="ವಿರಾಜಪೇಟೆ">{isKn ? 'ವಿರಾಜಪೇಟೆ' : 'Virajpet'}</option>
                <option value="ಸೋಮವಾರಪೇಟೆ">{isKn ? 'ಸೋಮವಾರಪೇಟೆ' : 'Somwarpet'}</option>
                <option value="ಕುಶಾಲನಗರ">{isKn ? 'ಕುಶಾಲನಗರ' : 'Kushalnagar'}</option>
                <option value="ಪೊನ್ನಂಪೇಟೆ">{isKn ? 'ಪೊನ್ನಂಪೇಟೆ' : 'Ponnampet'}</option>
              </select>
            </div>
          </div>
        </div>

        {/* Section 2: Media Attachments */}
        <div className="space-y-4 pt-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#a1000c] pb-1 border-b border-[#f5f3f1]">
            2. {isKn ? 'ಫೋಟೋ / ವೀಡಿಯೋ / ದಾಖಲೆಗಳು' : 'Photos / Videos / Documents'}
          </h2>

          <div className="border-2 border-dashed border-[#e5e2df] hover:border-[#a1000c] rounded-xs p-6 text-center transition-colors bg-[#f5f3f1]/40">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              disabled={isSubmitting}
              accept="image/*,video/mp4,video/quicktime,audio/*,application/pdf"
              onChange={handleFileSelection}
              className="hidden"
              id="tipFileInput"
            />
            <label htmlFor="tipFileInput" className="cursor-pointer block">
              <div className="w-10 h-10 rounded-full bg-[#a1000c]/10 text-[#a1000c] flex items-center justify-center mx-auto mb-2">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                  />
                </svg>
              </div>
              <span className="text-xs font-bold text-[#a1000c] hover:underline block">
                {isKn ? 'ದಾಖಲೆಗಳನ್ನು ಆಯ್ಕೆಮಾಡಿ (ಕ್ಲಿಕ್ ಮಾಡಿ)' : 'Click to select photos or documents'}
              </span>
              <span className="text-[11px] text-[#8c8985] block mt-1">
                {isKn
                  ? 'ಫೋಟೋಗಳು (JPG, PNG, WEBP), ವೀಡಿಯೋಗಳು (MP4), ಆಡಿಯೋ, ಅಥವಾ PDF (ಗರಿಷ್ಠ 50MB)'
                  : 'Images (JPG, PNG, WEBP), Videos (MP4), Audio, or PDF (Max 50MB per file)'}
              </span>
            </label>
          </div>

          {/* Selected Files List */}
          {files.length > 0 && (
            <div className="space-y-2 mt-3">
              <span className="text-[11px] font-semibold text-[#5c5b59] block">
                {isKn ? `ಆಯ್ಕೆಮಾಡಿದ ಕಡತಗಳು (${files.length}/5):` : `Selected files (${files.length}/5):`}
              </span>
              <div className="divide-y divide-[#e5e2df] border border-[#e5e2df] rounded-xs overflow-hidden">
                {files.map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 bg-white flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2 overflow-hidden">
                      <svg className="w-4 h-4 text-[#a1000c] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                          d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                        />
                      </svg>
                      <span className="truncate font-medium text-[#1a1a1a]">{item.name}</span>
                      <span className="text-[10px] text-[#8c8985] shrink-0">
                        ({formatFileSize(item.size)})
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleRemoveFile(item.id)}
                      className="text-red-600 hover:text-red-800 p-1 text-xs font-semibold shrink-0"
                      title={isKn ? 'ತೆಗೆದುಹಾಕಿ' : 'Remove'}
                    >
                      {isKn ? 'ತೆಗೆದುಹಾಕಿ' : 'Remove'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Section 3: Submitter Information & Anonymous Toggle */}
        <div className="space-y-4 pt-2">
          <div className="flex items-center justify-between pb-1 border-b border-[#f5f3f1]">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#a1000c]">
              3. {isKn ? 'ಸಂಪರ್ಕ ಮಾಹಿತಿ' : 'Contact Information'}
            </h2>

            {/* Anonymous Toggle */}
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                disabled={isSubmitting}
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
                className="w-4 h-4 text-[#a1000c] rounded-xs focus:ring-[#a1000c] border-[#ccc]"
              />
              <span className="text-xs font-bold text-[#1a1a1a]">
                {isKn ? 'ಅನಾಮಧೇಯವಾಗಿ ಕಳುಹಿಸಿ' : 'Submit Anonymously'}
              </span>
            </label>
          </div>

          {isAnonymous ? (
            <div className="p-3.5 bg-blue-50 text-blue-900 rounded-xs border border-blue-200 text-xs leading-relaxed flex items-start gap-2.5">
              <svg className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                />
              </svg>
              <p className="font-serif-kn">
                {isKn
                  ? 'ಅನಾಮಧೇಯ ಆಯ್ಕೆಯನ್ನು ಸಕ್ರಿಯಗೊಳಿಸಲಾಗಿದೆ. ನಿಮ್ಮ ಹೆಸರು, ಫೋನ್ ಸಂಖ್ಯೆ ಮತ್ತು ಇಮೇಲ್ ವಿವರಗಳನ್ನು ಕಳುಹಿಸಲಾಗುವುದಿಲ್ಲ. ನಿಮ್ಮ ಗುರುತು ಸಂಪೂರ್ಣ ಗೌಪ್ಯವಾಗಿರುತ್ತದೆ.'
                  : 'Anonymous mode enabled. No contact details will be recorded or stored. Your identity remains confidential.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="submitterName" className="block text-xs font-semibold text-[#1a1a1a] mb-1.5">
                  {isKn ? 'ಹೆಸರು' : 'Your Name'}
                </label>
                <input
                  id="submitterName"
                  type="text"
                  disabled={isSubmitting}
                  value={submitterName}
                  onChange={(e) => setSubmitterName(e.target.value)}
                  placeholder={isKn ? 'ನಿಮ್ಮ ಪೂರ್ಣ ಹೆಸರು' : 'Full Name'}
                  className="w-full px-3.5 py-2 text-sm border border-[#e5e2df] rounded-xs focus:ring-2 focus:ring-[#a1000c] focus:border-transparent outline-none transition-all"
                />
              </div>

              <div>
                <label htmlFor="submitterPhone" className="block text-xs font-semibold text-[#1a1a1a] mb-1.5">
                  {isKn ? 'ಮೊಬೈಲ್ ಸಂಖ್ಯೆ' : 'Mobile Number'}
                </label>
                <input
                  id="submitterPhone"
                  type="tel"
                  disabled={isSubmitting}
                  value={submitterPhone}
                  onChange={(e) => setSubmitterPhone(e.target.value)}
                  placeholder={isKn ? 'ಉದಾ: 9876543210' : 'e.g. 9876543210'}
                  className="w-full px-3.5 py-2 text-sm border border-[#e5e2df] rounded-xs focus:ring-2 focus:ring-[#a1000c] focus:border-transparent outline-none transition-all"
                />
              </div>

              <div>
                <label htmlFor="submitterEmail" className="block text-xs font-semibold text-[#1a1a1a] mb-1.5">
                  {isKn ? 'ಇಮೇಲ್' : 'Email'}
                </label>
                <input
                  id="submitterEmail"
                  type="email"
                  disabled={isSubmitting}
                  value={submitterEmail}
                  onChange={(e) => setSubmitterEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full px-3.5 py-2 text-sm border border-[#e5e2df] rounded-xs focus:ring-2 focus:ring-[#a1000c] focus:border-transparent outline-none transition-all"
                />
              </div>
            </div>
          )}
        </div>

        {/* Anti-bot honeypot field - invisible to genuine human users */}
        <div
          className="opacity-0 absolute -z-50 select-none pointer-events-none h-0 w-0 overflow-hidden"
          aria-hidden="true"
          tabIndex={-1}
        >
          <label htmlFor="hp_website">Leave this field blank</label>
          <input
            id="hp_website"
            type="text"
            name="hp_website"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            tabIndex={-1}
            autoComplete="off"
          />
        </div>

        {/* Section 4: Mandatory Consent Checkbox */}
        <div className="pt-2">
          <label className="flex items-start gap-3 p-3.5 rounded-xs bg-[#f5f3f1]/60 border border-[#e5e2df] cursor-pointer">
            <input
              type="checkbox"
              required
              disabled={isSubmitting}
              checked={consentGiven}
              onChange={(e) => setConsentGiven(e.target.checked)}
              className="w-4 h-4 text-[#a1000c] rounded-xs focus:ring-[#a1000c] border-[#ccc] mt-0.5 shrink-0"
            />
            <span className="text-xs text-[#1a1a1a] font-serif-kn leading-relaxed">
              {isKn ? (
                <>
                  ನಾನು ಒದಗಿಸಿರುವ ಮಾಹಿತಿಯು ಸತ್ಯವೆಂದು ಪ್ರಮಾಣೀಕರಿಸುತ್ತೇನೆ. ವಾರ್ತಾ ಸಂಪಾದಕೀಯ ನೀತಿಗಳು, ಪರಿಶೀಲನೆ ನಿಯಮಗಳು ಮತ್ತು ಸಲ್ಲಿಕೆಯು ಕಡ್ಡಾಯ ಪ್ರಕಟಣೆಯ ಭರವಸೆಯಲ್ಲ ಎಂಬುದನ್ನು ನಾನು ಒಪ್ಪಿಕೊಳ್ಳುತ್ತೇನೆ.{' '}
                  <span className="text-[#a1000c] font-bold">*</span>
                </>
              ) : (
                <>
                  I certify that the information provided is accurate. I understand and agree that submissions undergo editorial verification and do not guarantee publication.{' '}
                  <span className="text-[#a1000c] font-bold">*</span>
                </>
              )}
            </span>
          </label>
        </div>

        {/* Section 5: Security Verification (Cloudflare Turnstile) */}
        <div className="pt-2 space-y-2">
          <div className="flex items-center gap-2 pb-1 border-b border-[#f5f3f1]">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#a1000c]">
              4. {isKn ? 'ಭದ್ರತಾ ಪರಿಶೀಲನೆ' : 'Security Verification'}
            </h2>
            <span className="text-[#a1000c] text-xs font-bold">*</span>
          </div>

          <div className="py-2">
            {siteKey ? (
              <div className="min-h-[65px] flex flex-col justify-center">
                <div ref={turnstileContainerRef} className="my-1" />
                {turnstileError && (
                  <p className="text-xs text-red-600 font-medium mt-1">{turnstileError}</p>
                )}
              </div>
            ) : (
              <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-xs">
                {isKn
                  ? 'ಗಮನಿಸಿ: ಭದ್ರತಾ ಪರಿಶೀಲನೆ ಸೈಟ್ ಕೀ ಲಭ್ಯವಿಲ್ಲ.'
                  : 'Notice: Security verification site key is not configured.'}
              </div>
            )}
          </div>
        </div>

        {/* Submit Button & Progress Indicator */}
        <div className="pt-4">
          <button
            type="submit"
            disabled={isSubmitting || !consentGiven || !turnstileToken}
            className={`w-full py-3.5 px-6 rounded-xs text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-xs ${
              isSubmitting || !consentGiven || !turnstileToken
                ? 'bg-gray-200 text-gray-400 cursor-not-allowed border border-gray-300'
                : 'bg-[#a1000c] text-white hover:bg-[#c81e1e] active:scale-[0.99] border border-transparent'
            }`}
          >
            {isSubmitting ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>{uploadProgressText || (isKn ? 'ಕಳುಹಿಸಲಾಗುತ್ತಿದೆ...' : 'Submitting...')}</span>
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"
                  />
                </svg>
                <span>{isKn ? 'ಸುದ್ದಿ ಕಳುಹಿಸಿ' : 'Send News Tip'}</span>
              </>
            )}
          </button>
        </div>
      </form>

      {siteKey && (
        <Script
          src="https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onTurnstileLoaded&render=explicit"
          strategy="afterInteractive"
          onLoad={() => renderTurnstile()}
          nonce={nonce}
        />
      )}
    </div>
  );
}
