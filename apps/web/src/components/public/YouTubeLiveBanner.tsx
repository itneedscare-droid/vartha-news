import React from 'react';
import { YouTubeLivePlayer } from './YouTubeLivePlayer';

export { YouTubeLivePlayer };

export interface YouTubeLiveConfigData {
  id: string;
  is_active: boolean;
  youtube_url?: string | null;
  youtube_video_id?: string | null;
  title_kn?: string | null;
  title_en?: string | null;
}

export interface YouTubeLiveBannerProps {
  config: YouTubeLiveConfigData | null;
  locale?: string;
  embedPlayer?: boolean;
}

export function YouTubeLiveBanner({
  config,
  locale = 'kn',
  embedPlayer = false,
}: YouTubeLiveBannerProps) {
  if (embedPlayer) {
    return <YouTubeLivePlayer config={config} locale={locale} />;
  }

  if (!config || !config.is_active || !config.youtube_video_id) {
    return null;
  }

  const title = locale === 'kn' ? config.title_kn || 'ನೇರ ಪ್ರಸಾರ' : config.title_en || 'Live Broadcast';
  const liveLabel = locale === 'kn' ? 'ನೇರ ಪ್ರಸಾರ' : 'LIVE NOW';

  return (
    <div className="my-6 rounded-xl overflow-hidden bg-gray-900 text-white shadow-lg border border-red-900/40">
      <div className="bg-red-700 px-4 py-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="relative flex h-3 w-3">
            <span className="animate-ping motion-reduce:animate-none absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-white" />
          </span>
          <span className="font-bold text-xs uppercase tracking-wider text-white">
            {liveLabel}
          </span>
        </div>
        <span className="text-xs text-red-100 font-medium">ವಾರ್ತಾ ಲೈವ್</span>
      </div>

      <div className="p-4 sm:p-6">
        <h3 className="text-xl sm:text-2xl font-bold mb-4 text-white leading-snug">
          {title}
        </h3>

        {embedPlayer ? (
          <div className="relative w-full aspect-video rounded-lg overflow-hidden bg-black shadow-inner">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${config.youtube_video_id}?autoplay=0&rel=0`}
              title={title}
              className="absolute top-0 left-0 w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="relative w-full aspect-video rounded-lg overflow-hidden bg-black shadow-inner group">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`https://i.ytimg.com/vi/${config.youtube_video_id}/maxresdefault.jpg`}
                alt={title}
                data-testid="live-banner-thumbnail"
                onError={(e) => {
                  const target = e.target as HTMLImageElement;
                  if (!target.src.includes('hqdefault.jpg')) {
                    target.src = `https://i.ytimg.com/vi/${config.youtube_video_id}/hqdefault.jpg`;
                  }
                }}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                <a
                  href={config.youtube_url || `https://www.youtube.com/watch?v=${config.youtube_video_id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-16 h-16 rounded-full bg-red-600/90 hover:bg-red-600 text-white flex items-center justify-center shadow-lg transition-transform hover:scale-110"
                  aria-label={locale === 'kn' ? 'ಲೈವ್ ವೀಕ್ಷಿಸಿ' : 'Watch Live'}
                >
                  <svg className="w-8 h-8 fill-current ml-1" viewBox="0 0 24 24">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </a>
              </div>
            </div>
            <a
              href={config.youtube_url || `https://www.youtube.com/watch?v=${config.youtube_video_id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold text-sm transition-colors shadow"
            >
              <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
              </svg>
              <span>{locale === 'kn' ? 'ಲೈವ್ ವೀಕ್ಷಿಸಿ' : 'Watch Live on YouTube'}</span>
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

export interface LiveNowBarProps {
  config: YouTubeLiveConfigData | null;
  locale?: string;
}

export function LiveNowBar({ config, locale = 'kn' }: LiveNowBarProps) {
  if (!config || !config.is_active || !config.youtube_video_id) {
    return null;
  }

  const videoId = config.youtube_video_id.trim();
  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return null;
  }

  const title =
    locale === 'kn'
      ? config.title_kn?.trim() || 'ನೇರ ಪ್ರಸಾರ'
      : config.title_en?.trim() || 'Live Broadcast';

  // Strictly canonical, trusted YouTube destination
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const watchText = locale === 'kn' ? 'ವೀಕ್ಷಿಸಿ' : 'Watch Live';

  return (
    <div
      id="live-now-bar"
      data-testid="live-now-bar"
      className="bg-[#161718] text-white border-b border-[#2c2d30] shadow-xs"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 sm:py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm">
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 overflow-hidden">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-xs bg-[#dc2626] text-white font-bold text-[10px] sm:text-xs uppercase tracking-wider shrink-0 shadow-xs">
            <span className="w-2 h-2 rounded-full bg-white animate-pulse motion-reduce:animate-none" />
            <span>LIVE NOW</span>
          </span>

          <span className="font-serif-kn font-medium text-white truncate text-xs sm:text-sm">
            {title}
          </span>
        </div>

        <a
          href={watchUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="watch-live-link"
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xs bg-[#dc2626] hover:bg-[#b91c1c] text-white font-bold text-[11px] sm:text-xs shrink-0 transition-colors shadow-xs"
        >
          <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
            <path d="M8 5v14l11-7z" />
          </svg>
          <span>{watchText}</span>
        </a>
      </div>
    </div>
  );
}
