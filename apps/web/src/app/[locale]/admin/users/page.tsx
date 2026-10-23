import React from 'react';
import { redirect } from 'next/navigation';
import { requireStaffUser, type AuthenticatedStaff } from '@/lib/cms/auth';
import { listStaffUsersAction } from '@/lib/cms/users';
import { UserManagementTable } from '@/components/admin/users/UserManagementTable';
import { ROLES } from '@vartha/shared';

interface UsersPageProps {
  params: Promise<{ locale: string }>;
}

export default async function UsersAdminPage({ params }: UsersPageProps) {
  const { locale } = await params;
  let staff: AuthenticatedStaff;

  try {
    staff = await requireStaffUser();
  } catch (err: unknown) {
    if (err instanceof Error && err.message.includes('MFA_REQUIRED_AAL2')) {
      redirect(`/${locale}/admin/mfa`);
    }
    throw err;
  }

  if (staff.role !== ROLES.CHIEF_EDITOR) {
    throw new Error('Unauthorized: Only the Chief Editor can access staff management');
  }

  const users = await listStaffUsersAction();

  return (
    <UserManagementTable
      users={users}
      currentUserId={staff.user.id}
      locale={locale}
    />
  );
}
