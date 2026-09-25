import { NextRequest, NextResponse } from 'next/server';
import { requireStaffUser } from '@/lib/cms/auth';
import { createSocialAdminClient } from '@/lib/social/admin-client';
import { claimForImmediatePublish, finalizePublished, finalizeFailed } from '@/lib/social/social-service';
import { getSocialProvider } from '@/lib/social/provider';
import { decryptCredentials } from '@/lib/social/crypto';
import { PERMISSIONS } from '@vartha/shared';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await requireStaffUser();
    if (!staff.hasPermission(PERMISSIONS.SOCIAL_POST_PUBLISH)) {
      return NextResponse.json({ error: 'Forbidden: requires social.post.publish' }, { status: 403 });
    }

    const { id: postId } = await params;
    const admin = createSocialAdminClient();

    // Claim for immediate publish (validates APPROVED status, generates claim UUID)
    const claimed = await claimForImmediatePublish(admin, postId) as any;

    // Fetch credentials
    const { data: credRow } = await admin
      .from('social_account_credentials')
      .select('encrypted_credentials')
      .eq('social_account_id', claimed.social_account_id)
      .single();

    if (!credRow) {
      await finalizeFailed(admin, claimed.post_id, claimed.claim_id, 'NO_CREDENTIALS', 'No credentials found');
      return NextResponse.json({ error: 'No credentials configured for this account' }, { status: 422 });
    }

    const credentials = JSON.parse(decryptCredentials(credRow.encrypted_credentials));
    const { data: accountRow } = await admin
      .from('social_accounts')
      .select('platform')
      .eq('id', claimed.social_account_id)
      .single();

    const provider = getSocialProvider((accountRow?.platform ?? 'facebook') as any);

    try {
      const result = await provider.publishPost(claimed, credentials);
      if (result.success) {
        await finalizePublished(admin, claimed.post_id, claimed.claim_id, result.externalPostId ?? '', result.externalUrl ?? '');
        await admin.rpc('log_audit_event', {
          p_event_type: 'SOCIAL_POST_PUBLISHED',
          p_entity_type: 'social_posts',
          p_entity_id: postId,
          p_actor_id: staff.user.id,
          p_metadata: { externalPostId: result.externalPostId },
        } as any).maybeSingle();
        return NextResponse.json({ success: true, externalUrl: result.externalUrl });
      } else {
        await finalizeFailed(admin, claimed.post_id, claimed.claim_id, 'PUBLISH_FAILED', 'Provider returned failure');
        return NextResponse.json({ error: 'Publishing failed' }, { status: 502 });
      }
    } catch (publishErr: any) {
      await finalizeFailed(admin, claimed.post_id, claimed.claim_id, 'PUBLISH_ERROR', publishErr.message?.substring(0, 200) ?? 'Unknown error');
      throw publishErr;
    }
  } catch (error: any) {
    console.error('Immediate publish error:', error);
    return NextResponse.json({ error: error.message ?? 'Internal error' }, { status: 500 });
  }
}
