import {
  DecryptedCredentials,
  OAuthCallbackResult,
  RefreshResult,
  ConnectedAccountInfo,
  PublishResult,
  ReconciliationResult,
  SocialPost,
  PreparedMedia,
  ExecutionState,
  SocialPlatform
} from './types';

export class ProviderUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProviderUnavailableError';
  }
}

export interface SocialProvider {
  getAuthorizationUrl(state: string, redirectUri: string, codeChallenge?: string): Promise<string>;
  handleOAuthCallback(code: string, redirectUri: string, codeVerifier?: string): Promise<OAuthCallbackResult>;
  refreshAccessToken(credentials: DecryptedCredentials): Promise<RefreshResult>;
  getConnectedAccount(credentials: DecryptedCredentials): Promise<ConnectedAccountInfo>;
  validateConnection(credentials: DecryptedCredentials): Promise<boolean>;
  publishPost(post: SocialPost, credentials: DecryptedCredentials, mediaPayload?: PreparedMedia, executionState?: ExecutionState): Promise<PublishResult>;
  reconcilePost(post: SocialPost, credentials: DecryptedCredentials, executionState?: ExecutionState): Promise<ReconciliationResult>;
  disconnect(credentials: DecryptedCredentials): Promise<boolean>;
}

export function isProductionOrStagingEnvironment(): boolean {
  return process.env.NODE_ENV === 'production' && (process.env.VERCEL_ENV === 'production' || process.env.VERCEL_ENV === 'preview');
}

import { MetaFacebookProvider } from './providers/facebook';
import { MetaInstagramProvider } from './providers/instagram';
import { XProvider } from './providers/x';
import { YouTubeProvider } from './providers/youtube';
import { MockFacebookProvider, MockInstagramProvider, MockXProvider, MockYouTubeProvider } from './providers/mock-providers';

export function getSocialProvider(platform: SocialPlatform): SocialProvider {
  const isProd = isProductionOrStagingEnvironment();
  if (isProd) {
    switch (platform) {
      case 'facebook': return new MetaFacebookProvider();
      case 'instagram': return new MetaInstagramProvider();
      case 'x': return new XProvider();
      case 'youtube': return new YouTubeProvider();
      default: throw new ProviderUnavailableError(`Unknown platform ${platform}`);
    }
  } else {
    switch (platform) {
      case 'facebook': return new MockFacebookProvider();
      case 'instagram': return new MockInstagramProvider();
      case 'x': return new MockXProvider();
      case 'youtube': return new MockYouTubeProvider();
      default: throw new ProviderUnavailableError(`Unknown platform ${platform}`);
    }
  }
}
