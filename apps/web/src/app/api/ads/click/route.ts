import { NextResponse } from 'next/server';
import {
  processTrackingEvent,
  validateAdEligibility,
  getClientIp,
  hashIp,
  detectDeviceType,
  isRateLimited,
  isDuplicateEvent,
} from '@/lib/ads/tracking';
import { validateDestinationUrl } from '@/lib/ads/validation';
import { createAdminClient } from '@/lib/supabase/admin';

export async function POST(req: Request) {
  try {
    const result = await processTrackingEvent('click', req);
    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(
      { success: true, destinationUrl: result.destinationUrl, deduplicated: result.deduplicated },
      { status: result.status }
    );
  } catch (error: any) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// Optional Direct Click Redirect: GET /api/ads/click?adId=...&placement=...
// Strictly validates eligibility and redirects ONLY to the ad.destination_url in the database.
// Rejects open redirects and non-eligible ads.
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const adId = url.searchParams.get('adId');
    const placement = url.searchParams.get('placement') || undefined;

    if (!adId) {
      return NextResponse.json({ error: 'adId query parameter is required' }, { status: 400 });
    }

    const ip = getClientIp(req);
    const ipHashed = hashIp(ip);
    if (isRateLimited(ipHashed)) {
      return NextResponse.json({ error: 'Too Many Requests' }, { status: 429 });
    }

    const eligibility = await validateAdEligibility(adId, placement);
    if (!eligibility.eligible || !eligibility.ad) {
      return NextResponse.json({ error: eligibility.error }, { status: eligibility.status });
    }

    // Record click if not duplicate
    if (!isDuplicateEvent('click', adId, ipHashed)) {
      const supabase = createAdminClient();
      const userAgent = (req.headers.get('user-agent') || '').slice(0, 500);
      const referrer = req.headers.get('referer')?.slice(0, 2048) || null;
      const deviceType = detectDeviceType(userAgent);

      await supabase.from('ad_clicks').insert({
        ad_id: eligibility.ad.id,
        page_url: referrer || '/',
        ip_hash: ipHashed,
        user_agent: userAgent,
        referrer: referrer,
        device_type: deviceType,
      });
    }

    // If advertisement has no destination URL, return 200 with notice
    if (!eligibility.ad.destination_url || !eligibility.ad.destination_url.trim()) {
      return NextResponse.json(
        { message: 'Advertisement has no destination URL configured' },
        { status: 200 }
      );
    }

    // Strictly validate destination URL before redirecting
    const destValidation = validateDestinationUrl(eligibility.ad.destination_url);
    if (!destValidation.valid) {
      return NextResponse.json({ error: destValidation.error || 'Invalid destination URL configuration' }, { status: 400 });
    }

    // Strictly redirect to the database destination_url
    return NextResponse.redirect(eligibility.ad.destination_url, 302);
  } catch (error: any) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
