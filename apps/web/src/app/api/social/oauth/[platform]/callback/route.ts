import { NextRequest, NextResponse } from 'next/server';
import { requireStaffUser } from '@/lib/cms/auth';
import { createSocialAdminClient } from '@/lib/social/admin-client';
import { getSocialProvider } from '@/lib/social/provider';
import { encryptCredentials } from '@/lib/social/crypto';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ platform: string }> }
) {
  try {
    const staff = await requireStaffUser();
    const { platform } = await params;
    const url = new URL(request.url);
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    const errorParam = url.searchParams.get('error');

    if (errorParam) {
      return NextResponse.redirect(`${process.env.NEXT_PUBLIC_APP_URL}/admin/social?error=${errorParam}`);
    }
    if (!code || !state) {
      return NextResponse.redirect(`${process.env.NEXT_PUBLIC_APP_URL}/admin/social?error=missing_params`);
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
      return NextResponse.redirect(`${process.env.NEXT_PUBLIC_APP_URL}/admin/social?error=invalid_state`);
    }

    // Mark state as used (atomic)
    await admin
      .from('oauth_states')
      .update({ used_at: new Date().toISOString() })
      .eq('state', state);

    const provider = getSocialProvider(platform as any);
    const redirectUri = `${process.env.NEXT_PUBLIC_APP_URL}/api/social/oauth/${platform}/callback`;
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
      return NextResponse.redirect(`${process.env.NEXT_PUBLIC_APP_URL}/admin/social?error=account_save_failed`);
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
      p_action: 'SOCIAL_ACCOUNT_CONNECTED',
      p_actor_id: staff.user.id,
      p_resource_type: 'social_account',
      p_resource_id: account.id,
      p_metadata: { platform, displayName: result.accountInfo.displayName },
    } as any).maybeSingle();

    return NextResponse.redirect(`${process.env.NEXT_PUBLIC_APP_URL}/admin/social?connected=true`);
  } catch (error) {
    console.error('OAuth callback error:', error);
    return NextResponse.redirect(`${process.env.NEXT_PUBLIC_APP_URL}/admin/social?error=internal`);
  }
}
