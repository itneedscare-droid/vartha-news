import { NextRequest, NextResponse } from 'next/server';
import { requireStaffUser } from '@/lib/cms/auth';
import { createSocialAdminClient } from '@/lib/social/admin-client';
import { getSocialProvider, isProductionOrStagingEnvironment } from '@/lib/social/provider';
import { randomBytes, createHash } from 'crypto';
import { PERMISSIONS } from '@vartha/shared';

const SUPPORTED_PLATFORMS = ['facebook', 'instagram', 'x', 'youtube'] as const;
type SupportedPlatform = (typeof SUPPORTED_PLATFORMS)[number];

/**
 * Returns required environment variable names for a given social platform.
 */
function getPlatformRequiredEnvVars(platform: string): string[] {
  switch (platform) {
    case 'facebook':
    case 'instagram':
      return ['META_APP_ID', 'META_APP_SECRET'];
    case 'x':
      return ['X_CLIENT_ID', 'X_CLIENT_SECRET'];
    case 'youtube':
      return ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'];
    default:
      return [];
  }
}

/**
 * Validates whether the environment has all necessary configuration to connect
 * accounts for the given platform. In production/staging, missing credentials
 * return an actionable error instead of a generic 500.
 */
function validatePlatformConfiguration(platform: string): {
  valid: boolean;
  missing: string[];
  errorMessage?: string;
} {
  const isProd = isProductionOrStagingEnvironment();
  const missing: string[] = [];

  // In production / staging, verify OAuth credentials and encryption key ring
  if (isProd) {
    const requiredVars = getPlatformRequiredEnvVars(platform);
    for (const v of requiredVars) {
      if (!process.env[v]) {
        missing.push(v);
      }
    }

    if (!process.env.SOCIAL_ENCRYPTION_KEYS_JSON) {
      missing.push('SOCIAL_ENCRYPTION_KEYS_JSON');
    }
    if (!process.env.SOCIAL_CURRENT_ENCRYPTION_KEY_VERSION) {
      missing.push('SOCIAL_CURRENT_ENCRYPTION_KEY_VERSION');
    }
  }

  if (missing.length > 0) {
    const platformLabel =
      platform === 'x'
        ? 'X (Twitter)'
        : platform.charAt(0).toUpperCase() + platform.slice(1);
    const errorMessage = `Cannot connect ${platformLabel}: Required configuration is missing in environment settings (${missing.join(
      ', '
    )}). Please configure these environment variables in your deployment settings before linking accounts.`;
    return { valid: false, missing, errorMessage };
  }

  return { valid: true, missing: [] };
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ platform: string }> }
) {
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    request.nextUrl.origin;

  const isJsonRequest =
    request.headers.get('accept')?.includes('application/json') ||
    request.headers.get('content-type')?.includes('application/json');

  let platformName = '';

  try {
    const staff = await requireStaffUser();
    if (!staff.hasPermission(PERMISSIONS.SOCIAL_ACCOUNT_CONNECT)) {
      if (isJsonRequest) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const redirectUrl = new URL('/admin/social', baseUrl);
      redirectUrl.searchParams.set(
        'error',
        'Unauthorized: You do not have permission to connect social accounts.'
      );
      redirectUrl.searchParams.set('tab', 'accounts');
      return NextResponse.redirect(redirectUrl.toString());
    }

    const { platform } = await params;
    platformName = platform;

    if (!SUPPORTED_PLATFORMS.includes(platform as SupportedPlatform)) {
      const msg = `Unsupported social platform: ${platform}`;
      if (isJsonRequest) {
        return NextResponse.json({ error: 'unsupported_platform', message: msg }, { status: 400 });
      }
      const redirectUrl = new URL('/admin/social', baseUrl);
      redirectUrl.searchParams.set('error', msg);
      redirectUrl.searchParams.set('tab', 'accounts');
      return NextResponse.redirect(redirectUrl.toString());
    }

    // Check platform configuration and credentials before beginning OAuth flow
    const configCheck = validatePlatformConfiguration(platform);
    if (!configCheck.valid) {
      if (isJsonRequest) {
        return NextResponse.json(
          {
            error: 'configuration_missing',
            message: configCheck.errorMessage,
            missing: configCheck.missing,
            platform,
          },
          { status: 503 }
        );
      }

      const redirectUrl = new URL('/admin/social', baseUrl);
      redirectUrl.searchParams.set('error', configCheck.errorMessage!);
      redirectUrl.searchParams.set('platform', platform);
      redirectUrl.searchParams.set('tab', 'accounts');
      return NextResponse.redirect(redirectUrl.toString());
    }

    const admin = createSocialAdminClient();
    const provider = getSocialProvider(platform as any);

    // Generate CSRF state
    const state = randomBytes(32).toString('hex');

    // PKCE for X and YouTube
    let codeVerifier: string | null = null;
    let codeChallenge: string | null = null;
    if (platform === 'x' || platform === 'youtube') {
      codeVerifier = randomBytes(32).toString('base64url');
      codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
    }

    const redirectUri = `${baseUrl}/api/social/oauth/${platform}/callback`;
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    const { error: stateError } = await admin
      .from('oauth_states')
      .insert({
        state,
        platform,
        user_id: staff.user.id,
        redirect_uri: redirectUri,
        code_verifier: codeVerifier,
        expires_at: expiresAt,
      });

    if (stateError) {
      const msg = `Failed to store OAuth state: ${stateError.message}`;
      if (isJsonRequest) {
        return NextResponse.json({ error: msg }, { status: 500 });
      }
      const redirectUrl = new URL('/admin/social', baseUrl);
      redirectUrl.searchParams.set('error', msg);
      redirectUrl.searchParams.set('tab', 'accounts');
      return NextResponse.redirect(redirectUrl.toString());
    }

    const authUrl = await provider.getAuthorizationUrl(state, redirectUri, codeChallenge ?? undefined);
    return NextResponse.redirect(authUrl);
  } catch (error: any) {
    console.error('OAuth start error:', error);
    const errorMsg =
      error?.message ||
      'An unexpected error occurred while initiating social media account connection.';

    if (isJsonRequest) {
      return NextResponse.json(
        {
          error: 'oauth_start_failed',
          message: errorMsg,
          platform: platformName,
        },
        { status: 500 }
      );
    }

    const redirectUrl = new URL('/admin/social', baseUrl);
    redirectUrl.searchParams.set('error', errorMsg);
    if (platformName) {
      redirectUrl.searchParams.set('platform', platformName);
    }
    redirectUrl.searchParams.set('tab', 'accounts');
    return NextResponse.redirect(redirectUrl.toString());
  }
}
