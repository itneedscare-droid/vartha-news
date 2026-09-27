'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  listConnectedSocialAccountsAction,
  disconnectSocialAccountAction,
  verifySocialAccountAction,
  type SocialAccountView,
} from '@/lib/cms/social';

interface ConnectedAccountsManagerProps {
  permissions: string[];
  locale?: string;
  initialFeedback?: { type: 'success' | 'error'; message: string };
}

interface PlatformConfig {
  id: 'facebook' | 'instagram' | 'x' | 'youtube';
  name: string;
  iconBg: string;
  badgeBg: string;
  icon: (props: { className?: string }) => React.ReactNode;
  description: string;
}

const PLATFORMS: PlatformConfig[] = [
  {
    id: 'facebook',
    name: 'Facebook Page',
    iconBg: 'bg-blue-600',
    badgeBg: 'bg-blue-50 text-blue-700 border-blue-200',
    description: 'Post updates, news articles, and breaking news to official Facebook Pages.',
    icon: ({ className = 'w-5 h-5' }) => (
      <svg className={className} fill="currentColor" viewBox="0 0 24 24">
        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
      </svg>
    ),
  },
  {
    id: 'instagram',
    name: 'Instagram Business',
    iconBg: 'bg-gradient-to-tr from-amber-500 via-rose-500 to-purple-600',
    badgeBg: 'bg-pink-50 text-pink-700 border-pink-200',
    description: 'Publish verified news carousel posts and graphics to Instagram Business profiles.',
    icon: ({ className = 'w-5 h-5' }) => (
      <svg className={className} fill="currentColor" viewBox="0 0 24 24">
        <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
      </svg>
    ),
  },
  {
    id: 'x',
    name: 'X (Twitter)',
    iconBg: 'bg-black',
    badgeBg: 'bg-gray-100 text-gray-800 border-gray-300',
    description: 'Broadcast instant news updates and breaking stories via X Developer API v2.',
    icon: ({ className = 'w-5 h-5' }) => (
      <svg className={className} fill="currentColor" viewBox="0 0 24 24">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    ),
  },
  {
    id: 'youtube',
    name: 'YouTube Channel',
    iconBg: 'bg-red-600',
    badgeBg: 'bg-red-50 text-red-700 border-red-200',
    description: 'Direct publishing of news reels, video clips, and shorts to YouTube channel.',
    icon: ({ className = 'w-5 h-5' }) => (
      <svg className={className} fill="currentColor" viewBox="0 0 24 24">
        <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
      </svg>
    ),
  },
];

