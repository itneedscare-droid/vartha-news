'use client';
import React, { useState } from 'react';
import { ConnectedAccountsManager } from './ConnectedAccountsManager';
import { SocialComposerModal } from './SocialComposerModal';

export function SocialDashboardView({ staffRole, permissions }: { staffRole: string, permissions: string[] }) {
  const [activeTab, setActiveTab] = useState('posts');
  const [showComposer, setShowComposer] = useState(false);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">ಸೋಶಿಯಲ್ ಮೀಡಿಯಾ ಪಬ್ಲಿಷಿಂಗ್ (Social Media Publishing)</h1>
        {permissions.includes('social.post.create') && (
          <button onClick={() => setShowComposer(true)} className="bg-primary-600 text-white px-4 py-2 rounded">
            ಹೊಸ ಪೋಸ್ಟ್ ರಚಿಸಿ (Compose)
          </button>
        )}
      </div>

      <div className="flex gap-4 border-b border-gray-800 pb-2">
        <button onClick={() => setActiveTab('posts')} className={activeTab === 'posts' ? 'font-bold text-white' : 'text-gray-400'}>All Posts</button>
        <button onClick={() => setActiveTab('accounts')} className={activeTab === 'accounts' ? 'font-bold text-white' : 'text-gray-400'}>Connected Accounts</button>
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
