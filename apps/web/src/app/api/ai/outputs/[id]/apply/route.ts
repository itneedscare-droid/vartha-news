import { NextResponse } from 'next/server';
import { AIService } from '@/lib/ai/service';
import { getCurrentStaffUser } from '@/lib/cms/auth';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const staff = await getCurrentStaffUser();
    if (!staff) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    if (!id || !UUID_REGEX.test(id)) {
      return NextResponse.json({ success: false, error: 'Invalid output ID' }, { status: 400 });
    }

    const body = await req.json();
    const { articleId, fieldsToApply } = body;

    if (!articleId || !fieldsToApply) {
      return NextResponse.json(
        { success: false, error: 'Missing required parameters: articleId and fieldsToApply' },
        { status: 400 }
      );
    }

    if (!UUID_REGEX.test(articleId)) {
      return NextResponse.json({ success: false, error: 'Invalid article ID' }, { status: 400 });
    }

    if (typeof fieldsToApply !== 'object' || Array.isArray(fieldsToApply)) {
      return NextResponse.json({ success: false, error: 'fieldsToApply must be an object' }, { status: 400 });
    }

    const applied = await AIService.applyToArticle(id, articleId, fieldsToApply);
    return NextResponse.json({ success: true, applied });
  } catch (error: any) {
    const status = error.message?.includes('Forbidden') ? 403 : error.message?.includes('Unauthorized') ? 401 : 500;
    return NextResponse.json({ success: false, error: error.message }, { status });
  }
}
