import React from 'react';
import { requireStaffUser } from '@/lib/cms/auth';
import { getLiveConfigAction, getLiveAuditHistoryAction } from '@/lib/cms/live';
import { LiveDashboard } from '@/components/admin/live/LiveDashboard';
import { PERMISSIONS, ROLES } from '@vartha/shared';

interface LivePageProps {
  params: Promise<{ locale: string }>;
}

export default async function AdminLivePage({ params }: LivePageProps) {
  const { locale } = await params;
  const staff = await requireStaffUser();

  const hasLiveAccess =
    staff.role === ROLES.CHIEF_EDITOR ||
    staff.hasPermission(PERMISSIONS.LIVE_MANAGE);

  if (!hasLiveAccess) {
    throw new Error('Unauthorized: YouTube Live Management is restricted to Chief Editor');
  }

  const [initialConfig, initialAuditLogs] = await Promise.all([
    getLiveConfigAction(),
    getLiveAuditHistoryAction(),
  ]);

  return (
    <LiveDashboard
      initialConfig={initialConfig}
      initialAuditLogs={initialAuditLogs}
      locale={locale}
      canManage={true}
    />
  );
}
