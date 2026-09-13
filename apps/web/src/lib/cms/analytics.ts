'use server';

import { createClient } from '@/lib/supabase/server';
import { requireStaffUser, getCurrentStaffUser } from './auth';
import { ROLES, PERMISSIONS, type AnalyticsEvent } from '@vartha/shared';
import { sanitizeAuditMetadata } from './audit';

export interface ListAnalyticsFilter {
  eventName?: string;
  entityType?: string;
  entityId?: string;
  startDate?: string;
  endDate?: string;
  locale?: string;
  page?: number;
  limit?: number;
}

/**
 * Lists operational analytics events (Chief Editor / analytics.view only).
 * Raw analytics events are immutable.
 */
export async function listAnalyticsEventsAction(filters: ListAnalyticsFilter = {}) {
  const staff = await requireStaffUser();
  if (staff.role !== ROLES.CHIEF_EDITOR && !staff.hasPermission(PERMISSIONS.ANALYTICS_VIEW)) {
    throw new Error('Unauthorized: Missing analytics viewing permission');
  }

  const page = filters.page || 1;
  const limit = filters.limit || 50;
  const offset = (page - 1) * limit;

  const supabase = await createClient();

  let query = supabase
    .from('analytics_events')
    .select('*', { count: 'exact' });

  if (filters.eventName && filters.eventName !== 'all') {
    query = query.eq('event_name', filters.eventName);
  }

  if (filters.entityType && filters.entityType !== 'all') {
    query = query.eq('entity_type', filters.entityType);
  }

  if (filters.entityId && filters.entityId.trim()) {
    query = query.eq('entity_id', filters.entityId.trim());
  }

  if (filters.locale && filters.locale !== 'all') {
    query = query.eq('locale', filters.locale);
  }

  if (filters.startDate) {
    query = query.gte('occurred_at', filters.startDate);
  }

  if (filters.endDate) {
    query = query.lte('occurred_at', filters.endDate);
  }

  query = query.order('occurred_at', { ascending: false }).range(offset, offset + limit - 1);

  const { data, error, count } = await query;

  if (error) {
    throw new Error(`Failed to query analytics events: ${error.message}`);
  }

  return {
    events: (data || []) as unknown as AnalyticsEvent[],
    total: count || 0,
    page,
    limit,
    totalPages: Math.ceil((count || 0) / limit),
  };
}

export interface RecordAnalyticsParams {
  eventName: string;
  entityType?: string;
  entityId?: string;
  sessionId?: string;
  locale?: string;
  metadata?: Record<string, unknown>;
  source?: string;
}

/**
 * Server-side helper to record an editorial or system analytics event.
 *
 * NOTE: No dedicated server-side analytics abuse/rate-limit mechanism is currently implemented.
 */
export async function recordEditorialAnalyticsEventAction(params: RecordAnalyticsParams) {
  const staff = await getCurrentStaffUser();
  const supabase = await createClient();

  const sanitizedMeta = params.metadata ? await sanitizeAuditMetadata(params.metadata) : {};

  const { data, error } = await (supabase as any).rpc('record_analytics_event', {
    p_event_name: params.eventName,
    p_entity_type: params.entityType || null,
    p_entity_id: params.entityId || null,
    p_session_id: params.sessionId || null,
    p_locale: params.locale || 'kn',
    p_metadata: sanitizedMeta as any,
    p_source: params.source || 'web',
  });

  if (error) {
    console.error('Failed to record editorial analytics event:', error.message);
    return { success: false, error: error.message };
  }

  return { success: true, id: (data as any)?.id };
}
