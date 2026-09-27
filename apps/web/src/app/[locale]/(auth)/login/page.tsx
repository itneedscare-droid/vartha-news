'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [branding, setBranding] = useState<{ site_name_kn: string; site_name_en: string; logo_url: string }>({
    site_name_kn: 'ವಾರ್ತಾ',
    site_name_en: 'Vartha',
    logo_url: '',
  });
  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useTranslations('auth');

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
            <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">
              {t('password')}
            </label>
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
            className="w-full bg-primary-500 text-white py-2 px-4 rounded-md hover:bg-primary-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium"
          >
            {loading ? t('signing_in') : t('sign_in')}
          </button>
        </form>
      </div>
    </main>
  );
}
