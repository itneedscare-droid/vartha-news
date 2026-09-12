'use client';

import React from 'react';
import Link from 'next/link';

export function ConnectedAccountsManager({ permissions }: { permissions: string[] }) {
  const canConnect = permissions.includes('social.account.connect');

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-xl font-bold">Connected Accounts</h2>
      {canConnect && (
        <div className="flex gap-2">
          <Link href="/api/social/oauth/facebook/start" className="bg-blue-600 text-white px-3 py-1 rounded">Connect Facebook</Link>
          <Link href="/api/social/oauth/instagram/start" className="bg-pink-600 text-white px-3 py-1 rounded">Connect Instagram</Link>
          <Link href="/api/social/oauth/x/start" className="bg-gray-800 text-white px-3 py-1 rounded">Connect X</Link>
          <Link href="/api/social/oauth/youtube/start" className="bg-red-600 text-white px-3 py-1 rounded">Connect YouTube</Link>
        </div>
      )}
      <div className="bg-gray-900 p-4 rounded text-sm text-gray-300">
        Account list will render here.
      </div>
    </div>
  );
}
