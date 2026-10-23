'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { requestPasswordRecoveryAction } from '@/lib/cms/users';
import { useRouter, useSearchParams, useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSuccessMessage, setResetSuccessMessage] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [branding, setBranding] = useState<{ site_name_kn: string; site_name_en: string; logo_url: string }>({
    site_name_kn: 'ವಾರ್ತಾ',
    site_name_en: 'Vartha',
    logo_url: '',
  });
  const router = useRouter();
  const searchParams = useSearchParams();
  const params = useParams();
  const locale = (params?.locale as string) || 'kn';
  const t = useTranslations('auth');

  useEffect(() => {
    const errorParam = searchParams.get('error');
    if (errorParam === 'auth_failed') {
      setError(
        locale === 'kn'
          ? 'ದೃಢೀಕರಣ ವಿಫಲವಾಗಿದೆ. ದಯವಿಟ್ಟು ಮತ್ತೊಮ್ಮೆ ಪ್ರಯತ್ನಿಸಿ.'
          : 'Authentication failed. Please try again.'
      );
    } else if (errorParam === 'recovery_expired') {
      setError(
        locale === 'kn'
          ? 'ಪಾಸ್‌ವರ್ಡ್ ಮರುಹೊಂದಿಸುವ ಲಿಂಕ್ ಅವಧಿ ಮೀರಿದೆ ಅಥವಾ ಈಗಾಗಲೇ ಬಳಸಲಾಗಿದೆ. ದಯವಿಟ್ಟು ಹೊಸ ಲಿಂಕ್ ಅನ್ನು ವಿನಂತಿಸಿ.'
          : 'Password reset link has expired or has already been used. Please request a new link.'
      );
    } else if (errorParam === 'invalid_link') {
      setError(
        locale === 'kn'
          ? 'ಅಮಾನ್ಯ ಅಥವಾ ತಪ್ಪಾದ ದೃಢೀಕರಣ ಲಿಂಕ್. ದಯವಿಟ್ಟು ಹೊಸ ಲಿಂಕ್ ಅನ್ನು ವಿನಂತಿಸಿ.'
          : 'Invalid or malformed authentication link. Please request a new link.'
      );
    } else if (errorParam === 'recovery_required') {
      setError(
        locale === 'kn'
          ? 'ನಿಮ್ಮ ಪಾಸ್‌ವರ್ಡ್ ನವೀಕರಿಸಲು ಮಾನ್ಯವಾದ ಮರುಪ್ರಾಪ್ತಿ ಸೆಷನ್ ಅಗತ್ಯವಿದೆ.'
          : 'A valid recovery session is required to update your password.'
      );
    } else if (errorParam) {
      setError(errorParam);
    }

    const messageParam = searchParams.get('message');
    if (messageParam === 'password_updated_reauth') {
      setResetSuccessMessage(
        locale === 'kn'
          ? 'ಪಾಸ್‌ವರ್ಡ್ ಯಶಸ್ವಿಯಾಗಿ ನವೀಕರಿಸಲಾಗಿದೆ. ನಿಮ್ಮ ಹೊಸ ಪಾಸ್‌ವರ್ಡ್ ಬಳಸಿ ಲಾಗಿನ್ ಆಗಿ.'
          : 'Password updated successfully. Please log in with your new password.'
      );
    }
  }, [searchParams, locale]);

  useEffect(() => {
    async function loadPublicBranding() {
      try {
        const supabase = createClient();
        const { data } = await supabase
          .from('site_settings')
          .select('key, value')
          .in('key', ['site_name_kn', 'site_name_en', 'logo_url']);
        if (data && data.length > 0) {
          const map: Record<string, string> = {};
          data.forEach((r: any) => {
            map[r.key] = typeof r.value === 'string' ? r.value : String(r.value || '');
          });
          setBranding((prev) => ({ ...prev, ...map }));
        }
      } catch {
        // Fallback to defaults
      }
    }
    loadPublicBranding();
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const supabase = createClient();
    const { error: authError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (authError) {
      setError(authError.message);
      setLoading(false);
      return;
    }

    function getSafeRedirectUrl(raw: string | null): string {
      if (!raw || typeof raw !== 'string') return '/admin/dashboard';
      const trimmed = raw.trim();
      // Reject CRLF, control characters, or embedded null bytes to prevent response splitting / injection
      if (/[\x00-\x1f\x7f]/.test(trimmed)) {
        return '/admin/dashboard';
      }
      // Must be a relative path starting with / and not //, /\, or containing @ or backslashes
      if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\') || trimmed.includes('\\') || trimmed.includes('@')) {
        return '/admin/dashboard';
      }
      // Disallow scheme prefixes (javascript:, data:, etc.)
      if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
        return '/admin/dashboard';
      }
      return trimmed;
    }

    const targetRedirect = getSafeRedirectUrl(searchParams.get('redirectTo'));
    router.push(targetRedirect);
    router.refresh();
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    setResetSuccessMessage(null);
    setResetLoading(true);

    try {
      const res = await requestPasswordRecoveryAction(resetEmail);
      if (!res.success) {
        setResetError(res.error || 'Failed to request password reset');
      } else {
        setResetSuccessMessage(
          locale === 'kn'
            ? 'ಈ ಇಮೇಲ್‌ಗೆ ಸಕ್ರಿಯ ಸಿಬ್ಬಂದಿ ಖಾತೆ ಇದ್ದರೆ, ಪಾಸ್‌ವರ್ಡ್ ಮರುಹೊಂದಿಸುವ ಸೂಚನೆಗಳನ್ನು ಇಮೇಲ್ ಮಾಡಲಾಗಿದೆ. ದಯವಿಟ್ಟು ನಿಮ್ಮ ಇನ್‌ಬಾಕ್ಸ್ ಪರಿಶೀಲಿಸಿ.'
            : res.message || 'If an active staff account exists for this email, password recovery instructions have been sent.'
        );
      }
    } catch (err: any) {
      setResetError(err?.message || 'An unexpected error occurred');
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          {branding.logo_url ? (
            <div className="flex justify-center mb-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={branding.logo_url}
                alt={branding.site_name_kn || 'Vartha'}
                className="h-12 w-auto object-contain"
              />
            </div>
          ) : null}
          <h1 className="text-3xl font-bold text-primary-500 font-serif-kn">
            {branding.site_name_kn || 'ವಾರ್ತಾ'}
          </h1>
          <p className="text-gray-600 mt-1">{t('newsroom_login')}</p>
        </div>

        {showForgotPassword ? (
          <form onSubmit={handleRequestReset} className="bg-white rounded-lg shadow-md p-6 space-y-4">
            <div className="text-center mb-1">
              <h2 className="text-lg font-bold text-gray-900">
                {locale === 'kn' ? 'ಪಾಸ್‌ವರ್ಡ್ ಮರುಹೊಂದಿಸಿ' : 'Reset Password'}
              </h2>
              <p className="text-xs text-gray-500 mt-1">
                {locale === 'kn'
                  ? 'ನಿಮ್ಮ ನೋಂದಾಯಿತ ಇಮೇಲ್ ನಮೂದಿಸಿ, ಪಾಸ್‌ವರ್ಡ್ ಮರುಹೊಂದಿಸುವ ಲಿಂಕ್ ಕಳುಹಿಸಲಾಗುವುದು.'
                  : 'Enter your registered email and we will send you a password recovery link.'}
              </p>
            </div>

            {resetError && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded text-sm">
                {resetError}
              </div>
            )}

            {resetSuccessMessage && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded text-sm">
                {resetSuccessMessage}
              </div>
            )}

            {!resetSuccessMessage && (
              <>
                <div>
                  <label htmlFor="resetEmail" className="block text-sm font-medium text-gray-700 mb-1">
                    {t('email')}
                  </label>
                  <input
                    id="resetEmail"
                    type="email"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
                    placeholder={t('email_placeholder')}
                  />
                </div>

                <button
                  type="submit"
                  disabled={resetLoading}
                  className="w-full bg-primary-500 text-white py-2 px-4 rounded-md hover:bg-primary-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium text-sm cursor-pointer"
                >
                  {resetLoading
                    ? (locale === 'kn' ? 'ಕಳುಹಿಸಲಾಗುತ್ತಿದೆ...' : 'Sending...')
                    : (locale === 'kn' ? 'ಮರುಪ್ರಾಪ್ತಿ ಲಿಂಕ್ ಕಳುಹಿಸಿ' : 'Send Recovery Link')}
                </button>
              </>
            )}

            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowForgotPassword(false);
                  setResetError(null);
                  setResetSuccessMessage(null);
                }}
                className="text-xs text-primary-600 hover:text-primary-800 hover:underline cursor-pointer"
              >
                {locale === 'kn' ? '← ಲಾಗಿನ್‌ಗೆ ಹಿಂತಿರುಗಿ' : '← Back to Sign In'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="bg-white rounded-lg shadow-md p-6 space-y-4">
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded text-sm">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                {t('email')}
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
                placeholder={t('email_placeholder')}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="password" className="block text-sm font-medium text-gray-700">
                  {t('password')}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setResetEmail(email);
                    setResetError(null);
                    setResetSuccessMessage(null);
                    setShowForgotPassword(true);
                  }}
                  className="text-xs text-primary-600 hover:text-primary-800 hover:underline cursor-pointer"
                >
                  {locale === 'kn' ? 'ಪಾಸ್‌ವರ್ಡ್ ಮರೆತಿರುವಿರಾ?' : 'Forgot password?'}
                </button>
              </div>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-primary-500 text-white py-2 px-4 rounded-md hover:bg-primary-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium cursor-pointer"
            >
              {loading ? t('signing_in') : t('sign_in')}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
