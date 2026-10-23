import createMiddleware from 'next-intl/middleware';
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { routing } from './i18n/routing';

const intlMiddleware = createMiddleware({
  ...routing,
  localeDetection: false,
});

/**
 * Builds the authoritative Content-Security-Policy header value.
 * Dynamically binds the per-request cryptographic nonce.
 */
function buildContentSecurityPolicy(nonce: string): string {
  const isDev = process.env.NODE_ENV !== 'production';
  const localSupabase = isDev ? ' http://localhost:54321 http://127.0.0.1:54321' : '';

  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://challenges.cloudflare.com`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https://*.supabase.co https://images.unsplash.com https://img.youtube.com https://i.ytimg.com${localSupabase}`,
    "font-src 'self' data:",
    `connect-src 'self' https://challenges.cloudflare.com https://*.supabase.co${localSupabase}`,
    "frame-src https://challenges.cloudflare.com https://www.youtube-nocookie.com https://www.youtube.com",
    `media-src 'self' https://*.supabase.co${localSupabase}`,
    "object-src 'none'",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
    "report-uri /api/security/csp-report",
  ];

  return directives.join('; ');
}

export async function middleware(request: NextRequest) {
  // 0. Generate unpredictable per-request cryptographic nonce for Content-Security-Policy
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const csp = buildContentSecurityPolicy(nonce);

  // Set x-nonce on incoming request headers for Server Components and Next.js script injector
  request.headers.set('x-nonce', nonce);

  const pathname = request.nextUrl.pathname;

  // Guarantee Kannada as the root site default:
  // Override any incoming NEXT_LOCALE cookie on the bare root domain ('/')
  // to ensure a saved English preference from /en never overrides Kannada as the root default.
  if (pathname === '/') {
    if (request.cookies.has('NEXT_LOCALE') && request.cookies.get('NEXT_LOCALE')?.value !== 'kn') {
      request.cookies.set('NEXT_LOCALE', 'kn');
    }
  }

  // 1. Handle Supabase auth session refresh
  const response = intlMiddleware(request);

  if (pathname === '/') {
    response.cookies.set('NEXT_LOCALE', 'kn', {
      path: '/',
      maxAge: 31536000,
      sameSite: 'lax',
    });
  }

  // Attach nonce and enforcing Content-Security-Policy headers to outgoing response
  response.headers.set('x-nonce', nonce);
  response.headers.set('Content-Security-Policy', csp);

  // Forward pathname in request and response headers so Server Components can inspect route
  request.headers.set('x-pathname', pathname);
  response.headers.set('x-pathname', pathname);

  // 2. Protect /admin routes and forward pathname for Server Components
  const isAdminRoute = pathname.includes('/admin');
  const isMfaRoute = pathname.includes('/admin/mfa');
  const isPasswordUpdateRoute = pathname.includes('/admin/update-password');

  if (isAdminRoute) {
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

    const createRedirectWithCsp = (url: URL) => {
      const redirectRes = NextResponse.redirect(url);
      redirectRes.headers.set('x-nonce', nonce);
      redirectRes.headers.set('Content-Security-Policy', csp);
      return redirectRes;
    };

    if (!user) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('redirectTo', pathname);
      return createRedirectWithCsp(loginUrl);
    }

    // 2a. Temporary password change enforcement
    // Security: Only trust server-controlled app_metadata (never client-writable user_metadata).
    // This MUST take precedence over MFA redirection so the user establishes permanent credentials first.
    const mustResetPassword = user.app_metadata?.must_reset_password === true;
    if (mustResetPassword) {
      if (!isPasswordUpdateRoute) {
        const segments = pathname.split('/').filter(Boolean);
        const locale = segments[0] === 'en' ? 'en' : 'kn';
        const updatePasswordUrl = new URL(`/${locale}/admin/update-password`, request.url);
        return createRedirectWithCsp(updatePasswordUrl);
      }
      return response;
    }

    // Role & MFA inspection
    // Security: Only trust app_metadata (server-set, immutable by client) or query authoritative profiles table.
    // NEVER trust user.user_metadata which is client-writable.
    let role = user.app_metadata?.role;
    if (!role) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();
      role = profile?.role;
    }

    const requiresMfa = role === 'editor' || role === 'chief_editor';

    if (requiresMfa) {
      const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      const isMfaVerified = aalData?.currentLevel === 'aal2';

      if (!isMfaVerified && !isMfaRoute && !isPasswordUpdateRoute) {
        // Redirect unverified Editor/Chief Editor to /admin/mfa
        const segments = pathname.split('/').filter(Boolean);
        const locale = segments[0] === 'en' ? 'en' : 'kn';
        const mfaUrl = new URL(`/${locale}/admin/mfa`, request.url);
        return createRedirectWithCsp(mfaUrl);
      }

      if (isMfaVerified && isMfaRoute) {
        // Redirect already-verified Editor/Chief Editor away from /admin/mfa
        const segments = pathname.split('/').filter(Boolean);
        const locale = segments[0] === 'en' ? 'en' : 'kn';
        const dashUrl = new URL(`/${locale}/admin/dashboard`, request.url);
        return createRedirectWithCsp(dashUrl);
      }
    } else if (isMfaRoute) {
      // Reporter visiting MFA route
      const segments = pathname.split('/').filter(Boolean);
      const locale = segments[0] === 'en' ? 'en' : 'kn';
      const dashUrl = new URL(`/${locale}/admin/dashboard`, request.url);
      return createRedirectWithCsp(dashUrl);
    }
  }

  return response;
}

export const config = {
  // Match all pathnames except static files, api routes, and _next
  matcher: ['/((?!api|_next|.*\\..*).*)'],
};
