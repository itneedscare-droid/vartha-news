/**
 * Notification types used across the platform.
 */
export const NOTIFICATION_TYPES = {
  ASSIGNMENT_NEW: 'assignment_new',
  ARTICLE_SUBMITTED: 'article_submitted',
  ARTICLE_APPROVED: 'article_approved',
  ARTICLE_CHANGES_REQUESTED: 'article_changes_requested',
  ARTICLE_PUBLISHED: 'article_published',
  ARTICLE_REJECTED: 'article_rejected',
  TIP_RECEIVED: 'tip_received',
  MENTION: 'mention',
  BREAKING_NEWS: 'breaking_news',
  IMPORTANT_NEWS: 'important_news',
  LIVE_STARTED: 'live_started',
  SYSTEM: 'system',
} as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[keyof typeof NOTIFICATION_TYPES];

export const NOTIFICATION_CHANNELS = {
  STAFF: 'staff',
  PUBLIC: 'public',
} as const;

export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[keyof typeof NOTIFICATION_CHANNELS];

export const MEDIA_TYPES = {
  IMAGE: 'image',
  VIDEO: 'video',
  AUDIO: 'audio',
  DOCUMENT: 'document',
} as const;

export type MediaType = (typeof MEDIA_TYPES)[keyof typeof MEDIA_TYPES];

export const DEVICE_TYPES = {
  WEB: 'web',
  ANDROID: 'android',
  IOS: 'ios',
} as const;

export type DeviceType = (typeof DEVICE_TYPES)[keyof typeof DEVICE_TYPES];

export const ARTICLE_PRIORITIES = {
  BREAKING: 'breaking',
  HIGH: 'high',
  NORMAL: 'normal',
  LOW: 'low',
} as const;

export type ArticlePriority = (typeof ARTICLE_PRIORITIES)[keyof typeof ARTICLE_PRIORITIES];

/**
 * Audit event types logged by the system.
 */
