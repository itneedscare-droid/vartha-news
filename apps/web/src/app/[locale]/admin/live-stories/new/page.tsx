import React from 'react';
import { requireStaffUser } from '@/lib/cms/auth';
import { createClient } from '@/lib/supabase/server';
import { CreateLiveStoryModal } from '@/components/admin/live-stories/CreateLiveStoryModal';
import { PERMISSIONS, ROLES } from '@vartha/shared';
import Link from 'next/link';

interface NewLiveStoryPageProps {
  params: Promise<{ locale: string }>;
}

export default async function NewLiveStoryPage({ params }: NewLiveStoryPageProps) {
  const { locale } = await params;
  const staff = await requireStaffUser();

  const canCreate =
    staff.role === ROLES.CHIEF_EDITOR ||
    staff.role === ROLES.EDITOR ||
    staff.role === ROLES.REPORTER ||
    staff.hasPermission(PERMISSIONS.LIVE_STORY_CREATE);

  if (!canCreate) {
    throw new Error('Unauthorized: Missing live story creation permission');
  }

  const supabase = await createClient();
  const { data: categoriesData } = await supabase
    .from('categories')
    .select('id, name_kn, name_en, slug')
    .eq('is_active', true)
    .order('sort_order', { ascending: true });

  const categories = (categoriesData || []).map((c: any) => ({
    id: c.id,
    name_kn: c.name_kn,
    name_en: c.name_en,
    slug: c.slug,
  }));

  const prefix = locale === 'en' ? '/en/admin' : '/admin';
  const isKn = locale !== 'en';

  return (
    <div className="max-w-2xl mx-auto py-8">
      <div className="mb-6 flex items-center justify-between">
        <Link
          href={`${prefix}/live-stories`}
          className="text-xs text-gray-500 hover:text-gray-800 flex items-center gap-1 font-semibold"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          <span>{isKn ? 'ಲೈವ್ ಸ್ಟೋರೀಸ್‌ಗೆ ಹಿಂತಿರುಗಿ' : 'Back to Live Stories'}</span>
        </Link>
      </div>

      <CreateLiveStoryModal
        isOpen={true}
        onClose={() => {}}
        categories={categories}
        locale={locale}
      />
    </div>
  );
}
