'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { fetchPublicLiveUpdatesAction } from '@/lib/actions/public-live';
import type { PublicLiveStoryUpdate } from '@vartha/shared';
import { isSafePublicImageUrl } from '@/lib/media/safety';

interface PublicLiveTimelineProps {
  storyId: string;
  initialUpdates: PublicLiveStoryUpdate[];
  locale?: string;
  storyStatus?: string;
}

function formatWesternTime(dateStr: string | null | undefined): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => n.toString().padStart(2, '0');
  let hours = d.getHours();
  const minutes = pad(d.getMinutes());
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12;
  return `${pad(hours)}:${minutes} ${ampm}`;
}

const TYPE_LABELS: Record<string, { kn: string; en: string }> = {
  text: { kn: 'ಪಠ್ಯ', en: 'Update' },
  photo: { kn: 'ಫೋಟೋ', en: 'Photo' },
  video: { kn: 'ವೀಡಿಯೋ', en: 'Video' },
  quote: { kn: 'ಉಲ್ಲೇಖ', en: 'Quote' },
  alert: { kn: 'ಎಚ್ಚರಿಕೆ', en: 'Alert' },
  fact_update: { kn: 'ಮಾಹಿತಿ ನವೀಕರಣ', en: 'Fact Update' },
  correction: { kn: 'ತಿದ್ದುಪಡಿ', en: 'Correction' },
};

