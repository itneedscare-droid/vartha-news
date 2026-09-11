-- ==========================================================
-- 00022_storage.sql: Supabase Storage Buckets and RLS Policies
-- ==========================================================

-- 1. Create storage buckets
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'media-originals',
    'media-originals',
    false,
    104857600, -- 100 MB max file size
    NULL       -- Images, videos, audio, documents
  ),
  (
    'media-processed',
    'media-processed',
    true,
    20971520,  -- 20 MB max file size
    ARRAY['image/webp', 'image/avif', 'image/jpeg', 'image/png']
  ),
  (
    'avatars',
    'avatars',
    true,
    5242880,   -- 5 MB max file size
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'ads',
    'ads',
    true,
    10485760,  -- 10 MB max file size
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  ),
  (
    'tip-attachments',
    'tip-attachments',
    false,
    52428800,  -- 50 MB max file size
    NULL       -- Citizen journalism uploads (photos, videos, audio, documents)
  )
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Storage RLS Policies on storage.objects

-- media-originals: Private bucket, protected high-res assets
CREATE POLICY "media_originals_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'media-originals' AND
    public.has_permission((SELECT auth.uid()), 'media.read')
  );

CREATE POLICY "media_originals_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'media-originals' AND
    public.has_permission((SELECT auth.uid()), 'media.upload')
  );

CREATE POLICY "media_originals_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'media-originals' AND
    (
      owner = (SELECT auth.uid()) OR
      public.has_permission((SELECT auth.uid()), 'media.edit')
    )
  );

CREATE POLICY "media_originals_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'media-originals' AND
    public.has_permission((SELECT auth.uid()), 'media.delete')
  );

-- media-processed: Public read, staff write
CREATE POLICY "media_processed_select" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'media-processed');

CREATE POLICY "media_processed_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'media-processed' AND
    public.has_permission((SELECT auth.uid()), 'media.upload')
  );

CREATE POLICY "media_processed_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'media-processed' AND
    public.has_permission((SELECT auth.uid()), 'media.edit')
  );

CREATE POLICY "media_processed_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'media-processed' AND
    public.has_permission((SELECT auth.uid()), 'media.delete')
  );

-- avatars: Public read, users manage own avatar, admin manage all
CREATE POLICY "avatars_select" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'avatars');

CREATE POLICY "avatars_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'avatars' AND
    (owner = (SELECT auth.uid()) OR public.has_permission((SELECT auth.uid()), 'user.manage'))
  );

CREATE POLICY "avatars_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'avatars' AND
    (owner = (SELECT auth.uid()) OR public.has_permission((SELECT auth.uid()), 'user.manage'))
  );

CREATE POLICY "avatars_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'avatars' AND
    (owner = (SELECT auth.uid()) OR public.has_permission((SELECT auth.uid()), 'user.manage'))
  );

-- ads: Public read, ad managers write
CREATE POLICY "ads_select" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'ads');

CREATE POLICY "ads_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'ads' AND
    public.has_permission((SELECT auth.uid()), 'ad.create')
  );

CREATE POLICY "ads_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'ads' AND
    public.has_permission((SELECT auth.uid()), 'ad.edit')
  );

CREATE POLICY "ads_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'ads' AND
    public.has_permission((SELECT auth.uid()), 'ad.delete')
  );

-- tip-attachments: Public write (anyone can submit news tips), private read (newsroom staff only)
CREATE POLICY "tips_attachments_insert" ON storage.objects
  FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id = 'tip-attachments');

CREATE POLICY "tips_attachments_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'tip-attachments' AND
    (
      public.has_permission((SELECT auth.uid()), 'tip.read') OR
      public.has_permission((SELECT auth.uid()), 'tip.manage')
    )
  );

CREATE POLICY "tips_attachments_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'tip-attachments' AND
    public.has_permission((SELECT auth.uid()), 'tip.manage')
  );
