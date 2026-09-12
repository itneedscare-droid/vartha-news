import { SocialProvider, ProviderUnavailableError, isProductionOrStagingEnvironment } from '../provider';
import {
  DecryptedCredentials,
  OAuthCallbackResult,
  RefreshResult,
  ConnectedAccountInfo,
  PublishResult,
  ReconciliationResult,
  SocialPost,
  PreparedMedia,
  ExecutionState
} from '../types';

abstract class BaseMockProvider implements SocialProvider {
  protected platformName: string;

  constructor(platformName: string) {
    this.platformName = platformName;
    if (isProductionOrStagingEnvironment()) {
      throw new ProviderUnavailableError(`Mock ${this.platformName} provider is strictly forbidden in staging and production environments.`);
    }
  }

  async getAuthorizationUrl(state: string, redirectUri: string, codeChallenge?: string): Promise<string> {
    return `http://localhost:3000/api/social/oauth/${this.platformName}/callback?code=mock_code&state=${state}`;
  }

  async handleOAuthCallback(code: string, redirectUri: string, codeVerifier?: string): Promise<OAuthCallbackResult> {
    return {
      credentials: {
        accessToken: `mock_access_token_${this.platformName}`,
        platformUserId: `mock_user_${this.platformName}`,
      },
      accountInfo: {
        externalAccountId: `mock_user_${this.platformName}`,
        displayName: `Mock ${this.platformName} Account`,
        platform: this.platformName as any,
      }
    };
  }

  async refreshAccessToken(credentials: DecryptedCredentials): Promise<RefreshResult> {
    return {
      credentials: {
        ...credentials,
        accessToken: `mock_refreshed_token_${this.platformName}_${Date.now()}`
      }
    };
  }

  async getConnectedAccount(credentials: DecryptedCredentials): Promise<ConnectedAccountInfo> {
    return {
      externalAccountId: credentials.platformUserId,
      displayName: `Mock ${this.platformName} Account`,
      platform: this.platformName as any,
    };
  }

  async validateConnection(credentials: DecryptedCredentials): Promise<boolean> {
    return true;
  }

  async publishPost(post: SocialPost, credentials: DecryptedCredentials, mediaPayload?: PreparedMedia, executionState?: ExecutionState): Promise<PublishResult> {
    return {
      success: true,
      externalPostId: `mock_post_id_${Date.now()}`,
      externalUrl: `https://${this.platformName}.com/mock_post/${Date.now()}`,
    };
  }

  async reconcilePost(post: SocialPost, credentials: DecryptedCredentials, executionState?: ExecutionState): Promise<ReconciliationResult> {
    return {
      found: true,
      outcome: 'FOUND',
      externalPostId: post.external_post_id || `mock_post_id_${Date.now()}`,
      externalUrl: post.external_url || `https://${this.platformName}.com/mock_post/${Date.now()}`,
    };
  }

  async disconnect(credentials: DecryptedCredentials): Promise<boolean> {
    return true;
  }
}

export class MockFacebookProvider extends BaseMockProvider {
  constructor() {
    super('facebook');
  }
}

export class MockInstagramProvider extends BaseMockProvider {
  constructor() {
    super('instagram');
  }
}

export class MockXProvider extends BaseMockProvider {
  constructor() {
    super('x');
  }
}

export class MockYouTubeProvider extends BaseMockProvider {
  constructor() {
    super('youtube');
  }
}
