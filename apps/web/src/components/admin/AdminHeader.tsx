'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { changeSelfPasswordAction } from '@/lib/cms/users';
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
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  // Change Password Modal state
  const [changePasswordModalOpen, setChangePasswordModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [submittingPassword, setSubmittingPassword] = useState(false);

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

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword) {
      setPasswordError(
        locale === 'kn'
          ? 'ಪ್ರಸ್ತುತ ಪಾಸ್‌ವರ್ಡ್ ಅಗತ್ಯವಿದೆ'
          : 'Current password is required'
      );
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError(
        locale === 'kn'
          ? 'ಹೊಸ ಪಾಸ್‌ವರ್ಡ್ ಕನಿಷ್ಠ 8 ಅಕ್ಷರಗಳಾಗಿರಬೇಕು'
          : 'New password must be at least 8 characters'
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError(
        locale === 'kn'
          ? 'ಹೊಸ ಪಾಸ್‌ವರ್ಡ್ ಹೊಂದಾಣಿಕೆಯಾಗುತ್ತಿಲ್ಲ'
          : 'New passwords do not match'
      );
      return;
    }

    setSubmittingPassword(true);
    try {
      await changeSelfPasswordAction(currentPassword, newPassword);
      setPasswordSuccess(
        locale === 'kn'
          ? 'ಪಾಸ್‌ವರ್ಡ್ ಅನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಬದಲಾಯಿಸಲಾಗಿದೆ!'
          : 'Password changed successfully!'
      );
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => {
        setChangePasswordModalOpen(false);
        setPasswordSuccess(null);
      }, 1500);
    } catch (err: any) {
      setPasswordError(err.message || 'Failed to update password');
    } finally {
      setSubmittingPassword(false);
    }
  }

  // Toggle locale
  const switchedPath =
    locale === 'kn'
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
            placeholder={
              locale === 'kn'
                ? 'ಸುದ್ದಿ, ವರದಿಗಾರ ಅಥವಾ ವಿಷಯ ಹುಡುಕಿ...'
                : 'Search articles, reporters, topics...'
            }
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

        {/* User profile & Action dropdown */}
        <div className="relative pl-3 border-l border-gray-200">
          <button
            type="button"
            onClick={() => setUserMenuOpen(!userMenuOpen)}
            className="flex items-center gap-3 hover:opacity-85 transition-opacity text-left cursor-pointer focus:outline-hidden"
          >
            <div className="hidden sm:block text-right">
              <div className="text-sm font-bold text-gray-900 leading-tight">
                {profile.display_name_kn || profile.full_name}
              </div>
              <div className="text-[11px] text-gray-500 font-medium">
                {profile.username ? `@${profile.username}` : profile.email}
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
          </button>

          {/* User Dropdown */}
          {userMenuOpen && (
            <div className="origin-top-right absolute right-0 mt-2 w-56 rounded-xl shadow-lg bg-white ring-1 ring-black/5 divide-y divide-gray-100 z-30 py-1 text-left text-xs">
              <div className="px-4 py-2.5 bg-gray-50/50">
                <p className="font-bold text-gray-900 text-xs truncate">
                  {profile.full_name}
                </p>
                <p className="text-[11px] text-gray-500 truncate">{profile.email}</p>
                <span className="inline-block mt-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary-50 text-primary-700">
                  {profile.role}
                </span>
              </div>

              <div className="py-1">
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false);
                    setPasswordError(null);
                    setPasswordSuccess(null);
                    setChangePasswordModalOpen(true);
                  }}
                  className="w-full px-4 py-2 hover:bg-gray-50 flex items-center gap-2 text-gray-700 cursor-pointer"
                >
                  <span>🔐</span>
                  <span>
                    {locale === 'kn'
                      ? 'ಪಾಸ್‌ವರ್ಡ್ ಬದಲಾಯಿಸಿ'
                      : 'Change Password'}
                  </span>
                </button>
              </div>

              <div className="py-1">
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={signingOut}
                  className="w-full px-4 py-2 hover:bg-red-50 flex items-center gap-2 text-red-600 font-semibold cursor-pointer"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                  <span>
                    {signingOut
                      ? locale === 'kn'
                        ? 'ನಿರ್ಗಮಿಸಲಾಗುತ್ತಿದೆ...'
                        : 'Signing out...'
                      : locale === 'kn'
                      ? 'ನಿರ್ಗಮಿಸಿ'
                      : 'Sign Out'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Change Password Modal */}
      {changePasswordModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-100 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <h4 className="text-base font-bold text-gray-900">
                {locale === 'kn' ? 'ಪಾಸ್‌ವರ್ಡ್ ಬದಲಾಯಿಸಿ' : 'Change Password'}
              </h4>
              <button
                type="button"
                onClick={() => setChangePasswordModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-1"
              >
                ✕
              </button>
            </div>

            {passwordError && (
              <div className="p-2.5 mb-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs">
                {passwordError}
              </div>
            )}

            {passwordSuccess && (
              <div className="p-2.5 mb-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg text-xs">
                {passwordSuccess}
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-3">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  {locale === 'kn'
                    ? 'ಪ್ರಸ್ತುತ ಪಾಸ್‌ವರ್ಡ್ *'
                    : 'Current Password *'}
                </label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full p-2.5 border border-gray-300 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-primary-500"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  {locale === 'kn'
                    ? 'ಹೊಸ ಪಾಸ್‌ವರ್ಡ್ *'
                    : 'New Password *'}
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min. 8 characters"
                  className="w-full p-2.5 border border-gray-300 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-primary-500"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  {locale === 'kn'
                    ? 'ಹೊಸ ಪಾಸ್‌ವರ್ಡ್ ಖಚಿತಪಡಿಸಿ *'
                    : 'Confirm New Password *'}
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full p-2.5 border border-gray-300 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-primary-500"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setChangePasswordModalOpen(false)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg font-semibold"
                >
                  {locale === 'kn' ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={submittingPassword}
                  className="px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-lg font-bold transition-colors cursor-pointer"
                >
                  {submittingPassword
                    ? locale === 'kn'
                      ? 'ನವೀಕರಿಸಲಾಗುತ್ತಿದೆ...'
                      : 'Updating...'
                    : locale === 'kn'
                    ? 'ಪಾಸ್‌ವರ್ಡ್ ನವೀಕರಿಸಿ'
                    : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </header>
  );
}
