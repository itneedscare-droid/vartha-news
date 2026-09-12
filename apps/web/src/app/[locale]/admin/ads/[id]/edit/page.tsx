import React from 'react';
import { requireStaffUser } from '@/lib/cms/auth';
import { getAdByIdAction, listAdPlacementsAction } from '@/lib/cms/ads';
import { AdForm } from '@/components/admin/ads/AdForm';
import { PERMISSIONS, ROLES } from '@vartha/shared';

interface EditAdPageProps {
  params: Promise<{ locale: string; id: string }>;
}

export default async function EditAdPage({ params }: EditAdPageProps) {
  const { locale, id } = await params;
  const staff = await requireStaffUser();

  if (staff.role !== ROLES.CHIEF_EDITOR && !staff.hasPermission(PERMISSIONS.AD_EDIT)) {
    throw new Error('Unauthorized: Missing ad edit permission');
  }

  const [{ ad }, placements] = await Promise.all([
    getAdByIdAction(id),
    listAdPlacementsAction(),
  ]);

  return <AdForm initialAd={ad} placements={placements} locale={locale} />;
}
