'use client';

import React, { useState, useEffect } from 'react';
import type { YouTubeLiveConfigData } from './YouTubeLiveBanner';

export type LivePlayerState = 'loading' | 'live' | 'offline' | 'error';

export interface YouTubeLivePlayerProps {
  config: YouTubeLiveConfigData | null;
  locale?: string;
  autoPlayMuted?: boolean;
  channelUrl?: string;
  fallbackThumbnailUrl?: string;
}

export function YouTubeLivePlayer({
  config,
  locale = 'kn',
  autoPlayMuted = true,
  channelUrl = 'https://www.youtube.com',
  fallbackThumbnailUrl = 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=1200&q=80',
}: YouTubeLivePlayerProps) {
  const [playerState, setPlayerState] = useState<LivePlayerState>('loading');
  const [isMuted, setIsMuted] = useState(autoPlayMuted);
  const [safeVideoId, setSafeVideoId] = useState<string | null>(null);

  const isKn = locale === 'kn';

  useEffect(() => {
    if (!config) {
      setPlayerState('offline');
      return;
    }

    if (!config.is_active) {
      setPlayerState('offline');
      return;
    }

    const vid = config.youtube_video_id?.trim();
    if (!vid || !/^[a-zA-Z0-9_-]{11}$/.test(vid)) {
      setPlayerState('error');
      return;
    }

    setSafeVideoId(vid);
    setPlayerState('live');
  }, [config]);

  const title = isKn
    ? config?.title_kn || 'ವಾರ್ತಾ ನೇರ ಪ್ರಸಾರ'
    : config?.title_en || 'Vartha Live Broadcast';

  // Strict safe embed URL using youtube-nocookie
  const embedUrl = safeVideoId
    ? `https://www.youtube-nocookie.com/embed/${safeVideoId}?autoplay=1&mute=${isMuted ? '1' : '0'}&enablejsapi=1&rel=0`
    : '';

  return (
    <div
      data-testid="youtube-live-player"
      data-player-state={playerState}
      className="my-6 rounded-2xl overflow-hidden bg-[#161718] text-white shadow-xl border border-[#2c2d30]"
    >
      {/* 1. Header Bar with Status Badges */}
      <div className="bg-[#1f2023] px-4 sm:px-6 py-3 border-b border-[#2c2d30] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          {playerState === 'live' && (
            <span
              data-testid="live-status-badge"
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-600 text-white font-black text-xs uppercase tracking-wider shadow-sm animate-pulse"
            >
              <span className="w-2 h-2 rounded-full bg-white animate-ping" />
              <span>LIVE NOW</span>
            </span>
          )}

          {playerState === 'offline' && (
            <span
              data-testid="offline-status-badge"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gray-700 text-gray-300 font-bold text-xs uppercase tracking-wider"
            >
              <span className="w-2 h-2 rounded-full bg-gray-400" />
              <span>{isKn ? 'ಆಫ್‌ಲೈನ್' : 'OFFLINE'}</span>
            </span>
          )}

          {playerState === 'loading' && (
            <span
              data-testid="loading-status-badge"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gray-800 text-gray-400 font-medium text-xs uppercase tracking-wider"
            >
              <span className="w-2 h-2 rounded-full bg-gray-500 animate-spin" />
              <span>{isKn ? 'ಲೋಡ್ ಆಗುತ್ತಿದೆ' : 'LOADING'}</span>
            </span>
          )}

          {playerState === 'error' && (
            <span
              data-testid="error-status-badge"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-900/60 text-amber-200 border border-amber-800 font-bold text-xs uppercase tracking-wider"
            >
              <span>⚠️ {isKn ? 'ಪ್ರಸಾರ ದೋಷ' : 'STREAM ERROR'}</span>
            </span>
          )}

          <span className="text-xs text-gray-400 font-medium hidden sm:inline">
            {isKn ? 'ವಾರ್ತಾ ಡಿಜಿಟಲ್ ಲೈವ್' : 'Vartha Digital Live'}
          </span>
        </div>

        {/* External Link to YouTube */}
        {safeVideoId && (
          <a
            href={`https://www.youtube.com/watch?v=${safeVideoId}`}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="external-youtube-link"
            className="text-xs text-gray-400 hover:text-white flex items-center gap-1 transition-colors"
          >
            <span>{isKn ? 'ಯೂಟ್ಯೂಬ್‌ನಲ್ಲಿ ವೀಕ್ಷಿಸಿ' : 'Watch on YouTube'}</span>
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
          </a>
        )}
      </div>

      {/* 2. Main Player Screen */}
      <div className="relative w-full aspect-video bg-black overflow-hidden">
        {/* State: LOADING */}
        {playerState === 'loading' && (
          <div data-testid="player-loading-view" className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            <div className="w-12 h-12 rounded-full border-4 border-gray-700 border-t-red-600 animate-spin mb-4" />
            <p className="text-sm text-gray-300 font-medium">
              {isKn ? 'ಲೈವ್ ಸ್ಟ್ರೀಮ್ ಲೋಡ್ ಆಗುತ್ತಿದೆ...' : 'Loading live broadcast...'}
            </p>
          </div>
        )}

        {/* State: LIVE */}
        {playerState === 'live' && safeVideoId && (
          <div data-testid="player-live-view" className="relative w-full h-full">
            <iframe
              key={`iframe-${safeVideoId}-${isMuted ? 'muted' : 'unmuted'}`}
              src={embedUrl}
              title={title}
              data-testid="live-iframe"
              className="absolute top-0 left-0 w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />

            {/* Interactive Unmute / Mute Control Overlay */}
            {isMuted && (
              <button
                type="button"
                data-testid="unmute-button"
                onClick={() => setIsMuted(false)}
                className="absolute bottom-4 left-4 z-20 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-black/80 hover:bg-black/95 text-white text-xs font-bold backdrop-blur-md border border-white/20 shadow-2xl transition-all hover:scale-105 cursor-pointer"
                title={isKn ? 'ಧ್ವನಿ ಆನ್ ಮಾಡಿ' : 'Click to Unmute'}
              >
                <svg className="w-4 h-4 text-red-500 fill-current" viewBox="0 0 24 24">
                  <path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z" />
                </svg>
                <span>{isKn ? '🔊 ಧ್ವನಿ ಆನ್ ಮಾಡಿ (ಅನ್‌ಮ್ಯೂಟ್)' : '🔊 Click to Unmute'}</span>
              </button>
            )}
          </div>
        )}

        {/* State: OFFLINE */}
        {playerState === 'offline' && (
          <div data-testid="player-offline-view" className="relative w-full h-full flex flex-col justify-end p-6 sm:p-8">
            {/* Background Studio Poster Image */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={fallbackThumbnailUrl}
              alt="Offline Studio"
              className="absolute inset-0 w-full h-full object-cover opacity-30 filter grayscale"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/70 to-transparent" />

            <div className="relative z-10 max-w-xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-gray-800/90 text-gray-300 text-xs font-bold uppercase tracking-wider mb-3 border border-gray-700">
                <span className="w-2 h-2 rounded-full bg-gray-400" />
                <span>{isKn ? 'ಪ್ರಸ್ತುತ ನೇರ ಪ್ರಸಾರವಿಲ್ಲ' : 'Currently Offline'}</span>
              </div>
              <h3 className="font-serif-kn text-xl sm:text-2xl font-bold text-white leading-snug">
                {isKn
                  ? 'ಯಾವುದೇ ನೇರ ಪ್ರಸಾರ ಚಾಲ್ತಿಯಲ್ಲಿಲ್ಲ'
                  : 'No Live Broadcast Currently Streaming'}
              </h3>
              <p className="mt-2 text-xs sm:text-sm text-gray-300 leading-relaxed">
                {isKn
                  ? 'ಕೊಡಗಿನ ಪ್ರಮುಖ ಸುದ್ದಿಗಳು ಹಾಗೂ ಇತ್ತೀಚಿನ ವರದಿಗಳಿಗಾಗಿ ಮುಖಪುಟ ವೀಕ್ಷಿಸಿ ಅಥವಾ ನಮ್ಮ ಅಧಿಕೃತ ಯೂಟ್ಯೂಬ್ ಚಾನೆಲ್‌ನಲ್ಲಿ ಹಿಂದಿನ ವೀಡಿಯೊಗಳನ್ನು ವೀಕ್ಷಿಸಿ.'
                  : 'Catch up on recent news reports and on-ground video coverage on our official YouTube channel.'}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <a
                  href={channelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="visit-channel-button"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-md transition-colors"
                >
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                    <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                  </svg>
                  <span>{isKn ? 'ಯೂಟ್ಯೂಬ್ ಚಾನೆಲ್‌ಗೆ ಭೇಟಿ ನೀಡಿ' : 'Visit YouTube Channel'}</span>
                </a>
              </div>
            </div>
          </div>
        )}

        {/* State: ERROR */}
        {playerState === 'error' && (
          <div data-testid="player-error-view" className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-gray-950">
            <div className="w-12 h-12 rounded-full bg-red-950/80 border border-red-800 text-red-400 flex items-center justify-center mb-3">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <h4 className="text-base font-bold text-white">
              {isKn ? 'ಲೈವ್ ಪ್ರಸಾರ ಲೋಡ್ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ' : 'Could Not Load Live Stream'}
            </h4>
            <p className="mt-1 text-xs text-gray-400 max-w-sm">
              {isKn
                ? 'ವೀಡಿಯೋ ಐಡಿ ಅಮಾನ್ಯವಾಗಿದೆ ಅಥವಾ ಯೂಟ್ಯೂಬ್ ನಿರ್ಬಂಧಿಸಿದೆ.'
                : 'The stream configuration or video ID is currently unavailable.'}
            </p>
            {channelUrl && (
              <a
                href={channelUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-xl text-xs font-semibold transition-colors"
              >
                {isKn ? 'ಚಾನೆಲ್‌ನಲ್ಲಿ ಪರಿಶೀಲಿಸಿ' : 'Check on YouTube'}
              </a>
            )}
          </div>
        )}
      </div>

      {/* 3. Stream Title and Footer Metadata */}
      <div className="p-4 sm:p-5">
        <h3 data-testid="live-player-title" className="font-serif-kn text-lg sm:text-xl font-bold text-white leading-snug">
          {title}
        </h3>
        <p className="text-xs text-gray-400 mt-1">
          {playerState === 'live'
            ? (isKn ? '🔴 ಅಧಿಕೃತ ಲೈವ್ ಸ್ಟ್ರೀಮ್ ನೈಜ ಸಮಯದಲ್ಲಿ ಪ್ರಸಾರವಾಗುತ್ತಿದೆ.' : '🔴 Official live stream broadcast in real-time.')
            : (isKn ? 'ಮುಂದಿನ ನೇರ ಪ್ರಸಾರದ ಅಧಿಸೂಚನೆಗಾಗಿ ಚಾನೆಲ್‌ಗೆ ಚಂದಾದಾರರಾಗಿ.' : 'Stay tuned for upcoming live broadcasts.')}
        </p>
      </div>
    </div>
  );
}
