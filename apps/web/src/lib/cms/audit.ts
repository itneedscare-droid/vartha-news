'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireStaffUser, getCurrentStaffUser } from './auth';
import { ROLES, PERMISSIONS, type AuditLog } from '@vartha/shared';

const BANNED_SENSITIVE_KEYS = new Set([
  'password',
  'passwd',
  'secret',
  'token',
  'access_token',
  'refresh_token',
  'api_key',
  'apikey',
  'service_role_key',
  'authorization',
  'cookie',
  'session',
  'voter_token',
  'voter_token_hash',
  'credit_card',
  'card_number',
]);

function sanitizeMetadataSync(data: unknown): unknown {
  if (!data || typeof data !== 'object') {
    return data;
  }

  if (Array.isArray(data)) {
    return data.map((item) => sanitizeMetadataSync(item));
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (BANNED_SENSITIVE_KEYS.has(key.toLowerCase())) {
      sanitized[key] = '[REDACTED]';
    } else if (typeof value === 'object' && value !== null) {
      sanitized[key] = sanitizeMetadataSync(value);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

/**
 * Recursively sanitizes metadata by redacting known sensitive keys.
 */
export async function sanitizeAuditMetadata(data: unknown): Promise<unknown> {
  return sanitizeMetadataSync(data);
}

export interface ListAuditFilter {
  eventType?: string;
  entityType?: string;
  actorId?: string;
  entityId?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}

/**
 * Lists system audit logs (Chief Editor / audit.view only).
 * Historical audit logs are completely immutable.
 */
export async function listAuditLogsAction(filters: ListAuditFilter = {}) {
  const staff = await requireStaffUser();
  if (staff.role !== ROLES.CHIEF_EDITOR && !staff.hasPermission(PERMISSIONS.AUDIT_VIEW)) {
    throw new Error('Unauthorized: Missing audit viewing permission');
  }

  const page = filters.page || 1;
  const limit = filters.limit || 25;
  const offset = (page - 1) * limit;

  const supabase = await createClient();

  let query = supabase
    .from('audit_log')
    .select('*', { count: 'exact' });

  if (filters.eventType && filters.eventType !== 'all') {
    query = query.eq('event_type', filters.eventType);
  }

  if (filters.entityType && filters.entityType !== 'all') {
    query = query.eq('entity_type', filters.entityType);
  }

  if (filters.actorId && filters.actorId.trim()) {
    query = query.eq('actor_id', filters.actorId.trim());
  }

  if (filters.entityId && filters.entityId.trim()) {
    query = query.eq('entity_id', filters.entityId.trim());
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
    throw new Error(`Failed to query audit logs: ${error.message}`);
  }

  return {
    logs: (data || []) as unknown as AuditLog[],
    total: count || 0,
    page,
    limit,
    totalPages: Math.ceil((count || 0) / limit),
  };
}

export interface RecordAuditParams {
  eventType: string;
  entityType?: string;
  entityId?: string;
  oldData?: unknown;
  newData?: unknown;
  metadata?: unknown;
  actorRole?: string;
  status?: 'success' | 'failure';
  requestPath?: string;
}

function cleanRequestPathSync(rawPath?: string | null): string | null {
  if (!rawPath || typeof rawPath !== 'string') return null;
  try {
    if (rawPath.startsWith('http://') || rawPath.startsWith('https://')) {
      const parsed = new URL(rawPath);
      return parsed.pathname.slice(0, 500);
    }
    const clean = rawPath.split('?')[0].split('#')[0].trim();
    return clean ? clean.slice(0, 500) : null;
  } catch {
    return rawPath.split('?')[0].split('#')[0].slice(0, 500);
  }
}

/**
 * Sanitizes request paths to retain only pathname without query strings or hashes.
 * Protects user privacy by stripping query tokens, emails, and secrets from URLs.
 */
export async function cleanRequestPath(rawPath?: string | null): Promise<string | null> {
  return cleanRequestPathSync(rawPath);
}

/**
 * Server-side audit logging helper for non-table / operational events.
 * Derives actor identity server-side, strips query strings from request paths,
 * and recursively sanitizes metadata.
 *
 * NOTE (Single Authoritative Event Rule):
 * Table mutations on articles, profiles, media, social posts, settings, polls,
 * and tips are already audited by PostgreSQL triggers. Do NOT call this helper
 * for actions where a table trigger already fires.
 */
export async function recordAuditEvent(params: RecordAuditParams) {
  try {
    const staff = await getCurrentStaffUser();
    const admin = createAdminClient();

    const sanitizedOld = params.oldData ? sanitizeMetadataSync(params.oldData) : null;
    const sanitizedNew = params.newData ? sanitizeMetadataSync(params.newData) : null;
    const sanitizedMeta = params.metadata ? sanitizeMetadataSync(params.metadata) : {};
    const sanitizedPath = cleanRequestPathSync(params.requestPath);

    const { error } = await admin.from('audit_log').insert({
      event_type: params.eventType,
      entity_type: params.entityType || null,
      entity_id: params.entityId || null,
      actor_id: staff?.user?.id || null,
      actor_role: params.actorRole || staff?.role || 'system',
      old_data: sanitizedOld as any,
      new_data: sanitizedNew as any,
      metadata: (sanitizedMeta || {}) as any,
      status: params.status || 'success',
      request_path: sanitizedPath,
      occurred_at: new Date().toISOString(),
    });

    if (error) {
      console.error('Failed to insert audit log record:', error.message);
    }
  } catch (err) {
    console.error('Failed to record audit event:', err);
  }
}
