ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE permissions FORCE ROW LEVEL SECURITY;
ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE role_permissions FORCE ROW LEVEL SECURITY;
ALTER TABLE user_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_permissions FORCE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories FORCE ROW LEVEL SECURITY;
ALTER TABLE tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE tags FORCE ROW LEVEL SECURITY;
ALTER TABLE articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE articles FORCE ROW LEVEL SECURITY;
ALTER TABLE article_translations ENABLE ROW LEVEL SECURITY;
ALTER TABLE article_translations FORCE ROW LEVEL SECURITY;
ALTER TABLE article_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE article_versions FORCE ROW LEVEL SECURITY;
ALTER TABLE media ENABLE ROW LEVEL SECURITY;
ALTER TABLE media FORCE ROW LEVEL SECURITY;
ALTER TABLE article_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE article_media FORCE ROW LEVEL SECURITY;
ALTER TABLE article_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE article_tags FORCE ROW LEVEL SECURITY;
ALTER TABLE social_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_posts FORCE ROW LEVEL SECURITY;
ALTER TABLE ad_placements ENABLE ROW LEVEL SECURITY;
ALTER TABLE ad_placements FORCE ROW LEVEL SECURITY;
ALTER TABLE advertisements ENABLE ROW LEVEL SECURITY;
ALTER TABLE advertisements FORCE ROW LEVEL SECURITY;
ALTER TABLE ad_impressions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ad_impressions FORCE ROW LEVEL SECURITY;
ALTER TABLE ad_clicks ENABLE ROW LEVEL SECURITY;
ALTER TABLE ad_clicks FORCE ROW LEVEL SECURITY;
ALTER TABLE youtube_live_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE youtube_live_config FORCE ROW LEVEL SECURITY;
ALTER TABLE polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE polls FORCE ROW LEVEL SECURITY;
ALTER TABLE poll_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE poll_options FORCE ROW LEVEL SECURITY;
ALTER TABLE poll_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE poll_votes FORCE ROW LEVEL SECURITY;
ALTER TABLE tips ENABLE ROW LEVEL SECURITY;
ALTER TABLE tips FORCE ROW LEVEL SECURITY;
ALTER TABLE tip_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE tip_media FORCE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications FORCE ROW LEVEL SECURITY;
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_subscriptions FORCE ROW LEVEL SECURITY;
ALTER TABLE notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_preferences FORCE ROW LEVEL SECURITY;
ALTER TABLE site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_settings FORCE ROW LEVEL SECURITY;
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log FORCE ROW LEVEL SECURITY;

-- profiles
CREATE POLICY "profiles_select_auth" ON profiles FOR SELECT TO authenticated USING (is_active = true);
CREATE POLICY "profiles_update_own" ON profiles FOR UPDATE TO authenticated USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));
CREATE POLICY "profiles_update_manage" ON profiles FOR UPDATE TO authenticated USING (public.has_permission((SELECT auth.uid()), 'user.manage'));
CREATE POLICY "profiles_insert_manage" ON profiles FOR INSERT TO authenticated WITH CHECK (public.has_permission((SELECT auth.uid()), 'user.create'));

-- permissions, role_permissions
CREATE POLICY "permissions_select" ON permissions FOR SELECT TO authenticated USING (true);
CREATE POLICY "permissions_manage" ON permissions FOR ALL TO authenticated USING (public.has_permission((SELECT auth.uid()), 'settings.manage'));

CREATE POLICY "role_permissions_select" ON role_permissions FOR SELECT TO authenticated USING (true);
CREATE POLICY "role_permissions_manage" ON role_permissions FOR ALL TO authenticated USING (public.has_permission((SELECT auth.uid()), 'settings.manage'));

-- user_permissions
CREATE POLICY "user_permissions_select" ON user_permissions FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) OR public.has_permission((SELECT auth.uid()), 'user.manage'));
CREATE POLICY "user_permissions_manage" ON user_permissions FOR ALL TO authenticated USING (public.has_permission((SELECT auth.uid()), 'user.manage'));

