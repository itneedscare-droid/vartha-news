import React from 'react';
import Link from 'next/link';
import type { ArticleCardData } from '@/components/public/ArticleCard';
import { NewsImage } from './NewsImage';

export interface MultimediaDeskProps {
  videoArticle?: ArticleCardData | null;
  photoArticle?: ArticleCardData | null;
  locale?: string;
}

export function MultimediaDesk({
  videoArticle,
  photoArticle,
  locale = 'kn',
}: MultimediaDeskProps) {
  const isKn = locale === 'kn';

  // Fallback video article details if not in DB yet
  const videoTitle = videoArticle?.title || (isKn
    ? 'ಕೊಡಗು ಬೆಟ್ಟಗುಡ್ಡಗಳಲ್ಲಿ ಧಾರಾಕಾರ ಮಳೆ: ಜಲಪಾತಗಳ ರುದ್ರರಮಣೀಯ ದೃಶ್ಯ ಡ್ರೋನ್ ಕ್ಯಾಮೆರಾದಲ್ಲಿ'
    : 'Heavy Rains Across Kodagu Hills: Breathtaking Waterfall Footage Captured by Drone');
  const videoSlug = videoArticle ? (locale === 'en' ? `/en/news/${videoArticle.slug}` : `/news/${videoArticle.slug}`) : (locale === 'en' ? '/en/category/video-news' : '/category/video-news');
  const videoImage = videoArticle?.thumbnail_url || 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&q=80';
  const videoDuration = '04:15';
  const videoViews = isKn ? '14.2K ವೀಕ್ಷಣೆಗಳು' : '14.2K views';
  const videoExcerpt = videoArticle?.excerpt || (isKn
    ? 'ಕಳೆದ 24 ಗಂಟೆಗಳಲ್ಲಿ ದಾಖಲಾದ ಅತಿ ಹೆಚ್ಚು ಮಳೆಯಿಂದಾಗಿ ಅಬ್ಬಿ ಮತ್ತು ಚೇಲಾವರ ಜಲಪಾತಗಳಲ್ಲಿ ನೀರಿನ ಹರಿವು ಹೆಚ್ಚಾಗಿದೆ. ತಗ್ಗು ಪ್ರದೇಶಗಳ ನಿವಾಸಿಗಳಿಗೆ ಎಚ್ಚರಿಕೆ.'
    : 'Severe rains over the past 24 hours have surged water flows at Abbey and Chelavara falls. Low-lying areas on high alert.');

  // Fallback photo article details if not in DB yet
  const photoTitle = photoArticle?.title || (isKn
    ? 'ಮಡಿಕೇರಿ ರಾಜಾಸೀಟ್‌ನಲ್ಲಿ ಅರಳಿದ ಮುಂಜಾನೆಯ ಮಂಜು: ನಿಸರ್ಗ ಪ್ರೇಮಿಗಳ ಕಣ್ಮನ ಸೆಳೆದ ದೃಶ್ಯಾವಳಿ'
    : 'Morning Mist Envelops Madikeri Raja Seat: Enchanting Views Captivate Nature Lovers');
  const photoSlug = photoArticle ? (locale === 'en' ? `/en/news/${photoArticle.slug}` : `/news/${photoArticle.slug}`) : (locale === 'en' ? '/en/category/photo-news' : '/category/photo-news');
  const photoImage = photoArticle?.thumbnail_url || 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=1200&q=80';
  const photoCount = isKn ? '12 ಫೋಟೋಗಳು' : '12 Photos';
  const photoExcerpt = photoArticle?.excerpt || (isKn
    ? 'ಪಶ್ಚಿಮ ಘಟ್ಟಗಳ ಶೀತಲ ಹವೆಯ ಮಡಿಲಲ್ಲಿ ಮಡಿಕೇರಿ ನಗರವು ಮಂಜಿನ ಹೊದಿಕೆಯಲ್ಲಿ ಮಿಂದೆದ್ದ ಕ್ಷಣಗಳು. ವಾರ್ತಾ ಛಾಯಾಗ್ರಾಹಕರ ವಿಶೇಷ ಕ್ಲಿಕ್‌ಗಳು.'
    : 'Madikeri waking up under a gentle blanket of morning fog in the Western Ghats. Exclusive captures by Vartha photojournalists.');

  return (
    <section id="multimedia-section" className="w-full pb-8 sm:pb-12" aria-label="Multimedia Desk">
      <div className="bg-[#161718] text-white p-4 sm:p-6 rounded-xs shadow-md border border-[#2c2d30]">
        {/* Section Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[#2c2d30] mb-6">
          <div className="flex items-center gap-3">
            <div className="w-2.5 h-7 bg-[#dc2626] rounded-xs shrink-0" />
            <div>
              <h2 className="font-serif-kn text-[22px] sm:text-[24px] text-[#f0eeec] font-bold tracking-tight leading-none">
                {isKn ? 'ವೀಡಿಯೋ & ಫೋಟೋ ಗ್ಯಾಲರಿ' : 'Video & Photo Gallery'}
              </h2>
              <span className="text-[10px] sm:text-[11px] text-[#9e9c99] font-medium block mt-1 uppercase tracking-wider">
                MULTIMEDIA DESK • VISUAL STORIES & ON-GROUND REPORTS
              </span>
            </div>
          </div>

          <Link
            href={locale === 'en' ? '/en/category/video-news' : '/category/video-news'}
            className="inline-flex items-center gap-1.5 text-[#9e9c99] hover:text-white text-[11px] font-bold transition-colors uppercase tracking-wider"
          >
            <span className="hidden sm:inline">
              {isKn ? 'ಎಲ್ಲಾ ವೀಡಿಯೋಗಳು ನೋಡಿ' : 'View All Videos'}
            </span>
            <span className="sm:hidden">{isKn ? 'ವೀಡಿಯೋಗಳು' : 'Videos'}</span>
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
            </svg>
          </Link>
        </div>

        {/* Multimedia Grid: Asymmetric 7 / 5 Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
          {/* Video Showcase Card (7 cols) */}
          <Link
            href={videoSlug}
            className="lg:col-span-7 flex flex-col bg-[#202123] rounded-xs overflow-hidden group cursor-pointer border border-[#2c2d30] shadow-sm hover:border-[#dc2626]/50 transition-all"
          >
            <div className="relative w-full aspect-video bg-[#1a1a1a] overflow-hidden">
              <NewsImage
                src={videoImage}
                alt={videoTitle}
                priority={false}
                sizes="(max-width: 1024px) 100vw, 58vw"
                className="object-cover transition-transform duration-700 group-hover:scale-105 opacity-90 group-hover:opacity-100"
              />

              {/* Video Badges */}
              <div className="absolute top-3 left-3 flex items-center gap-2 z-10">
                <span className="px-2.5 py-1 rounded-xs bg-[#c81e1e] text-white text-[10px] font-bold uppercase flex items-center gap-1 shadow-xs">
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                  <span>{isKn ? 'ವೀಡಿಯೋ | VIDEO' : 'VIDEO'}</span>
                </span>
                <span className="px-2 py-1 rounded-xs bg-[#161718]/85 backdrop-blur-xs text-white text-[10px] font-bold">
                  {videoDuration}
                </span>
              </div>

              {/* Big Centered Play Button Overlay */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                <div className="w-14 sm:w-16 h-14 sm:h-16 rounded-full bg-[#c81e1e]/90 text-white flex items-center justify-center group-hover:scale-110 group-hover:bg-[#c81e1e] transition-all shadow-2xl">
                  <svg className="w-7 sm:w-8 h-7 sm:h-8 fill-current ml-1" viewBox="0 0 24 24">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </div>
              </div>

              {/* Viewership Tag */}
              <div className="absolute bottom-3 right-3 bg-[#161718]/90 px-2.5 py-1 rounded-xs text-[#f0eeec] text-[11px] flex items-center gap-1 font-medium z-10">
                <svg className="w-3.5 h-3.5 text-[#dc2626]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
                <span>{videoViews}</span>
              </div>
            </div>

            <div className="p-4 sm:p-5">
              <span className="text-[11px] text-[#dc2626] font-bold uppercase tracking-wider block">
                {isKn ? 'ವಿಶೇಷ ವೀಡಿಯೋ ಕವರೇಜ್' : 'SPECIAL VIDEO COVERAGE'}
              </span>
              <h3 className="font-serif-kn text-[17px] sm:text-[19px] font-bold text-[#f0eeec] group-hover:text-[#ffb4ab] transition-colors pt-1 leading-snug">
                {videoTitle}
              </h3>
              <p className="font-serif-kn text-[13px] leading-relaxed text-[#9e9c99] pt-2 line-clamp-2">
                {videoExcerpt}
              </p>
            </div>
          </Link>

          {/* Photo Story Card (5 cols) */}
          <Link
            href={photoSlug}
            className="lg:col-span-5 flex flex-col bg-[#202123] rounded-xs overflow-hidden group cursor-pointer justify-between border border-[#2c2d30] shadow-sm hover:border-[#4c1d95]/50 transition-all"
          >
            <div className="relative w-full aspect-[4/3] bg-[#1a1a1a] overflow-hidden">
              <NewsImage
                src={photoImage}
                alt={photoTitle}
                priority={false}
                sizes="(max-width: 1024px) 100vw, 42vw"
                className="object-cover transition-transform duration-700 group-hover:scale-105 opacity-90 group-hover:opacity-100"
              />
              <div className="absolute top-3 left-3">
                <span className="px-2.5 py-1 rounded-xs bg-[#4c1d95] text-white text-[10px] font-bold uppercase flex items-center gap-1 shadow-xs">
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  <span>{isKn ? 'ಫೋಟೋ ಸ್ಟೋರಿ | PHOTO' : 'PHOTO STORY'}</span>
                </span>
              </div>
              <div className="absolute bottom-3 left-3 bg-[#161718]/90 px-2.5 py-1 rounded-xs text-white text-[10px] font-bold flex items-center gap-1 shadow-xs">
                <span>{photoCount}</span>
              </div>
            </div>

            <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
              <div>
                <span className="text-[11px] text-[#ffdad5] font-bold uppercase tracking-wider block">
                  {isKn ? 'ಚಿತ್ರ ನೋಟ' : 'PHOTO ESSAY'}
                </span>
                <h3 className="font-serif-kn text-[16px] sm:text-[18px] font-bold text-[#f0eeec] group-hover:text-[#ffb4ab] transition-colors pt-1 leading-snug">
                  {photoTitle}
                </h3>
                <p className="font-serif-kn text-[13px] leading-relaxed text-[#9e9c99] pt-2 line-clamp-3">
                  {photoExcerpt}
                </p>
              </div>

              <div className="pt-4 flex items-center justify-between border-t border-[#2c2d30] text-[#9e9c99] text-[11px] font-bold mt-4">
                <span>{isKn ? 'ಕ್ಲಿಕ್ ಮಾಡಿ ಗ್ಯಾಲರಿ ವೀಕ್ಷಿಸಿ' : 'Click to View Gallery'}</span>
                <svg className="w-4 h-4 text-[#ffdad5]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                </svg>
              </div>
            </div>
          </Link>
        </div>
      </div>
    </section>
  );
}
