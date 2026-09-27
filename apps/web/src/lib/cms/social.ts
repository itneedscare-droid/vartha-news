'use server';

import { requireStaffUser } from './auth';
import { createSocialAdminClient } from '@/lib/social/admin-client';
import { PERMISSIONS, ROLES } from '@vartha/shared';
import { revalidatePath } from 'next/cache';

export interface SocialAccountView {
  id: string;
  platform: 'facebook' | 'instagram' | 'x' | 'youtube';
  account_type: string;
  external_account_id: string;
  display_name: string;
  username: string | null;
  status: 'ACTIVE' | 'REAUTH_REQUIRED' | 'DISCONNECTED' | 'ERROR';
  provider: string;
  scopes: string[];
  token_expires_at: string | null;
  updated_at: string;
  disconnected_at: string | null;
  hasCredentials: boolean;
}

/**
 * Lists all connected social accounts with safe metadata (no tokens/secrets).
 */
export async function listConnectedSocialAccountsAction(): Promise<SocialAccountView[]> {
  const staff = await requireStaffUser();
  if (
    staff.role !== ROLES.CHIEF_EDITOR &&
    !staff.hasPermission(PERMISSIONS.SOCIAL_ACCOUNT_READ)
  ) {
    throw new Error('Unauthorized: Missing social account read permission');
  }

  const admin = createSocialAdminClient();
  const { data, error } = await admin
    .from('social_accounts')
    .select(`
      id,
      platform,
      account_type,
      external_account_id,
      display_name,
      username,
      status,
      provider,
      scopes,
      token_expires_at,
      updated_at,
      disconnected_at
    `)
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(`Failed to load social accounts: ${error.message}`);
  }

  return ((data || []) as any[]).map((acc) => ({
    ...acc,
    hasCredentials: true,
  }));
}

/**
 * Disconnects a social media account and invalidates its stored credentials.
 */
export async function disconnectSocialAccountAction(accountId: string): Promise<{ success: boolean }> {
  const staff = await requireStaffUser();
  if (
    staff.role !== ROLES.CHIEF_EDITOR &&
    !staff.hasPermission(PERMISSIONS.SOCIAL_ACCOUNT_DISCONNECT)
  ) {
    throw new Error('Unauthorized: Missing permission to disconnect social accounts');
  }

  const admin = createSocialAdminClient();

  // Fetch account before disconnecting
  const { data: account } = await admin
    .from('social_accounts')
    .select('id, platform, display_name')
    .eq('id', accountId)
    .single();

  if (!account) {
    throw new Error('Social account not found');
  }

  // Update status to DISCONNECTED
  const { error: updateError } = await admin
    .from('social_accounts')
    .update({
      status: 'DISCONNECTED',
      disconnected_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', accountId);

  if (updateError) {
    throw new Error(`Failed to disconnect account: ${updateError.message}`);
  }

  // Remove credentials from secure vault
  await admin
    .from('social_account_credentials')
    .delete()
    .eq('social_account_id', accountId);

  // Log audit event
  try {
    await admin.from('audit_log').insert({
      event_type: 'SOCIAL_ACCOUNT_DISCONNECTED',
      entity_type: 'social_accounts',
      entity_id: accountId,
      actor_id: staff.user.id,
      metadata: {
        platform: account.platform,
        display_name: account.display_name,
      },
    });
  } catch {
    // Non-blocking
  }

  revalidatePath('/admin/social');
  return { success: true };
}

/**
 * Verifies a social account's status and token expiry.
 */
export async function verifySocialAccountAction(accountId: string): Promise<{ status: string; message: string }> {
  const staff = await requireStaffUser();
  if (
    staff.role !== ROLES.CHIEF_EDITOR &&
    !staff.hasPermission(PERMISSIONS.SOCIAL_ACCOUNT_READ)
  ) {
    throw new Error('Unauthorized: Missing social account read permission');
  }

  const admin = createSocialAdminClient();
  const { data: account, error } = await admin
    .from('social_accounts')
    .select('id, platform, status, token_expires_at')
    .eq('id', accountId)
    .single();

  if (error || !account) {
    throw new Error('Social account not found');
  }

  if (account.status === 'DISCONNECTED') {
    return { status: 'DISCONNECTED', message: 'Account has been disconnected' };
  }

  // Check if token has expired
  if (account.token_expires_at && new Date(account.token_expires_at) < new Date()) {
    await admin
      .from('social_accounts')
      .update({ status: 'REAUTH_REQUIRED', updated_at: new Date().toISOString() })
      .eq('id', accountId);

    revalidatePath('/admin/social');
    return { status: 'REAUTH_REQUIRED', message: 'Token has expired. Reauthorization required.' };
  }

  // Check if credentials exist in vault
  const { data: creds } = await admin
    .from('social_account_credentials')
    .select('id')
    .eq('social_account_id', accountId)
    .maybeSingle();

  if (!creds) {
    await admin
      .from('social_accounts')
      .update({ status: 'REAUTH_REQUIRED', updated_at: new Date().toISOString() })
      .eq('id', accountId);

    revalidatePath('/admin/social');
    return { status: 'REAUTH_REQUIRED', message: 'Missing credentials. Reconnection required.' };
  }

  return { status: account.status, message: 'Connection verified and active' };
}
