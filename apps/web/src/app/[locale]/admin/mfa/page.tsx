'use client';

import React, { useState } from 'react';
import Link from 'next/link';

interface MfaPageProps {
  params: Promise<{ locale: string }>;
}

export default function MfaVerificationPage() {
  const [mfaCode, setMfaCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState(false);

  function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    if (!mfaCode || mfaCode.length < 6) return;

    setVerifying(true);
    // Simulate Supabase TOTP challenge verification
    setTimeout(() => {
      setVerifying(false);
      setVerified(true);
    }, 800);
  }

  return (
    <div className="max-w-md mx-auto py-12">
      <div className="bg-white p-8 rounded-2xl border border-gray-200 shadow-sm space-y-6">
        <div className="text-center">
          <div className="w-12 h-12 bg-primary-100 text-primary-700 rounded-full flex items-center justify-center mx-auto mb-3">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-gray-900">
            Multi-Factor Authentication (MFA)
          </h2>
          <p className="text-xs text-gray-500 mt-1">
            MFA is mandatory for Level 2 Editors and Level 3 Chief Editors. Enter the 6-digit TOTP code from your authenticator app.
          </p>
        </div>

        {verified ? (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-center space-y-3">
            <div className="text-emerald-800 font-bold text-sm">
              ✓ MFA Session Verified Successfully
            </div>
            <Link
              href="/admin/dashboard"
              className="inline-block px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-colors"
            >
              Continue to Newsroom Dashboard →
            </Link>
          </div>
        ) : (
          <form onSubmit={handleVerify} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                6-Digit Security Code
              </label>
              <input
                type="text"
                maxLength={6}
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                className="w-full text-center tracking-widest text-2xl font-mono p-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500"
                required
              />
            </div>

            <button
              type="submit"
              disabled={verifying || mfaCode.length < 6}
              className="w-full py-2.5 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition-colors shadow-xs"
            >
              {verifying ? 'Verifying Code...' : 'Verify MFA Session'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
