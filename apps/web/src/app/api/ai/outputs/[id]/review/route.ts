import { NextResponse } from 'next/server';
import { AIService } from '@/lib/ai/service';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await req.json();
    const { action, reason } = body;

    if (!['ACCEPTED', 'REJECTED', 'PARTIALLY_APPLIED'].includes(action)) {
      return NextResponse.json(
        { error: 'Invalid action. Must be ACCEPTED, REJECTED, or PARTIALLY_APPLIED' },
        { status: 400 }
      );
    }

    const updated = await AIService.reviewOutput(id, action, reason);
    return NextResponse.json({ success: true, output: updated });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
