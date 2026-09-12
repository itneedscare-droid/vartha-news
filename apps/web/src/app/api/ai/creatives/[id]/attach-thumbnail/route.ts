import { NextResponse } from 'next/server';
import { CreativeService } from '@/lib/ai/creative-service';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();
    if (!body.variantId || !body.articleId) {
      return NextResponse.json(
        { success: false, error: 'variantId and articleId are both required' },
        { status: 400 }
      );
    }
    const result = await CreativeService.attachThumbnailToArticle(
      id,
      body.variantId,
      body.articleId
    );
    return NextResponse.json({ success: true, result });
  } catch (err: any) {
    const status = err.message?.includes('Forbidden') ? 403 : 500;
    return NextResponse.json({ success: false, error: err.message }, { status });
  }
}
