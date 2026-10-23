'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { completePasswordUpdateAction } from '@/lib/cms/users';

export default function UpdatePasswordPage() {
  const router = useRouter();
  const params = useParams();
  const locale = (params?.locale as string) || 'kn';
  const isKn = locale === 'kn';

  const [loading, setLoading] = useState(true);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    async function checkRecoverySession() {
      try {
        const supabase = createClient();
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (userError || !user) {
          router.replace(`/${locale}/login?error=recovery_required`);
          return;
        }

        setUserEmail(user.email || null);
      } catch {
        router.replace(`/${locale}/login?error=recovery_required`);
      } finally {
        setLoading(false);
      }
    }

    checkRecoverySession();
  }, [router, locale]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!newPassword || newPassword.length < 8) {
      setError(
        isKn
          ? 'ಪಾಸ್‌ವರ್ಡ್ ಕನಿಷ್ಠ 8 ಅಕ್ಷರಗಳನ್ನು ಹೊಂದಿರಬೇಕು.'
          : 'Password must be at least 8 characters long.'
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setError(
        isKn
          ? 'ಪಾಸ್‌ವರ್ಡ್‌ಗಳು ಹೊಂದಿಕೆಯಾಗುತ್ತಿಲ್ಲ.'
          : 'Passwords do not match.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await completePasswordUpdateAction(newPassword);

      if (!res.success) {
        const fallbackMsg = isKn
          ? 'ಪಾಸ್‌ವರ್ಡ್ ನವೀಕರಣ ವಿಫಲವಾಗಿದೆ.'
          : 'Failed to update password.';
        setError(res.error || fallbackMsg);

        if (res.requireReauth) {
          // Safe recovery path: Credentials were updated, redirect to fresh sign-in
          setTimeout(() => {
            window.location.href = `/${locale}/login?message=password_updated_reauth`;
          }, 2500);
        } else {
          setSubmitting(false);
        }
        return;
      }

      setSuccess(true);
      router.refresh();
      // Ensure full page reload so refreshed session cookies are dispatched across all layout boundaries
      setTimeout(() => {
        window.location.href = `/${locale}/admin/dashboard`;
      }, 1500);
    } catch (err: any) {
      setError(err?.message || (isKn ? 'ಪಾಸ್‌ವರ್ಡ್ ನವೀಕರಣ ವಿಫಲವಾಗಿದೆ.' : 'Failed to update password.'));
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="bg-white rounded-2xl shadow-xl p-8 border border-gray-100 max-w-md w-full text-center">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-primary-500 border-t-transparent mb-4"></div>
        <p className="text-gray-500 text-sm">
          {isKn ? 'ಸೆಷನ್ ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ...' : 'Verifying recovery session...'}
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl shadow-xl p-8 border border-gray-100 max-w-md w-full">
      <div className="text-center mb-6">
        <div className="inline-flex items-center justify-center w-12 h-12 bg-primary-50 rounded-full text-primary-600 mb-3">
          <svg
            className="w-6 h-6"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
            />
          </svg>
        </div>
        <h2 className="text-2xl font-bold text-gray-900">
          {isKn ? 'ಹೊಸ ಪಾಸ್‌ವರ್ಡ್ ಹೊಂದಿಸಿ' : 'Set New Password'}
        </h2>
        <p className="text-sm text-gray-500 mt-1">
          {isKn
            ? 'ನಿಮ್ಮ ಖಾತೆಗಾಗಿ ಸುರಕ್ಷಿತ ಹೊಸ ಪಾಸ್‌ವರ್ಡ್ ಅನ್ನು ರಚಿಸಿ.'
            : 'Create a secure new password for your account.'}
        </p>
        {userEmail && (
          <p className="text-xs text-primary-600 font-mono mt-1">
            {userEmail}
          </p>
        )}
      </div>

      {error && (
        <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm flex items-start gap-2">
          <svg
            className="w-5 h-5 text-red-500 shrink-0 mt-0.5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="mb-4 bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-sm flex items-start gap-2">
          <svg
            className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M5 13l4 4L19 7"
            />
          </svg>
          <div>
            <p className="font-semibold">
              {isKn ? 'ಪಾಸ್‌ವರ್ಡ್ ನವೀಕರಿಸಲಾಗಿದೆ!' : 'Password Updated!'}
            </p>
            <p className="text-xs mt-0.5">
              {isKn
                ? 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ಗೆ ಮರುನಿರ್ದೇಶಿಸಲಾಗುತ್ತಿದೆ...'
                : 'Redirecting to dashboard...'}
            </p>
          </div>
        </div>
      )}

      {!success && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-700 mb-1">
              {isKn ? 'ಹೊಸ ಪಾಸ್‌ವರ್ಡ್' : 'New Password'}
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={isKn ? 'ಕನಿಷ್ಠ 8 ಅಕ್ಷರಗಳು' : 'Minimum 8 characters'}
                className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:bg-white pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs font-medium"
              >
                {showPassword ? (isKn ? 'ಮರೆಮಾಡಿ' : 'Hide') : (isKn ? 'ತೋರಿಸಿ' : 'Show')}
              </button>
            </div>
            <p className="text-[11px] text-gray-400 mt-1">
              {isKn
                ? 'ಕನಿಷ್ಠ 8 ಅಕ್ಷರಗಳು, ಅಕ್ಷರ ಮತ್ತು ಸಂಖ್ಯೆಗಳ ಮಿಶ್ರಣ ಶಿಫಾರಸು ಮಾಡಲಾಗಿದೆ'
                : 'Minimum 8 characters, mix of letters and numbers recommended'}
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-700 mb-1">
              {isKn ? 'ಹೊಸ ಪಾಸ್‌ವರ್ಡ್ ದೃಢೀಕರಿಸಿ' : 'Confirm New Password'}
            </label>
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder={isKn ? 'ಪಾಸ್‌ವರ್ಡ್ ಮರುನಮೂದಿಸಿ' : 'Re-enter password'}
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:bg-white"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 bg-primary-600 hover:bg-primary-700 disabled:bg-primary-300 text-white rounded-xl font-bold text-sm shadow-md shadow-primary-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            {submitting ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>{isKn ? 'ನವೀಕರಿಸಲಾಗುತ್ತಿದೆ...' : 'Updating...'}</span>
              </>
            ) : (
              <span>{isKn ? 'ಪಾಸ್‌ವರ್ಡ್ ಉಳಿಸಿ' : 'Save New Password'}</span>
            )}
          </button>
        </form>
      )}
    </div>
  );
}
