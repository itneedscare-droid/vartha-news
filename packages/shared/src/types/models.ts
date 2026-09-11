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
