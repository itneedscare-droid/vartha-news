import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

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

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const safeNext = getSafeRedirectPath(searchParams.get('next'));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${safeNext}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_failed`);
}
