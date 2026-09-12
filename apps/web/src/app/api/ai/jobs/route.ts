import { NextResponse } from 'next/server';
import { AIService } from '@/lib/ai/service';
import { requireStaffUser } from '@/lib/cms/auth';
import { createClient } from '@/lib/supabase/server';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { jobType, articleId, submissionId, sourceDocumentId, idempotencyKey, inputData, metadata } = body;

    if (!jobType || !inputData) {
      return NextResponse.json({ error: 'Missing required parameters: jobType and inputData' }, { status: 400 });
    }

    const result = await AIService.createAndRunJob({
      jobType,
      articleId,
      submissionId,
      sourceDocumentId,
      idempotencyKey,
      inputData,
      metadata,
    });

    return NextResponse.json(result);
  } catch (error: any) {
    const status = error.message?.includes('Forbidden') ? 403 : error.name === 'ProviderUnavailableError' ? 503 : 500;
    return NextResponse.json({ error: error.message || 'AI job execution failed' }, { status });
  }
}

export async function GET(req: Request) {
  try {
    const staff = await requireStaffUser();
    const { searchParams } = new URL(req.url);
    const articleId = searchParams.get('articleId');
    const jobType = searchParams.get('jobType');

    const supabase = await createClient();
    let query = (supabase.from('ai_jobs') as any)
      .select('*, ai_outputs(*)')
      .order('created_at', { ascending: false });

    if (articleId) {
      query = query.eq('article_id', articleId);
    }
    if (jobType) {
      query = query.eq('job_type', jobType);
    }

    // Role-based visibility
    if (staff.role === 'reporter') {
      query = query.eq('requested_by', staff.user.id);
    }

    const { data: jobs, error } = await query.limit(50);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ jobs });
  } catch (error: any) {
    const status = error.message?.includes('Unauthorized') ? 401 : 500;
    return NextResponse.json({ error: error.message }, { status });
  }
}
