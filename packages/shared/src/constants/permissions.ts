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

  // Social Media Integrations (Phase 7)
  SOCIAL_POST_CREATE: 'social.post.create',
  SOCIAL_POST_EDIT: 'social.post.edit',
  SOCIAL_POST_REVIEW: 'social.post.review',
  SOCIAL_POST_APPROVE: 'social.post.approve',
  SOCIAL_POST_SCHEDULE: 'social.post.schedule',
  SOCIAL_POST_PUBLISH: 'social.post.publish',
  SOCIAL_POST_RETRY: 'social.post.retry',
  SOCIAL_ACCOUNT_READ: 'social.account.read',
  SOCIAL_ACCOUNT_CONNECT: 'social.account.connect',
  SOCIAL_ACCOUNT_DISCONNECT: 'social.account.disconnect',

  // Ads
  AD_CREATE: 'ad.create',
  AD_EDIT: 'ad.edit',
  AD_DELETE: 'ad.delete',
  AD_ACTIVATE: 'ad.activate',
  AD_DEACTIVATE: 'ad.deactivate',

  // Live
  LIVE_MANAGE: 'live.manage',

  // Live Stories (Phase 11.3)
  LIVE_STORY_VIEW: 'live_story.view',
  LIVE_STORY_CREATE: 'live_story.create',
  LIVE_STORY_EDIT: 'live_story.edit',
  LIVE_STORY_PUBLISH: 'live_story.publish',
  LIVE_STORY_DELETE: 'live_story.delete',
  LIVE_STORY_MANAGE: 'live_story.manage',
  LIVE_STORY_UPDATE_CREATE: 'live_story.update_create',
  LIVE_STORY_UPDATE_EDIT: 'live_story.update_edit',
  LIVE_STORY_UPDATE_PUBLISH: 'live_story.update_publish',
  LIVE_STORY_RETRACT: 'live_story.retract',

  // Duplicate Detection (Phase 11.4)
  DUPLICATE_DETECTION_VIEW: 'duplicate_detection.view',
  DUPLICATE_DETECTION_RUN: 'duplicate_detection.run',
  DUPLICATE_DETECTION_REVIEW: 'duplicate_detection.review',
  DUPLICATE_DETECTION_MANAGE: 'duplicate_detection.manage',

  // Polls
  POLL_VIEW: 'poll.view',
  POLL_CREATE: 'poll.create',
  POLL_EDIT: 'poll.edit',
  POLL_APPROVE: 'poll.approve',
  POLL_PUBLISH: 'poll.publish',
  POLL_ACTIVATE: 'poll.activate',
  POLL_CLOSE: 'poll.close',
  POLL_DELETE: 'poll.delete',
  POLL_RESULTS: 'poll.results',
  POLL_MANAGE: 'poll.manage',

  // Tips
  TIP_READ: 'tip.read',
  TIP_REVIEW: 'tip.review',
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

  // AI Creative Studio (Phase 6)
  AI_CREATIVE_USE: 'ai.creative.use',
  AI_CREATIVE_GENERATE: 'ai.creative.generate',
  AI_CREATIVE_REVIEW: 'ai.creative.review',
  AI_CREATIVE_APPROVE: 'ai.creative.approve',
  AI_CREATIVE_DELETE: 'ai.creative.delete',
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
    // AI Creative permissions for Reporter
    PERMISSIONS.AI_CREATIVE_USE,
    PERMISSIONS.AI_CREATIVE_GENERATE,
    // Social permissions for Reporter
    PERMISSIONS.SOCIAL_POST_CREATE,
    // Live Stories for Reporter (L1)
    PERMISSIONS.LIVE_STORY_VIEW,
    PERMISSIONS.LIVE_STORY_CREATE,
    PERMISSIONS.LIVE_STORY_UPDATE_CREATE,
    // Duplicate Detection for Reporter (L1)
    PERMISSIONS.DUPLICATE_DETECTION_VIEW,
    PERMISSIONS.DUPLICATE_DETECTION_RUN,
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
    // Live Stories for Editor (L2)
    PERMISSIONS.LIVE_STORY_VIEW,
    PERMISSIONS.LIVE_STORY_CREATE,
    PERMISSIONS.LIVE_STORY_UPDATE_CREATE,
    PERMISSIONS.LIVE_STORY_EDIT,
    PERMISSIONS.LIVE_STORY_UPDATE_EDIT,
    PERMISSIONS.LIVE_STORY_UPDATE_PUBLISH,
    // Duplicate Detection for Editor (L2)
    PERMISSIONS.DUPLICATE_DETECTION_VIEW,
    PERMISSIONS.DUPLICATE_DETECTION_RUN,
    PERMISSIONS.DUPLICATE_DETECTION_REVIEW,
    // Editor additions
    PERMISSIONS.ARTICLE_EDIT,
    PERMISSIONS.ARTICLE_REQUEST_CHANGES,
    PERMISSIONS.ARTICLE_TRANSLATE,
    PERMISSIONS.MEDIA_EDIT,
    PERMISSIONS.USER_READ,
    PERMISSIONS.SOCIAL_POST_CREATE,
    PERMISSIONS.SOCIAL_POST_EDIT,
    PERMISSIONS.SOCIAL_POST_REVIEW,
    PERMISSIONS.SOCIAL_ACCOUNT_READ,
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
    // AI Creative permissions for Editor
    PERMISSIONS.AI_CREATIVE_USE,
    PERMISSIONS.AI_CREATIVE_GENERATE,
    PERMISSIONS.AI_CREATIVE_REVIEW,
    PERMISSIONS.AI_CREATIVE_APPROVE,
    PERMISSIONS.AI_CREATIVE_DELETE,
  ],
  chief_editor: Object.values(PERMISSIONS),
};
