'use server';

import { createClient } from '@/lib/supabase/server';
import { sanitizeAuditMetadata } from '@/lib/cms/audit';

export interface PublicAnalyticsPayload {
  eventName: string;
  entityType?: string;
  entityId?: string;
  sessionId?: string;
  locale?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Public client analytics ingestion server action.
 * Strictly calls record_analytics_event RPC with server-side validation.
 *
 * NOTE: No dedicated server-side analytics abuse/rate-limit mechanism is currently implemented.
 * Clients are constrained by whitelist validation, metadata size capping (4KB),
 * and session ID regex, but not by IP-based rate limiting.
 */
export async function recordPublicAnalyticsEventAction(payload: PublicAnalyticsPayload) {
  try {
    const supabase = await createClient();

    const sanitizedMeta = payload.metadata ? await sanitizeAuditMetadata(payload.metadata) : {};

    const { data, error } = await (supabase as any).rpc('record_analytics_event', {
      p_event_name: payload.eventName,
      p_entity_type: payload.entityType || null,
      p_entity_id: payload.entityId || null,
      p_session_id: payload.sessionId || null,
      p_locale: payload.locale || 'kn',
      p_metadata: sanitizedMeta as any,
      p_source: 'web',
    });

    if (error) {
      // Do not expose internal database errors to public caller
      return { success: false, error: 'Failed to record analytics event' };
    }

    return { success: true, id: (data as any)?.id };
  } catch (err) {
    return { success: false, error: 'Unexpected error recording event' };
  }
}
