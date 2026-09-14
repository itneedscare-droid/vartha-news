import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual, createHash } from 'crypto';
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

/**
 * Timing-safe string comparison to prevent timing-attack vulnerability on cron secrets.
 * Uses SHA-256 digest before timingSafeEqual to ensure constant-time execution regardless of input length.
 */
function safeCompare(a: string, b: string): boolean {
  const hashA = createHash('sha256').update(a).digest();
  const hashB = createHash('sha256').update(b).digest();
  return timingSafeEqual(hashA, hashB);
}

/**
 * Validates CRON_SECRET from either:
 * - Authorization: Bearer <CRON_SECRET> (standard Vercel Cron header)
 * - x-cron-secret: <CRON_SECRET> (custom/worker header)
 *
 * Rejects if both headers are provided but conflict.
 * Rejects if CRON_SECRET is missing or empty.
 */
function verifyCronSecret(request: NextRequest): boolean {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || cronSecret.trim().length === 0) return false;

  const authHeader = request.headers.get('authorization');
  const cronHeader = request.headers.get('x-cron-secret');

  if (!authHeader && !cronHeader) return false;

  const bearerExpected = `Bearer ${cronSecret}`;
  const isBearerValid = authHeader ? safeCompare(authHeader, bearerExpected) : false;
  const isCronHeaderValid = cronHeader ? safeCompare(cronHeader, cronSecret) : false;

  // Both headers present: strictly require both to match (reject conflicting headers)
  if (authHeader && cronHeader) {
    return isBearerValid && isCronHeaderValid;
  }

  return isBearerValid || isCronHeaderValid;
}

/**
 * Sanitizes worker error messages to prevent accidental leakage of access tokens or secrets.
 */
function sanitizeWorkerError(msg: string): string {
  if (!msg) return 'Unknown error';
  return msg
    .replace(/(access_token|token|secret|key|bearer|authorization)=[^&\s]+/gi, '$1=[REDACTED]')
    .replace(/bearer\s+[a-zA-Z0-9_\-\.]+/gi, 'Bearer [REDACTED]');
}

/**
 * Shared worker handler for scheduled social post publishing.
 * Invoked via GET (Vercel Cron) or POST (internal automated workers).
 * Strictly requires verified CRON_SECRET.
 */
async function handlePublishScheduled(request: NextRequest) {
  if (!verifyCronSecret(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const admin = createSocialAdminClient();
  const batchSize = Math.max(1, parseInt(process.env.SOCIAL_WORKER_BATCH_SIZE ?? '2', 10) || 2);
  const leaseSeconds = Math.max(60, parseInt(process.env.SOCIAL_CLAIM_LEASE_SECONDS ?? '300', 10) || 300);

  const results = { claimed: 0, published: 0, failed: 0, recovered: 0, errors: [] as string[] };

  try {
    // Claim batch atomically (database SKIP LOCKED guarantees idempotency and prevents double-publishing)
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
        const safeMsg = sanitizeWorkerError(err.message || 'Worker error');
        results.errors.push(`post ${post.post_id}: ${safeMsg}`);
        try {
          await finalizeFailed(admin, post.post_id, post.claim_id, 'WORKER_ERROR', safeMsg.slice(0, 200));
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
            // Reset to APPROVED for retry — mark failed and let retry_social_post handle it
            await finalizeFailed(admin, post.post_id, post.claim_id, 'STALE_TIMEOUT', 'Stale claim: not published, reset for retry');
          }
        }
        // UNKNOWN: leave in PUBLISHING with new claim_id (already extended by recover function)
      } catch { /* best effort per post */ }
    }
  } catch (err: any) {
    results.errors.push(`Worker error: ${sanitizeWorkerError(err.message || 'Fatal worker error')}`);
  }

  return NextResponse.json(results);
}

/**
 * GET handler: invoked by Vercel Cron on configured schedule (* * * * *).
 */
export async function GET(request: NextRequest) {
  return handlePublishScheduled(request);
}

/**
 * POST handler: invoked by automated worker callers or manual test triggers.
 */
export async function POST(request: NextRequest) {
  return handlePublishScheduled(request);
}
