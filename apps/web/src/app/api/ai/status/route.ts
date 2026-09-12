import { NextResponse } from 'next/server';
import { getAIProvider, isProductionOrStagingEnvironment } from '@/lib/ai/provider';

export async function GET() {
  const provider = getAIProvider();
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

  return NextResponse.json({
    mode,
    provider: provider.name,
    model: provider.model,
    isAvailable: provider.isAvailable() && mode !== 'UNAVAILABLE',
    isProductionOrStaging: isProdOrStaging,
    message,
  });
}
