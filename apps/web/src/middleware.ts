import createMiddleware from 'next-intl/middleware';
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { routing } from './i18n/routing';

const intlMiddleware = createMiddleware(routing);

export async function middleware(request: NextRequest) {
  // 1. Handle Supabase auth session refresh
  const response = intlMiddleware(request);

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: Array<{ name: string; value: string; options?: any }>) {
          cookiesToSet.forEach(({ name, value, options }) => {
            request.cookies.set(name, value);
            response.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  // Refresh session (important: use getUser, not getSession, for security)
  const { data: { user } } = await supabase.auth.getUser();

  // 2. Protect /admin routes and forward pathname for Server Components
  const pathname = request.nextUrl.pathname;
  const isAdminRoute = pathname.includes('/admin');
  const isMfaRoute = pathname.includes('/admin/mfa');

  // Forward pathname in request and response headers so Server Components can inspect route
  request.headers.set('x-pathname', pathname);
  response.headers.set('x-pathname', pathname);

  if (isAdminRoute) {
    if (!user) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('redirectTo', pathname);
      return NextResponse.redirect(loginUrl);
    }

    // Role & MFA inspection
    const role = user.app_metadata?.role;
    const requiresMfa = role === 'editor' || role === 'chief_editor';

    if (requiresMfa) {
      const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      const isMfaVerified = aalData?.currentLevel === 'aal2';

      if (!isMfaVerified && !isMfaRoute) {
        // Redirect unverified Editor/Chief Editor to /admin/mfa
        const segments = pathname.split('/').filter(Boolean);
        const locale = segments[0] === 'en' ? 'en' : 'kn';
        const mfaUrl = new URL(`/${locale}/admin/mfa`, request.url);
        return NextResponse.redirect(mfaUrl);
      }

      if (isMfaVerified && isMfaRoute) {
        // Redirect already-verified Editor/Chief Editor away from /admin/mfa
        const segments = pathname.split('/').filter(Boolean);
        const locale = segments[0] === 'en' ? 'en' : 'kn';
        const dashUrl = new URL(`/${locale}/admin/dashboard`, request.url);
        return NextResponse.redirect(dashUrl);
      }
    } else if (isMfaRoute) {
      // Reporter visiting MFA route
      const segments = pathname.split('/').filter(Boolean);
      const locale = segments[0] === 'en' ? 'en' : 'kn';
      const dashUrl = new URL(`/${locale}/admin/dashboard`, request.url);
      return NextResponse.redirect(dashUrl);
    }
  }

  return response;
}

export const config = {
  // Match all pathnames except static files, api routes, and _next
  matcher: ['/((?!api|_next|.*\\..*).*)'],
};
