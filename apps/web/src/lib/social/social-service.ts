import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@vartha/shared';

type UserClient = SupabaseClient<Database>;
type AdminClient = SupabaseClient<Database>;

// ── Human-facing (use user's authenticated client) ─────────────────────────

export async function createPostDraft(userClient: UserClient, input: {
  socialAccountId: string;
  caption: string;
  title?: string;
  description?: string;
  hashtags?: string[];
  articleId?: string;
  creativeId?: string;
  mediaId?: string;
  metadata?: Record<string, unknown>;
  idempotencyKey: string;
}): Promise<string> {
  const { data, error } = await userClient.rpc('create_social_post_draft', {
    p_social_account_id: input.socialAccountId,
    p_caption: input.caption,
    p_title: input.title ?? null,
    p_description: input.description ?? null,
    p_hashtags: input.hashtags ?? [],
    p_article_id: input.articleId ?? null,
    p_creative_id: input.creativeId ?? null,
    p_media_id: input.mediaId ?? null,
    p_metadata: input.metadata ?? {},
    p_idempotency_key: input.idempotencyKey,
  } as any);
  if (error) throw new Error(`create_social_post_draft failed: ${error.message}`);
  return data as string;
}

export async function updatePost(userClient: UserClient, id: string, input: {
  caption: string;
  title?: string;
  description?: string;
  hashtags?: string[];
  creativeId?: string;
  mediaId?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const { error } = await userClient.rpc('update_social_post_content', {
    p_post_id: id,
    p_caption: input.caption,
    p_title: input.title ?? null,
    p_description: input.description ?? null,
    p_hashtags: input.hashtags ?? [],
    p_creative_id: input.creativeId ?? null,
    p_media_id: input.mediaId ?? null,
    p_metadata: input.metadata ?? {},
  } as any);
  if (error) throw new Error(`update_social_post_content failed: ${error.message}`);
}

export async function submitForReview(userClient: UserClient, id: string): Promise<void> {
  const { error } = await userClient.rpc('submit_social_post_for_review', {
    p_post_id: id,
  } as any);
  if (error) throw new Error(`submit_social_post_for_review failed: ${error.message}`);
}

export async function approvePost(userClient: UserClient, id: string): Promise<void> {
  const { error } = await userClient.rpc('approve_social_post', {
    p_post_id: id,
  } as any);
  if (error) throw new Error(`approve_social_post failed: ${error.message}`);
}

export async function rejectPost(userClient: UserClient, id: string, reason: string): Promise<void> {
  const { error } = await userClient.rpc('reject_social_post', {
    p_post_id: id,
    p_reason: reason,
  } as any);
  if (error) throw new Error(`reject_social_post failed: ${error.message}`);
}

export async function schedulePost(userClient: UserClient, id: string, scheduledAt: string): Promise<void> {
  const { error } = await userClient.rpc('schedule_social_post', {
    p_post_id: id,
    p_scheduled_at: scheduledAt,
  } as any);
  if (error) throw new Error(`schedule_social_post failed: ${error.message}`);
}

export async function cancelScheduledPost(userClient: UserClient, id: string): Promise<void> {
  const { error } = await userClient.rpc('cancel_scheduled_social_post', {
    p_post_id: id,
  } as any);
  if (error) throw new Error(`cancel_scheduled_social_post failed: ${error.message}`);
}

export async function retryPost(userClient: UserClient, id: string): Promise<void> {
  const { error } = await userClient.rpc('retry_social_post', {
    p_post_id: id,
  } as any);
  if (error) throw new Error(`retry_social_post failed: ${error.message}`);
}

// ── Worker/server methods (use admin client) ────────────────────────────────

export async function claimDueScheduledPosts(
  adminClient: AdminClient,
  batchSize: number
): Promise<unknown[]> {
  const { data, error } = await adminClient.rpc('claim_due_scheduled_social_posts', {
    p_batch_size: batchSize,
  } as any);
  if (error) throw new Error(`claim_due_scheduled_social_posts failed: ${error.message}`);
  return (data as unknown as unknown[]) ?? [];
}

export async function claimForImmediatePublish(
  adminClient: AdminClient,
  postId: string
): Promise<unknown> {
  const { data, error } = await adminClient.rpc('claim_social_post_for_immediate_publish', {
    p_post_id: postId,
  } as any);
  if (error) throw new Error(`claim_social_post_for_immediate_publish failed: ${error.message}`);
  return data;
}

export async function recoverStaleClaims(
  adminClient: AdminClient,
  leaseSeconds: number
): Promise<unknown[]> {
  const { data, error } = await adminClient.rpc('recover_stale_social_post_claims', {
    p_lease_seconds: leaseSeconds,
  } as any);
  if (error) throw new Error(`recover_stale_social_post_claims failed: ${error.message}`);
  return (data as unknown as unknown[]) ?? [];
}

export async function finalizePublished(
  adminClient: AdminClient,
  postId: string,
  claimId: string,
  externalPostId: string,
  externalUrl: string
): Promise<void> {
  const { error } = await adminClient.rpc('mark_social_post_published', {
    p_post_id: postId,
    p_claim_id: claimId,
    p_external_post_id: externalPostId,
    p_external_url: externalUrl,
  } as any);
  if (error) throw new Error(`mark_social_post_published failed: ${error.message}`);
}

export async function finalizeFailed(
  adminClient: AdminClient,
  postId: string,
  claimId: string,
  failureCode: string,
  failureMsgSafe: string
): Promise<void> {
  const { error } = await adminClient.rpc('mark_social_post_failed', {
    p_post_id: postId,
    p_claim_id: claimId,
    p_failure_code: failureCode,
    p_failure_message_safe: failureMsgSafe,
  } as any);
  if (error) throw new Error(`mark_social_post_failed failed: ${error.message}`);
}
