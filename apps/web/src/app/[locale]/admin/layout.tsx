import React from 'react';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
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
    redirect(`/${locale}/login`);
  }

  // Determine current pathname from forwarded headers
  const headerList = await headers();
  const rawPath = headerList.get('x-pathname') || headerList.get('x-invoke-path') || '';
  const isMfaRoute = rawPath.includes('/admin/mfa');
  const isPasswordUpdateRoute = rawPath.includes('/admin/update-password');

  // 0. Temporary password enforcement takes precedence over all other routes and MFA
  if (staff.mustResetPassword) {
    if (!isPasswordUpdateRoute) {
      redirect(`/${locale}/admin/update-password`);
    }
  }

  // 1. MFA enforcement for Level 2 (Editor) and Level 3 (Chief Editor)
  if (staff.requiresMfa && !staff.isMfaVerified) {
    if (!isMfaRoute && !isPasswordUpdateRoute) {
      redirect(`/${locale}/admin/mfa`);
    }
  } else if (isMfaRoute) {
    // Already verified or not required (e.g. Reporter) -> redirect to dashboard
    redirect(`/${locale}/admin/dashboard`);
  }

  // If on /admin/mfa or /admin/update-password:
  // Render a clean, focused container WITHOUT newsroom sidebar or privileged counts
  if (isMfaRoute || isPasswordUpdateRoute) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col font-sans">
        <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <span className="text-xl font-bold text-primary-600">ವಾರ್ತಾ</span>
            <span className="text-xs bg-amber-100 text-amber-800 font-semibold px-2 py-0.5 rounded">
              {isPasswordUpdateRoute
                ? (locale === 'kn' ? 'ಪಾಸ್‌ವರ್ಡ್ ನವೀಕರಣ' : 'Update Password')
                : (locale === 'kn' ? 'ದ್ವಿಮುಖ ದೃಢೀಕರಣ' : 'MFA Verification')}
            </span>
          </div>
          <div className="text-xs text-gray-500 font-medium">
            {staff.profile.email} ({staff.role})
          </div>
        </header>
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-lg w-full mx-auto flex items-center justify-center">
          {children}
        </main>
      </div>
    );
  }

  // 2. Fetch pending approval count for badge if Editor or Chief Editor (only for verified users)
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
