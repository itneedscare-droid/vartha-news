CREATE TABLE youtube_live_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  is_active BOOLEAN DEFAULT false,
  youtube_url TEXT,
  youtube_video_id TEXT,
  title_kn TEXT,
  title_en TEXT,
  updated_by UUID REFERENCES profiles(id),
  updated_at TIMESTAMPTZ DEFAULT now()
);

INSERT INTO youtube_live_config (id, is_active) VALUES (gen_random_uuid(), false);
