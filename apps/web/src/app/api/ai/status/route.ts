import { NextResponse } from 'next/server';
import { getCurrentStaffUser } from '@/lib/cms/auth';
import { getAIProvider, isProductionOrStagingEnvironment } from '@/lib/ai/provider';
import { getAIImageProvider } from '@/lib/ai/image-provider';

export async function GET() {
  const staff = await getCurrentStaffUser();
  if (!staff) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const provider = getAIProvider();
  const imageProvider = getAIImageProvider();
  const isProdOrStaging = isProductionOrStagingEnvironment();

  let mode: 'LIVE_AI' | 'MOCK' | 'UNAVAILABLE' = 'UNAVAILABLE';
  let message = '';

  if (provider.isAvailable()) {
    if (provider.name === 'mock') {
      if (isProdOrStaging) {
        mode = 'UNAVAILABLE';
        message = 'Mock provider is prohibited in production/staging environments.';
      } else {
        mode = 'MOCK';
        message = 'Development mode: Deterministic test fixtures only (Not real AI).';
      }
    } else {
      mode = 'LIVE_AI';
      message = `Connected to live provider: ${provider.name} (${provider.model}).`;
    }
  } else {
    mode = 'UNAVAILABLE';
    message = 'AI provider is unavailable or unconfigured on the server.';
  }

  let imageMode: 'LIVE_AI' | 'MOCK' | 'UNAVAILABLE' = 'UNAVAILABLE';
  let imageMessage = '';

  if (imageProvider.isAvailable()) {
    if (imageProvider.name === 'mock') {
      if (isProdOrStaging) {
        imageMode = 'UNAVAILABLE';
        imageMessage = 'Mock image provider is prohibited in production/staging.';
      } else {
        imageMode = 'MOCK';
        imageMessage = 'Development mode: Deterministic creative mock visuals.';
      }
    } else {
      imageMode = 'LIVE_AI';
      imageMessage = `Connected to live image provider: ${imageProvider.name} (${imageProvider.model}).`;
    }
  } else {
    imageMode = 'UNAVAILABLE';
    imageMessage = 'AI image provider is unavailable or unconfigured.';
  }

  return NextResponse.json({
    mode,
    provider: provider.name,
    model: provider.model,
    isAvailable: provider.isAvailable() && mode !== 'UNAVAILABLE',
    isProductionOrStaging: isProdOrStaging,
    message,
    imageProvider: {
      mode: imageMode,
      name: imageProvider.name,
      model: imageProvider.model,
      isAvailable: imageProvider.isAvailable() && imageMode !== 'UNAVAILABLE',
      message: imageMessage,
    },
  });
}
