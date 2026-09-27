import { NextRequest, NextResponse } from 'next/server';
import { requireStaffUser } from '@/lib/cms/auth';
import { createSocialAdminClient } from '@/lib/social/admin-client';
import { getSocialProvider } from '@/lib/social/provider';
import { encryptCredentials } from '@/lib/social/crypto';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ platform: string }> }
) {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || request.nextUrl.origin;

  try {
    const staff = await requireStaffUser();
    const { platform } = await params;
    const url = new URL(request.url);
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    const errorParam = url.searchParams.get('error');

    if (errorParam) {
      const errorDesc = url.searchParams.get('error_description') || errorParam;
      return NextResponse.redirect(`${baseUrl}/admin/social?tab=accounts&error=${encodeURIComponent(errorDesc)}`);
    }
    if (!code || !state) {
      return NextResponse.redirect(`${baseUrl}/admin/social?tab=accounts&error=${encodeURIComponent('Missing OAuth authorization code or state parameter')}`);
    }

    const admin = createSocialAdminClient();

    // Validate state (single-use, unexpired, correct user/platform)
    const { data: oauthState, error: stateError } = await admin
      .from('oauth_states')
      .select('*')
      .eq('state', state)
      .eq('platform', platform)
      .eq('user_id', staff.user.id)
      .is('used_at', null)
      .gt('expires_at', new Date().toISOString())
      .single();

    if (stateError || !oauthState) {
      return NextResponse.redirect(`${baseUrl}/admin/social?tab=accounts&error=${encodeURIComponent('OAuth session expired or verification state was invalid. Please try connecting again.')}`);
    }

    // Mark state as used (atomic)
    await admin
      .from('oauth_states')
      .update({ used_at: new Date().toISOString() })
      .eq('state', state);

    const provider = getSocialProvider(platform as any);
    const redirectUri = `${baseUrl}/api/social/oauth/${platform}/callback`;
    const result = await provider.handleOAuthCallback(code, redirectUri, oauthState.code_verifier ?? undefined);

    // Encrypt credentials
    const encrypted = encryptCredentials(JSON.stringify(result.credentials));

    // Upsert social account
    const { data: account, error: accountError } = await admin
      .from('social_accounts')
      .upsert({
        platform: platform as any,
        account_type: result.accountInfo.platform === 'facebook' ? 'facebook_page' :
                      result.accountInfo.platform === 'instagram' ? 'instagram_business' :
                      result.accountInfo.platform === 'x' ? 'x_user' : 'youtube_channel',
        external_account_id: result.accountInfo.externalAccountId,
        display_name: result.accountInfo.displayName,
        username: result.accountInfo.username ?? null,
        status: 'ACTIVE',
        provider: platform,
        connected_by: staff.user.id,
      }, { onConflict: 'platform,external_account_id' })
      .select('id')
      .single();

    if (accountError || !account) {
      return NextResponse.redirect(`${baseUrl}/admin/social?tab=accounts&error=${encodeURIComponent('Failed to save connected social account')}`);
    }

    // Upsert credentials
    await admin
      .from('social_account_credentials')
      .upsert({
        social_account_id: account.id,
        encrypted_credentials: encrypted,
        key_version: process.env.SOCIAL_CURRENT_ENCRYPTION_KEY_VERSION ?? 'v1',
      }, { onConflict: 'social_account_id' });

    // Log audit event
    await admin.rpc('log_audit_event', {
      p_event_type: 'SOCIAL_ACCOUNT_CONNECTED',
      p_entity_type: 'social_accounts',
      p_entity_id: account.id,
      p_actor_id: staff.user.id,
      p_metadata: { platform, displayName: result.accountInfo.displayName },
    } as any).maybeSingle();

    return NextResponse.redirect(`${baseUrl}/admin/social?tab=accounts&connected=true&platform=${platform}`);
  } catch (error: any) {
    console.error('OAuth callback error:', error);
    const errorMsg = error?.message || 'OAuth authentication failed. Please verify configuration and try again.';
    return NextResponse.redirect(`${baseUrl}/admin/social?tab=accounts&error=${encodeURIComponent(errorMsg)}`);
  }
}
