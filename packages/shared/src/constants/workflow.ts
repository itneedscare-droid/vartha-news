export const ARTICLE_STATUSES = {
  DRAFT: 'draft',
  SUBMITTED: 'submitted',
  IN_REVIEW: 'in_review',
  APPROVED: 'approved',
  CHANGES_REQUESTED: 'changes_requested',
  SCHEDULED: 'scheduled',
  PUBLISHED: 'published',
  UNPUBLISHED: 'unpublished',
  RETRACTED: 'retracted',
  ARCHIVED: 'archived',
  DELETED: 'deleted',
} as const;

export type ArticleStatus = (typeof ARTICLE_STATUSES)[keyof typeof ARTICLE_STATUSES];

/** Valid state transitions: from -> allowed to states */
export const ARTICLE_TRANSITIONS: Record<ArticleStatus, ArticleStatus[]> = {
  [ARTICLE_STATUSES.DRAFT]: [
    ARTICLE_STATUSES.SUBMITTED,
    ARTICLE_STATUSES.PUBLISHED,
    ARTICLE_STATUSES.DELETED,
  ],
  [ARTICLE_STATUSES.SUBMITTED]: [
    ARTICLE_STATUSES.IN_REVIEW,
    ARTICLE_STATUSES.DRAFT,  // withdraw
    ARTICLE_STATUSES.DELETED,
  ],
  [ARTICLE_STATUSES.IN_REVIEW]: [
    ARTICLE_STATUSES.APPROVED,
    ARTICLE_STATUSES.CHANGES_REQUESTED,
    ARTICLE_STATUSES.DRAFT,  // send back
    ARTICLE_STATUSES.DELETED,
  ],
  [ARTICLE_STATUSES.APPROVED]: [
    ARTICLE_STATUSES.PUBLISHED,
    ARTICLE_STATUSES.SCHEDULED,
    ARTICLE_STATUSES.DRAFT,
    ARTICLE_STATUSES.DELETED,
  ],
  [ARTICLE_STATUSES.CHANGES_REQUESTED]: [
    ARTICLE_STATUSES.DRAFT,
    ARTICLE_STATUSES.SUBMITTED,
    ARTICLE_STATUSES.DELETED,
  ],
  [ARTICLE_STATUSES.SCHEDULED]: [
    ARTICLE_STATUSES.PUBLISHED,
    ARTICLE_STATUSES.APPROVED,  // unschedule
    ARTICLE_STATUSES.DRAFT,
    ARTICLE_STATUSES.DELETED,
  ],
  [ARTICLE_STATUSES.PUBLISHED]: [
    ARTICLE_STATUSES.UNPUBLISHED,
    ARTICLE_STATUSES.RETRACTED,
    ARTICLE_STATUSES.ARCHIVED,
    ARTICLE_STATUSES.DELETED,
  ],
  [ARTICLE_STATUSES.UNPUBLISHED]: [
    ARTICLE_STATUSES.PUBLISHED,
    ARTICLE_STATUSES.ARCHIVED,
    ARTICLE_STATUSES.DRAFT,
    ARTICLE_STATUSES.DELETED,
  ],
  [ARTICLE_STATUSES.RETRACTED]: [
    ARTICLE_STATUSES.ARCHIVED,
    ARTICLE_STATUSES.DELETED,
  ],
  [ARTICLE_STATUSES.ARCHIVED]: [
    ARTICLE_STATUSES.DRAFT,  // restore
    ARTICLE_STATUSES.DELETED,
  ],
  [ARTICLE_STATUSES.DELETED]: [
    ARTICLE_STATUSES.DRAFT,  // restore
  ],
};

/** Which permissions are needed for each status transition */
export const TRANSITION_PERMISSIONS: Record<string, string> = {
  'draft->submitted': 'article.submit',
  'draft->published': 'article.publish',
  'submitted->in_review': 'article.read',  // auto or editor
  'in_review->approved': 'article.approve',
  'in_review->changes_requested': 'article.request_changes',
  'approved->published': 'article.publish',
  'approved->scheduled': 'article.publish',
  'scheduled->published': 'article.publish',
  'published->unpublished': 'article.unpublish',
  'published->retracted': 'article.unpublish',
  'published->archived': 'article.unpublish',
  'unpublished->published': 'article.publish',
  '*->deleted': 'article.delete',
  'deleted->draft': 'article.restore',
  'archived->draft': 'article.restore',
};

export const POLL_STATUSES = {
  DRAFT: 'draft',
  PUBLISHED: 'published',
  CLOSED: 'closed',
  ARCHIVED: 'archived',
} as const;

export type PollStatus = (typeof POLL_STATUSES)[keyof typeof POLL_STATUSES];

export const TIP_STATUSES = {
  RECEIVED: 'received',
  UNDER_REVIEW: 'under_review',
  ACCEPTED: 'accepted',
  REJECTED: 'rejected',
  CONVERTED: 'converted',
} as const;

export type TipStatus = (typeof TIP_STATUSES)[keyof typeof TIP_STATUSES];

export const SOCIAL_POST_STATUSES = {
  PENDING: 'pending',
  PUBLISHING: 'publishing',
  SUCCESS: 'success',
  FAILED: 'failed',
} as const;

export type SocialPostStatus = (typeof SOCIAL_POST_STATUSES)[keyof typeof SOCIAL_POST_STATUSES];

export const SOCIAL_PLATFORMS = {
  FACEBOOK: 'facebook',
  INSTAGRAM: 'instagram',
  TWITTER: 'twitter',
  YOUTUBE: 'youtube',
} as const;

export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[keyof typeof SOCIAL_PLATFORMS];
