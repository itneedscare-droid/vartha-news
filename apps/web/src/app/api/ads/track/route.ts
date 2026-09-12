import { NextResponse } from 'next/server';
import { processTrackingEvent, TrackingEventType } from '@/lib/ads/tracking';

export async function POST(req: Request) {
  try {
    // Clone request to peek eventType
    const cloned = req.clone();
    let eventType: TrackingEventType = 'impression';
    try {
      const peek = await cloned.json();
      if (peek.eventType === 'click') {
        eventType = 'click';
      }
    } catch {
      return NextResponse.json({ error: 'Malformed JSON payload' }, { status: 400 });
    }

    const result = await processTrackingEvent(eventType, req);
    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(
      {
        success: true,
        destinationUrl: result.destinationUrl,
        deduplicated: result.deduplicated,
      },
      { status: result.status }
    );
  } catch (error: any) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
