'use client';

import React, { useState } from 'react';
import { ConnectedAccountsManager } from './ConnectedAccountsManager';
import { SocialComposerModal } from './SocialComposerModal';

export interface SocialDashboardViewProps {
  staffRole: string;
  permissions: string[];
  locale?: string;
  initialParams?: {
    error?: string;
    connected?: string;
    platform?: string;
    tab?: string;
  };
}

export function SocialDashboardView({
  staffRole,
  permissions,
  locale = 'kn',
  initialParams,
}: SocialDashboardViewProps) {
  const defaultTab =
    initialParams?.tab === 'accounts' || initialParams?.error || initialParams?.connected
      ? 'accounts'
      : 'posts';
  const [activeTab, setActiveTab] = useState(defaultTab);
  const [showComposer, setShowComposer] = useState(false);

  const initialFeedback = initialParams?.error
    ? { type: 'error' as const, message: initialParams.error }
    : initialParams?.connected === 'true'
    ? {
        type: 'success' as const,
        message:
          locale === 'kn'
            ? 'ಸಾಮಾಜಿಕ ಜಾಲತಾಣ ಖಾತೆಯನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಸಂಪರ್ಕಿಸಲಾಗಿದೆ!'
            : 'Social media account connected successfully!',
      }
    : undefined;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900 tracking-tight">
            {locale === 'kn'
              ? 'ಸೋಶಿಯಲ್ ಮೀಡಿಯಾ ನಿರ್ವಹಣೆ (Social Media)'
              : 'Social Media Management'}
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            {locale === 'kn'
              ? 'ಸುದ್ದಿಮನೆಯ ಅಧಿಕೃತ ಸಾಮಾಜಿಕ ಖಾತೆಗಳು ಮತ್ತು ಪ್ರಕಟಣೆಗಳ ನಿರ್ವಹಣೆ'
              : 'Manage newsroom social channels and coordinated broadcasting'}
          </p>
        </div>
        {permissions.includes('social.post.create') && (
          <button
            onClick={() => setShowComposer(true)}
            className="px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-2 self-start cursor-pointer"
          >
            <span>
              {locale === 'kn' ? '+ ಹೊಸ ಪೋಸ್ಟ್ (Compose)' : '+ Compose Post'}
            </span>
          </button>
        )}
      </div>

      <div className="flex gap-2 border-b border-gray-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('accounts')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'accounts'
              ? 'bg-primary-50 text-primary-700 border border-primary-200'
              : 'text-gray-500 hover:text-gray-800'
          }`}
        >
          {locale === 'kn' ? 'ಸಂಪರ್ಕಿತ ಖಾತೆಗಳು (Connected Accounts)' : 'Connected Accounts'}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('posts')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'posts'
              ? 'bg-primary-50 text-primary-700 border border-primary-200'
              : 'text-gray-500 hover:text-gray-800'
          }`}
        >
          {locale === 'kn' ? 'ಎಲ್ಲಾ ಪೋಸ್ಟ್‌ಗಳು (All Posts)' : 'All Posts'}
        </button>
      </div>

      {activeTab === 'posts' && (
        <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center text-xs text-gray-400">
          <p>{locale === 'kn' ? 'ಯಾವುದೇ ಸಕ್ರಿಯ ಪೋಸ್ಟ್‌ಗಳಿಲ್ಲ.' : 'No social posts available.'}</p>
        </div>
      )}

      {activeTab === 'accounts' && (
        <ConnectedAccountsManager
          permissions={permissions}
          locale={locale}
          initialFeedback={initialFeedback}
        />
      )}

      {showComposer && (
        <SocialComposerModal
          onClose={() => setShowComposer(false)}
          permissions={permissions}
        />
      )}
    </div>
  );
}
