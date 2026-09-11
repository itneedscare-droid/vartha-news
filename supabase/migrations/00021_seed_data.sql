INSERT INTO permissions (code, description, category) VALUES
  ('article.create', 'Create articles', 'articles'),
  ('article.read', 'Read any article', 'articles'),
  ('article.edit_own', 'Edit own articles', 'articles'),
  ('article.edit', 'Edit any article', 'articles'),
  ('article.delete', 'Delete articles', 'articles'),
  ('article.restore', 'Restore deleted articles', 'articles'),
  ('article.publish', 'Publish articles', 'articles'),
  ('article.unpublish', 'Unpublish articles', 'articles'),
  ('article.approve', 'Approve articles', 'articles'),
  ('article.reject', 'Reject articles', 'articles'),
  ('article.request_changes', 'Request changes to articles', 'articles'),
  ('article.translate', 'Translate articles', 'articles'),
  ('article.submit', 'Submit articles for review', 'articles'),
  ('media.upload', 'Upload media', 'media'),
  ('media.read', 'Read media', 'media'),
  ('media.edit', 'Edit media', 'media'),
  ('media.delete', 'Delete media', 'media'),
  ('user.create', 'Create users', 'users'),
  ('user.read', 'Read user profiles', 'users'),
  ('user.edit', 'Edit users', 'users'),
  ('user.disable', 'Disable users', 'users'),
  ('user.change_role', 'Change user roles', 'users'),
  ('user.manage', 'Manage all users', 'users'),
  ('category.read', 'Read categories', 'categories'),
  ('category.manage', 'Manage categories', 'categories'),
  ('social.create', 'Create social posts', 'social'),
  ('social.edit', 'Edit social posts', 'social'),
  ('social.approve', 'Approve social posts', 'social'),
  ('social.publish', 'Publish social posts', 'social'),
  ('social.schedule', 'Schedule social posts', 'social'),
  ('social.delete', 'Delete social posts', 'social'),
  ('ad.create', 'Create advertisements', 'ads'),
  ('ad.edit', 'Edit advertisements', 'ads'),
  ('ad.delete', 'Delete advertisements', 'ads'),
  ('ad.activate', 'Activate advertisements', 'ads'),
  ('ad.deactivate', 'Deactivate advertisements', 'ads'),
  ('live.manage', 'Manage live stream config', 'live'),
  ('poll.create', 'Create polls', 'polls'),
  ('poll.edit', 'Edit polls', 'polls'),
  ('poll.approve', 'Approve polls', 'polls'),
  ('poll.publish', 'Publish polls', 'polls'),
  ('poll.manage', 'Manage polls', 'polls'),
  ('tip.read', 'Read tips', 'tips'),
  ('tip.assign', 'Assign tips', 'tips'),
  ('tip.manage', 'Manage tips', 'tips'),
  ('notification.send_public', 'Send public notifications', 'notifications'),
  ('notification.manage', 'Manage notifications', 'notifications'),
  ('analytics.view', 'View analytics', 'analytics'),
  ('audit.view', 'View audit logs', 'audit'),
  ('settings.manage', 'Manage site settings', 'settings');

-- reporter
INSERT INTO role_permissions (role, permission_code)
SELECT 'reporter', code FROM permissions WHERE code IN (
  'article.create', 'article.read', 'article.edit_own', 'article.submit',
  'media.upload', 'media.read',
  'category.read',
  'poll.create',
  'tip.read'
);

-- editor
INSERT INTO role_permissions (role, permission_code)
SELECT 'editor', code FROM permissions WHERE code IN (
  'article.create', 'article.read', 'article.edit_own', 'article.submit',
  'media.upload', 'media.read',
  'category.read',
  'poll.create', 'poll.edit',
  'tip.read', 'tip.assign',
  'article.edit', 'article.request_changes', 'article.translate',
  'media.edit',
  'user.read',
  'social.create', 'social.edit'
);

-- chief_editor
INSERT INTO role_permissions (role, permission_code)
SELECT 'chief_editor', code FROM permissions;

-- Exact 24 Approved Categories (Kodagu-First)
INSERT INTO categories (name_kn, name_en, slug, sort_order) VALUES
  -- LOCAL / KODAGU (1-6)
  ('ಕೊಡಗು', 'Kodagu', 'kodagu', 1),
  ('ಮಡಿಕೇರಿ', 'Madikeri', 'madikeri', 2),
  ('ವಿರಾಜಪೇಟೆ', 'Virajpet', 'virajpet', 3),
  ('ಸೋಮವಾರಪೇಟೆ', 'Somwarpet', 'somwarpet', 4),
  ('ಕುಶಾಲನಗರ', 'Kushalnagar', 'kushalnagar', 5),
  ('ಪೊನ್ನಂಪೇಟೆ', 'Ponnampet', 'ponnampet', 6),
  -- GENERAL (7-9)
  ('ಕರ್ನಾಟಕ', 'Karnataka', 'karnataka', 7),
  ('ರಾಷ್ಟ್ರ', 'National', 'national', 8),
  ('ಅಂತರರಾಷ್ಟ್ರೀಯ', 'International', 'international', 9),
  -- SPECIALIZED (10-21)
  ('ರಾಜಕೀಯ', 'Politics', 'politics', 10),
  ('ಅಪರಾಧ', 'Crime', 'crime', 11),
  ('ಶಿಕ್ಷಣ', 'Education', 'education', 12),
  ('ಆರೋಗ್ಯ', 'Health', 'health', 13),
  ('ಕೃಷಿ', 'Agriculture', 'agriculture', 14),
  ('ಕ್ರೀಡೆ', 'Sports', 'sports', 15),
  ('ಪ್ರವಾಸೋದ್ಯಮ', 'Tourism', 'tourism', 16),
  ('ಉದ್ಯೋಗ', 'Jobs', 'jobs', 17),
  ('ವ್ಯಾಪಾರ', 'Business', 'business', 18),
  ('ತಂತ್ರಜ್ಞಾನ', 'Technology', 'technology', 19),
  ('ಪರಿಸರ', 'Environment', 'environment', 20),
  ('ಮನರಂಜನೆ', 'Entertainment', 'entertainment', 21),
  -- CONTENT TYPES / SPECIAL (22-24)
  ('ವಿಶೇಷ ವರದಿ', 'Special Report', 'special-report', 22),
  ('ಫೋಟೋ ಸುದ್ದಿ', 'Photo News', 'photo-news', 23),
  ('ವೀಡಿಯೋ ಸುದ್ದಿ', 'Video News', 'video-news', 24);

INSERT INTO site_settings (key, value, group_name, is_public) VALUES
  ('site_name_kn', '"ವಾರ್ತಾ"'::jsonb, 'branding', true),
  ('site_name_en', '"Vartha"'::jsonb, 'branding', true),
  ('site_tagline_kn', '"ಕೊಡಗಿನ ಧ್ವನಿ"'::jsonb, 'branding', true),
  ('site_tagline_en', '"The Voice of Kodagu"'::jsonb, 'branding', true),
  ('primary_color', '"#1a365d"'::jsonb, 'branding', true),
  ('secondary_color', '"#e53e3e"'::jsonb, 'branding', true),
  ('contact_email', '""'::jsonb, 'contact', true),
  ('contact_phone', '""'::jsonb, 'contact', true),
  ('copyright_text_kn', '"© 2026 ವಾರ್ತಾ"'::jsonb, 'branding', true),
  ('copyright_text_en', '"© 2026 Vartha"'::jsonb, 'branding', true);

