'use client';
import React, { useState } from 'react';
import { ConnectedAccountsManager } from './ConnectedAccountsManager';
import { SocialComposerModal } from './SocialComposerModal';

export function SocialDashboardView({ staffRole, permissions }: { staffRole: string, permissions: string[] }) {
  const [activeTab, setActiveTab] = useState('posts');
  const [showComposer, setShowComposer] = useState(false);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900 tracking-tight">
            ಸೋಶಿಯಲ್ ಮೀಡಿಯಾ ನಿರ್ವಹಣೆ (Social Media)
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            ಸುದ್ದಿಮನೆಯ ಅಧಿಕೃತ ಸಾಮಾಜಿಕ ಖಾತೆಗಳು ಮತ್ತು ಪ್ರಕಟಣೆಗಳ ನಿರ್ವಹಣೆ
          </p>
        </div>
        {permissions.includes('social.post.create') && (
          <button
            onClick={() => setShowComposer(true)}
            className="px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-2 self-start"
          >
            <span>+ ಹೊಸ ಪೋಸ್ಟ್ (Compose)</span>
          </button>
        )}
      </div>

      <div className="flex gap-2 border-b border-gray-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('accounts')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
            activeTab === 'accounts'
              ? 'bg-primary-50 text-primary-700 border border-primary-200'
              : 'text-gray-500 hover:text-gray-800'
          }`}
        >
          ಸಂಪರ್ಕಿತ ಖಾತೆಗಳು (Connected Accounts)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('posts')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
            activeTab === 'posts'
              ? 'bg-primary-50 text-primary-700 border border-primary-200'
              : 'text-gray-500 hover:text-gray-800'
          }`}
        >
          ಎಲ್ಲಾ ಪೋಸ್ಟ್‌ಗಳು (All Posts)
        </button>
      </div>

      {activeTab === 'posts' && (
        <div>
          <p className="text-gray-400">Post list goes here...</p>
        </div>
      )}

      {activeTab === 'accounts' && (
        <ConnectedAccountsManager permissions={permissions} />
      )}

      {showComposer && (
        <SocialComposerModal onClose={() => setShowComposer(false)} permissions={permissions} />
      )}
    </div>
  );
}
