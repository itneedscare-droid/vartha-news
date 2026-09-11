CREATE TABLE article_translations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  locale TEXT NOT NULL DEFAULT 'en',
  title TEXT NOT NULL,
  subtitle TEXT,
  content JSONB,
  content_plain TEXT,
  excerpt TEXT,
  seo_title TEXT,
  seo_description TEXT,
  translated_by UUID REFERENCES profiles(id),
  is_auto_translated BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(article_id, locale)
);

CREATE TRIGGER set_article_translations_updated_at
  BEFORE UPDATE ON article_translations
  FOR EACH ROW EXECUTE FUNCTION handle_updated_at();