-- categories
CREATE POLICY "categories_select" ON categories FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "categories_manage" ON categories FOR ALL TO authenticated USING (public.has_permission((SELECT auth.uid()), 'category.manage'));

-- tags
CREATE POLICY "tags_select" ON tags FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "tags_insert" ON tags FOR INSERT TO authenticated WITH CHECK (public.has_permission((SELECT auth.uid()), 'article.create'));
CREATE POLICY "tags_manage" ON tags FOR ALL TO authenticated USING (public.has_permission((SELECT auth.uid()), 'category.manage'));

-- articles
CREATE POLICY "articles_select_public" ON articles FOR SELECT TO anon, authenticated USING (status = 'published' AND deleted_at IS NULL);
CREATE POLICY "articles_select_auth" ON articles FOR SELECT TO authenticated USING (status = 'published' OR author_id = (SELECT auth.uid()) OR editor_id = (SELECT auth.uid()) OR public.has_permission((SELECT auth.uid()), 'article.read'));
CREATE POLICY "articles_insert" ON articles FOR INSERT TO authenticated WITH CHECK (public.has_permission((SELECT auth.uid()), 'article.create') AND author_id = (SELECT auth.uid()));
CREATE POLICY "articles_update" ON articles FOR UPDATE TO authenticated USING ((public.has_permission((SELECT auth.uid()), 'article.edit_own') AND author_id = (SELECT auth.uid()) AND status IN ('draft', 'changes_requested')) OR public.has_permission((SELECT auth.uid()), 'article.edit') OR public.has_permission((SELECT auth.uid()), 'article.publish') OR public.has_permission((SELECT auth.uid()), 'article.approve') OR public.has_permission((SELECT auth.uid()), 'article.submit'));
CREATE POLICY "articles_delete" ON articles FOR UPDATE TO authenticated USING (public.has_permission((SELECT auth.uid()), 'article.delete'));

-- article_translations
CREATE POLICY "translations_select" ON article_translations FOR SELECT TO anon, authenticated USING (EXISTS (SELECT 1 FROM articles WHERE id = article_translations.article_id AND ((status = 'published' AND deleted_at IS NULL) OR (SELECT auth.role()) = 'authenticated')));
CREATE POLICY "translations_insert" ON article_translations FOR INSERT TO authenticated WITH CHECK (public.has_permission((SELECT auth.uid()), 'article.translate') OR public.has_permission((SELECT auth.uid()), 'article.edit'));
CREATE POLICY "translations_update" ON article_translations FOR UPDATE TO authenticated USING (public.has_permission((SELECT auth.uid()), 'article.translate') OR public.has_permission((SELECT auth.uid()), 'article.edit'));
CREATE POLICY "translations_delete" ON article_translations FOR DELETE TO authenticated USING (public.has_permission((SELECT auth.uid()), 'article.delete'));

-- article_versions
CREATE POLICY "versions_select" ON article_versions FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM articles WHERE id = article_versions.article_id AND (author_id = (SELECT auth.uid()) OR editor_id = (SELECT auth.uid()) OR public.has_permission((SELECT auth.uid()), 'article.read'))));

-- media
CREATE POLICY "media_select_auth" ON media FOR SELECT TO authenticated USING (true);
CREATE POLICY "media_insert" ON media FOR INSERT TO authenticated WITH CHECK (public.has_permission((SELECT auth.uid()), 'media.upload') AND uploaded_by = (SELECT auth.uid()));
CREATE POLICY "media_update" ON media FOR UPDATE TO authenticated USING (uploaded_by = (SELECT auth.uid()) OR public.has_permission((SELECT auth.uid()), 'media.edit'));
CREATE POLICY "media_delete" ON media FOR DELETE TO authenticated USING (public.has_permission((SELECT auth.uid()), 'media.delete'));

