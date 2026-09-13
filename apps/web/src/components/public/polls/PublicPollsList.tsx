'use client';

import React from 'react';
import type { PublicPollData } from '@/lib/public-data';
import { PublicPollCard } from './PublicPollCard';

export interface PublicPollsListProps {
  polls: PublicPollData[];
  locale?: string;
}

export function PublicPollsList({ polls, locale = 'kn' }: PublicPollsListProps) {
  const isKn = locale === 'kn';

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-white p-6 sm:p-8 rounded-xs border border-[#e5e2df] shadow-xs">
        <div className="flex items-center gap-2 pb-1">
          <span className="w-2.5 h-2.5 rounded-full bg-[#a1000c] animate-pulse" />
          <span className="text-xs font-bold uppercase tracking-widest text-[#a1000c] font-sans">
            {isKn ? 'ಜನಮತ ಸಮೀಕ್ಷೆ' : 'PUBLIC OPINION & POLLS'}
          </span>
        </div>
        <h1 className="font-serif-kn text-2xl sm:text-4xl font-bold text-[#1a1a1a] mt-1">
          {isKn ? 'ಸಾರ್ವಜನಿಕ ಸಮೀಕ್ಷೆಗಳು' : 'Public Opinion Polls'}
        </h1>
        <p className="text-sm sm:text-base text-[#5c5b59] font-serif-kn mt-2 max-w-2xl leading-relaxed">
          {isKn
            ? 'ಕೊಡಗು ಮತ್ತು ಕರ್ನಾಟಕದ ಪ್ರಮುಖ ವಿದ್ಯಮಾನಗಳ ಕುರಿತು ನಿಮ್ಮ ಅನಿಸಿಕೆಯನ್ನು ಹಂಚಿಕೊಳ್ಳಿ. ಪ್ರತಿಯೊಂದು ಮತವೂ ಸಾರ್ವಜನಿಕ ಧ್ವನಿಗೆ ಮಹತ್ವದ ಕೊಡುಗೆ.'
            : 'Share your perspective on important issues across Kodagu and Karnataka. Every vote contributes to public voice.'}
        </p>
      </div>

      {/* Polls Grid or Empty State */}
      {polls.length === 0 ? (
        <div className="bg-white rounded-xs border border-[#e5e2df] p-12 text-center shadow-xs">
          <div className="w-14 h-14 rounded-full bg-[#a1000c]/10 text-[#a1000c] flex items-center justify-center mx-auto mb-4">
            <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.5"
                d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
              />
            </svg>
          </div>
          <h2 className="font-serif-kn text-xl font-bold text-[#1a1a1a] mb-2">
            {isKn ? 'ಪ್ರಸ್ತುತ ಯಾವುದೇ ಸಕ್ರಿಯ ಸಮೀಕ್ಷೆಗಳಿಲ್ಲ' : 'No Active Polls at the Moment'}
          </h2>
          <p className="text-sm font-serif-kn text-[#5c5b59] max-w-md mx-auto leading-relaxed">
            {isKn
              ? 'ಹೊಸ ಸಮೀಕ್ಷೆಗಳು ಶೀಘ್ರದಲ್ಲೇ ಪ್ರಕಟವಾಗಲಿವೆ. ದಯವಿಟ್ಟು ನಂತರ ಮತ್ತೆ ಭೇಟಿ ನೀಡಿ.'
              : 'New opinion polls will be published shortly. Please check back later.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {polls.map((poll) => (
            <PublicPollCard key={poll.id} poll={poll} locale={locale} />
          ))}
        </div>
      )}
    </div>
  );
}
