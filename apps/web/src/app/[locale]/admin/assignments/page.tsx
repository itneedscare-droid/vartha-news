import React from 'react';
import { requireStaffUser } from '@/lib/cms/auth';
import { listAssignmentsAction } from '@/lib/cms/assignments';
import { createClient } from '@/lib/supabase/server';
import { AssignmentsBoard } from '@/components/admin/assignments/AssignmentsBoard';
import type { Profile } from '@vartha/shared';

interface AssignmentsPageProps {
  params: Promise<{ locale: string }>;
}

export default async function AssignmentsPage({ params }: AssignmentsPageProps) {
  const { locale } = await params;
  const staff = await requireStaffUser();
  const supabase = await createClient();

  const [assignments, profilesRes] = await Promise.all([
    listAssignmentsAction(),
    supabase
      .from('profiles')
      .select('*')
      .eq('is_active', true)
      .order('full_name', { ascending: true }),
  ]);

  return (
    <AssignmentsBoard
      assignments={assignments}
      staffUsers={(profilesRes.data || []) as unknown as Profile[]}
      role={staff.role}
      userId={staff.user.id}
      locale={locale}
    />
  );
}
