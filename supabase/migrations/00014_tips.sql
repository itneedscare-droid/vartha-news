CREATE TABLE tips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submitter_name TEXT,
  submitter_phone TEXT,
  submitter_email TEXT,
  title TEXT,
  description TEXT NOT NULL,
  locale TEXT DEFAULT 'kn',
  location_name TEXT,
  location_lat DOUBLE PRECISION,
  location_lng DOUBLE PRECISION,
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'under_review', 'accepted', 'rejected', 'converted')),
  assigned_to UUID REFERENCES profiles(id),
  converted_article_id UUID REFERENCES articles(id),
  ip_hash TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES profiles(id)
);

CREATE TABLE tip_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tip_id UUID NOT NULL REFERENCES tips(id) ON DELETE CASCADE,
  media_id UUID NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  sort_order INTEGER DEFAULT 0
);

CREATE INDEX idx_tips_status ON tips(status);
CREATE INDEX idx_tips_assigned_to ON tips(assigned_to);
