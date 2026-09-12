import { requireStaffUser } from '@/lib/cms/auth';
import { SocialDashboardView } from '@/components/admin/social/SocialDashboardView';

export default async function SocialAdminPage() {
  const staff = await requireStaffUser();

  return (
    <div className="flex-1 p-6">
      <SocialDashboardView staffRole={staff.role} permissions={Array.from(staff.permissions)} />
    </div>
  );
}
