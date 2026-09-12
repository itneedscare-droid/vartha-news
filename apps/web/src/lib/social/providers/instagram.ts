import { SocialProvider } from '../provider';
import { DecryptedCredentials, OAuthCallbackResult, RefreshResult, ConnectedAccountInfo, PublishResult, ReconciliationResult, SocialPost, PreparedMedia, ExecutionState } from '../types';

export class MetaInstagramProvider implements SocialProvider {
  constructor() {
    if (!process.env.META_APP_ID || !process.env.META_APP_SECRET) {
      // Stub warning
    }
  }

  async getAuthorizationUrl(state: string, redirectUri: string, codeChallenge?: string): Promise<string> {
    if (!process.env.META_APP_ID) throw new Error('Provider not configured: missing OAuth credentials');
    return `https://www.facebook.com/v21.0/dialog/oauth?client_id=${process.env.META_APP_ID}&redirect_uri=${redirectUri}&state=${state}&scope=instagram_basic,instagram_content_publish`;
  }

  async handleOAuthCallback(code: string, redirectUri: string, codeVerifier?: string): Promise<OAuthCallbackResult> {
    throw new Error('Not implemented');
  }

  async refreshAccessToken(credentials: DecryptedCredentials): Promise<RefreshResult> {
    throw new Error('Not implemented');
  }

  async getConnectedAccount(credentials: DecryptedCredentials): Promise<ConnectedAccountInfo> {
    throw new Error('Not implemented');
  }

  async validateConnection(credentials: DecryptedCredentials): Promise<boolean> {
    throw new Error('Not implemented');
  }

  async publishPost(post: SocialPost, credentials: DecryptedCredentials, mediaPayload?: PreparedMedia, executionState?: ExecutionState): Promise<PublishResult> {
    if (!process.env.META_APP_ID) throw new Error('Provider not configured: missing OAuth credentials');
    throw new Error('Not implemented');
  }

  async reconcilePost(post: SocialPost, credentials: DecryptedCredentials, executionState?: ExecutionState): Promise<ReconciliationResult> {
    return { found: false, outcome: 'NOT_FOUND' };
  }

  async disconnect(credentials: DecryptedCredentials): Promise<boolean> {
    throw new Error('Not implemented');
  }
}
