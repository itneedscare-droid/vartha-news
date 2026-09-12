import { SocialProvider } from '../provider';
import { DecryptedCredentials, OAuthCallbackResult, RefreshResult, ConnectedAccountInfo, PublishResult, ReconciliationResult, SocialPost, PreparedMedia, ExecutionState } from '../types';

export class XProvider implements SocialProvider {
  constructor() {
    if (!process.env.X_CLIENT_ID || !process.env.X_CLIENT_SECRET) {
      // Stub warning
    }
  }

  async getAuthorizationUrl(state: string, redirectUri: string, codeChallenge?: string): Promise<string> {
    if (!process.env.X_CLIENT_ID) throw new Error('Provider not configured: missing OAuth credentials');
    return `https://twitter.com/i/oauth2/authorize?response_type=code&client_id=${process.env.X_CLIENT_ID}&redirect_uri=${redirectUri}&state=${state}&code_challenge=${codeChallenge}&code_challenge_method=S256&scope=tweet.write users.read offline.access media.write`;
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
    if (!process.env.X_CLIENT_ID) throw new Error('Provider not configured: missing OAuth credentials');
    throw new Error('Not implemented');
  }

  async reconcilePost(post: SocialPost, credentials: DecryptedCredentials, executionState?: ExecutionState): Promise<ReconciliationResult> {
    return { found: false, outcome: 'NOT_FOUND' };
  }

  async disconnect(credentials: DecryptedCredentials): Promise<boolean> {
    throw new Error('Not implemented');
  }
}
