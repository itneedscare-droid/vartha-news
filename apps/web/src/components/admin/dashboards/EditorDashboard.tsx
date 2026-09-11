'use client';

import React from 'react';
import Link from 'next/link';
import type { Profile, Article } from '@vartha/shared';

interface EditorDashboardProps {
  profile: Profile;
  pendingReviews: Article[];
  changesRequested: Article[];
  myArticles: Article[];
  locale?: string;
}

export function EditorDashboard({
  profile,
  pendingReviews,
  changesRequested,
  myArticles,
  locale = 'kn',
}: EditorDashboardProps) {
  const prefix = locale === 'en' ? '/en/admin' : '/admin';

  return (
    <div className="space-y-8">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-blue-950 to-blue-800 text-white rounded-2xl p-6 sm:p-8 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold text-blue-300 uppercase tracking-widest">
            {locale === 'kn' ? 'ಹಿರಿಯ ವರದಿಗಾರ / ಸಂಪಾದಕ ಕಾರ್ಯಕ್ಷೇತ್ರ' : 'Editor Workspace (Level 2)'}
          </span>
          <h2 className="text-2xl sm:text-3xl font-black mt-1">
            {locale === 'kn'
              ? `ನಮಸ್ಕಾರ, ${profile.display_name_kn || profile.full_name}`
              : `Welcome, ${profile.full_name}`}
          </h2>
          <p className="text-xs text-blue-200 mt-1 max-w-md">
            {locale === 'kn'
              ? 'ವರದಿಗಾರರ ಸಲ್ಲಿಕೆಗಳನ್ನು ಪರಿಶೀಲಿಸಿ, ತಿದ್ದುಪಡಿ ಸೂಚಿಸಿ ಮತ್ತು ಅನುಮೋದನೆಗೆ ಸಿದ್ಧಪಡಿಸಿ.'
              : 'Review reporter submissions, request revisions, and prepare copy for final approval.'}
          </p>
        </div>

        <div className="flex gap-2">
          <Link
            href={`${prefix}/articles/new`}
            className="px-4 py-2.5 bg-white text-blue-900 hover:bg-blue-50 rounded-xl text-xs font-bold transition-all shadow-md"
          >
            {locale === 'kn' ? 'ಹೊಸ ಲೇಖನ' : 'New Article'}
          </Link>
          <Link
            href={`${prefix}/approval-queue`}
            className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-md"
          >
            {locale === 'kn' ? 'ಪರಿಶೀಲನಾ ಸಾಲು' : 'Review Queue'}
          </Link>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
          <div className="text-xs text-gray-500 font-medium">
            {locale === 'kn' ? 'ಪರಿಶೀಲನೆಗೆ ಬಾಕಿ' : 'Pending Review'}
          </div>
          <div className="text-2xl font-black text-amber-600 mt-1">{pendingReviews.length}</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
          <div className="text-xs text-gray-500 font-medium">
            {locale === 'kn' ? 'ಬದಲಾವಣೆ ಕೋರಿದ ಲೇಖನಗಳು' : 'Changes Requested'}
          </div>
          <div className="text-2xl font-black text-rose-600 mt-1">{changesRequested.length}</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
          <div className="text-xs text-gray-500 font-medium">
            {locale === 'kn' ? 'ನನ್ನ ಲೇಖನಗಳು' : 'My Articles'}
          </div>
          <div className="text-2xl font-black text-primary-600 mt-1">{myArticles.length}</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
          <div className="text-xs text-gray-500 font-medium">
            {locale === 'kn' ? 'ವರದಿಗಾರರ ಕಾರ್ಯವೈಖರಿ' : 'Newsroom Queue'}
          </div>
          <div className="text-2xl font-black text-emerald-600 mt-1">Active</div>
        </div>
      </div>

      {/* Pending Reviews Section */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-gray-100">
          <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
            <span className="w-2 h-4 bg-amber-500 rounded-xs" />
            <span>{locale === 'kn' ? 'ಸಂಪಾದಕೀಯ ಪರಿಶೀಲನೆಗೆ ಕಾಯುತ್ತಿರುವ ಸಲ್ಲಿಕೆಗಳು' : 'Submissions Awaiting Review'}</span>
          </h3>
          <Link href={`${prefix}/approval-queue`} className="text-xs font-semibold text-primary-600 hover:underline">
            {locale === 'kn' ? 'ಎಲ್ಲವನ್ನೂ ನೋಡಿ' : 'Open Queue'}
          </Link>
        </div>

        {pendingReviews.length === 0 ? (
          <p className="text-xs text-gray-400 py-6 text-center">
            {locale === 'kn' ? 'ಯಾವುದೇ ಸಲ್ಲಿಕೆಗಳು ಬಾಕಿ ಇಲ್ಲ' : 'No articles currently pending review.'}
          </p>
        ) : (
          <div className="space-y-3">
            {pendingReviews.slice(0, 5).map((article: any) => (
              <div
                key={article.id}
                className="p-4 bg-gray-50 rounded-xl border border-gray-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-bold text-gray-900 text-sm">{article.title}</div>
                  <div className="text-gray-500 mt-1 flex items-center gap-2">
                    <span>
                      {locale === 'kn' ? 'ವರದಿಗಾರ:' : 'By:'} {article.author?.display_name_kn || article.author?.full_name}
                    </span>
                    <span>•</span>
                    <span>{new Date(article.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                </div>

                <Link
                  href={`${prefix}/articles/${article.id}/edit`}
                  className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition-colors whitespace-nowrap"
                >
                  {locale === 'kn' ? 'ಪರಿಶೀಲಿಸಿ / Review' : 'Review Story'}
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