-- article_media, article_tags
CREATE POLICY "article_media_select" ON article_media FOR SELECT TO authenticated USING (true);
CREATE POLICY "article_media_manage" ON article_media FOR ALL TO authenticated USING (public.has_permission((SELECT auth.uid()), 'article.edit') OR (public.has_permission((SELECT auth.uid()), 'article.edit_own') AND EXISTS (SELECT 1 FROM articles WHERE id = article_media.article_id AND author_id = (SELECT auth.uid()))));
CREATE POLICY "article_tags_select" ON article_tags FOR SELECT TO authenticated USING (true);
CREATE POLICY "article_tags_manage" ON article_tags FOR ALL TO authenticated USING (public.has_permission((SELECT auth.uid()), 'article.edit') OR (public.has_permission((SELECT auth.uid()), 'article.edit_own') AND EXISTS (SELECT 1 FROM articles WHERE id = article_tags.article_id AND author_id = (SELECT auth.uid()))));

-- social_posts
CREATE POLICY "social_select" ON social_posts FOR SELECT TO authenticated USING (public.has_permission((SELECT auth.uid()), 'social.create'));
CREATE POLICY "social_insert" ON social_posts FOR INSERT TO authenticated WITH CHECK (public.has_permission((SELECT auth.uid()), 'social.create'));
CREATE POLICY "social_update" ON social_posts FOR UPDATE TO authenticated USING (public.has_permission((SELECT auth.uid()), 'social.edit'));
CREATE POLICY "social_delete" ON social_posts FOR DELETE TO authenticated USING (public.has_permission((SELECT auth.uid()), 'social.delete'));

-- ads
CREATE POLICY "ad_placements_select" ON ad_placements FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "ad_placements_manage" ON ad_placements FOR ALL TO authenticated USING (public.has_permission((SELECT auth.uid()), 'ad.create'));

CREATE POLICY "advertisements_select_public" ON advertisements FOR SELECT TO anon, authenticated USING (is_active = true AND (start_date IS NULL OR start_date <= now()) AND (end_date IS NULL OR end_date >= now()));
CREATE POLICY "advertisements_select_auth" ON advertisements FOR SELECT TO authenticated USING (public.has_permission((SELECT auth.uid()), 'ad.create'));
CREATE POLICY "advertisements_insert" ON advertisements FOR INSERT TO authenticated WITH CHECK (public.has_permission((SELECT auth.uid()), 'ad.create'));
CREATE POLICY "advertisements_update" ON advertisements FOR UPDATE TO authenticated USING (public.has_permission((SELECT auth.uid()), 'ad.edit'));
CREATE POLICY "advertisements_delete" ON advertisements FOR DELETE TO authenticated USING (public.has_permission((SELECT auth.uid()), 'ad.delete'));

CREATE POLICY "ad_impressions_insert" ON ad_impressions FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "ad_impressions_select" ON ad_impressions FOR SELECT TO authenticated USING (public.has_permission((SELECT auth.uid()), 'analytics.view'));

CREATE POLICY "ad_clicks_insert" ON ad_clicks FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "ad_clicks_select" ON ad_clicks FOR SELECT TO authenticated USING (public.has_permission((SELECT auth.uid()), 'analytics.view'));

-- youtube
CREATE POLICY "youtube_select" ON youtube_live_config FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "youtube_update" ON youtube_live_config FOR UPDATE TO authenticated USING (public.has_permission((SELECT auth.uid()), 'live.manage'));

-- polls
CREATE POLICY "polls_select" ON polls FOR SELECT TO anon, authenticated USING (status = 'published' OR public.has_permission((SELECT auth.uid()), 'poll.manage') OR created_by = (SELECT auth.uid()));
CREATE POLICY "polls_insert" ON polls FOR INSERT TO authenticated WITH CHECK (public.has_permission((SELECT auth.uid()), 'poll.create'));
CREATE POLICY "polls_update" ON polls FOR UPDATE TO authenticated USING (public.has_permission((SELECT auth.uid()), 'poll.edit') OR public.has_permission((SELECT auth.uid()), 'poll.manage'));
CREATE POLICY "polls_delete" ON polls FOR DELETE TO authenticated USING (public.has_permission((SELECT auth.uid()), 'poll.manage'));

