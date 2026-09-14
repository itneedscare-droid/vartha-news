import { NextResponse } from 'next/server';
import { CreativeService } from '@/lib/ai/creative-service';
import { getCurrentStaffUser } from '@/lib/cms/auth';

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
    let reviewNotes: string | undefined;
    try {
      const body = await req.json();
      reviewNotes = body.reviewNotes;
    } catch {
      // Body may be empty
    }
    const updated = await CreativeService.reviewCreative(id, 'approve', reviewNotes);
    return NextResponse.json({ success: true, creative: updated });
  } catch (err: any) {
    const status = err.message?.includes('Forbidden') ? 403 : err.message?.includes('Unauthorized') ? 401 : 500;
    return NextResponse.json({ success: false, error: err.message }, { status });
  }
}
