CREATE TABLE article_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  title TEXT,
  content JSONB,
  content_plain TEXT,
  excerpt TEXT,
  change_summary TEXT,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(article_id, version_number)
);

CREATE INDEX idx_article_versions_article_id ON article_versions(article_id);

CREATE OR REPLACE FUNCTION handle_article_version()
RETURNS TRIGGER AS $$
DECLARE
  v_next_version INTEGER;
BEGIN
  IF NEW.title IS DISTINCT FROM OLD.title OR NEW.content IS DISTINCT FROM OLD.content OR NEW.excerpt IS DISTINCT FROM OLD.excerpt THEN
    SELECT COALESCE(MAX(version_number), 0) + 1 INTO v_next_version
    FROM public.article_versions
    WHERE article_id = OLD.id;

    INSERT INTO public.article_versions (
      article_id, version_number, title, content, content_plain, excerpt, created_by
    ) VALUES (
      OLD.id, v_next_version, OLD.title, OLD.content, OLD.content_plain, OLD.excerpt, COALESCE((SELECT auth.uid()), OLD.editor_id)
    );

    NEW.version = OLD.version + 1;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_article_content_changed
  BEFORE UPDATE ON articles
  FOR EACH ROW
  EXECUTE FUNCTION handle_article_version();
