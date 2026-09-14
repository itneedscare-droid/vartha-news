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
    const { action, reason } = body;

    if (!['ACCEPTED', 'REJECTED', 'PARTIALLY_APPLIED'].includes(action)) {
      return NextResponse.json(
        { success: false, error: 'Invalid action. Must be ACCEPTED, REJECTED, or PARTIALLY_APPLIED' },
        { status: 400 }
      );
    }

    const updated = await AIService.reviewOutput(id, action, reason);
    return NextResponse.json({ success: true, output: updated });
  } catch (error: any) {
    const status = error.message?.includes('Forbidden') ? 403 : error.message?.includes('Unauthorized') ? 401 : 500;
    return NextResponse.json({ success: false, error: error.message }, { status });
  }
}
