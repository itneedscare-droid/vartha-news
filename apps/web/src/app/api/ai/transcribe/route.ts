import { NextResponse } from 'next/server';
import { AIService } from '@/lib/ai/service';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { audioUrl, mimeType, preferredLanguage, articleId } = body;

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
    const status = error.message?.includes('Forbidden') ? 403 : 500;
    return NextResponse.json({ error: error.message }, { status });
  }
}
