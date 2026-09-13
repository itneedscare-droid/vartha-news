import React from 'react';
import { requireStaffUser } from '@/lib/cms/auth';
import { listAdminPollsAction } from '@/lib/cms/polls';
import { PollsDashboard } from '@/components/admin/polls/PollsDashboard';
import { PERMISSIONS, ROLES } from '@vartha/shared';

interface PollsPageProps {
  params: Promise<{ locale: string }>;
}

export default async function AdminPollsPage({ params }: PollsPageProps) {
  const { locale } = await params;
  const staff = await requireStaffUser();

  const hasPollAccess =
    staff.role === ROLES.CHIEF_EDITOR ||
    staff.hasPermission(PERMISSIONS.POLL_VIEW) ||
    staff.hasPermission(PERMISSIONS.POLL_MANAGE) ||
    staff.hasPermission(PERMISSIONS.POLL_CREATE) ||
    staff.hasPermission(PERMISSIONS.POLL_EDIT);

  if (!hasPollAccess) {
    throw new Error('Unauthorized: Poll Management is restricted to permitted editorial staff');
  }

  const { polls, total } = await listAdminPollsAction({ limit: 20 });

  return (
    <PollsDashboard
      initialPolls={polls}
      totalPolls={total}
      canCreate={
        staff.role === ROLES.CHIEF_EDITOR ||
        staff.hasPermission(PERMISSIONS.POLL_CREATE) ||
        staff.hasPermission(PERMISSIONS.POLL_MANAGE)
      }
      canEdit={
        staff.role === ROLES.CHIEF_EDITOR ||
        staff.hasPermission(PERMISSIONS.POLL_EDIT) ||
        staff.hasPermission(PERMISSIONS.POLL_MANAGE)
      }
      canDelete={
        staff.role === ROLES.CHIEF_EDITOR ||
        staff.hasPermission(PERMISSIONS.POLL_DELETE) ||
        staff.hasPermission(PERMISSIONS.POLL_MANAGE)
      }
      canActivate={
        staff.role === ROLES.CHIEF_EDITOR ||
        staff.hasPermission(PERMISSIONS.POLL_ACTIVATE) ||
        staff.hasPermission(PERMISSIONS.POLL_MANAGE)
      }
      canClose={
        staff.role === ROLES.CHIEF_EDITOR ||
        staff.hasPermission(PERMISSIONS.POLL_CLOSE) ||
        staff.hasPermission(PERMISSIONS.POLL_MANAGE)
      }
      canViewResults={
        staff.role === ROLES.CHIEF_EDITOR ||
        staff.hasPermission(PERMISSIONS.POLL_RESULTS) ||
        staff.hasPermission(PERMISSIONS.POLL_MANAGE) ||
        staff.hasPermission(PERMISSIONS.POLL_VIEW)
      }
      locale={locale}
    />
  );
}
