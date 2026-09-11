import React from 'react';
import { requireStaffUser } from '@/lib/cms/auth';
import { listStaffUsersAction } from '@/lib/cms/users';
import { UserManagementTable } from '@/components/admin/users/UserManagementTable';
import { ROLES } from '@vartha/shared';

interface UsersPageProps {
  params: Promise<{ locale: string }>;
}

export default async function UsersAdminPage({ params }: UsersPageProps) {
  const { locale } = await params;
  const staff = await requireStaffUser();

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
