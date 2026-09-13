import React from 'react';
import { requireStaffUser } from '@/lib/cms/auth';
import { listLiveStories } from '@/lib/cms/live-stories';
import { LiveStoriesDashboard } from '@/components/admin/live-stories/LiveStoriesDashboard';
import { createClient } from '@/lib/supabase/server';
import { PERMISSIONS, ROLES } from '@vartha/shared';

interface LiveStoriesPageProps {
  params: Promise<{ locale: string }>;
}

export default async function AdminLiveStoriesPage({ params }: LiveStoriesPageProps) {
  const { locale } = await params;
  const staff = await requireStaffUser();

  const hasAccess =
    staff.role === ROLES.CHIEF_EDITOR ||
    staff.role === ROLES.EDITOR ||
    staff.role === ROLES.REPORTER ||
    staff.hasPermission(PERMISSIONS.LIVE_STORY_VIEW) ||
    staff.hasPermission(PERMISSIONS.LIVE_STORY_CREATE);

  if (!hasAccess) {
    throw new Error('Unauthorized: Access restricted to newsroom staff');
  }

  const supabase = await createClient();

  const [stories, { data: categoriesData }] = await Promise.all([
    listLiveStories({ limit: 100 }),
    supabase
      .from('categories')
      .select('id, name_kn, name_en, slug')
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
  ]);

  const categories = (categoriesData || []).map((c: any) => ({
    id: c.id,
    name_kn: c.name_kn,
    name_en: c.name_en,
    slug: c.slug,
  }));

  return (
    <LiveStoriesDashboard
      initialStories={stories}
      categories={categories}
      role={staff.role}
      locale={locale}
    />
  );
}