export function ConnectedAccountsManager({
  permissions,
  locale = 'kn',
  initialFeedback,
}: ConnectedAccountsManagerProps) {
  const canConnect = permissions.includes('social.account.connect');
  const canDisconnect = permissions.includes('social.account.disconnect');

  const [accounts, setAccounts] = useState<SocialAccountView[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState<SocialAccountView | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    initialFeedback || null
  );

  useEffect(() => {
    if (initialFeedback) {
      setFeedback(initialFeedback);
    }
  }, [initialFeedback]);

  useEffect(() => {
    loadAccounts();
  }, []);

  async function loadAccounts() {
    setLoading(true);
    try {
      const data = await listConnectedSocialAccountsAction();
      setAccounts(data);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to load social accounts' });
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify(accountId: string) {
    setActionInProgress(accountId);
    setFeedback(null);
    try {
      const res = await verifySocialAccountAction(accountId);
      setFeedback({
        type: res.status === 'ACTIVE' ? 'success' : 'error',
        message: res.message,
      });
      await loadAccounts();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Verification failed' });
    } finally {
      setActionInProgress(null);
    }
  }

  async function handleDisconnect(accountId: string) {
    setActionInProgress(accountId);
    setFeedback(null);
    try {
      await disconnectSocialAccountAction(accountId);
      setFeedback({
        type: 'success',
        message: locale === 'kn' ? 'ಖಾತೆಯನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಸಂಪರ್ಕ ಕಡಿತಗೊಳಿಸಲಾಗಿದೆ.' : 'Account disconnected successfully.',
      });
      setConfirmDisconnect(null);
      await loadAccounts();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to disconnect account' });
    } finally {
      setActionInProgress(null);
    }
  }

  function getStatusBadge(status: string) {
    switch (status) {
      case 'ACTIVE':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            {locale === 'kn' ? 'ಸಂಪರ್ಕಿತವಾಗಿದೆ (Connected)' : 'Connected'}
          </span>
        );
      case 'REAUTH_REQUIRED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            {locale === 'kn' ? 'ಮರು-ದೃಢೀಕರಣ ಅಗತ್ಯ (Needs Reauth)' : 'Needs Reauthorization'}
          </span>
        );
      case 'ERROR':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-50 text-red-700 border border-red-200">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
            {locale === 'kn' ? 'ದೋಷ (Error)' : 'Error'}
          </span>
        );
      case 'DISCONNECTED':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-600 border border-gray-200">
            <span className="w-1.5 h-1.5 rounded-full bg-gray-400" />
            {locale === 'kn' ? 'ಸಂಪರ್ಕ ಹೊಂದಿಲ್ಲ (Not Connected)' : 'Not Connected'}
          </span>
        );
    }
  }

  return (
    <div className="space-y-6">
      {/* Header and explanation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200 pb-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">
            {locale === 'kn' ? 'ಸಾಮಾಜಿಕ ಜಾಲತಾಣ ಖಾತೆಗಳ ಸಂಪರ್ಕ' : 'Social Media Integrations'}
          </h2>
          <p className="text-xs text-gray-500 mt-1 max-w-2xl">
            {locale === 'kn'
              ? 'ಸುದ್ದಿಮನೆಯ ಅಧಿಕೃತ ಸಾಮಾಜಿಕ ಖಾತೆಗಳನ್ನು ಸುರಕ್ಷಿತ OAuth ಮೂಲಕ ಲಿಂಕ್ ಮಾಡಿ. ಪ್ರವೇಶ ಟೋಕನ್‌ಗಳನ್ನು ಎನ್‌ಕ್ರಿಪ್ಟ್ ಮಾಡಲಾದ ವಾಲ್ಟ್‌ನಲ್ಲಿ ರಕ್ಷಿಸಲಾಗಿದೆ.'
              : 'Connect verified organizational accounts via OAuth 2.0. Credentials are secure-vault encrypted with zero browser exposure.'}
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl text-sm flex items-center justify-between border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-red-50 text-red-800 border-red-200'
          }`}
        >
          <span>{feedback.message}</span>
          <button
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold underline ml-4 hover:opacity-75"
          >
            {locale === 'kn' ? 'ಮುಚ್ಚಿ' : 'Dismiss'}
          </button>
        </div>
      )}

      {/* Grid of 4 supported platforms */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {PLATFORMS.map((platform) => {
          const connected = accounts.find(
            (a) => a.platform === platform.id && a.status !== 'DISCONNECTED'
          );

          return (
            <div
              key={platform.id}
              className="bg-white rounded-2xl border border-gray-200 p-5 shadow-xs flex flex-col justify-between hover:border-gray-300 transition-all"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl text-white flex items-center justify-center shadow-xs shrink-0 ${platform.iconBg}`}
                    >
                      <platform.icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-bold text-gray-900 text-sm">{platform.name}</h3>
                      <p className="text-[11px] text-gray-500 line-clamp-1">{platform.description}</p>
                    </div>
                  </div>
                  <div>{getStatusBadge(connected ? connected.status : 'DISCONNECTED')}</div>
                </div>

                {connected ? (
                  <div className="mt-4 p-3.5 bg-gray-50/80 rounded-xl border border-gray-100 space-y-1.5 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="text-gray-500">{locale === 'kn' ? 'ಖಾತೆ ಹೆಸರು:' : 'Account Name:'}</span>
                      <span className="font-bold text-gray-900">{connected.display_name}</span>
                    </div>
                    {connected.username && (
                      <div className="flex justify-between items-center">
                        <span className="text-gray-500">{locale === 'kn' ? 'ಬಳಕೆದಾರ ಹೆಸರು:' : 'Username:'}</span>
                        <span className="font-mono text-gray-700">@{connected.username}</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center">
                      <span className="text-gray-500">{locale === 'kn' ? 'ಐಡಿ:' : 'Account ID:'}</span>
                      <span className="font-mono text-[10px] text-gray-400">
                        {connected.external_account_id.slice(0, 14)}...
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-gray-500">{locale === 'kn' ? 'ಕೊನೆಯ ನವೀಕರಣ:' : 'Last Verified:'}</span>
                      <span className="text-gray-500 text-[11px]">
                        {new Date(connected.updated_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 p-3 bg-gray-50 rounded-xl text-xs text-gray-400 text-center border border-dashed border-gray-200">
                    {locale === 'kn'
                      ? 'ಯಾವುದೇ ಖಾತೆ ಸಂಪರ್ಕಗೊಂಡಿಲ್ಲ. ಲೇಖನಗಳನ್ನು ಪ್ರಕಟಿಸಲು ಖಾತೆಯನ್ನು ಲಿಂಕ್ ಮಾಡಿ.'
                      : 'No account linked. Connect an account to publish directly from newsroom.'}
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="mt-5 pt-3 border-t border-gray-100 flex flex-wrap items-center justify-end gap-2">
                {!connected ? (
                  canConnect ? (
                    <Link
                      href={`/api/social/oauth/${platform.id}/start`}
                      className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs flex items-center gap-1.5"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                      </svg>
                      <span>{locale === 'kn' ? 'ಖಾತೆ ಸಂಪರ್ಕಿಸಿ' : 'Connect Account'}</span>
                    </Link>
                  ) : (
                    <span className="text-xs text-gray-400 italic">
                      {locale === 'kn' ? 'ಸಂಪರ್ಕಿಸಲು ಅನುಮತಿ ಇಲ್ಲ' : 'Connect permission required'}
                    </span>
                  )
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={actionInProgress === connected.id}
                      onClick={() => handleVerify(connected.id)}
                      className="px-3 py-1.5 border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      {actionInProgress === connected.id
                        ? (locale === 'kn' ? 'ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ...' : 'Verifying...')
                        : (locale === 'kn' ? 'ಸ್ಥಿತಿ ಪರಿಶೀಲಿಸಿ' : 'Verify Connection')}
                    </button>

                    {canConnect && (
                      <Link
                        href={`/api/social/oauth/${platform.id}/start`}
                        className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-lg text-xs font-semibold transition-colors"
                      >
                        {locale === 'kn' ? 'ಮರು-ಸಂಪರ್ಕಿಸಿ' : 'Reconnect'}
                      </Link>
                    )}

                    {canDisconnect && (
                      <button
                        type="button"
                        onClick={() => setConfirmDisconnect(connected)}
                        className="px-3 py-1.5 text-red-600 hover:bg-red-50 rounded-lg text-xs font-semibold transition-colors"
                      >
                        {locale === 'kn' ? 'ಸಂಪರ್ಕ ಕಡಿತ' : 'Disconnect'}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Disconnect confirmation modal */}
      {confirmDisconnect && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-200 space-y-4">
            <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <div className="text-center">
              <h3 className="text-base font-bold text-gray-900">
                {locale === 'kn' ? 'ಖಾತೆಯ ಸಂಪರ್ಕ ಕಡಿತಗೊಳಿಸಬೇಕೇ?' : 'Disconnect Social Account?'}
              </h3>
              <p className="text-xs text-gray-500 mt-1">
                {locale === 'kn'
                  ? `ನೀವು '${confirmDisconnect.display_name}' ಖಾತೆಯನ್ನು ಕಡಿತಗೊಳಿಸಲು ಹೊರಟಿದ್ದೀರಿ. ಸಂಗ್ರಹಿಸಲಾದ ದೃಢೀಕರಣ ಟೋಕನ್‌ಗಳನ್ನು ತಕ್ಷಣವೇ ಶಾಶ್ವತವಾಗಿ ಅಳಿಸಲಾಗುತ್ತದೆ.`
                  : `Are you sure you want to disconnect '${confirmDisconnect.display_name}'? Stored OAuth credentials will be immediately purged from the secure vault.`}
              </p>
            </div>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDisconnect(null)}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                {locale === 'kn' ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={actionInProgress === confirmDisconnect.id}
                onClick={() => handleDisconnect(confirmDisconnect.id)}
                className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold shadow-xs disabled:opacity-50"
              >
                {actionInProgress === confirmDisconnect.id
                  ? (locale === 'kn' ? 'ಕಡಿತಗೊಳಿಸಲಾಗುತ್ತಿದೆ...' : 'Disconnecting...')
                  : (locale === 'kn' ? 'ಹೌದು, ಕಡಿತಗೊಳಿಸಿ' : 'Yes, Disconnect')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
