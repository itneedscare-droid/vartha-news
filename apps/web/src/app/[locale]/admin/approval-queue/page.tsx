import React from 'react';
import { requireStaffUser } from '@/lib/cms/auth';
import { createClient } from '@/lib/supabase/server';
import { ApprovalQueueList } from '@/components/admin/approval/ApprovalQueueList';
import { ROLES, type Article } from '@vartha/shared';

interface ApprovalQueuePageProps {
  params: Promise<{ locale: string }>;
}

export default async function ApprovalQueuePage({ params }: ApprovalQueuePageProps) {
  const { locale } = await params;
  const staff = await requireStaffUser();

  if (staff.role === ROLES.REPORTER) {
    throw new Error('Unauthorized: Reporters cannot access the approval queue');
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('articles')
    .select(`
      *,
      author:profiles!articles_author_id_fkey(id, full_name, display_name_kn, avatar_url),
      category:categories!articles_category_id_fkey(id, name_kn, name_en)
    `)
    .in('status', ['submitted', 'in_review'])
    .is('deleted_at', null)
    .order('updated_at', { ascending: false });

  if (error) {
    throw new Error(`Failed to load approval queue: ${error.message}`);
  }

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-gray-200">
        <h2 className="text-2xl font-black text-gray-900 tracking-tight">
          {locale === 'kn' ? 'ಸಂಪಾದಕೀಯ ಅನುಮೋದನೆ ಸಾಲು (Approval Queue)' : 'Editorial Approval Queue'}
        </h2>
        <p className="text-xs text-gray-500">
          {locale === 'kn'
            ? 'ವರದಿಗಾರರು ಸಲ್ಲಿಸಿದ ಲೇಖನಗಳನ್ನು ಪರಿಶೀಲಿಸಿ, ಅನುಮೋದಿಸಿ ಅಥವಾ ತಿದ್ದುಪಡಿ ಕೋರಿ.'
            : 'Review incoming reporter submissions, request revisions with mandatory reasons, or give final approval.'}
        </p>
      </div>

      <ApprovalQueueList
        articles={(data || []) as unknown as Article[]}
        role={staff.role}
        locale={locale}
      />
    </div>
  );
}
