import { NextResponse } from 'next/server';
import { CreativeService } from '@/lib/ai/creative-service';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();
    if (!body.variantId) {
      return NextResponse.json({ success: false, error: 'variantId is required' }, { status: 400 });
    }
    const updated = await CreativeService.selectVariant(id, body.variantId);
    return NextResponse.json({ success: true, creative: updated });
  } catch (err: any) {
    const status = err.message?.includes('Forbidden') ? 403 : 500;
    return NextResponse.json({ success: false, error: err.message }, { status });
  }
}
