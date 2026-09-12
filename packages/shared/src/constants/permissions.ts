export const PERMISSIONS = {
  // Articles
  ARTICLE_CREATE: 'article.create',
  ARTICLE_READ: 'article.read',
  ARTICLE_EDIT_OWN: 'article.edit_own',
  ARTICLE_EDIT: 'article.edit',
  ARTICLE_DELETE: 'article.delete',
  ARTICLE_RESTORE: 'article.restore',
  ARTICLE_PUBLISH: 'article.publish',
  ARTICLE_UNPUBLISH: 'article.unpublish',
  ARTICLE_APPROVE: 'article.approve',
  ARTICLE_REJECT: 'article.reject',
  ARTICLE_REQUEST_CHANGES: 'article.request_changes',
  ARTICLE_TRANSLATE: 'article.translate',
  ARTICLE_SUBMIT: 'article.submit',

  // Media
  MEDIA_UPLOAD: 'media.upload',
  MEDIA_READ: 'media.read',
  MEDIA_EDIT: 'media.edit',
  MEDIA_DELETE: 'media.delete',

  // Users
  USER_CREATE: 'user.create',
  USER_READ: 'user.read',
  USER_EDIT: 'user.edit',
  USER_DISABLE: 'user.disable',
  USER_CHANGE_ROLE: 'user.change_role',
  USER_MANAGE: 'user.manage',

  // Categories
  CATEGORY_READ: 'category.read',
  CATEGORY_MANAGE: 'category.manage',

  // Social
  SOCIAL_CREATE: 'social.create',
  SOCIAL_EDIT: 'social.edit',
  SOCIAL_APPROVE: 'social.approve',
  SOCIAL_PUBLISH: 'social.publish',
  SOCIAL_SCHEDULE: 'social.schedule',
  SOCIAL_DELETE: 'social.delete',

  // Ads
  AD_CREATE: 'ad.create',
  AD_EDIT: 'ad.edit',
  AD_DELETE: 'ad.delete',
  AD_ACTIVATE: 'ad.activate',
  AD_DEACTIVATE: 'ad.deactivate',

  // Live
  LIVE_MANAGE: 'live.manage',

  // Polls
  POLL_CREATE: 'poll.create',
  POLL_EDIT: 'poll.edit',
  POLL_APPROVE: 'poll.approve',
  POLL_PUBLISH: 'poll.publish',
  POLL_MANAGE: 'poll.manage',

  // Tips
  TIP_READ: 'tip.read',
  TIP_ASSIGN: 'tip.assign',
  TIP_MANAGE: 'tip.manage',

  // Notifications
  NOTIFICATION_SEND_PUBLIC: 'notification.send_public',
  NOTIFICATION_MANAGE: 'notification.manage',

  // Analytics
  ANALYTICS_VIEW: 'analytics.view',

  // Audit
  AUDIT_VIEW: 'audit.view',

  // Settings
  SETTINGS_MANAGE: 'settings.manage',

  // AI Newsroom
  AI_USE: 'ai.use',
  AI_TRANSCRIBE: 'ai.transcribe',
  AI_DOCUMENT_ANALYZE: 'ai.document_analyze',
  AI_GENERATE_HEADLINE: 'ai.generate_headline',
  AI_GENERATE_SUMMARY: 'ai.generate_summary',
  AI_TRANSLATE: 'ai.translate',
  AI_GENERATE_SEO: 'ai.generate_seo',
  AI_DETECT_DUPLICATES: 'ai.detect_duplicates',
  AI_REVIEW_ARTICLE: 'ai.review_article',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

/** Permissions granted to each role by default */
export const ROLE_DEFAULT_PERMISSIONS: Record<string, Permission[]> = {
  reporter: [
    PERMISSIONS.ARTICLE_CREATE,
    PERMISSIONS.ARTICLE_READ,
    PERMISSIONS.ARTICLE_EDIT_OWN,
    PERMISSIONS.ARTICLE_SUBMIT,
    PERMISSIONS.MEDIA_UPLOAD,
    PERMISSIONS.MEDIA_READ,
    PERMISSIONS.CATEGORY_READ,
    PERMISSIONS.TIP_READ,
    PERMISSIONS.POLL_CREATE,
    // AI Newsroom permissions for Reporter
    PERMISSIONS.AI_USE,
    PERMISSIONS.AI_TRANSCRIBE,
    PERMISSIONS.AI_GENERATE_HEADLINE,
    PERMISSIONS.AI_GENERATE_SUMMARY,
  ],
  editor: [
    // Everything reporter has
    PERMISSIONS.ARTICLE_CREATE,
    PERMISSIONS.ARTICLE_READ,
    PERMISSIONS.ARTICLE_EDIT_OWN,
    PERMISSIONS.ARTICLE_SUBMIT,
    PERMISSIONS.MEDIA_UPLOAD,
    PERMISSIONS.MEDIA_READ,
    PERMISSIONS.CATEGORY_READ,
    PERMISSIONS.TIP_READ,
    // Editor additions
    PERMISSIONS.ARTICLE_EDIT,
    PERMISSIONS.ARTICLE_REQUEST_CHANGES,
    PERMISSIONS.ARTICLE_TRANSLATE,
    PERMISSIONS.MEDIA_EDIT,
    PERMISSIONS.USER_READ,
    PERMISSIONS.SOCIAL_CREATE,
    PERMISSIONS.SOCIAL_EDIT,
    PERMISSIONS.POLL_CREATE,
    PERMISSIONS.POLL_EDIT,
    PERMISSIONS.TIP_ASSIGN,
    // AI Newsroom permissions for Editor
    PERMISSIONS.AI_USE,
    PERMISSIONS.AI_TRANSCRIBE,
    PERMISSIONS.AI_GENERATE_HEADLINE,
    PERMISSIONS.AI_GENERATE_SUMMARY,
    PERMISSIONS.AI_DOCUMENT_ANALYZE,
    PERMISSIONS.AI_TRANSLATE,
    PERMISSIONS.AI_GENERATE_SEO,
    PERMISSIONS.AI_DETECT_DUPLICATES,
    PERMISSIONS.AI_REVIEW_ARTICLE,
  ],
  chief_editor: Object.values({
    ARTICLE_CREATE: 'article.create',
    ARTICLE_READ: 'article.read',
    ARTICLE_EDIT_OWN: 'article.edit_own',
    ARTICLE_EDIT: 'article.edit',
    ARTICLE_DELETE: 'article.delete',
    ARTICLE_RESTORE: 'article.restore',
    ARTICLE_PUBLISH: 'article.publish',
    ARTICLE_UNPUBLISH: 'article.unpublish',
    ARTICLE_APPROVE: 'article.approve',
    ARTICLE_REJECT: 'article.reject',
    ARTICLE_REQUEST_CHANGES: 'article.request_changes',
    ARTICLE_TRANSLATE: 'article.translate',
    ARTICLE_SUBMIT: 'article.submit',
    MEDIA_UPLOAD: 'media.upload',
    MEDIA_READ: 'media.read',
    MEDIA_EDIT: 'media.edit',
    MEDIA_DELETE: 'media.delete',
    USER_CREATE: 'user.create',
    USER_READ: 'user.read',
    USER_EDIT: 'user.edit',
    USER_DISABLE: 'user.disable',
    USER_CHANGE_ROLE: 'user.change_role',
    USER_MANAGE: 'user.manage',
    CATEGORY_READ: 'category.read',
    CATEGORY_MANAGE: 'category.manage',
    SOCIAL_CREATE: 'social.create',
    SOCIAL_EDIT: 'social.edit',
    SOCIAL_APPROVE: 'social.approve',
    SOCIAL_PUBLISH: 'social.publish',
    SOCIAL_SCHEDULE: 'social.schedule',
    SOCIAL_DELETE: 'social.delete',
    AD_CREATE: 'ad.create',
    AD_EDIT: 'ad.edit',
    AD_DELETE: 'ad.delete',
    AD_ACTIVATE: 'ad.activate',
    AD_DEACTIVATE: 'ad.deactivate',
    LIVE_MANAGE: 'live.manage',
    POLL_CREATE: 'poll.create',
    POLL_EDIT: 'poll.edit',
    POLL_APPROVE: 'poll.approve',
    POLL_PUBLISH: 'poll.publish',
    POLL_MANAGE: 'poll.manage',
    TIP_READ: 'tip.read',
    TIP_ASSIGN: 'tip.assign',
    TIP_MANAGE: 'tip.manage',
    NOTIFICATION_SEND_PUBLIC: 'notification.send_public',
    NOTIFICATION_MANAGE: 'notification.manage',
    ANALYTICS_VIEW: 'analytics.view',
    AUDIT_VIEW: 'audit.view',
    SETTINGS_MANAGE: 'settings.manage',
  }) as Permission[],
};
