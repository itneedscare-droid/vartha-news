import { NextRequest, NextResponse } from 'next/server';
import { createSocialAdminClient } from '@/lib/social/admin-client';
import {
  claimDueScheduledPosts,
  recoverStaleClaims,
  finalizePublished,
  finalizeFailed,
} from '@/lib/social/social-service';
import { getSocialProvider } from '@/lib/social/provider';
import { decryptCredentials } from '@/lib/social/crypto';

export const maxDuration = 60;

function verifyCronSecret(request: NextRequest): boolean {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return false;
  const authHeader = request.headers.get('authorization');
  const cronHeader = request.headers.get('x-cron-secret');
  return (
    authHeader === `Bearer ${cronSecret}` ||
    cronHeader === cronSecret
  );
}

export async function POST(request: NextRequest) {
  if (!verifyCronSecret(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const admin = createSocialAdminClient();
  const batchSize = Math.max(1, parseInt(process.env.SOCIAL_WORKER_BATCH_SIZE ?? '2', 10) || 2);
  const leaseSeconds = Math.max(60, parseInt(process.env.SOCIAL_CLAIM_LEASE_SECONDS ?? '300', 10) || 300);

  const results = { claimed: 0, published: 0, failed: 0, recovered: 0, errors: [] as string[] };

  try {
    // Claim batch
    const claimed = await claimDueScheduledPosts(admin, batchSize);
    results.claimed = claimed.length;

    // Process each claimed post
    for (const post of claimed as any[]) {
      try {
        // Fetch encrypted credentials
        const { data: credRow } = await admin
          .from('social_account_credentials')
          .select('encrypted_credentials')
          .eq('social_account_id', post.social_account_id)
          .single();

        if (!credRow) {
          await finalizeFailed(admin, post.post_id, post.claim_id, 'NO_CREDENTIALS', 'No credentials found for account');
          results.failed++;
          continue;
        }

        const credentials = JSON.parse(decryptCredentials(credRow.encrypted_credentials));
        const provider = getSocialProvider(post.platform ?? 'facebook');

        const publishResult = await provider.publishPost(post, credentials);
        if (publishResult.success) {
          await finalizePublished(admin, post.post_id, post.claim_id, publishResult.externalPostId ?? '', publishResult.externalUrl ?? '');
          results.published++;
        } else {
          await finalizeFailed(admin, post.post_id, post.claim_id, 'PUBLISH_FAILED', 'Provider publish returned failure');
          results.failed++;
        }
      } catch (err: any) {
        results.errors.push(`post ${post.post_id}: ${err.message}`);
        try {
          await finalizeFailed(admin, post.post_id, post.claim_id, 'WORKER_ERROR', 'Internal worker error');
        } catch { /* best effort */ }
        results.failed++;
      }
    }

    // Run stale-claim recovery
    const stale = await recoverStaleClaims(admin, leaseSeconds);
    for (const post of stale as any[]) {
      try {
        const { data: credRow } = await admin
          .from('social_account_credentials')
          .select('encrypted_credentials')
          .eq('social_account_id', post.social_account_id)
          .single();
        if (!credRow) continue;
        const credentials = JSON.parse(decryptCredentials(credRow.encrypted_credentials));
        const provider = getSocialProvider(post.platform ?? 'facebook');
        const reconcile = await provider.reconcilePost(post, credentials);
        if (reconcile.outcome === 'FOUND') {
          await finalizePublished(admin, post.post_id, post.claim_id, reconcile.externalPostId ?? '', reconcile.externalUrl ?? '');
          results.recovered++;
        } else if (reconcile.outcome === 'NOT_FOUND') {
          if ((post.attempt_count ?? 0) >= 3) {
            await finalizeFailed(admin, post.post_id, post.claim_id, 'MAX_ATTEMPTS', 'Max retry attempts reached after stale recovery');
          } else {
            // Reset to APPROVED for retry — call a reset RPC or mark failed and let retry_social_post handle it
            await finalizeFailed(admin, post.post_id, post.claim_id, 'STALE_TIMEOUT', 'Stale claim: not published, reset for retry');
          }
        }
        // UNKNOWN: leave in PUBLISHING with new claim_id (already extended by recover function)
      } catch { /* best effort per post */ }
    }
  } catch (err: any) {
    results.errors.push(`Worker error: ${err.message}`);
  }

  return NextResponse.json(results);
}
