'use client';

import React from 'react';
import Link from 'next/link';
import type { Profile, Article } from '@vartha/shared';

interface ChiefEditorDashboardProps {
  profile: Profile;
  pendingApproval: Article[];
  publishedToday: Article[];
  scheduledArticles: Article[];
  breakingCount: number;
  activeStaffCount: number;
  pollsRunningCount?: number;
  totalVotesCount?: number;
  isLiveOn?: boolean;
  locale?: string;
}

export function ChiefEditorDashboard({
  profile,
  pendingApproval,
  publishedToday,
  scheduledArticles,
  breakingCount,
  activeStaffCount,
  pollsRunningCount = 0,
  totalVotesCount = 0,
  isLiveOn = false,
  locale = 'kn',
}: ChiefEditorDashboardProps) {
  const prefix = locale === 'en' ? '/en/admin' : '/admin';

  return (
    <div className="space-y-8">
      {/* Chief Editor Master Banner */}
      <div className="bg-gradient-to-r from-gray-950 via-gray-900 to-primary-950 text-white rounded-2xl p-6 sm:p-8 shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-6 border border-gray-800">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded bg-accent-500 text-white text-[10px] font-bold uppercase tracking-widest">
              Level 3 Executive CMS
            </span>
            <span className="text-gray-400 text-xs">• Chief Editor</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-white">
            {locale === 'kn'
              ? `ಮುಖ್ಯ ಸಂಪಾದಕರ ಕಚೇರಿ • ${profile.display_name_kn || profile.full_name}`
              : `Chief Editor Command • ${profile.full_name}`}
          </h2>
          <p className="text-xs text-gray-400 mt-1 max-w-lg">
            {locale === 'kn'
              ? 'ಪ್ರಕಟಣೆ ನಿರ್ಧಾರಗಳು, ಅನುಮೋದನೆ ಸಾಲು, ಸಿಬ್ಬಂದಿ ನಿರ್ವಹಣೆ ಮತ್ತು ಆಡಿಟ್ ಭದ್ರತಾ ನಿಯಂತ್ರಣ.'
              : 'Full publication authority, final approval queue, staff management, and system security controls.'}
          </p>
        </div>

        {/* Quick Action Matrix */}
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href={`${prefix}/articles/new`}
            className="px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-2"
          >
            <span>+ {locale === 'kn' ? 'ಹೊಸ ಸುದ್ದಿ' : 'New Article'}</span>
          </Link>

          <Link
            href={`${prefix}/approval-queue`}
            className="px-4 py-2.5 bg-accent-600 hover:bg-accent-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-2"
          >
            <span>{locale === 'kn' ? 'ಅನುಮೋದನೆ ಸಾಲು' : 'Approval Queue'}</span>
            {pendingApproval.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-white text-accent-700 text-[10px] font-black">
                {pendingApproval.length}
              </span>
            )}
          </Link>

          <Link
            href={`${prefix}/assignments`}
            className="px-4 py-2.5 bg-gray-800 hover:bg-gray-700 text-gray-200 rounded-xl text-xs font-semibold transition-all border border-gray-700"
          >
            <span>{locale === 'kn' ? 'ಸುದ್ದಿ ನಿಯೋಜನೆ' : 'Assign Story'}</span>
          </Link>

          <Link
            href={`${prefix}/users`}
            className="px-4 py-2.5 bg-gray-800 hover:bg-gray-700 text-gray-200 rounded-xl text-xs font-semibold transition-all border border-gray-700"
          >
            <span>{locale === 'kn' ? 'ಸಿಬ್ಬಂದಿ ನಿರ್ವಹಣೆ' : 'Staff Users'}</span>
          </Link>
        </div>
      </div>

      {/* Editorial Workflow Metrics */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
            {locale === 'kn' ? 'ಸುದ್ದಿಮನೆ ಕಾರ್ಯಕ್ಷಮತೆ (Editorial Workflow)' : 'Editorial Workflow'}
          </h3>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Link
            href={`${prefix}/approval-queue`}
            className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs hover:border-amber-300 transition-all block group"
          >
            <div className="text-xs text-gray-500 font-medium group-hover:text-amber-700 transition-colors">
              {locale === 'kn' ? 'ಅನುಮೋದನೆಗೆ ಬಾಕಿ' : 'Pending Approval'}
            </div>
            <div className="text-3xl font-black text-amber-600 mt-1">{pendingApproval.length}</div>
            <div className="text-[10px] text-gray-400 mt-1">
              {locale === 'kn' ? 'ಪರಿಶೀಲನೆ ಕಾಯುತ್ತಿರುವ ಲೇಖನಗಳು' : 'Articles awaiting review'}
            </div>
          </Link>

          <Link
            href={`${prefix}/articles?status=published`}
            className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs hover:border-emerald-300 transition-all block group"
          >
            <div className="text-xs text-gray-500 font-medium group-hover:text-emerald-700 transition-colors">
              {locale === 'kn' ? 'ಇಂದು ಪ್ರಕಟಗೊಂಡವು' : 'Published Today'}
            </div>
            <div className="text-3xl font-black text-emerald-600 mt-1">{publishedToday.length}</div>
            <div className="text-[10px] text-gray-400 mt-1">
              {locale === 'kn' ? 'ಇಂದು ಲೈವ್ ಆದ ಸುದ್ದಿಗಳು' : 'Stories published today'}
            </div>
          </Link>

          <Link
            href={`${prefix}/articles?status=scheduled`}
            className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs hover:border-purple-300 transition-all block group"
          >
            <div className="text-xs text-gray-500 font-medium group-hover:text-purple-700 transition-colors">
              {locale === 'kn' ? 'ವೇಳಾಪಟ್ಟಿ ನಿಗದಿತ' : 'Scheduled'}
            </div>
            <div className="text-3xl font-black text-purple-600 mt-1">{scheduledArticles.length}</div>
            <div className="text-[10px] text-gray-400 mt-1">
              {locale === 'kn' ? 'ಸ್ವಯಂ ಪ್ರಕಟಣೆಗೆ ನಿಗದಿಯಾದವು' : 'Auto-publishing queue'}
            </div>
          </Link>

          <Link
            href={`${prefix}/users`}
            className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs hover:border-primary-300 transition-all block group"
          >
            <div className="text-xs text-gray-500 font-medium group-hover:text-primary-700 transition-colors">
              {locale === 'kn' ? 'ಸಕ್ರಿಯ ಸಿಬ್ಬಂದಿ' : 'Active Staff'}
            </div>
            <div className="text-3xl font-black text-primary-600 mt-1">{activeStaffCount}</div>
            <div className="text-[10px] text-gray-400 mt-1">
              {locale === 'kn' ? 'ಕಾರ್ಯನಿರ್ವಹಿಸುತ್ತಿರುವ ಪತ್ರಕರ್ತರು' : 'Active reporters & editors'}
            </div>
          </Link>
        </div>
      </div>

      {/* Live Channels & Audience Engagement KPIs */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
            {locale === 'kn' ? 'ಲೈವ್ ಮತ್ತು ಸಾರ್ವಜನಿಕ ಎಂಗೇಜ್‌ಮೆಂಟ್ (Live Channels & Audience)' : 'Live Channels & Audience'}
          </h3>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {/* 1. Breaking News */}
          <Link
            href={`${prefix}/articles?priority=breaking`}
            className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs hover:border-red-300 transition-all block group"
          >
            <div className="flex items-center justify-between">
              <div className="text-xs text-gray-500 font-medium group-hover:text-red-700 transition-colors">
                {locale === 'kn' ? 'ಬ್ರೇಕಿಂಗ್ ಲೇಖನಗಳು' : 'Breaking News'}
              </div>
              {breakingCount > 0 && (
                <span className="flex h-2 w-2 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
                </span>
              )}
            </div>
            <div className="text-3xl font-black text-red-600 mt-1">{breakingCount}</div>
            <div className="text-[10px] text-gray-400 mt-1">
              {locale === 'kn' ? 'ಲೈವ್ ಬ್ರೇಕಿಂಗ್ ಕವರೇಜ್' : 'Active breaking stories'}
            </div>
          </Link>

          {/* 2. Polls Running */}
          <Link
            href={`${prefix}/polls`}
            className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs hover:border-blue-300 transition-all block group"
          >
            <div className="text-xs text-gray-500 font-medium group-hover:text-blue-700 transition-colors">
              {locale === 'kn' ? 'ಚಾಲ್ತಿಯಲ್ಲಿರುವ ಸಮೀಕ್ಷೆಗಳು' : 'Polls Running'}
            </div>
            <div className="text-3xl font-black text-blue-600 mt-1">{pollsRunningCount}</div>
            <div className="text-[10px] text-gray-400 mt-1">
              {locale === 'kn' ? 'ಸಕ್ರಿಯ ಸಾರ್ವಜನಿಕ ಸಮೀಕ್ಷೆಗಳು' : 'Active public surveys'}
            </div>
          </Link>

          {/* 3. Votes Received */}
          <Link
            href={`${prefix}/polls`}
            className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs hover:border-indigo-300 transition-all block group"
          >
            <div className="text-xs text-gray-500 font-medium group-hover:text-indigo-700 transition-colors">
              {locale === 'kn' ? 'ದಾಖಲಾದ ಒಟ್ಟು ಮತಗಳು' : 'Votes Received'}
            </div>
            <div className="text-3xl font-black text-indigo-600 mt-1">{totalVotesCount.toLocaleString()}</div>
            <div className="text-[10px] text-gray-400 mt-1">
              {locale === 'kn' ? 'ಓದುಗರ ಒಟ್ಟು ಮತಗಳು' : 'Total poll votes recorded'}
            </div>
          </Link>

          {/* 4. YouTube Live */}
          <Link
            href={`${prefix}/live`}
            className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs hover:border-emerald-300 transition-all block group"
          >
            <div className="flex items-center justify-between">
              <div className="text-xs text-gray-500 font-medium group-hover:text-emerald-700 transition-colors">
                {locale === 'kn' ? 'ಯೂಟ್ಯೂಬ್ ಲೈವ್' : 'YouTube Live'}
              </div>
              <span className="flex h-2 w-2 relative">
                {isLiveOn ? (
                  <>
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                  </>
                ) : (
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-gray-300" />
                )}
              </span>
            </div>
            <div className={`text-2xl font-black mt-2 ${isLiveOn ? 'text-emerald-600' : 'text-gray-400'}`}>
              {isLiveOn ? 'LIVE ON' : 'OFF'}
            </div>
            <div className="text-[10px] text-gray-400 mt-1">
              {isLiveOn
                ? locale === 'kn' ? 'ವಾಹಿನಿಯಲ್ಲಿ ನೇರ ಪ್ರಸಾರ' : 'Broadcast active'
                : locale === 'kn' ? 'ಪ್ರಸ್ತುತ ಆಫ್ ಆಗಿದೆ' : 'No active broadcast'}
            </div>
          </Link>
        </div>
      </div>

      {/* Approval Queue Section */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-5 bg-accent-600 rounded-xs" />
            <h3 className="text-base font-bold text-gray-900">
              {locale === 'kn' ? 'ಅನುಮೋದನೆಗಾಗಿ ಕಾಯುತ್ತಿರುವ ತುರ್ತು ಸಲ್ಲಿಕೆಗಳು' : 'Submissions Awaiting Executive Approval'}
            </h3>
          </div>
          <Link
            href={`${prefix}/approval-queue`}
            className="text-xs font-semibold text-primary-600 hover:text-primary-800"
          >
            {locale === 'kn' ? 'ಸಂಪೂರ್ಣ ಸಾಲು ತೆರೆಯಿರಿ →' : 'Open Full Queue →'}
          </Link>
        </div>

        {pendingApproval.length === 0 ? (
          <div className="py-8 text-center text-xs text-gray-400">
            {locale === 'kn'
              ? 'ಅನುಮೋದನೆ ಸಾಲು ಖಾಲಿಯಾಗಿದೆ. ಎಲ್ಲಾ ವರದಿಗಳನ್ನು ಪರಿಶೀಲಿಸಲಾಗಿದೆ.'
              : 'Queue is clean. No articles pending final approval.'}
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {pendingApproval.slice(0, 5).map((article: any) => (
              <div key={article.id} className="py-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      article.priority === 'breaking' ? 'bg-red-500' : 'bg-amber-500'
                    }`}
                  />
                  <div>
                    <Link
                      href={`${prefix}/articles/${article.id}/edit`}
                      className="font-bold text-gray-900 text-sm hover:text-primary-600 transition-colors line-clamp-1"
                    >
                      {article.title}
                    </Link>
                    <div className="text-gray-400 text-[11px] mt-0.5">
                      {article.author?.display_name_kn || article.author?.full_name} •{' '}
                      {new Date(article.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center">
                  <Link
                    href={`${prefix}/articles/${article.id}/edit`}
                    className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-lg transition-colors"
                  >
                    {locale === 'kn' ? 'ಪರಿಶೀಲಿಸಿ' : 'Review'}
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