CREATE POLICY "poll_options_select" ON poll_options FOR SELECT TO anon, authenticated USING (EXISTS (SELECT 1 FROM polls WHERE id = poll_options.poll_id AND (status = 'published' OR public.has_permission((SELECT auth.uid()), 'poll.manage') OR created_by = (SELECT auth.uid()))));
CREATE POLICY "poll_options_manage" ON poll_options FOR ALL TO authenticated USING (public.has_permission((SELECT auth.uid()), 'poll.edit') OR public.has_permission((SELECT auth.uid()), 'poll.manage'));

CREATE POLICY "poll_votes_select" ON poll_votes FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "poll_votes_insert" ON poll_votes FOR INSERT TO anon, authenticated WITH CHECK (true);

-- tips
CREATE POLICY "tips_insert" ON tips FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "tips_select" ON tips FOR SELECT TO authenticated USING (public.has_permission((SELECT auth.uid()), 'tip.read') OR public.has_permission((SELECT auth.uid()), 'tip.manage') OR assigned_to = (SELECT auth.uid()));
CREATE POLICY "tips_update" ON tips FOR UPDATE TO authenticated USING (public.has_permission((SELECT auth.uid()), 'tip.manage') OR public.has_permission((SELECT auth.uid()), 'tip.assign'));
CREATE POLICY "tips_delete" ON tips FOR DELETE TO authenticated USING (public.has_permission((SELECT auth.uid()), 'tip.manage'));

CREATE POLICY "tip_media_select" ON tip_media FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM tips WHERE id = tip_media.tip_id AND (public.has_permission((SELECT auth.uid()), 'tip.read') OR public.has_permission((SELECT auth.uid()), 'tip.manage') OR assigned_to = (SELECT auth.uid()))));
CREATE POLICY "tip_media_manage" ON tip_media FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM tips WHERE id = tip_media.tip_id AND (public.has_permission((SELECT auth.uid()), 'tip.manage') OR public.has_permission((SELECT auth.uid()), 'tip.assign'))));

-- notifications
CREATE POLICY "notifications_select" ON notifications FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "notifications_insert" ON notifications FOR INSERT TO authenticated WITH CHECK (false);
CREATE POLICY "notifications_update" ON notifications FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "notifications_delete" ON notifications FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()) OR public.has_permission((SELECT auth.uid()), 'notification.manage'));

CREATE POLICY "push_subs_select" ON push_subscriptions FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "push_subs_insert" ON push_subscriptions FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "push_subs_update" ON push_subscriptions FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "push_subs_delete" ON push_subscriptions FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()) OR public.has_permission((SELECT auth.uid()), 'notification.manage'));

CREATE POLICY "notif_pref_select" ON notification_preferences FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "notif_pref_manage" ON notification_preferences FOR ALL TO authenticated USING (user_id = (SELECT auth.uid()));

-- site_settings
CREATE POLICY "settings_select" ON site_settings FOR SELECT TO anon, authenticated USING (is_public = true OR public.has_permission((SELECT auth.uid()), 'settings.manage'));
CREATE POLICY "settings_manage" ON site_settings FOR ALL TO authenticated USING (public.has_permission((SELECT auth.uid()), 'settings.manage'));

-- audit
CREATE POLICY "audit_select" ON audit_log FOR SELECT TO authenticated USING (public.has_permission((SELECT auth.uid()), 'audit.view'));
CREATE POLICY "audit_insert" ON audit_log FOR INSERT TO anon, authenticated WITH CHECK (false);
