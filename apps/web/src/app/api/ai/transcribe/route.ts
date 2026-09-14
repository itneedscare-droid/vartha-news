import { NextResponse } from 'next/server';
import { AIService } from '@/lib/ai/service';
import { getCurrentStaffUser } from '@/lib/cms/auth';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  try {
    const staff = await getCurrentStaffUser();
    if (!staff) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { audioUrl, mimeType, preferredLanguage, articleId } = body;

    if (!audioUrl || typeof audioUrl !== 'string') {
      return NextResponse.json({ success: false, error: 'audioUrl is required' }, { status: 400 });
    }

    if (articleId && !UUID_REGEX.test(articleId)) {
      return NextResponse.json({ success: false, error: 'Invalid article ID' }, { status: 400 });
    }

    const result = await AIService.createAndRunJob({
      jobType: 'transcription',
      articleId,
      inputData: {
        audioUrl,
        mimeType: mimeType || 'audio/m4a',
        preferredLanguage: preferredLanguage || 'kn',
      },
    });

    return NextResponse.json(result);
  } catch (error: any) {
    const status = error.message?.includes('Forbidden') ? 403 : error.message?.includes('Unauthorized') ? 401 : 500;
    return NextResponse.json({ success: false, error: error.message }, { status });
  }
}
