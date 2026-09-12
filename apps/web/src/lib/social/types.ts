export type SocialPlatform = 'facebook' | 'instagram' | 'x' | 'youtube';
export type SocialAccountStatus = 'ACTIVE' | 'REAUTH_REQUIRED' | 'DISCONNECTED' | 'ERROR';
export type SocialPostStatus = 'DRAFT' | 'READY_FOR_REVIEW' | 'APPROVED' | 'SCHEDULED' | 'PUBLISHING' | 'PUBLISHED' | 'FAILED' | 'CANCELLED' | 'REJECTED';
export type YouTubeContentMode = 'STANDARD_VIDEO' | 'SHORT';

export interface SocialAccount {
  id: string;
  platform: SocialPlatform;
  account_type: string;
  external_account_id: string;
  display_name: string;
  username?: string | null;
  status: SocialAccountStatus;
  provider: string;
  scopes: string[];
  token_expires_at?: string | null;
  metadata: Record<string, any>;
  connected_by?: string | null;
  created_at: string;
  updated_at: string;
  disconnected_at?: string | null;
}

export interface SocialPost {
  id: string;
  article_id?: string | null;
  social_account_id: string;
  created_by: string;
  approved_by?: string | null;
  approved_at?: string | null;
  status: SocialPostStatus;
  caption: string;
  title?: string | null;
  description?: string | null;
  hashtags: string[];
  creative_id?: string | null;
  media_id?: string | null;
  external_post_id?: string | null;
  external_url?: string | null;
  scheduled_at?: string | null;
  published_at?: string | null;
  failed_at?: string | null;
  failure_code?: string | null;
  failure_message_safe?: string | null;
  attempt_count: number;
  worker_claim_id?: string | null;
  claimed_at?: string | null;
  idempotency_key: string;
  metadata: Record<string, any>;
  rejection_reason?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SocialPostAttempt {
  id: string;
  social_post_id: string;
  attempt_number: number;
  started_at: string;
  completed_at?: string | null;
  result: 'SUCCESS' | 'FAILED' | 'RATE_LIMITED' | 'TIMEOUT' | 'UNKNOWN' | 'RECONCILED_SUCCESS';
  provider: string;
  provider_request_id?: string | null;
  external_post_id?: string | null;
  safe_error_code?: string | null;
  safe_error_message?: string | null;
}

export interface DecryptedCredentials {
  accessToken: string;
  refreshToken?: string;
  tokenExpiresAt?: Date;
  platformUserId: string;
  pageId?: string;
  [key: string]: unknown;
}

export interface ConnectedAccountInfo {
  externalAccountId: string;
  displayName: string;
  username?: string;
  platform: SocialPlatform;
}

export interface OAuthCallbackResult {
  credentials: DecryptedCredentials;
  accountInfo: ConnectedAccountInfo;
}

export interface RefreshResult {
  credentials: DecryptedCredentials;
  expiresAt?: Date;
}

export interface PreparedMedia {
  url: string;
  mimeType: string;
  size?: number;
  width?: number;
  height?: number;
  duration?: number;
  isSignedUrl?: boolean;
}

export interface ExecutionState {
  providerSessionId?: string;
  resumableUploadUri?: string;
  lastKnownOffset?: number;
  expiresAt?: Date;
  [key: string]: unknown;
}

export interface PublishResult {
  success: boolean;
  externalPostId?: string;
  externalUrl?: string;
  resumableUploadUri?: string;
  lastKnownOffset?: number;
  providerRequestId?: string;
}

export interface ReconciliationResult {
  found: boolean;
  externalPostId?: string;
  externalUrl?: string;
  outcome: 'FOUND' | 'NOT_FOUND' | 'UNKNOWN';
}

export interface SocialClaimedPost {
  post_id: string;
  claim_id: string;
  social_account_id: string;
  caption: string;
  title?: string;
  description?: string;
  hashtags: string[];
  metadata: Record<string, any>;
  creative_id?: string;
  media_id?: string;
  idempotency_key: string;
  attempt_count?: number;
}
