import { NextResponse } from 'next/server';
import { CreativeService } from '@/lib/ai/creative-service';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const creative = await CreativeService.getCreativeById(id);
    if (!creative) {
      return NextResponse.json({ success: false, error: 'Creative not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, creative });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await CreativeService.deleteCreative(id);
    return NextResponse.json({ success: true });
  } catch (err: any) {
    const status = err.message?.includes('Forbidden') ? 403 : 500;
    return NextResponse.json({ success: false, error: err.message }, { status });
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();
    const updated = await CreativeService.updateTextOverlay(id, body.textOverlay);
    return NextResponse.json({ success: true, creative: updated });
  } catch (err: any) {
    const status = err.message?.includes('Forbidden') ? 403 : 500;
    return NextResponse.json({ success: false, error: err.message }, { status });
  }
}
