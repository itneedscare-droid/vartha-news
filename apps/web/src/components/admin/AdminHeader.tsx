'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { Profile } from '@vartha/shared';

interface AdminHeaderProps {
  profile: Profile;
  unreadNotificationsCount?: number;
  locale: string;
}

export function AdminHeader({
  profile,
  unreadNotificationsCount = 0,
  locale,
}: AdminHeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push('/login');
      router.refresh();
    } catch {
      setSigningOut(false);
    }
  }

  // Toggle locale
  const targetLocale = locale === 'kn' ? 'en' : 'kn';
  const switchedPath = locale === 'kn'
    ? `/en${pathname}`
    : pathname.replace(/^\/en/, '') || '/';

  return (
    <header className="h-16 bg-white border-b border-gray-200 sticky top-0 z-20 px-4 sm:px-6 flex items-center justify-between shadow-xs">
      {/* Search Input */}
      <div className="flex items-center gap-4 flex-1 max-w-md">
        <div className="relative w-full">
          <svg
            className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            placeholder={locale === 'kn' ? 'ಸುದ್ದಿ, ವರದಿಗಾರ ಅಥವಾ ವಿಷಯ ಹುಡುಕಿ...' : 'Search articles, reporters, topics...'}
            className="w-full pl-9 pr-4 py-1.5 text-sm bg-gray-50 border border-gray-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all placeholder:text-gray-400"
          />
        </div>
      </div>

      {/* Right controls */}
      <div className="flex items-center gap-3 sm:gap-4">
        {/* Language switch */}
        <Link
          href={switchedPath}
          className="px-2.5 py-1 text-xs font-semibold rounded-md border border-gray-200 text-gray-700 hover:bg-gray-50 transition-colors"
        >
          {locale === 'kn' ? 'English' : 'ಕನ್ನಡ'}
        </Link>

        {/* Notifications Bell */}
        <Link
          href={locale === 'en' ? '/en/admin/notifications' : '/admin/notifications'}
          className="relative p-2 text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors"
          title={locale === 'kn' ? 'ಸೂಚನೆಗಳು' : 'Notifications'}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
          </svg>
          {unreadNotificationsCount > 0 && (
            <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 bg-accent-500 rounded-full ring-2 ring-white" />
          )}
        </Link>

        {/* User profile & Logout */}
        <div className="flex items-center gap-3 pl-3 border-l border-gray-200">
          <div className="hidden sm:block text-right">
            <div className="text-sm font-bold text-gray-900 leading-tight">
              {profile.display_name_kn || profile.full_name}
            </div>
            <div className="text-[11px] text-gray-500 font-medium">
              {profile.email}
            </div>
          </div>

          {profile.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.avatar_url}
              alt={profile.full_name}
              className="w-9 h-9 rounded-full object-cover border border-gray-200"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-primary-100 text-primary-700 font-bold flex items-center justify-center text-sm border border-primary-200">
              {(profile.display_name_kn || profile.full_name || 'U').charAt(0)}
            </div>
          )}

          <button
            onClick={handleSignOut}
            disabled={signingOut}
            className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
            title={locale === 'kn' ? 'ನಿರ್ಗಮಿಸಿ (Sign out)' : 'Sign out'}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
          </button>
        </div>
      </div>
    </header>
  );
}
