import { requireStaffUser } from '@/lib/cms/auth';
import { SocialDashboardView } from '@/components/admin/social/SocialDashboardView';

interface SocialAdminPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function SocialAdminPage({
  params,
  searchParams,
}: SocialAdminPageProps) {
  const { locale } = await params;
  const sParams = await searchParams;
  const staff = await requireStaffUser();

  const errorMessage = typeof sParams.error === 'string' ? sParams.error : undefined;
  const connected = typeof sParams.connected === 'string' ? sParams.connected : undefined;
  const platform = typeof sParams.platform === 'string' ? sParams.platform : undefined;
  const tab = typeof sParams.tab === 'string' ? sParams.tab : undefined;

  return (
    <div className="flex-1 p-6">
      <SocialDashboardView
        staffRole={staff.role}
        permissions={Array.from(staff.permissions)}
        locale={locale}
        initialParams={{
          error: errorMessage,
          connected,
          platform,
          tab,
        }}
      />
    </div>
  );
}
