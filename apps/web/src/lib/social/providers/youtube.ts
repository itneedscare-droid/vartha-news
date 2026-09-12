import { SocialProvider } from '../provider';
import { DecryptedCredentials, OAuthCallbackResult, RefreshResult, ConnectedAccountInfo, PublishResult, ReconciliationResult, SocialPost, PreparedMedia, ExecutionState } from '../types';

export class YouTubeProvider implements SocialProvider {
  constructor() {
    if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
      // Stub warning
    }
  }

  async getAuthorizationUrl(state: string, redirectUri: string, codeChallenge?: string): Promise<string> {
    if (!process.env.GOOGLE_CLIENT_ID) throw new Error('Provider not configured: missing OAuth credentials');
    return `https://accounts.google.com/o/oauth2/v2/auth?client_id=${process.env.GOOGLE_CLIENT_ID}&redirect_uri=${redirectUri}&state=${state}&response_type=code&scope=https://www.googleapis.com/auth/youtube.upload`;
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

  validateShort(durationSeconds: number, width: number, height: number): { valid: boolean; reason?: string } {
    if (durationSeconds > 180) {
      return { valid: false, reason: 'YouTube Shorts duration cannot exceed 180 seconds (3 minutes)' };
    }
    if (height < width) {
      return { valid: false, reason: 'YouTube Shorts must have square (1:1) or vertical (9:16) aspect ratio' };
    }
    return { valid: true };
  }

  async publishPost(post: SocialPost, credentials: DecryptedCredentials, mediaPayload?: PreparedMedia, executionState?: ExecutionState): Promise<PublishResult> {
    if (!process.env.GOOGLE_CLIENT_ID) throw new Error('Provider not configured: missing OAuth credentials');
    
    const isShort = (post.metadata as any)?.youtubeContentMode === 'SHORT';
    if (isShort && mediaPayload) {
      const duration = mediaPayload.duration ?? 0;
      const width = mediaPayload.width ?? 1080;
      const height = mediaPayload.height ?? 1920;
      const validation = this.validateShort(duration, width, height);
      if (!validation.valid) {
        throw new Error(validation.reason);
      }
    }
    throw new Error('Not implemented');
  }

  async reconcilePost(post: SocialPost, credentials: DecryptedCredentials, executionState?: ExecutionState): Promise<ReconciliationResult> {
    return { found: false, outcome: 'NOT_FOUND' };
  }

  async disconnect(credentials: DecryptedCredentials): Promise<boolean> {
    throw new Error('Not implemented');
  }
}
