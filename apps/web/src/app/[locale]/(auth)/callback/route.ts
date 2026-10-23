import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';

const VALID_EMAIL_OTP_TYPES: readonly EmailOtpType[] = [
  'recovery',
  'invite',
  'email',
  'magiclink',
  'signup',
  'email_change',
] as const;

function getSafeRedirectPath(raw: string | null): string {
  if (!raw || typeof raw !== 'string') return '/admin/dashboard';
  const trimmed = raw.trim();
  // Reject CRLF, control characters, or embedded null bytes to prevent response splitting / header injection
  if (/[\x00-\x1f\x7f]/.test(trimmed)) {
    return '/admin/dashboard';
  }
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    trimmed.includes('\\') ||
    trimmed.includes('@')
  ) {
    return '/admin/dashboard';
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return '/admin/dashboard';
  }
  return trimmed;
}

function buildLocaleRedirectUrl(
  origin: string,
  path: string,
  locale: string,
  queryParams?: Record<string, string>
): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  // Avoid duplicate locale prefixes if path already starts with /en or /kn
  let targetPath = cleanPath;
  if (locale === 'en') {
    if (!cleanPath.startsWith('/en/') && cleanPath !== '/en') {
      targetPath = `/en${cleanPath}`;
    }
  } else {
    // Default locale (kn) with 'as-needed' uses unprefixed paths
    if (cleanPath.startsWith('/kn/')) {
      targetPath = cleanPath.substring(3);
    } else if (cleanPath === '/kn') {
      targetPath = '/';
    }
  }

  const url = new URL(targetPath, origin);
  if (queryParams) {
    Object.entries(queryParams).forEach(([k, v]) => {
      url.searchParams.set(k, v);
    });
  }
  return url.toString();
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ locale: string }> }
) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const typeParam = searchParams.get('type') as EmailOtpType | null;
  const safeNext = getSafeRedirectPath(searchParams.get('next'));

  let locale = 'kn';
  try {
    const p = await params;
    if (p?.locale === 'en' || p?.locale === 'kn') {
      locale = p.locale;
    }
  } catch {
    // Fall back to default 'kn'
  }

  const supabase = await createClient();

  // 1. PKCE Code Exchange flow
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // If code was for password recovery, route to update-password
      const target = safeNext.includes('update-password')
        ? '/admin/update-password'
        : safeNext;
      return NextResponse.redirect(buildLocaleRedirectUrl(origin, target, locale));
    }
    return NextResponse.redirect(
      buildLocaleRedirectUrl(origin, '/login', locale, { error: 'auth_failed' })
    );
  }

  // 2. Token Hash OTP Verification flow (Recovery, Invite, etc.)
  if (tokenHash && typeParam) {
    if (!VALID_EMAIL_OTP_TYPES.includes(typeParam)) {
      return NextResponse.redirect(
        buildLocaleRedirectUrl(origin, '/login', locale, { error: 'invalid_link' })
      );
    }

    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: typeParam,
    });

    if (!error) {
      if (typeParam === 'recovery' || typeParam === 'invite') {
        return NextResponse.redirect(
          buildLocaleRedirectUrl(origin, '/admin/update-password', locale)
        );
      }
      return NextResponse.redirect(
        buildLocaleRedirectUrl(origin, safeNext, locale)
      );
    }

    // Distinguish expired vs invalid
    const msg = error.message.toLowerCase();
    const isExpired =
      msg.includes('expired') ||
      msg.includes('already used') ||
      msg.includes('token has expired');

    return NextResponse.redirect(
      buildLocaleRedirectUrl(origin, '/login', locale, {
        error: isExpired ? 'recovery_expired' : 'auth_failed',
      })
    );
  }

  // 3. Fallback: Missing required authentication parameters
  return NextResponse.redirect(
    buildLocaleRedirectUrl(origin, '/login', locale, { error: 'invalid_link' })
  );
}
