import React from 'react';
import { requireStaffUser } from '@/lib/cms/auth';
import { createClient } from '@/lib/supabase/server';
import { ReporterDashboard } from '@/components/admin/dashboards/ReporterDashboard';
import { EditorDashboard } from '@/components/admin/dashboards/EditorDashboard';
import { ChiefEditorDashboard } from '@/components/admin/dashboards/ChiefEditorDashboard';
import { listAssignmentsAction } from '@/lib/cms/assignments';
import { ROLES, type Article } from '@vartha/shared';

interface DashboardPageProps {
  params: Promise<{ locale: string }>;
}

export default async function DashboardPage({ params }: DashboardPageProps) {
  const { locale } = await params;
  const staff = await requireStaffUser();
  const supabase = await createClient();

  if (staff.role === ROLES.REPORTER) {
    // --- LEVEL 1 REPORTER DASHBOARD DATA ---
    const [draftsRes, awaitingRes, changesRes, assignments] = await Promise.all([
      supabase
        .from('articles')
        .select('*')
        .eq('author_id', staff.user.id)
        .eq('status', 'draft')
        .order('updated_at', { ascending: false })
        .limit(10),
      supabase
        .from('articles')
        .select('*')
        .eq('author_id', staff.user.id)
        .in('status', ['submitted', 'in_review'])
        .order('updated_at', { ascending: false }),
      supabase
        .from('articles')
        .select('*')
        .eq('author_id', staff.user.id)
        .eq('status', 'changes_requested')
        .order('updated_at', { ascending: false }),
      listAssignmentsAction({ assignedTo: staff.user.id }),
    ]);

    return (
      <ReporterDashboard
        profile={staff.profile}
        myDrafts={(draftsRes.data || []) as unknown as Article[]}
        awaitingApproval={(awaitingRes.data || []) as unknown as Article[]}
        changesRequested={(changesRes.data || []) as unknown as Article[]}
        myAssignments={assignments}
        locale={locale}
      />
    );
  }

  if (staff.role === ROLES.EDITOR) {
    // --- LEVEL 2 EDITOR DASHBOARD DATA ---
    const [pendingRes, changesRes, myArticlesRes] = await Promise.all([
      supabase
        .from('articles')
        .select(`
          *,
          author:profiles!articles_author_id_fkey(full_name, display_name_kn)
        `)
        .in('status', ['submitted', 'in_review'])
        .is('deleted_at', null)
        .order('updated_at', { ascending: false })
        .limit(15),
      supabase
        .from('articles')
        .select('*')
        .eq('status', 'changes_requested')
        .is('deleted_at', null),
      supabase
        .from('articles')
        .select('*')
        .eq('author_id', staff.user.id)
        .order('updated_at', { ascending: false })
        .limit(10),
    ]);

    return (
      <EditorDashboard
        profile={staff.profile}
        pendingReviews={(pendingRes.data || []) as unknown as Article[]}
        changesRequested={(changesRes.data || []) as unknown as Article[]}
        myArticles={(myArticlesRes.data || []) as unknown as Article[]}
        locale={locale}
      />
    );
  }

  // --- LEVEL 3 CHIEF EDITOR DASHBOARD DATA ---
  const todayIso = new Date();
  todayIso.setHours(0, 0, 0, 0);

  const [
    pendingRes,
    publishedTodayRes,
    scheduledRes,
    breakingCountRes,
    staffCountRes,
    pollsRunningRes,
    pollVotesCountRes,
    liveConfigRes,
  ] = await Promise.all([
    supabase
      .from('articles')
      .select(`
        *,
        author:profiles!articles_author_id_fkey(full_name, display_name_kn)
      `)
      .in('status', ['submitted', 'in_review'])
      .is('deleted_at', null)
      .order('updated_at', { ascending: false })
      .limit(20),
    supabase
      .from('articles')
      .select('*')
      .eq('status', 'published')
      .gte('published_at', todayIso.toISOString())
      .is('deleted_at', null),
    supabase
      .from('articles')
      .select('*')
      .eq('status', 'scheduled')
      .is('deleted_at', null),
    supabase
      .from('articles')
      .select('*', { count: 'exact', head: true })
      .eq('is_breaking', true)
      .eq('status', 'published')
      .is('deleted_at', null),
    supabase
      .from('profiles')
      .select('*', { count: 'exact', head: true })
      .eq('is_active', true),
    supabase
      .from('polls')
      .select('*', { count: 'exact', head: true })
      .eq('is_active', true)
      .is('deleted_at', null)
      .in('status', ['active', 'published']),
    supabase
      .from('poll_votes')
      .select('*', { count: 'exact', head: true }),
    supabase
      .from('youtube_live_config')
      .select('is_active')
      .limit(1)
      .maybeSingle(),
  ]);

  return (
    <ChiefEditorDashboard
      profile={staff.profile}
      pendingApproval={(pendingRes.data || []) as unknown as Article[]}
      publishedToday={(publishedTodayRes.data || []) as unknown as Article[]}
      scheduledArticles={(scheduledRes.data || []) as unknown as Article[]}
      breakingCount={breakingCountRes.count || 0}
      activeStaffCount={staffCountRes.count || 0}
      pollsRunningCount={pollsRunningRes.count || 0}
      totalVotesCount={pollVotesCountRes.count || 0}
      isLiveOn={Boolean((liveConfigRes.data as any)?.is_active)}
      locale={locale}
    />
  );
}
