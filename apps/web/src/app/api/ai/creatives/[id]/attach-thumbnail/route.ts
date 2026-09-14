import { NextResponse } from 'next/server';
import { CreativeService } from '@/lib/ai/creative-service';
import { getCurrentStaffUser } from '@/lib/cms/auth';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await getCurrentStaffUser();
    if (!staff) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    if (!id || !UUID_REGEX.test(id)) {
      return NextResponse.json({ success: false, error: 'Invalid creative ID' }, { status: 400 });
    }

    const body = await req.json();
    if (!body.variantId || !body.articleId) {
      return NextResponse.json(
        { success: false, error: 'variantId and articleId are both required' },
        { status: 400 }
      );
    }

    if (!UUID_REGEX.test(body.variantId) || !UUID_REGEX.test(body.articleId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid UUID format for variantId or articleId' },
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
    const status = err.message?.includes('Forbidden') ? 403 : err.message?.includes('Unauthorized') ? 401 : 500;
    return NextResponse.json({ success: false, error: err.message }, { status });
  }
}
