import React from 'react';
import { requireStaffUser } from '@/lib/cms/auth';
import { listAdPlacementsAction } from '@/lib/cms/ads';
import { AdForm } from '@/components/admin/ads/AdForm';
import { PERMISSIONS, ROLES } from '@vartha/shared';

interface NewAdPageProps {
  params: Promise<{ locale: string }>;
}

export default async function NewAdPage({ params }: NewAdPageProps) {
  const { locale } = await params;
  const staff = await requireStaffUser();

  if (staff.role !== ROLES.CHIEF_EDITOR && !staff.hasPermission(PERMISSIONS.AD_CREATE)) {
    throw new Error('Unauthorized: Missing ad creation permission');
  }

  const placements = await listAdPlacementsAction();

  return <AdForm placements={placements} locale={locale} />;
}