export const AUDIT_EVENTS = {
  USER_CREATED: 'USER_CREATED',
  USER_DISABLED: 'USER_DISABLED',
  USER_ENABLED: 'USER_ENABLED',
  USER_DELETED: 'USER_DELETED',
  ROLE_CHANGED: 'ROLE_CHANGED',
  PERMISSION_GRANTED: 'PERMISSION_GRANTED',
  PERMISSION_REVOKED: 'PERMISSION_REVOKED',
  ARTICLE_CREATED: 'ARTICLE_CREATED',
  ARTICLE_EDITED: 'ARTICLE_EDITED',
  ARTICLE_SUBMITTED: 'ARTICLE_SUBMITTED',
  ARTICLE_APPROVED: 'ARTICLE_APPROVED',
  ARTICLE_CHANGES_REQUESTED: 'ARTICLE_CHANGES_REQUESTED',
  ARTICLE_PUBLISHED: 'ARTICLE_PUBLISHED',
  ARTICLE_UNPUBLISHED: 'ARTICLE_UNPUBLISHED',
  ARTICLE_RETRACTED: 'ARTICLE_RETRACTED',
  ARTICLE_DELETED: 'ARTICLE_DELETED',
  ARTICLE_PERMANENTLY_DELETED: 'ARTICLE_PERMANENTLY_DELETED',
  ARTICLE_RESTORED: 'ARTICLE_RESTORED',
  MEDIA_DELETED: 'MEDIA_DELETED',
  SOCIAL_PUBLISHED: 'SOCIAL_PUBLISHED',
  SOCIAL_FAILED: 'SOCIAL_FAILED',
  SETTINGS_CHANGED: 'SETTINGS_CHANGED',
  AD_CREATED: 'AD_CREATED',
  AD_ACTIVATED: 'AD_ACTIVATED',
  AD_DEACTIVATED: 'AD_DEACTIVATED',
  LIVE_ENABLED: 'LIVE_ENABLED',
  LIVE_DISABLED: 'LIVE_DISABLED',
  POLL_CREATED: 'POLL_CREATED',
  POLL_PUBLISHED: 'POLL_PUBLISHED',
  TIP_RECEIVED: 'TIP_RECEIVED',
  // Phase 5 AI Newsroom Audit Events
  AI_JOB_CREATED: 'AI_JOB_CREATED',
  AI_JOB_STARTED: 'AI_JOB_STARTED',
  AI_JOB_COMPLETED: 'AI_JOB_COMPLETED',
  AI_JOB_FAILED: 'AI_JOB_FAILED',
  AI_OUTPUT_ACCEPTED: 'AI_OUTPUT_ACCEPTED',
  AI_OUTPUT_REJECTED: 'AI_OUTPUT_REJECTED',
  AI_OUTPUT_APPLIED: 'AI_OUTPUT_APPLIED',
  // Phase 11.3 Live Stories Audit Events
  LIVE_STORY_CREATED: 'LIVE_STORY_CREATED',
  LIVE_STORY_UPDATED: 'LIVE_STORY_UPDATED',
  LIVE_STORY_STATUS_CHANGED: 'LIVE_STORY_STATUS_CHANGED',
  LIVE_STORY_PUBLISHED: 'LIVE_STORY_PUBLISHED',
  LIVE_STORY_CLOSED: 'LIVE_STORY_CLOSED',
  LIVE_STORY_ARCHIVED: 'LIVE_STORY_ARCHIVED',
  LIVE_STORY_DELETED: 'LIVE_STORY_DELETED',
  LIVE_STORY_UPDATE_CREATED: 'LIVE_STORY_UPDATE_CREATED',
  LIVE_STORY_UPDATE_UPDATED: 'LIVE_STORY_UPDATE_UPDATED',
  LIVE_STORY_UPDATE_PUBLISHED: 'LIVE_STORY_UPDATE_PUBLISHED',
  LIVE_STORY_UPDATE_RETRACTED: 'LIVE_STORY_UPDATE_RETRACTED',
  // Batch 3 Bulk Administration & Content Management Audit Events
  ASSIGNMENT_CREATED: 'ASSIGNMENT_CREATED',
  ASSIGNMENT_UPDATED: 'ASSIGNMENT_UPDATED',
  ASSIGNMENT_DELETED: 'ASSIGNMENT_DELETED',
  BULK_ASSIGNMENTS_CREATED: 'BULK_ASSIGNMENTS_CREATED',
  BULK_MEDIA_DELETED: 'BULK_MEDIA_DELETED',
  CATEGORY_DELETED: 'CATEGORY_DELETED',
  CATEGORY_ARCHIVED: 'CATEGORY_ARCHIVED',
  BULK_CATEGORIES_DELETED: 'BULK_CATEGORIES_DELETED',
} as const;

export type AuditEvent = (typeof AUDIT_EVENTS)[keyof typeof AUDIT_EVENTS];

/**
 * Phase 11.3 Live Story Enums
 */
export const LIVE_STORY_STATUSES = {
  DRAFT: 'draft',
  SCHEDULED: 'scheduled',
  LIVE: 'live',
  CLOSED: 'closed',
  ARCHIVED: 'archived',
  DELETED: 'deleted',
} as const;

export type LiveStoryStatus = (typeof LIVE_STORY_STATUSES)[keyof typeof LIVE_STORY_STATUSES];

export const LIVE_STORY_UPDATE_TYPES = {
  TEXT: 'text',
  PHOTO: 'photo',
  VIDEO: 'video',
  QUOTE: 'quote',
  ALERT: 'alert',
  FACT_UPDATE: 'fact_update',
  CORRECTION: 'correction',
} as const;

export type LiveStoryUpdateType = (typeof LIVE_STORY_UPDATE_TYPES)[keyof typeof LIVE_STORY_UPDATE_TYPES];

export const LIVE_STORY_UPDATE_STATUSES = {
  DRAFT: 'draft',
  PUBLISHED: 'published',
  RETRACTED: 'retracted',
} as const;

export type LiveStoryUpdateStatus = (typeof LIVE_STORY_UPDATE_STATUSES)[keyof typeof LIVE_STORY_UPDATE_STATUSES];

/**
 * Phase 5 AI Job Types
 */
export const AI_JOB_TYPES = {
  TRANSCRIPTION: 'transcription',
  TRANSLATION: 'translation',
  HEADLINE: 'headline',
  SUMMARY: 'summary',
  ARTICLE_DRAFT: 'article_draft',
  SEO_METADATA: 'seo_metadata',
  SOCIAL_CAPTION_SUGGESTION: 'social_caption_suggestion',
  TAGS: 'tags',
  KEYWORDS: 'keywords',
  DOCUMENT_FACTS: 'document_facts',
  OCR_TEXT: 'ocr_text',
  REVIEW_WARNINGS: 'review_warnings',
  DUPLICATE_SIMILARITY: 'duplicate_similarity',
  STRUCTURED_EXTRACTION: 'structured_extraction',
} as const;

