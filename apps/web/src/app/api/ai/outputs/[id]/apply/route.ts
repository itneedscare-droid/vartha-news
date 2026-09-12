import { NextResponse } from 'next/server';
import { AIService } from '@/lib/ai/service';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await req.json();
    const { articleId, fieldsToApply } = body;

    if (!articleId || !fieldsToApply) {
      return NextResponse.json(
        { error: 'Missing required parameters: articleId and fieldsToApply' },
        { status: 400 }
      );
    }

    const applied = await AIService.applyToArticle(id, articleId, fieldsToApply);
    return NextResponse.json({ success: true, applied });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
