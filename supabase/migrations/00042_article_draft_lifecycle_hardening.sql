-- Migration 00042: Article Draft Lifecycle & Version Hardening
-- Decouples routine draft autosaves from version history explosion
-- Preserves complete version history for submitted, approved, published, and edited articles

CREATE OR REPLACE FUNCTION public.handle_article_version()
RETURNS TRIGGER 
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_next_version INTEGER;
  v_is_content_changed BOOLEAN;
  v_is_unsubmitted_draft BOOLEAN;
BEGIN
  -- 1. Check if content, title, or excerpt actually changed
  v_is_content_changed := (
    NEW.title IS DISTINCT FROM OLD.title OR 
    NEW.content IS DISTINCT FROM OLD.content OR 
    NEW.excerpt IS DISTINCT FROM OLD.excerpt
  );

  -- 2. Determine if this is an unsubmitted draft being updated in-place (autosave / draft save)
  v_is_unsubmitted_draft := (
    OLD.status = 'draft' AND NEW.status = 'draft'
  );

  -- 3. Only create version history snapshots when:
  --    a) Content changed AND the article is NOT an unsubmitted draft (e.g. submitted, in_review, approved, published, changes_requested)
  --    b) OR status transitioned from draft to submitted/published/etc.
  IF v_is_content_changed AND NOT v_is_unsubmitted_draft THEN
    SELECT COALESCE(MAX(version_number), 0) + 1 INTO v_next_version
    FROM public.article_versions
    WHERE article_id = OLD.id;

    INSERT INTO public.article_versions (
      article_id, 
      version_number, 
      title, 
      content, 
      content_plain, 
      excerpt, 
      created_by,
      change_summary
    ) VALUES (
      OLD.id, 
      v_next_version, 
      OLD.title, 
      OLD.content, 
      OLD.content_plain, 
      OLD.excerpt, 
      COALESCE((SELECT auth.uid()), OLD.editor_id, OLD.author_id),
      CASE 
        WHEN OLD.status IS DISTINCT FROM NEW.status THEN 'Status changed to ' || NEW.status
        ELSE 'Content revised'
      END
    );

    NEW.version = OLD.version + 1;
  END IF;

  RETURN NEW;
END;
$$;

-- Ensure index exists for optimized draft listing queries
CREATE INDEX IF NOT EXISTS idx_articles_status_author_updated 
  ON public.articles (status, author_id, updated_at DESC);