export type AiJobType = (typeof AI_JOB_TYPES)[keyof typeof AI_JOB_TYPES];

/**
 * Phase 5 AI Job Statuses
 */
export const AI_JOB_STATUSES = {
  QUEUED: 'QUEUED',
  PROCESSING: 'PROCESSING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
} as const;

export type AiJobStatus = (typeof AI_JOB_STATUSES)[keyof typeof AI_JOB_STATUSES];

/**
 * Phase 5 AI Human Review States
 */
export const AI_REVIEW_STATUSES = {
  PENDING_REVIEW: 'PENDING_REVIEW',
  ACCEPTED: 'ACCEPTED',
  REJECTED: 'REJECTED',
  PARTIALLY_APPLIED: 'PARTIALLY_APPLIED',
} as const;

export type AiReviewStatus = (typeof AI_REVIEW_STATUSES)[keyof typeof AI_REVIEW_STATUSES];

/**
 * Phase 5 Qualitative Confidence Levels (No fake numeric precision)
 */
export const AI_CONFIDENCE_LEVELS = {
  HIGH: 'HIGH',
  MEDIUM: 'MEDIUM',
  LOW: 'LOW',
  UNKNOWN: 'UNKNOWN',
} as const;

export type AiConfidenceLevel = (typeof AI_CONFIDENCE_LEVELS)[keyof typeof AI_CONFIDENCE_LEVELS];

/**
 * Duplicate / Similarity Detection Result Categories
 */
export const AI_SIMILARITY_CATEGORIES = {
  LIKELY_DUPLICATE: 'LIKELY_DUPLICATE',
  POSSIBLY_RELATED: 'POSSIBLY_RELATED',
  NO_STRONG_MATCH: 'NO_STRONG_MATCH',
} as const;

export type AiSimilarityCategory = (typeof AI_SIMILARITY_CATEGORIES)[keyof typeof AI_SIMILARITY_CATEGORIES];

/**
 * Phase 6 AI Creative Studio Enums
 */
export const AI_CREATIVE_TYPES = {
  ARTICLE_THUMBNAIL: 'ARTICLE_THUMBNAIL',
  SOCIAL_POST: 'SOCIAL_POST',
  SOCIAL_STORY: 'SOCIAL_STORY',
  SOCIAL_SQUARE: 'SOCIAL_SQUARE',
  SOCIAL_LANDSCAPE: 'SOCIAL_LANDSCAPE',
  SOCIAL_PORTRAIT: 'SOCIAL_PORTRAIT',
} as const;

export type AiCreativeType = (typeof AI_CREATIVE_TYPES)[keyof typeof AI_CREATIVE_TYPES];

export const AI_CREATIVE_SOURCE_TYPES = {
  AI_GENERATED: 'AI_GENERATED',
  USER_DESIGNED: 'USER_DESIGNED',
  MEDIA_DERIVED: 'MEDIA_DERIVED',
} as const;

export type AiCreativeSourceType = (typeof AI_CREATIVE_SOURCE_TYPES)[keyof typeof AI_CREATIVE_SOURCE_TYPES];

export const AI_CREATIVE_STATUSES = {
  DRAFT: 'DRAFT',
  GENERATING: 'GENERATING',
  GENERATED: 'GENERATED',
  PENDING_REVIEW: 'PENDING_REVIEW',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  ARCHIVED: 'ARCHIVED',
  FAILED: 'FAILED',
} as const;

export type AiCreativeStatus = (typeof AI_CREATIVE_STATUSES)[keyof typeof AI_CREATIVE_STATUSES];

export const AI_CREATIVE_ASPECT_RATIOS = {
  LANDSCAPE: '16:9',
  SQUARE: '1:1',
  PORTRAIT: '4:5',
  STORY: '9:16',
} as const;

export type AiCreativeAspectRatio = (typeof AI_CREATIVE_ASPECT_RATIOS)[keyof typeof AI_CREATIVE_ASPECT_RATIOS];
