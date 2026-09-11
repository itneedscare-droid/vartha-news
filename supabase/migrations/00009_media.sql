CREATE TABLE media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL,
  file_size BIGINT,
  media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video', 'audio', 'document')),
  storage_path_original TEXT,
  storage_path_public TEXT,
  thumbnail_path TEXT,
  width INTEGER,
  height INTEGER,
  duration_seconds INTEGER,
  alt_text_kn TEXT,
  alt_text_en TEXT,
  caption_kn TEXT,
  caption_en TEXT,
  credit TEXT,
  is_watermarked BOOLEAN DEFAULT false,
  exif_stripped BOOLEAN DEFAULT false,
  blur_hash TEXT,
  uploaded_by UUID NOT NULL REFERENCES profiles(id),
  location_lat DOUBLE PRECISION,
  location_lng DOUBLE PRECISION,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE article_media (
  article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  media_id UUID NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  sort_order INTEGER DEFAULT 0,
  role TEXT DEFAULT 'inline' CHECK (role IN ('thumbnail', 'inline', 'gallery')),
  PRIMARY KEY (article_id, media_id)
);

CREATE TABLE article_tags (
  article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (article_id, tag_id)
);

ALTER TABLE articles ADD CONSTRAINT fk_articles_thumbnail_media 
  FOREIGN KEY (thumbnail_original_id) REFERENCES media(id) ON DELETE SET NULL;

CREATE INDEX idx_media_uploaded_by ON media(uploaded_by);
CREATE INDEX idx_media_media_type ON media(media_type);
CREATE INDEX idx_media_created_at ON media(created_at DESC);
