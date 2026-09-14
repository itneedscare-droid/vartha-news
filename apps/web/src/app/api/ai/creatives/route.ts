import { NextResponse } from 'next/server';
import { CreativeService } from '@/lib/ai/creative-service';
import { getCurrentStaffUser } from '@/lib/cms/auth';

export async function POST(req: Request) {
  try {
    const staff = await getCurrentStaffUser();
    if (!staff) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    const body = await req.json();
    const result = await CreativeService.generateCreative(body);
    return NextResponse.json({ success: true, creative: result });
  } catch (err: any) {
    const status = err.message?.includes('Forbidden')
      ? 403
      : err.message?.includes('Rate limit')
      ? 429
      : err.message?.includes('required')
      ? 400
      : 500;
    return NextResponse.json({ success: false, error: err.message || 'Generation failed' }, { status });
  }
}

export async function GET(req: Request) {
  try {
    const staff = await getCurrentStaffUser();
    if (!staff) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    const { searchParams } = new URL(req.url);
    const articleId = searchParams.get('articleId') || undefined;
    const creativeType = searchParams.get('creativeType') || undefined;
    const status = searchParams.get('status') || undefined;
    const limit = searchParams.get('limit') ? parseInt(searchParams.get('limit')!, 10) : 20;
    const offset = searchParams.get('offset') ? parseInt(searchParams.get('offset')!, 10) : 0;

    const result = await CreativeService.listCreatives({
      articleId,
      creativeType,
      status,
      limit,
      offset,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to list creatives' },
      { status: 500 }
    );
  }
}
