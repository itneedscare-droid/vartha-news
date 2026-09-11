import React from 'react';
import { requireStaffUser } from '@/lib/cms/auth';
import { listMediaItems } from '@/lib/cms/media';
import { MediaLibraryView } from '@/components/admin/media/MediaLibraryView';

interface MediaPageProps {
  params: Promise<{ locale: string }>;
}

export default async function MediaPage({ params }: MediaPageProps) {
  const { locale } = await params;
  const staff = await requireStaffUser();

  const { media, total } = await listMediaItems({ limit: 36 });

  return (
    <MediaLibraryView
      initialMedia={media}
      total={total}
      role={staff.role}
      userId={staff.user.id}
      locale={locale}
    />
  );
}
