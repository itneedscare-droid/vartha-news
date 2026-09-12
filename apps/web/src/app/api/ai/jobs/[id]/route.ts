import { NextResponse } from 'next/server';
import { requireStaffUser } from '@/lib/cms/auth';
import { createClient } from '@/lib/supabase/server';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const staff = await requireStaffUser();
    const supabase = await createClient();

    const { data: job, error } = await (supabase.from('ai_jobs') as any)
      .select('*, ai_outputs(*)')
      .eq('id', id)
      .single();

    if (error || !job) {
      return NextResponse.json({ error: 'AI job not found' }, { status: 404 });
    }

    if (staff.role === 'reporter' && job.requested_by !== staff.user.id) {
      return NextResponse.json({ error: 'Forbidden: You cannot access other reporters AI jobs' }, { status: 403 });
    }

    return NextResponse.json({ job });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
