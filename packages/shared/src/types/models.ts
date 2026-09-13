import type { Database } from './database';

// Row types
export type Profile = Database['public']['Tables']['profiles']['Row'];
export type ProfileInsert = Database['public']['Tables']['profiles']['Insert'];
export type ProfileUpdate = Database['public']['Tables']['profiles']['Update'];

export type PermissionRow = Database['public']['Tables']['permissions']['Row'];
export type RolePermission = Database['public']['Tables']['role_permissions']['Row'];
export type UserPermission = Database['public']['Tables']['user_permissions']['Row'];

export type Category = Database['public']['Tables']['categories']['Row'];
export type CategoryInsert = Database['public']['Tables']['categories']['Insert'];
export type CategoryUpdate = Database['public']['Tables']['categories']['Update'];

export type Tag = Database['public']['Tables']['tags']['Row'];
export type TagInsert = Database['public']['Tables']['tags']['Insert'];

export type Article = Database['public']['Tables']['articles']['Row'];
export type ArticleInsert = Database['public']['Tables']['articles']['Insert'];
export type ArticleUpdate = Database['public']['Tables']['articles']['Update'];

export type ArticleTranslation = Database['public']['Tables']['article_translations']['Row'];
export type ArticleTranslationInsert = Database['public']['Tables']['article_translations']['Insert'];
export type ArticleTranslationUpdate = Database['public']['Tables']['article_translations']['Update'];

export type ArticleVersion = Database['public']['Tables']['article_versions']['Row'];
export type ArticleVersionInsert = Database['public']['Tables']['article_versions']['Insert'];
export type ArticleVersionUpdate = Database['public']['Tables']['article_versions']['Update'];

export type ArticleCorrection = Database['public']['Tables']['article_corrections']['Row'];
export type ArticleCorrectionInsert = Database['public']['Tables']['article_corrections']['Insert'];
export type ArticleCorrectionUpdate = Database['public']['Tables']['article_corrections']['Update'];

export interface ArticleDiffField<T = unknown> {
  field: string;
  before: T;
  after: T;
  changed: boolean;
}

export interface ArticleDiffResult {
  changedFieldsCount: number;
  fields: Record<string, ArticleDiffField>;
}

export type Media = Database['public']['Tables']['media']['Row'];
export type MediaInsert = Database['public']['Tables']['media']['Insert'];
export type MediaUpdate = Database['public']['Tables']['media']['Update'];

export type ArticleMedia = Database['public']['Tables']['article_media']['Row'];
export type ArticleTag = Database['public']['Tables']['article_tags']['Row'];

export type SocialPost = Database['public']['Tables']['social_posts']['Row'];
export type SocialPostInsert = Database['public']['Tables']['social_posts']['Insert'];
export type SocialPostUpdate = Database['public']['Tables']['social_posts']['Update'];

export type AdPlacement = Database['public']['Tables']['ad_placements']['Row'];
export type Advertisement = Database['public']['Tables']['advertisements']['Row'];
export type AdImpression = Database['public']['Tables']['ad_impressions']['Row'];
export type AdClick = Database['public']['Tables']['ad_clicks']['Row'];

export type YouTubeLiveConfig = Database['public']['Tables']['youtube_live_config']['Row'];

export type Poll = Database['public']['Tables']['polls']['Row'];
export type PollOption = Database['public']['Tables']['poll_options']['Row'];
export type PollVote = Database['public']['Tables']['poll_votes']['Row'];

export type Tip = Database['public']['Tables']['tips']['Row'];
export type TipInsert = Database['public']['Tables']['tips']['Insert'];
export type TipUpdate = Database['public']['Tables']['tips']['Update'];
export type TipMedia = Database['public']['Tables']['tip_media']['Row'];

export type Notification = Database['public']['Tables']['notifications']['Row'];
export type PushSubscription = Database['public']['Tables']['push_subscriptions']['Row'];
export type NotificationPreference = Database['public']['Tables']['notification_preferences']['Row'];

export type SiteSetting = Database['public']['Tables']['site_settings']['Row'];
export type AuditLog = Database['public']['Tables']['audit_log']['Row'];
export type AnalyticsEvent = Database['public']['Tables']['analytics_events']['Row'];
export type AnalyticsEventInsert = Database['public']['Tables']['analytics_events']['Insert'];

