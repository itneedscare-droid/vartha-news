import { NextRequest, NextResponse } from 'next/server';
import { requireStaffUser } from '@/lib/cms/auth';
import { createSocialAdminClient } from '@/lib/social/admin-client';
import { getSocialProvider } from '@/lib/social/provider';
import { randomBytes, createHash } from 'crypto';
import { PERMISSIONS } from '@vartha/shared';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ platform: string }> }
) {
  try {
    const staff = await requireStaffUser();
    if (!staff.hasPermission(PERMISSIONS.SOCIAL_ACCOUNT_CONNECT)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { platform } = await params;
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

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || request.nextUrl.origin;
    const redirectUri = `${baseUrl}/api/social/oauth/${platform}/callback`;
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    const { error } = await admin
      .from('oauth_states')
      .insert({
        state,
        platform,
        user_id: staff.user.id,
        redirect_uri: redirectUri,
        code_verifier: codeVerifier,
        expires_at: expiresAt,
      });

    if (error) {
      return NextResponse.json({ error: 'Failed to store OAuth state' }, { status: 500 });
    }

    const authUrl = await provider.getAuthorizationUrl(state, redirectUri, codeChallenge ?? undefined);
    return NextResponse.redirect(authUrl);
  } catch (error) {
    console.error('OAuth start error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
