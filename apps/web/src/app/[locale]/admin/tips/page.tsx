import React from 'react';
import { requireStaffUser } from '@/lib/cms/auth';
import { listAdminTipsAction, listAssignableStaffAction } from '@/lib/cms/tips';
import { TipsDashboard } from '@/components/admin/tips/TipsDashboard';
import { PERMISSIONS, ROLES } from '@vartha/shared';

interface TipsPageProps {
  params: Promise<{ locale: string }>;
}

export default async function AdminTipsPage({ params }: TipsPageProps) {
  const { locale } = await params;
  const staff = await requireStaffUser();

  const hasTipAccess =
    staff.role === ROLES.CHIEF_EDITOR ||
    staff.hasPermission(PERMISSIONS.TIP_READ) ||
    staff.hasPermission(PERMISSIONS.TIP_MANAGE) ||
    staff.hasPermission(PERMISSIONS.TIP_REVIEW) ||
    staff.hasPermission(PERMISSIONS.TIP_ASSIGN);

  if (!hasTipAccess) {
    throw new Error('Unauthorized: Citizen Tip Triage is restricted to permitted editorial staff');
  }

  const [{ tips, total }, staffList] = await Promise.all([
    listAdminTipsAction({ limit: 20 }),
    listAssignableStaffAction().catch(() => []),
  ]);

  return (
    <TipsDashboard
      initialTips={tips}
      totalTips={total}
      staffList={staffList}
      canReview={
        staff.role === ROLES.CHIEF_EDITOR ||
        staff.hasPermission(PERMISSIONS.TIP_REVIEW) ||
        staff.hasPermission(PERMISSIONS.TIP_MANAGE)
      }
      canAssign={
        staff.role === ROLES.CHIEF_EDITOR ||
        staff.hasPermission(PERMISSIONS.TIP_ASSIGN) ||
        staff.hasPermission(PERMISSIONS.TIP_MANAGE)
      }
      locale={locale}
    />
  );
}