export type Assignment = Database['public']['Tables']['assignments']['Row'];
export type AssignmentInsert = Database['public']['Tables']['assignments']['Insert'];
export type AssignmentUpdate = Database['public']['Tables']['assignments']['Update'];
export type AssignmentPriority = 'urgent' | 'high' | 'normal' | 'low';
export type AssignmentStatus = 'assigned' | 'in_progress' | 'submitted' | 'completed' | 'cancelled';

export interface EditorialCorrection {
  notice_kn: string;
  notice_en?: string;
  reason_kn: string;
  reason_en?: string;
  corrected_at: string;
  corrected_by?: string;
}

export interface AiThumbnailMetadata {
  is_ai_thumbnail: boolean;
  ai_thumbnail_prompt?: string;
  generated_at?: string;
  confirmed_by?: string;
  is_sensitive_override?: boolean;
}

// Phase 5 AI Newsroom Data Models
export interface AiJob {
  id: string;
  requested_by: string;
  article_id?: string | null;
  submission_id?: string | null;
  source_document_id?: string | null;
  job_type: string;
  status: string;
  provider: string;
  model: string;
  input_reference: Record<string, unknown>;
  output_reference: Record<string, unknown>;
  error_message?: string | null;
  retry_count: number;
  idempotency_key?: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  started_at?: string | null;
  completed_at?: string | null;
  cancelled_at?: string | null;
}

