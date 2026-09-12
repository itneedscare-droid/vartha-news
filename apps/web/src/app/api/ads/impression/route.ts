import { NextResponse } from 'next/server';
import { processTrackingEvent } from '@/lib/ads/tracking';

export async function POST(req: Request) {
  try {
    const result = await processTrackingEvent('impression', req);
    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ success: true, deduplicated: result.deduplicated }, { status: result.status });
  } catch (error: any) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
