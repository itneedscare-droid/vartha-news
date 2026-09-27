'use client';

import React, { useState, useEffect, use } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

interface MfaPageProps {
  params: Promise<{ locale: string }>;
}

export default function MfaVerificationPage({ params }: MfaPageProps) {
  const { locale } = use(params);
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<'enroll' | 'challenge' | 'verified' | 'error'>('enroll');
  const [factorId, setFactorId] = useState<string>('');
  const [qrCode, setQrCode] = useState<string>('');
  const [secret, setSecret] = useState<string>('');
  const [mfaCode, setMfaCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function initMfa() {
      setError(null);
      setLoading(true);
      const supabase = createClient();

      try {
        // 1. Inspect current assurance level
        const { data: aalData, error: aalError } =
          await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

        if (aalError) {
          throw aalError;
        }

        // If session is already verified at AAL2, proceed to dashboard with clean layout mount
        if (aalData?.currentLevel === 'aal2') {
          window.location.replace(`/${locale}/admin/dashboard`);
          return;
        }

        // 2. Query registered MFA factors
        const { data: factorsData, error: factorsError } =
          await supabase.auth.mfa.listFactors();

        if (factorsError) {
          throw factorsError;
        }

        const allFactors = factorsData?.all || [];
        const verifiedTotp = factorsData?.totp || [];
        const unverifiedFactors = allFactors.filter((f) => (f.status as string) === 'unverified');

        if (verifiedTotp.length > 0) {
          // EXISTING VERIFIED FACTOR -> CHALLENGE MODE
          if (isMounted) {
            setFactorId(verifiedTotp[0].id);
            setMode('challenge');
            setLoading(false);
          }
        } else {
          // NO VERIFIED FACTOR -> ENROLLMENT MODE
          // Clean up any stale abandoned unverified factors to avoid accumulation
          for (const unf of unverifiedFactors) {
            try {
              await supabase.auth.mfa.unenroll({ factorId: unf.id });
            } catch {
              // Non-blocking cleanup
            }
          }

          // Enroll a new TOTP factor
          const { data: enrollData, error: enrollError } =
            await supabase.auth.mfa.enroll({
              factorType: 'totp',
              issuer: 'Vartha',
              friendlyName: 'Newsroom TOTP',
            });

          if (enrollError || !enrollData) {
            throw new Error(enrollError?.message || 'Failed to initialize MFA enrollment');
          }

          if (isMounted) {
            setFactorId(enrollData.id);
            setQrCode(enrollData.totp.qr_code);
            setSecret(enrollData.totp.secret);
            setMode('enroll');
            setLoading(false);
          }
        }
      } catch (err: any) {
        if (isMounted) {
          setError(err.message || 'Failed to initialize MFA session');
          setMode('error');
          setLoading(false);
        }
      }
    }

    initMfa();

    return () => {
      isMounted = false;
    };
  }, [locale, router]);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    if (!mfaCode || mfaCode.length < 6 || !factorId) return;

    setVerifying(true);
    setError(null);
    const supabase = createClient();

    try {
      // Execute real Supabase challenge & verification
      const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({
        factorId,
        code: mfaCode.trim(),
      });

      if (verifyError) {
        throw verifyError;
      }

      // Verify that the current assurance level has indeed reached AAL2
      const { data: aalCheck, error: aalCheckError } =
        await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

      if (aalCheckError || aalCheck?.currentLevel !== 'aal2') {
        throw new Error(
          locale === 'kn'
            ? 'ದ್ವಿಮುಖ ದೃಢೀಕರಣ ಅಸಂಪೂರ್ಣವಾಗಿದೆ. ದಯವಿಟ್ಟು ಪುನಃ ಪ್ರಯತ್ನಿಸಿ.'
            : 'MFA verification incomplete. Please try again.'
        );
      }

      setMode('verified');
      router.refresh();

      // Cleanly transition to dashboard with full document remount to initialize CMS layout (AdminSidebar & AdminHeader)
      setTimeout(() => {
        window.location.replace(`/${locale}/admin/dashboard`);
      }, 500);
    } catch (err: any) {
      setError(
        locale === 'kn'
          ? 'ಅಮಾನ್ಯ ಅಥವಾ ಅವಧಿ ಮೀರಿದ ಭದ್ರತಾ ಕೋಡ್. ದಯವಿಟ್ಟು ಪುನಃ ಪ್ರಯತ್ನಿಸಿ.'
          : err.message || 'Invalid security code. Please check your authenticator app and try again.'
      );
      setVerifying(false);
    }
  }

  function handleCopySecret() {
    if (!secret) return;
    navigator.clipboard.writeText(secret);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (loading) {
    return (
      <div className="w-full max-w-md bg-white p-8 rounded-2xl border border-gray-200 shadow-sm text-center space-y-4">
        <div className="w-10 h-10 border-4 border-primary-500 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-sm font-medium text-gray-600">
          {locale === 'kn' ? 'MFA ಸ್ಥಿತಿಯನ್ನು ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ...' : 'Checking MFA status...'}
        </p>
      </div>
    );
  }

  if (mode === 'verified') {
    return (
      <div className="w-full max-w-md bg-white p-8 rounded-2xl border border-gray-200 shadow-sm text-center space-y-4">
        <div className="w-12 h-12 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h2 className="text-xl font-bold text-gray-900">
          {locale === 'kn' ? 'ದ್ವಿಮುಖ ದೃಢೀಕರಣ ಯಶಸ್ವಿಯಾಗಿದೆ' : 'MFA Verified Successfully'}
        </h2>
        <p className="text-xs text-gray-500">
          {locale === 'kn'
            ? 'ಸುದ್ದಿಮನೆ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ಗೆ ಮರುನಿರ್ದೇಶಿಸಲಾಗುತ್ತಿದೆ...'
            : 'Redirecting to newsroom dashboard...'}
        </p>
      </div>
    );
  }

  if (mode === 'error') {
    return (
      <div className="w-full max-w-md bg-white p-8 rounded-2xl border border-gray-200 shadow-sm text-center space-y-4">
        <div className="w-12 h-12 bg-red-100 text-red-700 rounded-full flex items-center justify-center mx-auto">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </div>
        <h2 className="text-xl font-bold text-gray-900">
          {locale === 'kn' ? 'MFA ದೋಷ ಸಂಭವಿಸಿದೆ' : 'MFA Error'}
        </h2>
        <p className="text-xs text-red-600 font-medium">{error}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="px-4 py-2 bg-primary-600 text-white rounded-lg text-xs font-bold hover:bg-primary-700 transition-colors"
        >
          {locale === 'kn' ? 'ಪುನಃ ಪ್ರಯತ್ನಿಸಿ' : 'Retry'}
        </button>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md bg-white p-8 rounded-2xl border border-gray-200 shadow-sm space-y-6">
      <div className="text-center">
        <div className="w-12 h-12 bg-primary-100 text-primary-700 rounded-full flex items-center justify-center mx-auto mb-3">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
            />
          </svg>
        </div>
        <h2 className="text-xl font-bold text-gray-900">
          {locale === 'kn'
            ? mode === 'enroll'
              ? 'ದ್ವಿಮುಖ ದೃಢೀಕರಣ ಜೋಡಣೆ (MFA Setup)'
              : 'ದ್ವಿಮುಖ ದೃಢೀಕರಣ (MFA Challenge)'
            : mode === 'enroll'
            ? 'Two-Factor Authentication Setup'
            : 'Two-Factor Authentication'}
        </h2>
        <p className="text-xs text-gray-500 mt-1">
          {locale === 'kn'
            ? 'ಮುಖ್ಯ ಸಂಪಾದಕರು ಮತ್ತು ಸಂಪಾದಕರಿಗೆ MFA ಕಡ್ಡಾಯವಾಗಿದೆ.'
            : 'MFA is mandatory for Editors and Chief Editors.'}
        </p>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700">
          {error}
        </div>
      )}

      {mode === 'enroll' && (
        <div className="space-y-4">
          <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-800 space-y-1">
            <p className="font-bold">
              {locale === 'kn'
                ? '1. ಗೂಗಲ್ ಅಥೆಂಟಿಕೇಟರ್ ಮೂಲಕ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ:'
                : '1. Scan with Google Authenticator:'}
            </p>
            <p className="text-gray-600">
              {locale === 'kn'
                ? 'Google Authenticator, Microsoft Authenticator ಅಥವಾ 1Password ನಲ್ಲಿ ಈ QR ಕೋಡ್ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ.'
                : 'Scan this QR code using Google Authenticator, Microsoft Authenticator, or 1Password.'}
            </p>
          </div>

          {qrCode && (
            <div className="flex justify-center p-3 bg-white rounded-xl border border-gray-200">
              {/* Native SVG QR code provided directly by Supabase Auth */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrCode}
                alt="TOTP MFA QR Code"
                className="w-48 h-48 rounded-lg"
              />
            </div>
          )}

          {secret && (
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-gray-600">
                {locale === 'kn' ? 'ಹಸ್ತಚಾಲಿತ ಕೀ (Manual Key):' : 'Manual Setup Key:'}
              </label>
              <div className="flex items-center space-x-2">
                <input
                  type="text"
                  readOnly
                  value={secret}
                  className="flex-1 text-xs font-mono bg-gray-50 border border-gray-300 rounded-lg p-2 text-gray-800 select-all"
                />
                <button
                  type="button"
                  onClick={handleCopySecret}
                  className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold rounded-lg transition-colors"
                >
                  {copied
                    ? locale === 'kn'
                      ? 'ನಕಲಿಸಲಾಗಿದೆ!'
                      : 'Copied!'
                    : locale === 'kn'
                    ? 'ನಕಲಿಸಿ'
                    : 'Copy'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {mode === 'challenge' && (
        <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-600">
          {locale === 'kn'
            ? 'ನಿಮ್ಮ Authenticator ಅಪ್ಲಿಕೇಶನ್‌ನಲ್ಲಿ ತೋರಿಸುವ 6-ಅಂಕಿಯ ಕೋಡ್ ಅನ್ನು ನಮೂದಿಸಿ.'
            : 'Enter the 6-digit verification code from your authenticator app.'}
        </div>
      )}

      <form onSubmit={handleVerify} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">
            {locale === 'kn' ? '6 ಅಂಕಿಯ ಭದ್ರತಾ ಕೋಡ್ ನಮೂದಿಸಿ' : 'Enter 6-Digit Security Code'}
          </label>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={6}
            value={mfaCode}
            onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
            placeholder="123456"
            className="w-full text-center tracking-widest text-2xl font-mono p-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none"
            required
            autoComplete="one-time-code"
          />
        </div>

        <button
          type="submit"
          disabled={verifying || mfaCode.length < 6}
          className="w-full py-2.5 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition-colors shadow-xs"
        >
          {verifying
            ? locale === 'kn'
              ? 'ದೃಢೀಕರಿಸಲಾಗುತ್ತಿದೆ...'
              : 'Verifying...'
            : locale === 'kn'
            ? 'ದೃಢೀಕರಿಸಿ ಮತ್ತು ಮುಂದುವರಿಯಿರಿ'
            : 'Verify & Continue'}
        </button>
      </form>
    </div>
  );
}