export function PublicLiveTimeline({
  storyId,
  initialUpdates,
  locale = 'kn',
  storyStatus = 'live',
}: PublicLiveTimelineProps) {
  const isKn = locale !== 'en';

  const [updates, setUpdates] = useState<PublicLiveStoryUpdate[]>(initialUpdates);
  const [newUpdateCount, setNewUpdateCount] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const topRef = useRef<HTMLDivElement>(null);

  // Track if user is scrolled down
  const [isScrolledDown, setIsScrolledDown] = useState(false);

  useEffect(() => {
    function handleScroll() {
      if (typeof window !== 'undefined') {
        setIsScrolledDown(window.scrollY > 300);
      }
    }
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const isFetchingRef = useRef(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Safe data refresh using public server action with in-flight overlap lock
  const fetchFreshUpdates = useCallback(async () => {
    if (isFetchingRef.current) {
      return;
    }
    isFetchingRef.current = true;
    if (isMountedRef.current) {
      setIsRefreshing(true);
      setError(null);
    }

    try {
      const fresh = await fetchPublicLiveUpdatesAction(storyId);
      if (!isMountedRef.current) return;
      if (!Array.isArray(fresh)) {
        setError(isKn ? 'ಅಪ್ಡೇಟ್ ಲೋಡ್ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ' : 'Failed to load updates');
        return;
      }

      setUpdates((current) => {
        // Compare new count
        const currentMaxSeq = current.length > 0 ? Math.max(...current.map((u) => u.sequence_number)) : 0;
        const freshHigher = fresh.filter((u) => u.sequence_number > currentMaxSeq);

        if (freshHigher.length > 0) {
          if (isScrolledDown) {
            setNewUpdateCount((prev) => prev + freshHigher.length);
          }
        }
        return fresh;
      });
    } catch {
      // Safe fallback: preserve current updates and set subtle retry notice
      if (isMountedRef.current) {
        setError(isKn ? 'ನೆಟ್‌ವರ್ಕ್ ದೋಷ: ತಾಜಾ ಅಪ್ಡೇಟ್ ಪಡೆಯಲು ವಿಫಲವಾಗಿದೆ' : 'Network error: could not fetch fresh updates');
      }
    } finally {
      isFetchingRef.current = false;
      if (isMountedRef.current) {
        setIsRefreshing(false);
      }
    }
  }, [storyId, isScrolledDown, isKn]);

  // Option B: Secure, visibility-aware 15s periodic server polling
  // - Only polls when story is actively 'live' (never on closed or archived stories)
  // - Automatically pauses polling when the browser tab is hidden to conserve device battery & data
  // - Immediately triggers a fresh update and resumes polling when the user returns to the tab
  // - Public client NEVER subscribes to raw database table realtime events over websockets
  useEffect(() => {
    if (storyStatus !== 'live') {
      return;
    }

    let pollInterval: NodeJS.Timeout | null = null;

    const startPolling = () => {
      if (!pollInterval) {
        pollInterval = setInterval(() => {
          if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
            fetchFreshUpdates();
          }
        }, 15000);
      }
    };

    const stopPolling = () => {
      if (pollInterval) {
        clearInterval(pollInterval);
        pollInterval = null;
      }
    };

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        fetchFreshUpdates();
        startPolling();
      } else {
        stopPolling();
      }
    };

    if (typeof document !== 'undefined') {
      if (document.visibilityState === 'visible') {
        startPolling();
      }
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      stopPolling();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [storyStatus, fetchFreshUpdates]);

  function scrollToTop() {
    setNewUpdateCount(0);
    topRef.current?.scrollIntoView({ behavior: 'smooth' });
  }

  // Pinned updates vs chronological stream
  const pinnedUpdates = updates.filter((u) => u.is_pinned);
  const regularUpdates = updates.filter((u) => !u.is_pinned);

  return (
    <section className="space-y-6" aria-label={isKn ? 'ಲೈವ್ ಟೈಮ್‌ಲೈನ್' : 'Live Timeline'}>
      <div ref={topRef} />

      {/* Screen-reader polite live announcement region */}
      <div className="sr-only" aria-live="polite">
        {newUpdateCount > 0 &&
          (isKn
            ? `${newUpdateCount} ಹೊಸ ಲೈವ್ ಅಪ್ಡೇಟ್‌ಗಳು ಬಂದಿವೆ`
            : `${newUpdateCount} new live updates available`)}
      </div>

      {/* Floating "New Updates Available" Badge when user is scrolled down */}
      {newUpdateCount > 0 && isScrolledDown && (
        <div className="sticky top-20 z-30 flex justify-center animate-bounce">
          <button
            type="button"
            onClick={scrollToTop}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#a1000c] text-white text-xs font-bold shadow-lg hover:bg-[#85000a] transition-all"
          >
            <span className="w-2 h-2 rounded-full bg-white animate-ping" />
            <span>
              {isKn
                ? `${newUpdateCount} ಹೊಸ ಅಪ್ಡೇಟ್ ಲಭ್ಯವಿದೆ — ಮೇಲೆ ನೋಡಿ ↑`
                : `${newUpdateCount} new updates available — Click to view ↑`}
            </span>
          </button>
        </div>
      )}

      {/* Network / load error state with retry action */}
      {error && (
        <div
          className="p-3 rounded-xs bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center justify-between gap-3 shadow-xs"
          role="alert"
        >
          <div className="flex items-center gap-2">
            <svg className="w-4 h-4 shrink-0 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={fetchFreshUpdates}
            className="px-2.5 py-1 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold transition-colors shrink-0"
          >
            {isKn ? 'ಮರುಪ್ರಯತ್ನಿಸಿ' : 'Retry'}
          </button>
        </div>
      )}

      {/* Timeline Stream Controls & Status Header */}
      <div className="flex items-center justify-between py-2 border-b border-[#e5e2df] text-xs text-[#5c5b59]">
        <div className="flex items-center gap-2">
          <span className="font-bold uppercase tracking-wider text-[#1a1a1a]">
            {isKn ? 'ಕ್ಷಣ ಕ್ಷಣದ ಮಾಹಿತಿ' : 'TIMELINE STREAM'}
          </span>
          <span className="font-mono text-[#5c5b59] font-medium">({updates.length})</span>
        </div>

        <div className="flex items-center gap-3">
          {storyStatus === 'live' && (
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
              <span>{isKn ? 'ಆಟೋ-ಅಪ್ಡೇಟ್ ಸಕ್ರಿಯ' : 'Auto-updates active'}</span>
            </div>
          )}

          <button
            type="button"
            onClick={fetchFreshUpdates}
            disabled={isRefreshing}
            className="text-xs text-[#a1000c] hover:underline flex items-center gap-1 transition-colors"
            title={isKn ? 'ನವೀಕರಿಸಿ' : 'Refresh'}
          >
            <svg
              className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
            <span>{isKn ? 'ರಿಫ್ರೆಶ್' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Pinned Updates Highlight Section */}
      {pinnedUpdates.length > 0 && (
        <div className="space-y-4" aria-label={isKn ? 'ಮುಖ್ಯ ಪಿನ್ ಮಾಡಿದ ಅಪ್ಡೇಟ್‌ಗಳು' : 'Pinned Updates'}>
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#a1000c] uppercase tracking-wider">
            <span>📌</span>
            <span>{isKn ? 'ಮುಖ್ಯ ಅಪ್ಡೇಟ್' : 'KEY DEVELOPMENTS'}</span>
          </div>

          <div className="space-y-3">
            {pinnedUpdates.map((update) => (
              <TimelineUpdateCard
                key={update.id}
                update={update}
                isKn={isKn}
                isPinnedView={true}
              />
            ))}
          </div>
        </div>
      )}

      {/* Regular Chronological Timeline Stream */}
      {regularUpdates.length === 0 && pinnedUpdates.length === 0 ? (
        <div className="py-16 text-center bg-white rounded-xs border border-[#e5e2df] p-6 shadow-xs">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#f5f3f1] text-[#5c5b59] mb-3">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h3 className="font-serif-kn text-lg font-bold text-[#1a1a1a] mb-1">
            {isKn ? 'ಅಪ್ಡೇಟ್‌ಗಳು ಶೀಘ್ರದಲ್ಲೇ ಬರಲಿವೆ' : 'Updates will begin shortly'}
          </h3>
          <p className="font-serif-kn text-xs text-[#5c5b59] max-w-sm mx-auto">
            {isKn
              ? 'ಈ ಲೈವ್ ಕವರೇಜ್‌ಗೆ ಸಂಬಂಧಿಸಿದ ತಾಜಾ ಮಾಹಿತಿ ಲಭ್ಯವಾದ ತಕ್ಷಣ ಇಲ್ಲಿ ಪ್ರಕಟಿಸಲಾಗುತ್ತದೆ.'
              : 'Verified developments for this event will be published here as they occur.'}
          </p>
        </div>
      ) : (
        <div className="relative border-l-2 border-[#e5e2df] ml-3 sm:ml-4 pl-4 sm:pl-6 space-y-6">
          {regularUpdates.map((update) => (
            <TimelineUpdateCard
              key={update.id}
              update={update}
              isKn={isKn}
              isPinnedView={false}
            />
          ))}
        </div>
      )}
    </section>
  );
}

interface TimelineUpdateCardProps {
  update: PublicLiveStoryUpdate;
  isKn: boolean;
  isPinnedView: boolean;
}

function isSafeMediaUrl(url: string | null | undefined): boolean {
  return isSafePublicImageUrl(url);
}

function TimelineUpdateCard({ update, isKn, isPinnedView }: TimelineUpdateCardProps) {
  const timeFormatted = formatWesternTime(update.occurred_at || update.published_at || update.created_at);
  const typeConf = TYPE_LABELS[update.update_type] || TYPE_LABELS.text;
  const mediaUrl = update.media?.storage_path_public;
  const hasSafeMedia = mediaUrl && isSafeMediaUrl(mediaUrl);
  const isVideo = update.update_type === 'video' || (mediaUrl ? /\.(mp4|webm|ogg)$/i.test(mediaUrl) : false);

  return (
    <article
      id={`update-${update.sequence_number}`}
      className={`relative group bg-white rounded-xs border transition-all p-4 sm:p-5 ${
        update.is_breaking
          ? 'border-[#dc2626] ring-1 ring-[#dc2626]/20 bg-red-50/10'
          : isPinnedView
          ? 'border-[#a1000c]/40 bg-[#fdfaf8] shadow-xs'
          : 'border-[#e5e2df] shadow-xs hover:border-[#cbc6c1]'
      }`}
    >
      {/* Timeline Node Icon (for timeline view) */}
      {!isPinnedView && (
        <span
          className={`absolute -left-[23px] sm:-left-[31px] top-5 w-3.5 h-3.5 rounded-full border-2 border-white shadow-xs ${
            update.is_breaking ? 'bg-[#dc2626] animate-pulse' : 'bg-[#a1000c]'
          }`}
          aria-hidden="true"
        />
      )}

      {/* Eyebrow: Sequence #, Time, Breaking, Type */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-[#f0eee9] text-xs">
        <div className="flex items-center gap-2">
          {/* Server-Assigned Sequence Number (Strict Western Numerals) */}
          <span className="font-mono font-bold text-xs px-2 py-0.5 rounded-xs bg-[#1a1a1a] text-white">
            #{update.sequence_number}
          </span>

          {/* Time (Western Numerals Strictly) */}
          {timeFormatted && (
            <time
              dateTime={update.occurred_at || update.created_at}
              className="font-mono font-semibold text-[#5c5b59] text-xs"
            >
              {timeFormatted}
            </time>
          )}

          {/* Breaking News Label */}
          {update.is_breaking && (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-xs bg-[#dc2626] text-white text-[10px] font-bold uppercase tracking-wider shadow-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              {isKn ? '🔴 ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್' : '🔴 BREAKING NEWS'}
            </span>
          )}

          {/* Update Type Badge */}
          <span className="px-2 py-0.5 rounded-xs bg-[#f5f3f1] text-[#5c5b59] text-[11px] font-medium">
            {isKn ? typeConf.kn : typeConf.en}
          </span>
        </div>
      </div>

      {/* Sub-heading / Title */}
      {update.title_kn && (
        <h3 className="font-serif-kn text-base sm:text-lg font-bold text-[#1a1a1a] mb-2 leading-snug">
          {update.title_kn}
        </h3>
      )}

      {/* Body Content */}
      <div className="font-serif-kn text-sm sm:text-base text-[#2c2b29] leading-relaxed whitespace-pre-wrap">
        {update.body_kn}
      </div>

      {/* English Secondary Translation if available */}
      {update.body_en && (
        <div className="mt-2.5 pt-2.5 border-t border-[#f0eee9] text-xs text-[#5c5b59] italic whitespace-pre-wrap leading-relaxed">
          {update.body_en}
        </div>
      )}

      {/* Media Attachment Preview if present & safe */}
      {hasSafeMedia && (
        <div className="mt-3.5 rounded-xs overflow-hidden border border-[#e5e2df] bg-black/5">
          {isVideo ? (
            <video
              src={mediaUrl}
              controls
              preload="metadata"
              className="w-full max-h-96 object-contain bg-black"
            />
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={mediaUrl}
              alt={update.media?.alt_text_kn || update.title_kn || 'Live update media'}
              width={update.media?.width || 800}
              height={update.media?.height || 500}
              className="w-full max-h-96 object-cover"
              loading="lazy"
              decoding="async"
            />
          )}
          {update.media?.caption_kn && (
            <p className="p-2 text-[11px] text-[#5c5b59] bg-[#fdfbf9] border-t border-[#e5e2df] font-serif-kn">
              {update.media.caption_kn}
            </p>
          )}
        </div>
      )}
    </article>
  );
}
