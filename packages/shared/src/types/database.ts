export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          full_name: string;
          username: string | null;
          display_name_kn: string | null;
          display_name_en: string | null;
          avatar_url: string | null;
          role: 'reporter' | 'editor' | 'chief_editor';
          is_active: boolean;
          phone: string | null;
          bio_kn: string | null;
          bio_en: string | null;
          preferred_locale: 'kn' | 'en';
          last_login_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          full_name: string;
          username?: string | null;
          display_name_kn?: string | null;
          display_name_en?: string | null;
          avatar_url?: string | null;
          role?: 'reporter' | 'editor' | 'chief_editor';
          is_active?: boolean;
          phone?: string | null;
          bio_kn?: string | null;
          bio_en?: string | null;
          preferred_locale?: 'kn' | 'en';
          last_login_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          full_name?: string;
          username?: string | null;
          display_name_kn?: string | null;
          display_name_en?: string | null;
          avatar_url?: string | null;
          role?: 'reporter' | 'editor' | 'chief_editor';
          is_active?: boolean;
          phone?: string | null;
          bio_kn?: string | null;
          bio_en?: string | null;
          preferred_locale?: 'kn' | 'en';
          last_login_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      permissions: {
        Row: {
          id: string;
          code: string;
          description: string | null;
          category: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          description?: string | null;
          category: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          code?: string;
          description?: string | null;
          category?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      role_permissions: {
        Row: {
          id: string;
          role: 'reporter' | 'editor' | 'chief_editor';
          permission_code: string;
          granted_at: string;
        };
        Insert: {
          id?: string;
          role: 'reporter' | 'editor' | 'chief_editor';
          permission_code: string;
          granted_at?: string;
        };
        Update: {
          id?: string;
          role?: 'reporter' | 'editor' | 'chief_editor';
          permission_code?: string;
          granted_at?: string;
        };
        Relationships: [];
      };
      user_permissions: {
        Row: {
          id: string;
          user_id: string;
          permission_code: string;
          granted: boolean;
          granted_by: string | null;
          granted_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          permission_code: string;
          granted?: boolean;
          granted_by?: string | null;
          granted_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          permission_code?: string;
          granted?: boolean;
          granted_by?: string | null;
          granted_at?: string;
        };
        Relationships: [];
      };
      categories: {
        Row: {
          id: string;
          name_kn: string;
          name_en: string | null;
          slug: string;
          description_kn: string | null;
          description_en: string | null;
          parent_id: string | null;
          sort_order: number;
          is_active: boolean;
          icon: string | null;
          meta_title_kn: string | null;
          meta_title_en: string | null;
          meta_description_kn: string | null;
          meta_description_en: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name_kn: string;
          name_en?: string | null;
          slug: string;
          description_kn?: string | null;
          description_en?: string | null;
          parent_id?: string | null;
          sort_order?: number;
          is_active?: boolean;
          icon?: string | null;
          meta_title_kn?: string | null;
          meta_title_en?: string | null;
          meta_description_kn?: string | null;
          meta_description_en?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name_kn?: string;
          name_en?: string | null;
          slug?: string;
          description_kn?: string | null;
          description_en?: string | null;
          parent_id?: string | null;
          sort_order?: number;
          is_active?: boolean;
          icon?: string | null;
          meta_title_kn?: string | null;
          meta_title_en?: string | null;
          meta_description_kn?: string | null;
          meta_description_en?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      tags: {
        Row: {
          id: string;
          name_kn: string;
          name_en: string | null;
          slug: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          name_kn: string;
          name_en?: string | null;
          slug: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          name_kn?: string;
          name_en?: string | null;
          slug?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      articles: {
        Row: {
          id: string;
          title: string;
          slug: string;
          subtitle: string | null;
          content: Json;
          content_plain: string | null;
          excerpt: string | null;
          category_id: string | null;
          author_id: string;
          editor_id: string | null;
          thumbnail_url: string | null;
          thumbnail_original_id: string | null;
          status:
            | 'draft'
            | 'submitted'
            | 'in_review'
            | 'approved'
            | 'changes_requested'
            | 'scheduled'
            | 'published'
            | 'unpublished'
            | 'retracted'
            | 'archived'
            | 'deleted';
          priority: 'breaking' | 'high' | 'normal' | 'low';
          is_featured: boolean;
          is_breaking: boolean;
          send_push_notification: boolean;
          push_sent_at: string | null;
          seo_title: string | null;
          seo_description: string | null;
          seo_keywords: string[] | null;
          og_image_url: string | null;
          source: string | null;
          source_url: string | null;
          ai_generated_fields: Json;
          location_name: string | null;
          location_lat: number | null;
          location_lng: number | null;
          published_at: string | null;
          scheduled_at: string | null;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
          version: number;
          word_count: number;
          read_time_minutes: number;
          locale: string;
          has_translation: boolean;
          embedding: string | null;
        };
        Insert: {
          id?: string;
          title: string;
          slug: string;
          subtitle?: string | null;
          content?: Json;
          content_plain?: string | null;
          excerpt?: string | null;
          category_id?: string | null;
          author_id: string;
          editor_id?: string | null;
          thumbnail_url?: string | null;
          thumbnail_original_id?: string | null;
          status?:
            | 'draft'
            | 'submitted'
            | 'in_review'
            | 'approved'
            | 'changes_requested'
            | 'scheduled'
            | 'published'
            | 'unpublished'
            | 'retracted'
            | 'archived'
            | 'deleted';
          priority?: 'breaking' | 'high' | 'normal' | 'low';
          is_featured?: boolean;
          is_breaking?: boolean;
          send_push_notification?: boolean;
          push_sent_at?: string | null;
          seo_title?: string | null;
          seo_description?: string | null;
          seo_keywords?: string[] | null;
          og_image_url?: string | null;
          source?: string | null;
          source_url?: string | null;
          ai_generated_fields?: Json;
          location_name?: string | null;
          location_lat?: number | null;
          location_lng?: number | null;
          published_at?: string | null;
          scheduled_at?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
          version?: number;
          word_count?: number;
          read_time_minutes?: number;
          locale?: string;
          has_translation?: boolean;
          embedding?: string | null;
        };
        Update: {
          id?: string;
          title?: string;
          slug?: string;
          subtitle?: string | null;
          content?: Json;
          content_plain?: string | null;
          excerpt?: string | null;
          category_id?: string | null;
          author_id?: string;
          editor_id?: string | null;
          thumbnail_url?: string | null;
          thumbnail_original_id?: string | null;
          status?:
            | 'draft'
            | 'submitted'
            | 'in_review'
            | 'approved'
            | 'changes_requested'
            | 'scheduled'
            | 'published'
            | 'unpublished'
            | 'retracted'
            | 'archived'
            | 'deleted';
          priority?: 'breaking' | 'high' | 'normal' | 'low';
          is_featured?: boolean;
          is_breaking?: boolean;
          send_push_notification?: boolean;
          push_sent_at?: string | null;
          seo_title?: string | null;
          seo_description?: string | null;
          seo_keywords?: string[] | null;
          og_image_url?: string | null;
          source?: string | null;
          source_url?: string | null;
          ai_generated_fields?: Json;
          location_name?: string | null;
          location_lat?: number | null;
          location_lng?: number | null;
          published_at?: string | null;
          scheduled_at?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
          version?: number;
          word_count?: number;
          read_time_minutes?: number;
          locale?: string;
          has_translation?: boolean;
          embedding?: string | null;
        };
        Relationships: [];
      };
      article_translations: {
        Row: {
          id: string;
          article_id: string;
          locale: string;
          title: string;
          subtitle: string | null;
          content: Json;
          content_plain: string | null;
          excerpt: string | null;
          seo_title: string | null;
          seo_description: string | null;
          translated_by: string | null;
          is_auto_translated: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          article_id: string;
          locale?: string;
          title: string;
          subtitle?: string | null;
          content?: Json;
          content_plain?: string | null;
          excerpt?: string | null;
          seo_title?: string | null;
          seo_description?: string | null;
          translated_by?: string | null;
          is_auto_translated?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          article_id?: string;
          locale?: string;
          title?: string;
          subtitle?: string | null;
          content?: Json;
          content_plain?: string | null;
          excerpt?: string | null;
          seo_title?: string | null;
          seo_description?: string | null;
          translated_by?: string | null;
          is_auto_translated?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      article_versions: {
        Row: {
          id: string;
          article_id: string;
          version_number: number;
          title: string | null;
          subtitle: string | null;
          slug: string | null;
          title_en: string | null;
          content: Json | null;
          content_plain: string | null;
          content_en: Json | null;
          content_plain_en: string | null;
          excerpt: string | null;
          category_id: string | null;
          thumbnail_url: string | null;
          thumbnail_original_id: string | null;
          priority: 'breaking' | 'high' | 'normal' | 'low' | null;
          is_featured: boolean;
          is_breaking: boolean;
          seo_title: string | null;
          seo_description: string | null;
          seo_keywords: string[] | null;
          source: string | null;
          source_url: string | null;
          location_name: string | null;
          status_snapshot: string | null;
          created_by_role: string | null;
          change_summary: string | null;
          change_reason: string | null;
          restored_from_version: number | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          article_id: string;
          version_number: number;
          title?: string | null;
          subtitle?: string | null;
          slug?: string | null;
          title_en?: string | null;
          content?: Json | null;
          content_plain?: string | null;
          content_en?: Json | null;
          content_plain_en?: string | null;
          excerpt?: string | null;
          category_id?: string | null;
          thumbnail_url?: string | null;
          thumbnail_original_id?: string | null;
          priority?: 'breaking' | 'high' | 'normal' | 'low' | null;
          is_featured?: boolean;
          is_breaking?: boolean;
          seo_title?: string | null;
          seo_description?: string | null;
          seo_keywords?: string[] | null;
          source?: string | null;
          source_url?: string | null;
          location_name?: string | null;
          status_snapshot?: string | null;
          created_by_role?: string | null;
          change_summary?: string | null;
          change_reason?: string | null;
          restored_from_version?: number | null;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          article_id?: string;
          version_number?: number;
          title?: string | null;
          subtitle?: string | null;
          slug?: string | null;
          title_en?: string | null;
          content?: Json | null;
          content_plain?: string | null;
          content_en?: Json | null;
          content_plain_en?: string | null;
          excerpt?: string | null;
          category_id?: string | null;
          thumbnail_url?: string | null;
          thumbnail_original_id?: string | null;
          priority?: 'breaking' | 'high' | 'normal' | 'low' | null;
          is_featured?: boolean;
          is_breaking?: boolean;
          seo_title?: string | null;
          seo_description?: string | null;
          seo_keywords?: string[] | null;
          source?: string | null;
          source_url?: string | null;
          location_name?: string | null;
          status_snapshot?: string | null;
          created_by_role?: string | null;
          change_summary?: string | null;
          change_reason?: string | null;
          restored_from_version?: number | null;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      article_corrections: {
        Row: {
          id: string;
          article_id: string;
          version_id: string | null;
          version_number: number | null;
          title_kn: string;
          title_en: string | null;
          correction_text_kn: string;
          correction_text_en: string | null;
          affected_field: string | null;
          status: 'draft' | 'approved' | 'published' | 'retracted';
          is_public: boolean;
          created_by: string | null;
          created_by_role: string | null;
          created_at: string;
          updated_at: string;
          approved_by: string | null;
          approved_at: string | null;
          published_by: string | null;
          published_at: string | null;
        };
        Insert: {
          id?: string;
          article_id: string;
          version_id?: string | null;
          version_number?: number | null;
          title_kn?: string;
          title_en?: string | null;
          correction_text_kn: string;
          correction_text_en?: string | null;
          affected_field?: string | null;
          status?: 'draft' | 'approved' | 'published' | 'retracted';
          is_public?: boolean;
          created_by?: string | null;
          created_by_role?: string | null;
          created_at?: string;
          updated_at?: string;
          approved_by?: string | null;
          approved_at?: string | null;
          published_by?: string | null;
          published_at?: string | null;
        };
        Update: {
          id?: string;
          article_id?: string;
          version_id?: string | null;
          version_number?: number | null;
          title_kn?: string;
          title_en?: string | null;
          correction_text_kn?: string;
          correction_text_en?: string | null;
          affected_field?: string | null;
          status?: 'draft' | 'approved' | 'published' | 'retracted';
          is_public?: boolean;
          created_by?: string | null;
          created_by_role?: string | null;
          created_at?: string;
          updated_at?: string;
          approved_by?: string | null;
          approved_at?: string | null;
          published_by?: string | null;
          published_at?: string | null;
        };
        Relationships: [];
      };
      media: {
        Row: {
          id: string;
          file_name: string;
          file_type: string;
          file_size: number;
          media_type: 'image' | 'video' | 'audio' | 'document';
          storage_path_original: string | null;
          storage_path_public: string | null;
          thumbnail_path: string | null;
          width: number | null;
          height: number | null;
          duration_seconds: number | null;
          alt_text_kn: string | null;
          alt_text_en: string | null;
          caption_kn: string | null;
          caption_en: string | null;
          credit: string | null;
          is_watermarked: boolean;
          exif_stripped: boolean;
          blur_hash: string | null;
          uploaded_by: string;
          location_lat: number | null;
          location_lng: number | null;
          is_ai_generated?: boolean;
          ai_creative_id?: string | null;
          ai_prompt?: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          file_name: string;
          file_type: string;
          file_size: number;
          media_type: 'image' | 'video' | 'audio' | 'document';
          storage_path_original?: string | null;
          storage_path_public?: string | null;
          thumbnail_path?: string | null;
          width?: number | null;
          height?: number | null;
          duration_seconds?: number | null;
          alt_text_kn?: string | null;
          alt_text_en?: string | null;
          caption_kn?: string | null;
          caption_en?: string | null;
          credit?: string | null;
          is_watermarked?: boolean;
          exif_stripped?: boolean;
          blur_hash?: string | null;
          uploaded_by: string;
          location_lat?: number | null;
          location_lng?: number | null;
          is_ai_generated?: boolean;
          ai_creative_id?: string | null;
          ai_prompt?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          file_name?: string;
          file_type?: string;
          file_size?: number;
          media_type?: 'image' | 'video' | 'audio' | 'document';
          storage_path_original?: string | null;
          storage_path_public?: string | null;
          thumbnail_path?: string | null;
          width?: number | null;
          height?: number | null;
          duration_seconds?: number | null;
          alt_text_kn?: string | null;
          alt_text_en?: string | null;
          caption_kn?: string | null;
          caption_en?: string | null;
          credit?: string | null;
          is_watermarked?: boolean;
          exif_stripped?: boolean;
          blur_hash?: string | null;
          uploaded_by?: string;
          location_lat?: number | null;
          location_lng?: number | null;
          is_ai_generated?: boolean;
          ai_creative_id?: string | null;
          ai_prompt?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      article_media: {
        Row: {
          article_id: string;
          media_id: string;
          sort_order: number;
          role: 'thumbnail' | 'inline' | 'gallery';
        };
        Insert: {
          article_id: string;
          media_id: string;
          sort_order?: number;
          role?: 'thumbnail' | 'inline' | 'gallery';
        };
        Update: {
          article_id?: string;
          media_id?: string;
          sort_order?: number;
          role?: 'thumbnail' | 'inline' | 'gallery';
        };
        Relationships: [];
      };
      article_tags: {
        Row: {
          article_id: string;
          tag_id: string;
        };
        Insert: {
          article_id: string;
          tag_id: string;
        };
        Update: {
          article_id?: string;
          tag_id?: string;
        };
        Relationships: [];
      };
      ad_placements: {
        Row: {
          id: string;
          code: string;
          label_kn: string | null;
          label_en: string | null;
          width: number | null;
          height: number | null;
          is_active: boolean;
          max_ads: number;
        };
        Insert: {
          id?: string;
          code: string;
          label_kn?: string | null;
          label_en?: string | null;
          width?: number | null;
          height?: number | null;
          is_active?: boolean;
          max_ads?: number;
        };
        Update: {
          id?: string;
          code?: string;
          label_kn?: string | null;
          label_en?: string | null;
          width?: number | null;
          height?: number | null;
          is_active?: boolean;
          max_ads?: number;
        };
        Relationships: [];
      };
      advertisements: {
        Row: {
          id: string;
          title: string;
          image_url: string;
          image_mobile_url: string | null;
          destination_url: string;
          placement: string;
          is_active: boolean;
          priority: number;
          start_date: string | null;
          end_date: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
          updated_by: string | null;
          advertiser_name: string | null;
          advertiser_contact: string | null;
          internal_notes: string | null;
          alt_text: string | null;
          size_code: string | null;
        };
        Insert: {
          id?: string;
          title: string;
          image_url: string;
          image_mobile_url?: string | null;
          destination_url: string;
          placement: string;
          is_active?: boolean;
          priority?: number;
          start_date?: string | null;
          end_date?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
          updated_by?: string | null;
          advertiser_name?: string | null;
          advertiser_contact?: string | null;
          internal_notes?: string | null;
          alt_text?: string | null;
          size_code?: string | null;
        };
        Update: {
          id?: string;
          title?: string;
          image_url?: string;
          image_mobile_url?: string | null;
          destination_url?: string;
          placement?: string;
          is_active?: boolean;
          priority?: number;
          start_date?: string | null;
          end_date?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
          updated_by?: string | null;
          advertiser_name?: string | null;
          advertiser_contact?: string | null;
          internal_notes?: string | null;
          alt_text?: string | null;
          size_code?: string | null;
        };
        Relationships: [];
      };
      ad_impressions: {
        Row: {
          id: string;
          ad_id: string;
          page_url: string | null;
          ip_hash: string | null;
          user_agent: string | null;
          created_at: string;
          session_id: string | null;
          referrer: string | null;
          locale: string | null;
          device_type: string | null;
        };
        Insert: {
          id?: string;
          ad_id: string;
          page_url?: string | null;
          ip_hash?: string | null;
          user_agent?: string | null;
          created_at?: string;
          session_id?: string | null;
          referrer?: string | null;
          locale?: string | null;
          device_type?: string | null;
        };
        Update: {
          id?: string;
          ad_id?: string;
          page_url?: string | null;
          ip_hash?: string | null;
          user_agent?: string | null;
          created_at?: string;
          session_id?: string | null;
          referrer?: string | null;
          locale?: string | null;
          device_type?: string | null;
        };
        Relationships: [];
      };
      ad_clicks: {
        Row: {
          id: string;
          ad_id: string;
          page_url: string | null;
          ip_hash: string | null;
          user_agent: string | null;
          created_at: string;
          session_id: string | null;
          referrer: string | null;
          locale: string | null;
          device_type: string | null;
        };
        Insert: {
          id?: string;
          ad_id: string;
          page_url?: string | null;
          ip_hash?: string | null;
          user_agent?: string | null;
          created_at?: string;
          session_id?: string | null;
          referrer?: string | null;
          locale?: string | null;
          device_type?: string | null;
        };
        Update: {
          id?: string;
          ad_id?: string;
          page_url?: string | null;
          ip_hash?: string | null;
          user_agent?: string | null;
          created_at?: string;
          session_id?: string | null;
          referrer?: string | null;
          locale?: string | null;
          device_type?: string | null;
        };
        Relationships: [];
      };
      youtube_live_config: {
        Row: {
          id: string;
          is_active: boolean;
          youtube_url: string | null;
          youtube_video_id: string | null;
          title_kn: string | null;
          title_en: string | null;
          updated_by: string | null;
          updated_at: string;
          is_singleton: boolean;
        };
        Insert: {
          id?: string;
          is_active?: boolean;
          youtube_url?: string | null;
          youtube_video_id?: string | null;
          title_kn?: string | null;
          title_en?: string | null;
          updated_by?: string | null;
          updated_at?: string;
          is_singleton?: boolean;
        };
        Update: {
          id?: string;
          is_active?: boolean;
          youtube_url?: string | null;
          youtube_video_id?: string | null;
          title_kn?: string | null;
          title_en?: string | null;
          updated_by?: string | null;
          updated_at?: string;
          is_singleton?: boolean;
        };
        Relationships: [];
      };
      polls: {
        Row: {
          id: string;
          question_kn: string;
          question_en: string | null;
          description_kn: string | null;
          description_en: string | null;
          status: 'draft' | 'scheduled' | 'active' | 'published' | 'closed' | 'archived' | 'deleted';
          article_id: string | null;
          allows_multiple: boolean;
          show_results: boolean;
          show_results_before_vote: boolean;
          show_results_after_vote: boolean;
          is_active: boolean;
          starts_at: string | null;
          ends_at: string | null;
          total_votes: number;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          question_kn: string;
          question_en?: string | null;
          description_kn?: string | null;
          description_en?: string | null;
          status?: 'draft' | 'scheduled' | 'active' | 'published' | 'closed' | 'archived' | 'deleted';
          article_id?: string | null;
          allows_multiple?: boolean;
          show_results?: boolean;
          show_results_before_vote?: boolean;
          show_results_after_vote?: boolean;
          is_active?: boolean;
          starts_at?: string | null;
          ends_at?: string | null;
          total_votes?: number;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          question_kn?: string;
          question_en?: string | null;
          description_kn?: string | null;
          description_en?: string | null;
          status?: 'draft' | 'scheduled' | 'active' | 'published' | 'closed' | 'archived' | 'deleted';
          article_id?: string | null;
          allows_multiple?: boolean;
          show_results?: boolean;
          show_results_before_vote?: boolean;
          show_results_after_vote?: boolean;
          is_active?: boolean;
          starts_at?: string | null;
          ends_at?: string | null;
          total_votes?: number;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      poll_options: {
        Row: {
          id: string;
          poll_id: string;
          label_kn: string;
          label_en: string | null;
          text_kn: string;
          text_en: string | null;
          sort_order: number;
          vote_count: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          poll_id: string;
          label_kn: string;
          label_en?: string | null;
          text_kn?: string;
          text_en?: string | null;
          sort_order?: number;
          vote_count?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          poll_id?: string;
          label_kn?: string;
          label_en?: string | null;
          text_kn?: string;
          text_en?: string | null;
          sort_order?: number;
          vote_count?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      poll_votes: {
        Row: {
          id: string;
          poll_id: string;
          option_id: string;
          voter_fingerprint: string | null;
          voter_token_hash: string | null;
          voter_user_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          poll_id: string;
          option_id: string;
          voter_fingerprint?: string | null;
          voter_token_hash?: string | null;
          voter_user_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          poll_id?: string;
          option_id?: string;
          voter_fingerprint?: string | null;
          voter_token_hash?: string | null;
          voter_user_id?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      tips: {
        Row: {
          id: string;
          reference_code: string;
          submitter_name: string | null;
          submitter_phone: string | null;
          submitter_email: string | null;
          title: string | null;
          headline_kn: string | null;
          headline_en: string | null;
          description: string;
          description_kn: string | null;
          description_en: string | null;
          locale: string;
          location_name: string | null;
          location_text: string | null;
          location_lat: number | null;
          location_lng: number | null;
          status: 'received' | 'submitted' | 'under_review' | 'needs_more_info' | 'accepted' | 'rejected' | 'converted' | 'converted_to_draft' | 'archived';
          is_anonymous: boolean;
          consent_given: boolean;
          consent_at: string | null;
          source: string;
          submitted_at: string;
          assigned_to: string | null;
          converted_article_id: string | null;
          ip_hash: string | null;
          created_at: string;
          updated_at: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          reference_code?: string;
          submitter_name?: string | null;
          submitter_phone?: string | null;
          submitter_email?: string | null;
          title?: string | null;
          headline_kn?: string | null;
          headline_en?: string | null;
          description: string;
          description_kn?: string | null;
          description_en?: string | null;
          locale?: string;
          location_name?: string | null;
          location_text?: string | null;
          location_lat?: number | null;
          location_lng?: number | null;
          status?: 'received' | 'submitted' | 'under_review' | 'needs_more_info' | 'accepted' | 'rejected' | 'converted' | 'converted_to_draft' | 'archived';
          is_anonymous?: boolean;
          consent_given?: boolean;
          consent_at?: string | null;
          source?: string;
          submitted_at?: string;
          assigned_to?: string | null;
          converted_article_id?: string | null;
          ip_hash?: string | null;
          created_at?: string;
          updated_at?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          reference_code?: string;
          submitter_name?: string | null;
          submitter_phone?: string | null;
          submitter_email?: string | null;
          title?: string | null;
          headline_kn?: string | null;
          headline_en?: string | null;
          description?: string;
          description_kn?: string | null;
          description_en?: string | null;
          locale?: string;
          location_name?: string | null;
          location_text?: string | null;
          location_lat?: number | null;
          location_lng?: number | null;
          status?: 'received' | 'submitted' | 'under_review' | 'needs_more_info' | 'accepted' | 'rejected' | 'converted' | 'converted_to_draft' | 'archived';
          is_anonymous?: boolean;
          consent_given?: boolean;
          consent_at?: string | null;
          source?: string;
          submitted_at?: string;
          assigned_to?: string | null;
          converted_article_id?: string | null;
          ip_hash?: string | null;
          created_at?: string;
          updated_at?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      tip_media: {
        Row: {
          id: string;
          tip_id: string;
          media_id: string;
          sort_order: number;
        };
        Insert: {
          id?: string;
          tip_id: string;
          media_id: string;
          sort_order?: number;
        };
        Update: {
          id?: string;
          tip_id?: string;
          media_id?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          user_id: string | null;
          type: string;
          channel: 'staff' | 'public';
          title_kn: string | null;
          title_en: string | null;
          body_kn: string | null;
          body_en: string | null;
          data: Json;
          is_read: boolean;
          push_sent: boolean;
          push_sent_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          type: string;
          channel?: 'staff' | 'public';
          title_kn?: string | null;
          title_en?: string | null;
          body_kn?: string | null;
          body_en?: string | null;
          data?: Json;
          is_read?: boolean;
          push_sent?: boolean;
          push_sent_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          type?: string;
          channel?: 'staff' | 'public';
          title_kn?: string | null;
          title_en?: string | null;
          body_kn?: string | null;
          body_en?: string | null;
          data?: Json;
          is_read?: boolean;
          push_sent?: boolean;
          push_sent_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          id: string;
          user_id: string | null;
          fcm_token: string;
          device_type: 'web' | 'android' | 'ios';
          channel: 'staff' | 'public';
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          fcm_token: string;
          device_type: 'web' | 'android' | 'ios';
          channel?: 'staff' | 'public';
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          fcm_token?: string;
          device_type?: 'web' | 'android' | 'ios';
          channel?: 'staff' | 'public';
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      notification_preferences: {
        Row: {
          id: string;
          user_id: string;
          push_enabled: boolean;
          email_enabled: boolean;
          types_enabled: Json;
          quiet_hours_start: string | null;
          quiet_hours_end: string | null;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          push_enabled?: boolean;
          email_enabled?: boolean;
          types_enabled?: Json;
          quiet_hours_start?: string | null;
          quiet_hours_end?: string | null;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          push_enabled?: boolean;
          email_enabled?: boolean;
          types_enabled?: Json;
          quiet_hours_start?: string | null;
          quiet_hours_end?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      site_settings: {
        Row: {
          key: string;
          value: Json;
          group_name: string | null;
          is_public: boolean;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: {
          key: string;
          value: Json;
          group_name?: string | null;
          is_public?: boolean;
          updated_by?: string | null;
          updated_at?: string;
        };
        Update: {
          key?: string;
          value?: Json;
          group_name?: string | null;
          is_public?: boolean;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      audit_log: {
        Row: {
          id: string;
          event_type: string;
          entity_type: string | null;
          entity_id: string | null;
          actor_id: string | null;
          actor_role: string | null;
          old_data: Json | null;
          new_data: Json | null;
          metadata: Json;
          status: string;
          request_path: string | null;
          occurred_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          event_type: string;
          entity_type?: string | null;
          entity_id?: string | null;
          actor_id?: string | null;
          actor_role?: string | null;
          old_data?: Json | null;
          new_data?: Json | null;
          metadata?: Json;
          status?: string;
          request_path?: string | null;
          occurred_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          event_type?: string;
          entity_type?: string | null;
          entity_id?: string | null;
          actor_id?: string | null;
          actor_role?: string | null;
          old_data?: Json | null;
          new_data?: Json | null;
          metadata?: Json;
          status?: string;
          request_path?: string | null;
          occurred_at?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      analytics_events: {
        Row: {
          id: string;
          occurred_at: string;
          event_name: string;
          entity_type: string | null;
          entity_id: string | null;
          session_id: string | null;
          user_id: string | null;
          locale: string;
          metadata: Json;
          source: string;
        };
        Insert: {
          id?: string;
          occurred_at?: string;
          event_name: string;
          entity_type?: string | null;
          entity_id?: string | null;
          session_id?: string | null;
          user_id?: string | null;
          locale?: string;
          metadata?: Json;
          source?: string;
        };
        Update: {
          id?: string;
          occurred_at?: string;
          event_name?: string;
          entity_type?: string | null;
          entity_id?: string | null;
          session_id?: string | null;
          user_id?: string | null;
          locale?: string;
          metadata?: Json;
          source?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'analytics_events_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      assignments: {
        Row: {
          id: string;
          title: string;
          description: string | null;
          assigned_to: string | null;
          article_id: string | null;
          priority: 'urgent' | 'high' | 'normal' | 'low';
          status: 'assigned' | 'in_progress' | 'submitted' | 'completed' | 'cancelled';
          deadline: string | null;
          instructions: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          description?: string | null;
          assigned_to?: string | null;
          article_id?: string | null;
          priority?: 'urgent' | 'high' | 'normal' | 'low';
          status?: 'assigned' | 'in_progress' | 'submitted' | 'completed' | 'cancelled';
          deadline?: string | null;
          instructions?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          description?: string | null;
          assigned_to?: string | null;
          article_id?: string | null;
          priority?: 'urgent' | 'high' | 'normal' | 'low';
          status?: 'assigned' | 'in_progress' | 'submitted' | 'completed' | 'cancelled';
          deadline?: string | null;
          instructions?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      ai_jobs: {
        Row: {
          id: string;
          requested_by: string;
          article_id: string | null;
          submission_id: string | null;
          source_document_id: string | null;
          job_type: string;
          status: string;
          provider: string;
          model: string;
          input_reference: Json;
          output_reference: Json;
          error_message: string | null;
          retry_count: number;
          idempotency_key: string | null;
          metadata: Json;
          created_at: string;
          started_at: string | null;
          completed_at: string | null;
          cancelled_at: string | null;
        };
        Insert: {
          id?: string;
          requested_by: string;
          article_id?: string | null;
          submission_id?: string | null;
          source_document_id?: string | null;
          job_type: string;
          status?: string;
          provider?: string;
          model?: string;
          input_reference?: Json;
          output_reference?: Json;
          error_message?: string | null;
          retry_count?: number;
          idempotency_key?: string | null;
          metadata?: Json;
          created_at?: string;
          started_at?: string | null;
          completed_at?: string | null;
          cancelled_at?: string | null;
        };
        Update: {
          id?: string;
          requested_by?: string;
          article_id?: string | null;
          submission_id?: string | null;
          source_document_id?: string | null;
          job_type?: string;
          status?: string;
          provider?: string;
          model?: string;
          input_reference?: Json;
          output_reference?: Json;
          error_message?: string | null;
          retry_count?: number;
          idempotency_key?: string | null;
          metadata?: Json;
          created_at?: string;
          started_at?: string | null;
          completed_at?: string | null;
          cancelled_at?: string | null;
        };
        Relationships: [];
      };
      ai_outputs: {
        Row: {
          id: string;
          job_id: string;
          article_id: string | null;
          source_reference: Json;
          provider: string;
          model: string;
          output_type: string;
          structured_output: Json;
          confidence_metadata: Json;
          review_status: string;
          accepted_by: string | null;
          accepted_at: string | null;
          rejection_reason: string | null;
          applied_changes: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          job_id: string;
          article_id?: string | null;
          source_reference?: Json;
          provider: string;
          model: string;
          output_type: string;
          structured_output?: Json;
          confidence_metadata?: Json;
          review_status?: string;
          accepted_by?: string | null;
          accepted_at?: string | null;
          rejection_reason?: string | null;
          applied_changes?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          job_id?: string;
          article_id?: string | null;
          source_reference?: Json;
          provider?: string;
          model?: string;
          output_type?: string;
          structured_output?: Json;
          confidence_metadata?: Json;
          review_status?: string;
          accepted_by?: string | null;
          accepted_at?: string | null;
          rejection_reason?: string | null;
          applied_changes?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      ai_document_sources: {
        Row: {
          id: string;
          media_id: string;
          article_id: string | null;
          file_type: string;
          ocr_status: string;
          extracted_text: string | null;
          extracted_facts: Json;
          source_traceability: Json;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          media_id: string;
          article_id?: string | null;
          file_type: string;
          ocr_status?: string;
          extracted_text?: string | null;
          extracted_facts?: Json;
          source_traceability?: Json;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          media_id?: string;
          article_id?: string | null;
          file_type?: string;
          ocr_status?: string;
          extracted_text?: string | null;
          extracted_facts?: Json;
          source_traceability?: Json;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      ai_creatives: {
        Row: {
          id: string;
          article_id: string | null;
          created_by: string;
          creative_type: 'ARTICLE_THUMBNAIL' | 'SOCIAL_POST' | 'SOCIAL_STORY' | 'SOCIAL_SQUARE' | 'SOCIAL_LANDSCAPE' | 'SOCIAL_PORTRAIT';
          source_type: 'AI_GENERATED' | 'USER_DESIGNED' | 'MEDIA_DERIVED';
          provider: string;
          model: string;
          prompt: string;
          negative_prompt: string | null;
          source_asset_id: string | null;
          parent_creative_id: string | null;
          status: 'DRAFT' | 'GENERATING' | 'GENERATED' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'ARCHIVED' | 'FAILED';
          is_ai_generated: boolean;
          generation_metadata: Json;
          approved_by: string | null;
          approved_at: string | null;
          rejected_by: string | null;
          rejected_at: string | null;
          rejection_reason: string | null;
          idempotency_key: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          article_id?: string | null;
          created_by: string;
          creative_type: 'ARTICLE_THUMBNAIL' | 'SOCIAL_POST' | 'SOCIAL_STORY' | 'SOCIAL_SQUARE' | 'SOCIAL_LANDSCAPE' | 'SOCIAL_PORTRAIT';
          source_type?: 'AI_GENERATED' | 'USER_DESIGNED' | 'MEDIA_DERIVED';
          provider?: string;
          model?: string;
          prompt: string;
          negative_prompt?: string | null;
          source_asset_id?: string | null;
          parent_creative_id?: string | null;
          status?: 'DRAFT' | 'GENERATING' | 'GENERATED' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'ARCHIVED' | 'FAILED';
          is_ai_generated?: boolean;
          generation_metadata?: Json;
          approved_by?: string | null;
          approved_at?: string | null;
          rejected_by?: string | null;
          rejected_at?: string | null;
          rejection_reason?: string | null;
          idempotency_key?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          article_id?: string | null;
          created_by?: string;
          creative_type?: 'ARTICLE_THUMBNAIL' | 'SOCIAL_POST' | 'SOCIAL_STORY' | 'SOCIAL_SQUARE' | 'SOCIAL_LANDSCAPE' | 'SOCIAL_PORTRAIT';
          source_type?: 'AI_GENERATED' | 'USER_DESIGNED' | 'MEDIA_DERIVED';
          provider?: string;
          model?: string;
          prompt?: string;
          negative_prompt?: string | null;
          source_asset_id?: string | null;
          parent_creative_id?: string | null;
          status?: 'DRAFT' | 'GENERATING' | 'GENERATED' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'ARCHIVED' | 'FAILED';
          is_ai_generated?: boolean;
          generation_metadata?: Json;
          approved_by?: string | null;
          approved_at?: string | null;
          rejected_by?: string | null;
          rejected_at?: string | null;
          rejection_reason?: string | null;
          idempotency_key?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      ai_creative_variants: {
        Row: {
          id: string;
          creative_id: string;
          variant_number: number;
          storage_path: string;
          mime_type: string;
          width: number;
          height: number;
          file_size: number;
          prompt: string | null;
          generation_metadata: Json;
          is_selected: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          creative_id: string;
          variant_number: number;
          storage_path: string;
          mime_type?: string;
          width: number;
          height: number;
          file_size?: number;
          prompt?: string | null;
          generation_metadata?: Json;
          is_selected?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          creative_id?: string;
          variant_number?: number;
          storage_path?: string;
          mime_type?: string;
          width?: number;
          height?: number;
          file_size?: number;
          prompt?: string | null;
          generation_metadata?: Json;
          is_selected?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      ai_creative_templates: {
        Row: {
          id: string;
          name: string;
          slug: string;
          platform: string;
          aspect_ratio: string;
          width: number;
          height: number;
          safe_zone: Json;
          active: boolean;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          platform: string;
          aspect_ratio: string;
          width: number;
          height: number;
          safe_zone?: Json;
          active?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: string;
          platform?: string;
          aspect_ratio?: string;
          width?: number;
          height?: number;
          safe_zone?: Json;
          active?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      social_accounts: {
        Row: {
          id: string;
          platform: 'facebook' | 'instagram' | 'x' | 'youtube';
          account_type: 'facebook_page' | 'instagram_business' | 'x_user' | 'youtube_channel';
          external_account_id: string;
          display_name: string;
          username: string | null;
          status: 'ACTIVE' | 'REAUTH_REQUIRED' | 'DISCONNECTED' | 'ERROR';
          provider: string;
          scopes: string[];
          token_expires_at: string | null;
          metadata: Json;
          connected_by: string | null;
          created_at: string;
          updated_at: string;
          disconnected_at: string | null;
        };
        Insert: {
          id?: string;
          platform: 'facebook' | 'instagram' | 'x' | 'youtube';
          account_type: 'facebook_page' | 'instagram_business' | 'x_user' | 'youtube_channel';
          external_account_id: string;
          display_name: string;
          username?: string | null;
          status?: 'ACTIVE' | 'REAUTH_REQUIRED' | 'DISCONNECTED' | 'ERROR';
          provider: string;
          scopes?: string[];
          token_expires_at?: string | null;
          metadata?: Json;
          connected_by?: string | null;
          created_at?: string;
          updated_at?: string;
          disconnected_at?: string | null;
        };
        Update: {
          id?: string;
          platform?: 'facebook' | 'instagram' | 'x' | 'youtube';
          account_type?: 'facebook_page' | 'instagram_business' | 'x_user' | 'youtube_channel';
          external_account_id?: string;
          display_name?: string;
          username?: string | null;
          status?: 'ACTIVE' | 'REAUTH_REQUIRED' | 'DISCONNECTED' | 'ERROR';
          provider?: string;
          scopes?: string[];
          token_expires_at?: string | null;
          metadata?: Json;
          connected_by?: string | null;
          created_at?: string;
          updated_at?: string;
          disconnected_at?: string | null;
        };
        Relationships: [];
      };
      social_account_credentials: {
        Row: {
          id: string;
          social_account_id: string;
          encrypted_credentials: string;
          key_version: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          social_account_id: string;
          encrypted_credentials: string;
          key_version?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          social_account_id?: string;
          encrypted_credentials?: string;
          key_version?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      social_posts: {
        Row: {
          id: string;
          article_id: string | null;
          social_account_id: string;
          created_by: string;
          approved_by: string | null;
          approved_at: string | null;
          status: 'DRAFT' | 'READY_FOR_REVIEW' | 'APPROVED' | 'SCHEDULED' | 'PUBLISHING' | 'PUBLISHED' | 'FAILED' | 'CANCELLED' | 'REJECTED';
          caption: string;
          title: string | null;
          description: string | null;
          hashtags: Json;
          creative_id: string | null;
          media_id: string | null;
          external_post_id: string | null;
          external_url: string | null;
          scheduled_at: string | null;
          published_at: string | null;
          failed_at: string | null;
          failure_code: string | null;
          failure_message_safe: string | null;
          attempt_count: number;
          worker_claim_id: string | null;
          claimed_at: string | null;
          idempotency_key: string;
          metadata: Json;
          rejection_reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          article_id?: string | null;
          social_account_id: string;
          created_by: string;
          approved_by?: string | null;
          approved_at?: string | null;
          status?: 'DRAFT' | 'READY_FOR_REVIEW' | 'APPROVED' | 'SCHEDULED' | 'PUBLISHING' | 'PUBLISHED' | 'FAILED' | 'CANCELLED' | 'REJECTED';
          caption: string;
          title?: string | null;
          description?: string | null;
          hashtags?: Json;
          creative_id?: string | null;
          media_id?: string | null;
          external_post_id?: string | null;
          external_url?: string | null;
          scheduled_at?: string | null;
          published_at?: string | null;
          failed_at?: string | null;
          failure_code?: string | null;
          failure_message_safe?: string | null;
          attempt_count?: number;
          worker_claim_id?: string | null;
          claimed_at?: string | null;
          idempotency_key: string;
          metadata?: Json;
          rejection_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          article_id?: string | null;
          social_account_id?: string;
          created_by?: string;
          approved_by?: string | null;
          approved_at?: string | null;
          status?: 'DRAFT' | 'READY_FOR_REVIEW' | 'APPROVED' | 'SCHEDULED' | 'PUBLISHING' | 'PUBLISHED' | 'FAILED' | 'CANCELLED' | 'REJECTED';
          caption?: string;
          title?: string | null;
          description?: string | null;
          hashtags?: Json;
          creative_id?: string | null;
          media_id?: string | null;
          external_post_id?: string | null;
          external_url?: string | null;
          scheduled_at?: string | null;
          published_at?: string | null;
          failed_at?: string | null;
          failure_code?: string | null;
          failure_message_safe?: string | null;
          attempt_count?: number;
          worker_claim_id?: string | null;
          claimed_at?: string | null;
          idempotency_key?: string;
          metadata?: Json;
          rejection_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      social_post_attempts: {
        Row: {
          id: string;
          social_post_id: string;
          attempt_number: number;
          started_at: string;
          completed_at: string | null;
          result: 'SUCCESS' | 'FAILED' | 'RATE_LIMITED' | 'TIMEOUT' | 'UNKNOWN' | 'RECONCILED_SUCCESS';
          provider: string;
          provider_request_id: string | null;
          external_post_id: string | null;
          safe_error_code: string | null;
          safe_error_message: string | null;
        };
        Insert: {
          id?: string;
          social_post_id: string;
          attempt_number: number;
          started_at?: string;
          completed_at?: string | null;
          result: 'SUCCESS' | 'FAILED' | 'RATE_LIMITED' | 'TIMEOUT' | 'UNKNOWN' | 'RECONCILED_SUCCESS';
          provider: string;
          provider_request_id?: string | null;
          external_post_id?: string | null;
          safe_error_code?: string | null;
          safe_error_message?: string | null;
        };
        Update: {
          id?: string;
          social_post_id?: string;
          attempt_number?: number;
          started_at?: string;
          completed_at?: string | null;
          result?: 'SUCCESS' | 'FAILED' | 'RATE_LIMITED' | 'TIMEOUT' | 'UNKNOWN' | 'RECONCILED_SUCCESS';
          provider?: string;
          provider_request_id?: string | null;
          external_post_id?: string | null;
          safe_error_code?: string | null;
          safe_error_message?: string | null;
        };
        Relationships: [];
      };
      social_post_execution_state: {
        Row: {
          id: string;
          social_post_id: string;
          attempt_id: string | null;
          provider: string;
          execution_state: string;
          resumable_upload_uri: string | null;
          provider_session_id: string | null;
          provider_request_id: string | null;
          last_known_offset: number | null;
          expires_at: string | null;
          metadata: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          social_post_id: string;
          attempt_id?: string | null;
          provider: string;
          execution_state: string;
          resumable_upload_uri?: string | null;
          provider_session_id?: string | null;
          provider_request_id?: string | null;
          last_known_offset?: number | null;
          expires_at?: string | null;
          metadata?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          social_post_id?: string;
          attempt_id?: string | null;
          provider?: string;
          execution_state?: string;
          resumable_upload_uri?: string | null;
          provider_session_id?: string | null;
          provider_request_id?: string | null;
          last_known_offset?: number | null;
          expires_at?: string | null;
          metadata?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      social_account_permissions: {
        Row: {
          id: string;
          social_account_id: string;
          permission_code: string;
          granted: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          social_account_id: string;
          permission_code: string;
          granted?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          social_account_id?: string;
          permission_code?: string;
          granted?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      oauth_states: {
        Row: {
          state: string;
          platform: string;
          user_id: string;
          redirect_uri: string;
          code_verifier: string | null;
          expires_at: string;
          used_at: string | null;
          created_at: string;
        };
        Insert: {
          state: string;
          platform: string;
          user_id: string;
          redirect_uri: string;
          code_verifier?: string | null;
          expires_at: string;
          used_at?: string | null;
          created_at?: string;
        };
        Update: {
          state?: string;
          platform?: string;
          user_id?: string;
          redirect_uri?: string;
          code_verifier?: string | null;
          expires_at?: string;
          used_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      live_stories: {
        Row: {
          id: string;
          article_id: string | null;
          title_kn: string;
          title_en: string | null;
          slug: string;
          description_kn: string;
          description_en: string | null;
          status: 'draft' | 'scheduled' | 'live' | 'closed' | 'archived' | 'deleted';
          category_id: string | null;
          thumbnail_url: string | null;
          is_featured: boolean;
          starts_at: string | null;
          ends_at: string | null;
          published_at: string | null;
          closed_at: string | null;
          archived_at: string | null;
          deleted_at: string | null;
          created_by: string;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          article_id?: string | null;
          title_kn: string;
          title_en?: string | null;
          slug: string;
          description_kn: string;
          description_en?: string | null;
          status?: 'draft' | 'scheduled' | 'live' | 'closed' | 'archived' | 'deleted';
          category_id?: string | null;
          thumbnail_url?: string | null;
          is_featured?: boolean;
          starts_at?: string | null;
          ends_at?: string | null;
          published_at?: string | null;
          closed_at?: string | null;
          archived_at?: string | null;
          deleted_at?: string | null;
          created_by: string;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          article_id?: string | null;
          title_kn?: string;
          title_en?: string | null;
          slug?: string;
          description_kn?: string;
          description_en?: string | null;
          status?: 'draft' | 'scheduled' | 'live' | 'closed' | 'archived' | 'deleted';
          category_id?: string | null;
          thumbnail_url?: string | null;
          is_featured?: boolean;
          starts_at?: string | null;
          ends_at?: string | null;
          published_at?: string | null;
          closed_at?: string | null;
          archived_at?: string | null;
          deleted_at?: string | null;
          created_by?: string;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      live_story_updates: {
        Row: {
          id: string;
          live_story_id: string;
          sequence_number: number;
          title_kn: string | null;
          title_en: string | null;
          body_kn: string;
          body_en: string | null;
          update_type: 'text' | 'photo' | 'video' | 'quote' | 'alert' | 'fact_update' | 'correction';
          status: 'draft' | 'published' | 'retracted';
          is_breaking: boolean;
          is_pinned: boolean;
          occurred_at: string;
          published_at: string | null;
          retracted_at: string | null;
          retracted_by: string | null;
          retraction_reason: string | null;
          created_by: string;
          updated_by: string | null;
          media_id: string | null;
          metadata: Json;
          idempotency_key: string | null;
          public_metadata: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          live_story_id: string;
          sequence_number: number;
          title_kn?: string | null;
          title_en?: string | null;
          body_kn: string;
          body_en?: string | null;
          update_type?: 'text' | 'photo' | 'video' | 'quote' | 'alert' | 'fact_update' | 'correction';
          status?: 'draft' | 'published' | 'retracted';
          is_breaking?: boolean;
          is_pinned?: boolean;
          occurred_at?: string;
          published_at?: string | null;
          retracted_at?: string | null;
          retracted_by?: string | null;
          retraction_reason?: string | null;
          created_by: string;
          updated_by?: string | null;
          media_id?: string | null;
          metadata?: Json;
          idempotency_key?: string | null;
          public_metadata?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          live_story_id?: string;
          sequence_number?: number;
          title_kn?: string | null;
          title_en?: string | null;
          body_kn?: string;
          body_en?: string | null;
          update_type?: 'text' | 'photo' | 'video' | 'quote' | 'alert' | 'fact_update' | 'correction';
          status?: 'draft' | 'published' | 'retracted';
          is_breaking?: boolean;
          is_pinned?: boolean;
          occurred_at?: string;
          published_at?: string | null;
          retracted_at?: string | null;
          retracted_by?: string | null;
          retraction_reason?: string | null;
          created_by?: string;
          updated_by?: string | null;
          media_id?: string | null;
          metadata?: Json;
          idempotency_key?: string | null;
          public_metadata?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      live_story_update_versions: {
        Row: {
          id: string;
          update_id: string;
          live_story_id: string;
          version_number: number;
          title_kn: string | null;
          title_en: string | null;
          body_kn: string;
          body_en: string | null;
          update_type: string;
          is_breaking: boolean;
          is_pinned: boolean;
          media_id: string | null;
          edited_by: string;
          change_reason: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          update_id: string;
          live_story_id: string;
          version_number: number;
          title_kn?: string | null;
          title_en?: string | null;
          body_kn: string;
          body_en?: string | null;
          update_type: string;
          is_breaking?: boolean;
          is_pinned?: boolean;
          media_id?: string | null;
          edited_by: string;
          change_reason?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          update_id?: string;
          live_story_id?: string;
          version_number?: number;
          title_kn?: string | null;
          title_en?: string | null;
          body_kn?: string;
          body_en?: string | null;
          update_type?: string;
          is_breaking?: boolean;
          is_pinned?: boolean;
          media_id?: string | null;
          edited_by?: string;
          change_reason?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      create_internal_notification: {
        Args: {
          p_user_id: string;
          p_type: string;
          p_title_kn: string;
          p_title_en: string;
          p_body_kn: string;
          p_body_en: string;
          p_data?: Json;
        };
        Returns: string;
      };
      has_permission: {
        Args: {
          p_user_id: string;
          p_permission: string;
        };
        Returns: boolean;
      };
      get_my_role: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      log_audit_event: {
        Args: {
          p_event_type: string;
          p_entity_type?: string | null;
          p_entity_id?: string | null;
          p_actor_id?: string | null;
          p_old_data?: Json | null;
          p_new_data?: Json | null;
          p_metadata?: Json;
        };
        Returns: string;
      };
      create_social_post_draft: {
        Args: {
          p_social_account_id: string;
          p_caption: string;
          p_title?: string | null;
          p_description?: string | null;
          p_hashtags?: Json;
          p_article_id?: string | null;
          p_creative_id?: string | null;
          p_media_id?: string | null;
          p_metadata?: Json;
          p_idempotency_key: string;
        };
        Returns: string;
      };
      update_social_post_content: {
        Args: {
          p_post_id: string;
          p_caption: string;
          p_title?: string | null;
          p_description?: string | null;
          p_hashtags?: Json;
          p_creative_id?: string | null;
          p_media_id?: string | null;
          p_metadata?: Json;
        };
        Returns: undefined;
      };
      submit_social_post_for_review: {
        Args: {
          p_post_id: string;
        };
        Returns: undefined;
      };
      approve_social_post: {
        Args: {
          p_post_id: string;
        };
        Returns: undefined;
      };
      reject_social_post: {
        Args: {
          p_post_id: string;
          p_reason: string;
        };
        Returns: undefined;
      };
      schedule_social_post: {
        Args: {
          p_post_id: string;
          p_scheduled_at: string;
        };
        Returns: undefined;
      };
      cancel_scheduled_social_post: {
        Args: {
          p_post_id: string;
        };
        Returns: undefined;
      };
      retry_social_post: {
        Args: {
          p_post_id: string;
        };
        Returns: undefined;
      };
      claim_due_scheduled_social_posts: {
        Args: {
          p_batch_size: number;
        };
        Returns: Json;
      };
      claim_social_post_for_immediate_publish: {
        Args: {
          p_post_id: string;
        };
        Returns: Json;
      };
      mark_social_post_publishing: {
        Args: {
          p_post_id: string;
          p_claim_id: string;
        };
        Returns: undefined;
      };
      mark_social_post_published: {
        Args: {
          p_post_id: string;
          p_claim_id: string;
          p_external_post_id: string;
          p_external_url: string;
        };
        Returns: undefined;
      };
      mark_social_post_failed: {
        Args: {
          p_post_id: string;
          p_claim_id: string;
          p_failure_code: string;
          p_failure_message_safe: string;
        };
        Returns: undefined;
      };
      recover_stale_social_post_claims: {
        Args: {
          p_lease_seconds: number;
        };
        Returns: Json;
      };
      invalidate_social_account_credentials: {
        Args: {
          p_social_account_id: string;
        };
        Returns: undefined;
      };
      submit_poll_vote: {
        Args: {
          p_poll_id: string;
          p_option_id: string;
          p_voter_token_hash: string;
        };
        Returns: Json;
      };
      get_poll_results: {
        Args: {
          p_poll_id: string;
          p_voter_token_hash?: string | null;
        };
        Returns: Json;
      };
      submit_citizen_tip: {
        Args: {
          p_headline_kn?: string | null;
          p_headline_en?: string | null;
          p_description_kn?: string | null;
          p_description_en?: string | null;
          p_location_text?: string | null;
          p_location_lat?: number | null;
          p_location_lng?: number | null;
          p_submitter_name?: string | null;
          p_submitter_phone?: string | null;
          p_submitter_email?: string | null;
          p_is_anonymous?: boolean;
          p_consent_given?: boolean;
          p_source?: string;
        };
        Returns: Json;
      };
      record_analytics_event: {
        Args: {
          p_event_name: string;
          p_entity_type?: string | null;
          p_entity_id?: string | null;
          p_session_id?: string | null;
          p_locale?: string;
          p_metadata?: Json;
          p_source?: string;
        };
        Returns: Json;
      };
      sanitize_audit_metadata: {
        Args: {
          p_data: Json;
        };
        Returns: Json;
      };
      restore_article_version: {
        Args: {
          p_article_id: string;
          p_target_version: number;
          p_change_reason?: string | null;
        };
        Returns: Json;
      };
      create_article_correction: {
        Args: {
          p_article_id: string;
          p_correction_text_kn: string;
          p_title_kn?: string | null;
          p_correction_text_en?: string | null;
          p_title_en?: string | null;
          p_affected_field?: string | null;
          p_version_number?: number | null;
        };
        Returns: Json;
      };
      update_article_correction: {
        Args: {
          p_correction_id: string;
          p_correction_text_kn: string;
          p_title_kn?: string | null;
          p_correction_text_en?: string | null;
          p_title_en?: string | null;
          p_affected_field?: string | null;
        };
        Returns: Json;
      };
      publish_article_correction: {
        Args: {
          p_correction_id: string;
        };
        Returns: Json;
      };
      retract_article_correction: {
        Args: {
          p_correction_id: string;
          p_reason?: string | null;
        };
        Returns: Json;
      };
      create_live_story: {
        Args: {
          p_title_kn: string;
          p_title_en?: string | null;
          p_slug?: string | null;
          p_description_kn?: string;
          p_description_en?: string | null;
          p_category_id?: string | null;
          p_article_id?: string | null;
          p_thumbnail_url?: string | null;
          p_is_featured?: boolean;
        };
        Returns: string;
      };
      update_live_story: {
        Args: {
          p_live_story_id: string;
          p_title_kn: string;
          p_title_en?: string | null;
          p_slug?: string | null;
          p_description_kn?: string | null;
          p_description_en?: string | null;
          p_category_id?: string | null;
          p_article_id?: string | null;
          p_thumbnail_url?: string | null;
          p_is_featured?: boolean | null;
        };
        Returns: boolean;
      };
      transition_live_story_status: {
        Args: {
          p_live_story_id: string;
          p_new_status: string;
        };
        Returns: boolean;
      };
      create_live_story_update: {
        Args: {
          p_live_story_id: string;
          p_body_kn: string;
          p_body_en?: string | null;
          p_title_kn?: string | null;
          p_title_en?: string | null;
          p_update_type?: string;
          p_is_breaking?: boolean;
          p_is_pinned?: boolean;
          p_publish_immediately?: boolean;
          p_media_id?: string | null;
          p_idempotency_key?: string | null;
        };
        Returns: string;
      };
      update_live_story_update: {
        Args: {
          p_update_id: string;
          p_body_kn: string;
          p_body_en?: string | null;
          p_title_kn?: string | null;
          p_title_en?: string | null;
          p_update_type?: string | null;
          p_is_breaking?: boolean | null;
          p_is_pinned?: boolean | null;
          p_media_id?: string | null;
          p_change_reason?: string | null;
        };
        Returns: boolean;
      };
      publish_live_story_update: {
        Args: {
          p_update_id: string;
        };
        Returns: boolean;
      };
      retract_live_story_update: {
        Args: {
          p_update_id: string;
          p_retraction_reason: string;
        };
        Returns: boolean;
      };
      delete_live_story: {
        Args: {
          p_live_story_id: string;
        };
        Returns: boolean;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}
