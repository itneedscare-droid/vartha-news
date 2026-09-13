import React from 'react';
import { requireStaffUser } from '@/lib/cms/auth';
import { listAuditLogsAction } from '@/lib/cms/audit';
import { AuditLogTable } from '@/components/admin/audit/AuditLogTable';
import { ROLES, PERMISSIONS } from '@vartha/shared';

interface AuditLogsPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    event?: string;
    entity?: string;
    actor?: string;
    entityId?: string;
    startDate?: string;
    endDate?: string;
    page?: string;
  }>;
}

export default async function AuditLogsPage({ params, searchParams }: AuditLogsPageProps) {
  const { locale } = await params;
  const sParams = await searchParams;
  const staff = await requireStaffUser();

  if (staff.role !== ROLES.CHIEF_EDITOR && !staff.hasPermission(PERMISSIONS.AUDIT_VIEW)) {
    throw new Error('Unauthorized: Missing permission to view audit logs');
  }

  const eventFilter = sParams.event || '';
  const entityFilter = sParams.entity || '';
  const actorFilter = sParams.actor || '';
  const entityIdFilter = sParams.entityId || '';
  const startDateFilter = sParams.startDate || '';
  const endDateFilter = sParams.endDate || '';
  const page = parseInt(sParams.page || '1', 10);

  const { logs, total, totalPages } = await listAuditLogsAction({
    eventType: eventFilter || undefined,
    entityType: entityFilter || undefined,
    actorId: actorFilter || undefined,
    entityId: entityIdFilter || undefined,
    startDate: startDateFilter || undefined,
    endDate: endDateFilter || undefined,
    page,
    limit: 30,
  });

  return (
    <AuditLogTable
      logs={logs}
      total={total}
      page={page}
      totalPages={totalPages}
      locale={locale}
    />
  );
}
