'use server';

import { createClient } from '@/lib/supabase/server';
import { requireStaffUser } from './auth';
import { ROLES, PERMISSIONS, type AuditLog } from '@vartha/shared';

export interface ListAuditFilter {
  eventType?: string;
  entityType?: string;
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

  query = query.order('created_at', { ascending: false }).range(offset, offset + limit - 1);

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