export interface AiOutput {
  id: string;
  job_id: string;
  article_id?: string | null;
  source_reference: Record<string, unknown>;
  provider: string;
  model: string;
  output_type: string;
  structured_output: Record<string, unknown>;
  confidence_metadata: {
    confidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
    quality?: string;
    notes?: string;
  };
  review_status: 'PENDING_REVIEW' | 'ACCEPTED' | 'REJECTED' | 'PARTIALLY_APPLIED';
  accepted_by?: string | null;
  accepted_at?: string | null;
  rejection_reason?: string | null;
  applied_changes?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface AiDocumentSource {
  id: string;
  media_id: string;
  article_id?: string | null;
  file_type: string;
  ocr_status: 'pending' | 'processing' | 'completed' | 'failed' | 'not_applicable';
  extracted_text?: string | null;
  extracted_facts: Record<string, unknown>;
  source_traceability: Record<string, unknown>;
  created_by?: string | null;
  created_at: string;
}

// Structured AI Output Types
export interface HeadlineOption {
  type: 'factual' | 'concise' | 'mobile' | 'seo';
  headline_kn: string;
  headline_en?: string;
}

export interface SummaryBundle {
  dek_kn: string;
  dek_en?: string;
  short_summary_kn: string;
  short_summary_en?: string;
  key_points_kn: string[];
  key_points_en?: string[];
}

export interface TranslationBundle {
  source_locale: string;
  target_locale: string;
  title: string;
  content: unknown;
  content_plain: string;
  excerpt?: string;
  preserved_entities: {
    names: string[];
    locations: string[];
    dates: string[];
    numbers: string[];
    quotes: string[];
  };
}

export interface SeoBundle {
  seo_title_kn: string;
  seo_title_en?: string;
  seo_description_kn: string;
  seo_description_en?: string;
  keywords: string[];
  slug_suggestion: string;
  social_preview_text: string;
}

export interface StructuredFact {
  type: 'SOURCE FACT' | 'AI INFERENCE' | 'AI SUGGESTION';
  category: 'organization' | 'date' | 'event' | 'person' | 'location' | 'statistic' | 'statement' | 'contact';
  content: string;
  source_quote?: string;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
}

export interface ReviewWarning {
  code: string;
  severity: 'high' | 'medium' | 'low';
  title: string;
  description: string;
  suggested_action: string;
  relevant_text?: string;
}

export interface DuplicateMatchResult {
  category: 'LIKELY_DUPLICATE' | 'POSSIBLY_RELATED' | 'NO_STRONG_MATCH';
  similarity_score: number; // 0.0 to 1.0
  matched_articles: Array<{
    id: string;
    title: string;
    slug: string;
    published_at?: string;
    similarity_score: number;
    overlap_reason: string;
  }>;
}

/**
 * Phase 6 AI Creative Studio Models
 */
export type AiCreative = Database['public']['Tables']['ai_creatives']['Row'];
export type AiCreativeInsert = Database['public']['Tables']['ai_creatives']['Insert'];
export type AiCreativeUpdate = Database['public']['Tables']['ai_creatives']['Update'];

export type AiCreativeVariant = Database['public']['Tables']['ai_creative_variants']['Row'];
export type AiCreativeVariantInsert = Database['public']['Tables']['ai_creative_variants']['Insert'];
export type AiCreativeVariantUpdate = Database['public']['Tables']['ai_creative_variants']['Update'];

export type AiCreativeTemplate = Database['public']['Tables']['ai_creative_templates']['Row'];
export type AiCreativeTemplateInsert = Database['public']['Tables']['ai_creative_templates']['Insert'];
export type AiCreativeTemplateUpdate = Database['public']['Tables']['ai_creative_templates']['Update'];

export interface CreativeTextOverlay {
  headlineText: string;
  categoryLabel?: string;
  brandName?: string;
  logoUrl?: string;
  fontFamily?: string;
  headlineColor?: string;
  backgroundColor?: string;
  position?: 'bottom' | 'center' | 'top';
  opacity?: number;
}

export interface CreativeProvenance {
  isAiGenerated: true;
  provider: string;
  model: string;
  promptHash: string;
  generatedAt: string;
  generatedBy: string;
  sourceArticleId?: string;
  sourceAssetId?: string;
}

export interface CreativeGenerationRequest {
  articleId?: string;
  creativeType: 'ARTICLE_THUMBNAIL' | 'SOCIAL_POST' | 'SOCIAL_STORY' | 'SOCIAL_SQUARE' | 'SOCIAL_LANDSCAPE' | 'SOCIAL_PORTRAIT';
  templateId?: string;
  prompt: string;
  negativePrompt?: string;
  sourceAssetId?: string;
  parentCreativeId?: string;
  variationCount?: number;
  aspectRatio?: string;
  idempotencyKey?: string;
  overlayConfig?: CreativeTextOverlay;
}

/**
 * Phase 11.3 Live Stories Models
 */
export type LiveStory = Database['public']['Tables']['live_stories']['Row'];
export type LiveStoryInsert = Database['public']['Tables']['live_stories']['Insert'];
export type LiveStoryUpdate = Database['public']['Tables']['live_stories']['Update'];

export type LiveStoryUpdateEntry = Database['public']['Tables']['live_story_updates']['Row'];
export type LiveStoryUpdateEntryInsert = Database['public']['Tables']['live_story_updates']['Insert'];
export type LiveStoryUpdateEntryUpdate = Database['public']['Tables']['live_story_updates']['Update'];

export type LiveStoryUpdateVersion = Database['public']['Tables']['live_story_update_versions']['Row'];
export type LiveStoryUpdateVersionInsert = Database['public']['Tables']['live_story_update_versions']['Insert'];
export type LiveStoryUpdateVersionUpdate = Database['public']['Tables']['live_story_update_versions']['Update'];

export interface PublicLiveStory {
  id: string;
  article_id: string | null;
  title_kn: string;
  title_en: string | null;
  slug: string;
  description_kn: string;
  description_en: string | null;
  status: string;
  category_id: string | null;
  category?: {
    name_kn: string;
    name_en: string | null;
    slug: string;
  } | null;
  thumbnail_url: string | null;
  is_featured: boolean;
  starts_at: string | null;
  ends_at: string | null;
  published_at: string | null;
  closed_at: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PublicLiveStoryUpdate {
  id: string;
  live_story_id: string;
  sequence_number: number;
  title_kn: string | null;
  title_en: string | null;
  body_kn: string;
  body_en: string | null;
  update_type: string;
  status: string;
  is_breaking: boolean;
  is_pinned: boolean;
  occurred_at: string;
  published_at: string | null;
  media_id: string | null;
  media?: {
    storage_path_public: string | null;
    thumbnail_path: string | null;
    caption_kn: string | null;
    alt_text_kn: string | null;
    width: number | null;
    height: number | null;
  } | null;
  public_metadata?: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

