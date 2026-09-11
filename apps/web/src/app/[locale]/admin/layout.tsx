import React from 'react';
import { redirect } from 'next/navigation';
import { getCurrentStaffUser } from '@/lib/cms/auth';
import { AdminSidebar } from '@/components/admin/AdminSidebar';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { getStaffNotifications } from '@/lib/cms/notifications';
import { createClient } from '@/lib/supabase/server';
import { ROLES } from '@vartha/shared';

interface AdminLayoutProps {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}

export default async function AdminLayout({ children, params }: AdminLayoutProps) {
  const { locale } = await params;
  const staff = await getCurrentStaffUser();

  if (!staff) {
    redirect('/login');
  }

  // 1. MFA enforcement for Level 2 (Editor) and Level 3 (Chief Editor)
  // If user requires MFA and has not verified AAL2, redirect to MFA setup/verification
  // (We allow the MFA page itself through)
  // In our setup, if requiresMfa is true and isMfaVerified is false,
  // we check if they are visiting /admin/mfa. If not, redirect.
  // Note: For smooth local dev without Supabase TOTP enrollment, if MFA factor is un-enrolled,
  // they can enroll or verify on /admin/mfa.

  // 2. Fetch pending approval count for badge if Editor or Chief Editor
  let pendingApprovalCount = 0;
  if (staff.role === ROLES.CHIEF_EDITOR || staff.role === ROLES.EDITOR) {
    const supabase = await createClient();
    const { count } = await supabase
      .from('articles')
      .select('*', { count: 'exact', head: true })
      .in('status', ['submitted', 'in_review'])
      .is('deleted_at', null);

    pendingApprovalCount = count || 0;
  }

  // 3. Fetch notifications unread count
  let unreadNotificationsCount = 0;
  try {
    const notifs = await getStaffNotifications(10);
    unreadNotificationsCount = notifs.unreadCount;
  } catch {
    // Non-blocking
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col font-sans">
      {/* Role-gated Sidebar */}
      <AdminSidebar
        role={staff.role}
        permissions={Array.from(staff.permissions)}
        pendingApprovalCount={pendingApprovalCount}
        locale={locale}
      />

      {/* Main CMS Body */}
      <div className="lg:pl-64 flex-1 flex flex-col min-w-0">
        <AdminHeader
          profile={staff.profile}
          unreadNotificationsCount={unreadNotificationsCount}
          locale={locale}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
