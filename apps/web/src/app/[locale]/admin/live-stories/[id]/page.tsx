import React from 'react';
import { notFound } from 'next/navigation';
import { requireStaffUser } from '@/lib/cms/auth';
import { getLiveStoryById, getLiveStoryUpdates } from '@/lib/cms/live-stories';
import { LiveStoryWorkspace } from '@/components/admin/live-stories/LiveStoryWorkspace';
import { ROLES, PERMISSIONS } from '@vartha/shared';

interface LiveStoryDetailPageProps {
  params: Promise<{ locale: string; id: string }>;
}

export default async function AdminLiveStoryDetailPage({ params }: LiveStoryDetailPageProps) {
  const { locale, id } = await params;
  const staff = await requireStaffUser();

  const hasAccess =
    staff.role === ROLES.CHIEF_EDITOR ||
    staff.role === ROLES.EDITOR ||
    staff.role === ROLES.REPORTER ||
    staff.hasPermission(PERMISSIONS.LIVE_STORY_VIEW);

  if (!hasAccess) {
    throw new Error('Unauthorized: Live story access restricted to newsroom staff');
  }

  const [story, updates] = await Promise.all([
    getLiveStoryById(id),
    getLiveStoryUpdates(id, { limit: 200 }),
  ]);

  if (!story || story.status === 'deleted') {
    notFound();
  }

  return (
    <LiveStoryWorkspace
      initialStory={story}
      initialUpdates={updates}
      role={staff.role}
      permissions={Array.from(staff.permissions)}
      locale={locale}
    />
  );
}
