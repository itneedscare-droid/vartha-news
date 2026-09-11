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
} as const;

export type AuditEvent = (typeof AUDIT_EVENTS)[keyof typeof AUDIT_EVENTS];
