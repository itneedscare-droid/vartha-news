import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual, createHash } from 'crypto';
import { createAdminClient } from '@/lib/supabase/admin';

export const maxDuration = 60;

/**
 * Timing-safe cron secret comparison.
 * Uses SHA-256 to normalize length before timingSafeEqual.
 */
function verifyCronSecret(request: NextRequest): boolean {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || cronSecret.trim().length === 0) return false;

  const authHeader = request.headers.get('authorization');
  if (!authHeader) return false;

  const expected = `Bearer ${cronSecret}`;
  const hashExpected = createHash('sha256').update(expected).digest();
  const hashActual = createHash('sha256').update(authHeader).digest();
  return timingSafeEqual(hashExpected, hashActual);
}

/**
 * GET /api/cron/process-scheduled-articles
 *
 * Invoked every minute by Vercel Cron (see vercel.json).
 * Publishes articles whose scheduled_at has passed and status is still 'scheduled'.
 *
 * Security: Requires CRON_SECRET in Authorization: Bearer <secret> header.
 * Vercel Cron automatically attaches this header when CRON_SECRET is set.
 */
export async function GET(request: NextRequest) {
  if (!verifyCronSecret(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = createAdminClient();
  const now = new Date().toISOString();

  try {
    // Fetch all articles that are scheduled and past their scheduled_at time
    const { data: dueArticles, error: fetchError } = await supabase
      .from('articles')
      .select('id, slug, title, scheduled_at, send_push_notification')
      .eq('status', 'scheduled')
      .is('deleted_at', null)
      .lte('scheduled_at', now)
      .limit(50);

    if (fetchError) {
      console.error('[cron] Failed to fetch scheduled articles:', fetchError.message);
      return NextResponse.json({ error: 'Database error', details: fetchError.message }, { status: 500 });
    }

    if (!dueArticles || dueArticles.length === 0) {
      return NextResponse.json({ published: 0, message: 'No scheduled articles due' });
    }

    const ids = (dueArticles as Array<{ id: string }>).map((a) => a.id);

    // Atomically publish all due articles
    const { error: updateError, count } = await supabase
      .from('articles')
      .update({
        status: 'published',
        published_at: now,
      })
      .in('id', ids)
      .eq('status', 'scheduled') // double-check guard
      .is('deleted_at', null);

    if (updateError) {
      console.error('[cron] Failed to publish scheduled articles:', updateError.message);
      return NextResponse.json({ error: 'Publish error', details: updateError.message }, { status: 500 });
    }

    // Log each publication to audit_log
    for (const article of dueArticles as Array<{ id: string; title: string; scheduled_at: string | null }>) {
      await supabase.rpc('log_audit_event', {
        p_event_type: 'ARTICLE_PUBLISHED',
        p_entity_type: 'articles',
        p_entity_id: article.id,
        p_actor_id: null,
        p_metadata: { trigger: 'scheduled_cron', scheduled_at: article.scheduled_at },
      } as any).maybeSingle();
    }

    console.info(`[cron] Published ${count ?? ids.length} scheduled article(s)`);

    return NextResponse.json({
      published: count ?? ids.length,
      article_ids: ids,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[cron] Unexpected error:', message);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * POST /api/cron/process-scheduled-articles
 *
 * Supported for pg_net / Supabase Cron HTTP POST callers.
 */
export async function POST(request: NextRequest) {
  return GET(request);
}
