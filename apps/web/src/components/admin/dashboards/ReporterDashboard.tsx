'use client';

import React from 'react';
import Link from 'next/link';
import type { Profile, Article, Assignment } from '@vartha/shared';

interface ReporterDashboardProps {
  profile: Profile;
  myDrafts: Article[];
  awaitingApproval: Article[];
  changesRequested: Article[];
  myAssignments: any[];
  locale?: string;
}

export function ReporterDashboard({
  profile,
  myDrafts,
  awaitingApproval,
  changesRequested,
  myAssignments,
  locale = 'kn',
}: ReporterDashboardProps) {
  const prefix = locale === 'en' ? '/en/admin' : '/admin';

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-primary-900 to-primary-700 text-white rounded-2xl p-6 sm:p-8 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold text-primary-200 uppercase tracking-widest">
            {locale === 'kn' ? 'ವರದಿಗಾರರ ಕಾರ್ಯಕ್ಷೇತ್ರ' : 'Reporter Workspace'}
          </span>
          <h2 className="text-2xl sm:text-3xl font-black mt-1">
            {locale === 'kn'
              ? `ನಮಸ್ಕಾರ, ${profile.display_name_kn || profile.full_name}`
              : `Welcome, ${profile.full_name}`}
          </h2>
          <p className="text-xs text-primary-100 mt-1 max-w-md">
            {locale === 'kn'
              ? 'ನಿಮ್ಮ ಕರಡುಗಳು, ನಿಯೋಜನೆಗಳು ಮತ್ತು ಸಂಪಾದಕೀಯ ಪ್ರತಿಕ್ರಿಯೆಗಳನ್ನು ಇಲ್ಲಿ ವೀಕ್ಷಿಸಿ.'
              : 'Track your story drafts, reporter assignments, and editorial feedback.'}
          </p>
        </div>

        <Link
          href={`${prefix}/articles/new`}
          className="px-5 py-3 bg-white text-primary-900 hover:bg-primary-50 rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-2"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
          </svg>
          <span>{locale === 'kn' ? 'ಹೊಸ ಸುದ್ದಿ ಬರೆಯಿರಿ' : 'Write New Story'}</span>
        </Link>
      </div>

      {/* Changes Requested Warning Banner (if any) */}
      {changesRequested.length > 0 && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center gap-2 text-rose-800 font-bold text-sm mb-3">
            <svg className="w-5 h-5 text-rose-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <span>
              {locale === 'kn'
                ? `ಸಂಪಾದಕರಿಂದ ${changesRequested.length} ಲೇಖನಗಳಲ್ಲಿ ಬದಲಾವಣೆ ಕೋರಲಾಗಿದೆ`
                : `${changesRequested.length} article(s) require editorial changes`}
            </span>
          </div>

          <div className="space-y-2">
            {changesRequested.map((article: any) => (
              <div
                key={article.id}
                className="bg-white p-3 rounded-xl border border-rose-100 flex items-center justify-between gap-4 text-xs"
              >
                <div className="font-bold text-gray-900 truncate">{article.title}</div>
                <Link
                  href={`${prefix}/articles/${article.id}/edit`}
                  className="px-3 py-1 bg-rose-600 text-white rounded-md font-bold whitespace-nowrap hover:bg-rose-700 transition-colors"
                >
                  {locale === 'kn' ? 'ಸರಿಪಡಿಸಿ & ಮರುಸಲ್ಲಿಸಿ' : 'Edit & Resubmit'}
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
          <div className="text-xs text-gray-500 font-medium">
            {locale === 'kn' ? 'ನನ್ನ ಕರಡುಗಳು' : 'My Drafts'}
          </div>
          <div className="text-2xl font-black text-gray-900 mt-1">{myDrafts.length}</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
          <div className="text-xs text-gray-500 font-medium">
            {locale === 'kn' ? 'ಅನುಮೋದನೆ ನಿರೀಕ್ಷೆಯಲ್ಲಿ' : 'Awaiting Review'}
          </div>
          <div className="text-2xl font-black text-amber-600 mt-1">{awaitingApproval.length}</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
          <div className="text-xs text-gray-500 font-medium">
            {locale === 'kn' ? 'ಬದಲಾವಣೆ ಕೋರಿದವು' : 'Changes Requested'}
          </div>
          <div className="text-2xl font-black text-rose-600 mt-1">{changesRequested.length}</div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs">
          <div className="text-xs text-gray-500 font-medium">
            {locale === 'kn' ? 'ಸಕ್ರಿಯ ನಿಯೋಜನೆಗಳು' : 'Active Assignments'}
          </div>
          <div className="text-2xl font-black text-primary-600 mt-1">{myAssignments.length}</div>
        </div>
      </div>

      {/* Assignments & Drafts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Active Story Assignments */}
        <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-gray-100">
            <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <span className="w-2 h-4 bg-primary-600 rounded-xs" />
              <span>{locale === 'kn' ? 'ನನಗೆ ವಹಿಸಲಾದ ಸುದ್ದಿ ಕಾರ್ಯಗಳು' : 'My Assigned Stories'}</span>
            </h3>
            <Link href={`${prefix}/assignments`} className="text-xs font-semibold text-primary-600 hover:underline">
              {locale === 'kn' ? 'ಎಲ್ಲವನ್ನೂ ನೋಡಿ' : 'View All'}
            </Link>
          </div>

          {myAssignments.length === 0 ? (
            <p className="text-xs text-gray-400 py-6 text-center">
              {locale === 'kn' ? 'ಯಾವುದೇ ಸಕ್ರಿಯ ನಿಯೋಜನೆಗಳಿಲ್ಲ' : 'No active assignments assigned.'}
            </p>
          ) : (
            <div className="space-y-3">
              {myAssignments.slice(0, 4).map((item) => (
                <div key={item.id} className="p-3.5 bg-gray-50 rounded-xl border border-gray-100 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-gray-900">{item.title}</span>
                    <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                      {item.priority}
                    </span>
                  </div>
                  {item.deadline && (
                    <div className="text-gray-400 text-[11px]">
                      ಗಡುವು: {new Date(item.deadline).toLocaleDateString()}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Recent Drafts */}
        <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-gray-100">
            <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <span className="w-2 h-4 bg-gray-600 rounded-xs" />
              <span>{locale === 'kn' ? 'ನನ್ನ ಇತ್ತೀಚಿನ ಕರಡುಗಳು' : 'Recent Drafts'}</span>
            </h3>
            <Link href={`${prefix}/articles`} className="text-xs font-semibold text-primary-600 hover:underline">
              {locale === 'kn' ? 'ಎಲ್ಲವನ್ನೂ ನೋಡಿ' : 'View All'}
            </Link>
          </div>

          {myDrafts.length === 0 ? (
            <p className="text-xs text-gray-400 py-6 text-center">
              {locale === 'kn' ? 'ಯಾವುದೇ ಕರಡು ಲೇಖನಗಳಿಲ್ಲ' : 'No drafts created yet.'}
            </p>
          ) : (
            <div className="space-y-3">
              {myDrafts.slice(0, 4).map((draft: any) => (
                <div key={draft.id} className="p-3.5 bg-gray-50 rounded-xl border border-gray-100 text-xs flex items-center justify-between gap-2">
                  <div className="truncate">
                    <div className="font-bold text-gray-900 truncate">{draft.title}</div>
                    <div className="text-[10px] text-gray-400 mt-0.5">
                      {new Date(draft.updated_at).toLocaleString()}
                    </div>
                  </div>
                  <Link
                    href={`${prefix}/articles/${draft.id}/edit`}
                    className="px-3 py-1 bg-white border border-gray-300 hover:bg-gray-100 text-gray-700 font-bold rounded-md whitespace-nowrap"
                  >
                    {locale === 'kn' ? 'ಸಂಪಾದಿಸಿ' : 'Edit'}
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
