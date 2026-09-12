import React from 'react';
import { requireStaffUser } from '@/lib/cms/auth';
import {
  listAdminAdsAction,
  getAdminAdsSummaryAction,
  listAdPlacementsAction,
} from '@/lib/cms/ads';
import { AdsDashboard } from '@/components/admin/ads/AdsDashboard';
import { PERMISSIONS, ROLES } from '@vartha/shared';

interface AdsPageProps {
  params: Promise<{ locale: string }>;
}

export default async function AdminAdsPage({ params }: AdsPageProps) {
  const { locale } = await params;
  const staff = await requireStaffUser();

  const hasAdAccess =
    staff.role === ROLES.CHIEF_EDITOR ||
    staff.hasPermission(PERMISSIONS.AD_CREATE) ||
    staff.hasPermission(PERMISSIONS.AD_EDIT) ||
    staff.hasPermission(PERMISSIONS.AD_DELETE) ||
    staff.hasPermission(PERMISSIONS.AD_ACTIVATE) ||
    staff.hasPermission(PERMISSIONS.AD_DEACTIVATE) ||
    staff.hasPermission(PERMISSIONS.ANALYTICS_VIEW);

  if (!hasAdAccess) {
    throw new Error('Unauthorized: Advertisement Management is restricted to Chief Editor or permitted staff');
  }

  const [initialAds, initialSummary, placements] = await Promise.all([
    listAdminAdsAction(),
    getAdminAdsSummaryAction(),
    listAdPlacementsAction(),
  ]);

  return (
    <AdsDashboard
      initialAds={initialAds}
      initialSummary={initialSummary}
      placements={placements}
      canCreate={staff.role === ROLES.CHIEF_EDITOR || staff.hasPermission(PERMISSIONS.AD_CREATE)}
      canEdit={staff.role === ROLES.CHIEF_EDITOR || staff.hasPermission(PERMISSIONS.AD_EDIT)}
      canDelete={staff.role === ROLES.CHIEF_EDITOR || staff.hasPermission(PERMISSIONS.AD_DELETE)}
      canActivate={staff.role === ROLES.CHIEF_EDITOR || staff.hasPermission(PERMISSIONS.AD_ACTIVATE)}
      canDeactivate={staff.role === ROLES.CHIEF_EDITOR || staff.hasPermission(PERMISSIONS.AD_DEACTIVATE)}
      canViewAnalytics={staff.role === ROLES.CHIEF_EDITOR || staff.hasPermission(PERMISSIONS.ANALYTICS_VIEW)}
      locale={locale}
    />
  );
}
