-- ==========================================================
-- 00026_ai_creative_studio.sql: AI Creative Studio
-- ==========================================================

-- 1. AI Creatives Table
CREATE TABLE IF NOT EXISTS ai_creatives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID REFERENCES articles(id) ON DELETE SET NULL,
  created_by UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  creative_type TEXT NOT NULL CHECK (creative_type IN (
    'ARTICLE_THUMBNAIL', 'SOCIAL_POST', 'SOCIAL_STORY',
    'SOCIAL_SQUARE', 'SOCIAL_LANDSCAPE', 'SOCIAL_PORTRAIT'
  )),
  source_type TEXT NOT NULL DEFAULT 'AI_GENERATED' CHECK (source_type IN (
    'AI_GENERATED', 'USER_DESIGNED', 'MEDIA_DERIVED'
  )),
  provider TEXT NOT NULL DEFAULT 'mock',
  model TEXT NOT NULL DEFAULT 'default',
  prompt TEXT NOT NULL,
  negative_prompt TEXT,
  source_asset_id UUID REFERENCES media(id) ON DELETE SET NULL,
  parent_creative_id UUID REFERENCES ai_creatives(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN (
    'DRAFT', 'GENERATING', 'GENERATED', 'PENDING_REVIEW',
    'APPROVED', 'REJECTED', 'ARCHIVED', 'FAILED'
  )),
  is_ai_generated BOOLEAN NOT NULL DEFAULT true,
  generation_metadata JSONB DEFAULT '{}'::jsonb,
  approved_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  rejected_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  rejected_at TIMESTAMPTZ,
  rejection_reason TEXT,
  idempotency_key TEXT UNIQUE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Performance Indexes for AI Creatives
CREATE INDEX IF NOT EXISTS idx_ai_creatives_article_id ON ai_creatives(article_id);
CREATE INDEX IF NOT EXISTS idx_ai_creatives_created_by ON ai_creatives(created_by);
CREATE INDEX IF NOT EXISTS idx_ai_creatives_status ON ai_creatives(status);
CREATE INDEX IF NOT EXISTS idx_ai_creatives_creative_type ON ai_creatives(creative_type);
CREATE INDEX IF NOT EXISTS idx_ai_creatives_idempotency_key ON ai_creatives(idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_ai_creatives_created_at ON ai_creatives(created_at DESC);

-- 2. AI Creative Variants Table
CREATE TABLE IF NOT EXISTS ai_creative_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creative_id UUID NOT NULL REFERENCES ai_creatives(id) ON DELETE CASCADE,
  variant_number INTEGER NOT NULL,
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'image/png',
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  file_size BIGINT DEFAULT 0,
  prompt TEXT,
  generation_metadata JSONB DEFAULT '{}'::jsonb,
  is_selected BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(creative_id, variant_number)
);

CREATE INDEX IF NOT EXISTS idx_ai_creative_variants_creative_id ON ai_creative_variants(creative_id);
CREATE INDEX IF NOT EXISTS idx_ai_creative_variants_selected ON ai_creative_variants(creative_id, is_selected);

-- 3. AI Creative Templates (Presets)
CREATE TABLE IF NOT EXISTS ai_creative_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  platform TEXT NOT NULL,
  aspect_ratio TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  safe_zone JSONB DEFAULT '{}'::jsonb,
  active BOOLEAN DEFAULT true,
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_creative_templates_slug ON ai_creative_templates(slug);
CREATE INDEX IF NOT EXISTS idx_ai_creative_templates_platform ON ai_creative_templates(platform);

-- Seed Initial Creative Presets
INSERT INTO ai_creative_templates (name, slug, platform, aspect_ratio, width, height, safe_zone, active) VALUES
  ('Article Thumbnail (16:9)', 'article-thumbnail', 'web', '16:9', 1280, 720, '{"top": 40, "bottom": 80, "left": 40, "right": 40}'::jsonb, true),
  ('Facebook Landscape (16:9)', 'facebook-landscape', 'facebook', '16:9', 1200, 630, '{"top": 50, "bottom": 70, "left": 50, "right": 50}'::jsonb, true),
  ('Instagram Square (1:1)', 'instagram-square', 'instagram', '1:1', 1080, 1080, '{"top": 60, "bottom": 60, "left": 60, "right": 60}'::jsonb, true),
  ('Instagram Portrait (4:5)', 'instagram-portrait', 'instagram', '4:5', 1080, 1350, '{"top": 80, "bottom": 80, "left": 60, "right": 60}'::jsonb, true),
  ('Story / Reel Cover (9:16)', 'story-reel-cover', 'story', '9:16', 1080, 1920, '{"top": 200, "bottom": 240, "left": 60, "right": 60}'::jsonb, true),
  ('X Landscape (16:9)', 'x-landscape', 'x', '16:9', 1200, 675, '{"top": 40, "bottom": 60, "left": 40, "right": 40}'::jsonb, true)
ON CONFLICT (slug) DO NOTHING;

-- 4. Alter Media Table for AI Attribution & Provenance
ALTER TABLE media ADD COLUMN IF NOT EXISTS is_ai_generated BOOLEAN DEFAULT false;
ALTER TABLE media ADD COLUMN IF NOT EXISTS ai_creative_id UUID REFERENCES ai_creatives(id) ON DELETE SET NULL;
ALTER TABLE media ADD COLUMN IF NOT EXISTS ai_prompt TEXT;

CREATE INDEX IF NOT EXISTS idx_media_is_ai_generated ON media(is_ai_generated);

-- 5. Seed Permissions for AI Creative Studio
INSERT INTO permissions (code, category, description) VALUES
  ('ai.creative.use', 'ai_creative', 'Use and preview AI creative studio assets in newsroom'),
  ('ai.creative.generate', 'ai_creative', 'Request and generate new AI thumbnail and social visuals'),
  ('ai.creative.review', 'ai_creative', 'Review and evaluate generated AI creative variants'),
  ('ai.creative.approve', 'ai_creative', 'Approve AI visual creatives for editorial and thumbnail use'),
  ('ai.creative.delete', 'ai_creative', 'Delete or archive AI visual creative assets')
ON CONFLICT (code) DO NOTHING;

-- Map Role Permissions:
-- Reporter gets use and generate
INSERT INTO role_permissions (role, permission_code) VALUES
  ('reporter', 'ai.creative.use'),
  ('reporter', 'ai.creative.generate')
ON CONFLICT (role, permission_code) DO NOTHING;

-- Editor gets use, generate, review, approve, delete
INSERT INTO role_permissions (role, permission_code) VALUES
  ('editor', 'ai.creative.use'),
  ('editor', 'ai.creative.generate'),
  ('editor', 'ai.creative.review'),
  ('editor', 'ai.creative.approve'),
  ('editor', 'ai.creative.delete')
ON CONFLICT (role, permission_code) DO NOTHING;

-- Chief Editor gets all permissions
INSERT INTO role_permissions (role, permission_code) VALUES
  ('chief_editor', 'ai.creative.use'),
  ('chief_editor', 'ai.creative.generate'),
  ('chief_editor', 'ai.creative.review'),
  ('chief_editor', 'ai.creative.approve'),
  ('chief_editor', 'ai.creative.delete')
ON CONFLICT (role, permission_code) DO NOTHING;

-- 6. Storage Bucket for AI Creatives (Private)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'ai-creatives',
  'ai-creatives',
  false,
  20971520, -- 20 MB
  ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 20971520,
  allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];

-- Storage RLS Policies
CREATE POLICY "ai_creatives_storage_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'ai-creatives'
    AND public.has_permission((SELECT auth.uid()), 'ai.creative.use')
  );

CREATE POLICY "ai_creatives_storage_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'ai-creatives'
    AND public.has_permission((SELECT auth.uid()), 'ai.creative.generate')
  );

CREATE POLICY "ai_creatives_storage_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'ai-creatives'
    AND public.has_permission((SELECT auth.uid()), 'ai.creative.delete')
  );

-- 7. Stored Procedure: Attach Approved AI Creative to Article Thumbnail
-- IMPORTANT: NEVER automatically changes article status or publishes article!
CREATE OR REPLACE FUNCTION public.apply_ai_creative_to_article(
  p_creative_id UUID,
  p_variant_id UUID,
  p_article_id UUID,
  p_user_id UUID
) RETURNS JSONB AS $$
DECLARE
  v_creative RECORD;
  v_variant RECORD;
  v_can_approve BOOLEAN;
  v_media_id UUID;
  v_public_url TEXT;
BEGIN
  -- 1. Authorization check
  v_can_approve := public.has_permission(p_user_id, 'ai.creative.approve');
  IF NOT v_can_approve THEN
    RAISE EXCEPTION 'Unauthorized: User lacks ai.creative.approve permission';
  END IF;

  -- 2. Fetch creative
  SELECT * INTO v_creative FROM public.ai_creatives WHERE id = p_creative_id;
  IF v_creative IS NULL THEN
    RAISE EXCEPTION 'Creative % not found', p_creative_id;
  END IF;

  -- 3. Fetch variant
  SELECT * INTO v_variant FROM public.ai_creative_variants
  WHERE id = p_variant_id AND creative_id = p_creative_id;
  IF v_variant IS NULL THEN
    RAISE EXCEPTION 'Variant % not found for creative %', p_variant_id, p_creative_id;
  END IF;

  -- 4. Update creative status to APPROVED
  UPDATE public.ai_creatives
  SET status = 'APPROVED',
      approved_by = p_user_id,
      approved_at = now(),
      updated_at = now()
  WHERE id = p_creative_id;

  -- 5. Mark selected variant
  UPDATE public.ai_creative_variants
  SET is_selected = (id = p_variant_id)
  WHERE creative_id = p_creative_id;

  -- 6. Insert into authoritative media table with explicit AI attribution
  v_public_url := v_variant.storage_path;
  INSERT INTO public.media (
    file_name,
    file_type,
    file_size,
    media_type,
    storage_path_original,
    storage_path_public,
    thumbnail_path,
    width,
    height,
    alt_text_kn,
    alt_text_en,
    caption_kn,
    caption_en,
    credit,
    is_watermarked,
    is_ai_generated,
    ai_creative_id,
    ai_prompt,
    uploaded_by
  ) VALUES (
    'ai_creative_' || p_variant_id || '.png',
    v_variant.mime_type,
    v_variant.file_size,
    'image',
    v_variant.storage_path,
    v_variant.storage_path,
    v_variant.storage_path,
    v_variant.width,
    v_variant.height,
    'AI ಸೃಷ್ಟಿತ ಚಿತ್ರ: ' || COALESCE(v_creative.prompt, ''),
    'AI Generated Image: ' || COALESCE(v_creative.prompt, ''),
    'ಕೃತಕ ಬುದ್ಧಿಮತ್ತೆ ಆಧಾರಿತ ಚಿತ್ರ (AI Visual)',
    'AI Generated Editorial Visual',
    'AI Generated / ' || v_creative.provider || ' (' || v_creative.model || ')',
    true,
    true,
    p_creative_id,
    v_creative.prompt,
    p_user_id
  ) RETURNING id INTO v_media_id;

  -- 7. Update article thumbnail pointer ONLY (never mutate article workflow status!)
  IF p_article_id IS NOT NULL THEN
    UPDATE public.articles
    SET thumbnail_url = v_public_url,
        thumbnail_original_id = v_media_id,
        ai_generated_fields = COALESCE(ai_generated_fields, '{}'::jsonb) || jsonb_build_object(
          'thumbnail', true,
          'thumbnail_creative_id', p_creative_id,
          'thumbnail_provider', v_creative.provider,
          'thumbnail_model', v_creative.model,
          'thumbnail_attached_at', now()
        ),
        updated_at = now()
    WHERE id = p_article_id;
  END IF;

  -- 8. Audit event logging
  PERFORM public.log_audit_event(
    'AI_CREATIVE_ATTACHED_TO_ARTICLE',
    'ai_creatives',
    p_creative_id,
    p_user_id,
    jsonb_build_object('status', v_creative.status),
    jsonb_build_object(
      'status', 'APPROVED',
      'selected_variant_id', p_variant_id,
      'article_id', p_article_id,
      'media_id', v_media_id,
      'storage_path', v_variant.storage_path
    ),
    jsonb_build_object('action', 'apply_ai_creative_to_article')
  );

  RETURN jsonb_build_object(
    'success', true,
    'creative_id', p_creative_id,
    'variant_id', p_variant_id,
    'media_id', v_media_id,
    'article_id', p_article_id,
    'thumbnail_url', v_public_url
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 8. Row Level Security Configuration
ALTER TABLE ai_creatives ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_creatives FORCE ROW LEVEL SECURITY;
ALTER TABLE ai_creative_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_creative_variants FORCE ROW LEVEL SECURITY;
ALTER TABLE ai_creative_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_creative_templates FORCE ROW LEVEL SECURITY;

-- Templates: viewable by authenticated users with ai.creative.use
CREATE POLICY "ai_creative_templates_select" ON ai_creative_templates
  FOR SELECT TO authenticated
  USING (public.has_permission((SELECT auth.uid()), 'ai.creative.use'));

-- Creatives:
-- SELECT: Users can view their own creatives, or any creative if they have review permission
CREATE POLICY "ai_creatives_select" ON ai_creatives
  FOR SELECT TO authenticated
  USING (
    public.has_permission((SELECT auth.uid()), 'ai.creative.use')
    AND (
      created_by = (SELECT auth.uid())
      OR public.has_permission((SELECT auth.uid()), 'ai.creative.review')
    )
  );

-- INSERT: Requires ai.creative.generate and created_by must match authenticated user
CREATE POLICY "ai_creatives_insert" ON ai_creatives
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_permission((SELECT auth.uid()), 'ai.creative.generate')
    AND created_by = (SELECT auth.uid())
  );

-- UPDATE:
-- Creators can update draft/pending creatives; reviewers/approvers can update status
CREATE POLICY "ai_creatives_update" ON ai_creatives
  FOR UPDATE TO authenticated
  USING (
    public.has_permission((SELECT auth.uid()), 'ai.creative.review')
    OR (
      created_by = (SELECT auth.uid())
      AND status IN ('DRAFT', 'GENERATING', 'PENDING_REVIEW')
    )
  );

-- DELETE: Requires ai.creative.delete, or creator deleting draft
CREATE POLICY "ai_creatives_delete" ON ai_creatives
  FOR DELETE TO authenticated
  USING (
    public.has_permission((SELECT auth.uid()), 'ai.creative.delete')
    OR (
      created_by = (SELECT auth.uid())
      AND status = 'DRAFT'
    )
  );

-- Variants:
-- SELECT: follow creative visibility
CREATE POLICY "ai_creative_variants_select" ON ai_creative_variants
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM ai_creatives c
      WHERE c.id = ai_creative_variants.creative_id
      AND (
        c.created_by = (SELECT auth.uid())
        OR public.has_permission((SELECT auth.uid()), 'ai.creative.review')
      )
    )
  );

-- INSERT: Creator can insert variants for their creative
CREATE POLICY "ai_creative_variants_insert" ON ai_creative_variants
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM ai_creatives c
      WHERE c.id = ai_creative_variants.creative_id
      AND c.created_by = (SELECT auth.uid())
    )
  );

-- UPDATE: Creator or reviewer can update variant selection
CREATE POLICY "ai_creative_variants_update" ON ai_creative_variants
  FOR UPDATE TO authenticated
  USING (
    public.has_permission((SELECT auth.uid()), 'ai.creative.review')
    OR EXISTS (
      SELECT 1 FROM ai_creatives c
      WHERE c.id = ai_creative_variants.creative_id
      AND c.created_by = (SELECT auth.uid())
    )
  );

-- DELETE: Requires ai.creative.delete
CREATE POLICY "ai_creative_variants_delete" ON ai_creative_variants
  FOR DELETE TO authenticated
  USING (public.has_permission((SELECT auth.uid()), 'ai.creative.delete'));

-- 9. Audit Logging Trigger for AI Creatives
CREATE OR REPLACE FUNCTION public.audit_ai_creative_changes()
RETURNS TRIGGER AS $$
DECLARE
  v_actor UUID;
BEGIN
  v_actor := (SELECT auth.uid());

  IF TG_OP = 'INSERT' THEN
    PERFORM public.log_audit_event(
      'AI_CREATIVE_REQUESTED',
      'ai_creatives',
      NEW.id,
      COALESCE(v_actor, NEW.created_by),
      NULL,
      jsonb_build_object(
        'creative_type', NEW.creative_type,
        'article_id', NEW.article_id,
        'provider', NEW.provider,
        'model', NEW.model,
        'prompt', NEW.prompt
      )
    );
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.status != NEW.status THEN
      IF NEW.status = 'APPROVED' THEN
        PERFORM public.log_audit_event(
          'AI_CREATIVE_APPROVED',
          'ai_creatives',
          NEW.id,
          COALESCE(v_actor, NEW.approved_by),
          jsonb_build_object('status', OLD.status),
          jsonb_build_object('status', NEW.status, 'approved_by', NEW.approved_by)
        );
      ELSIF NEW.status = 'REJECTED' THEN
        PERFORM public.log_audit_event(
          'AI_CREATIVE_REJECTED',
          'ai_creatives',
          NEW.id,
          COALESCE(v_actor, NEW.rejected_by),
          jsonb_build_object('status', OLD.status),
          jsonb_build_object('status', NEW.status, 'reason', NEW.rejection_reason)
        );
      ELSIF NEW.status = 'GENERATED' THEN
        PERFORM public.log_audit_event(
          'AI_CREATIVE_GENERATED',
          'ai_creatives',
          NEW.id,
          COALESCE(v_actor, NEW.created_by),
          jsonb_build_object('status', OLD.status),
          jsonb_build_object('status', NEW.status)
        );
      ELSIF NEW.status = 'FAILED' THEN
        PERFORM public.log_audit_event(
          'AI_CREATIVE_FAILED',
          'ai_creatives',
          NEW.id,
          COALESCE(v_actor, NEW.created_by),
          jsonb_build_object('status', OLD.status),
          jsonb_build_object('status', NEW.status, 'metadata', NEW.generation_metadata)
        );
      END IF;
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM public.log_audit_event(
      'AI_CREATIVE_DELETED',
      'ai_creatives',
      OLD.id,
      v_actor,
      jsonb_build_object('creative_type', OLD.creative_type, 'prompt', OLD.prompt),
      NULL
    );
  END IF;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trigger_audit_ai_creatives ON ai_creatives;
CREATE TRIGGER trigger_audit_ai_creatives
  AFTER INSERT OR UPDATE OR DELETE ON ai_creatives
  FOR EACH ROW EXECUTE FUNCTION public.audit_ai_creative_changes();
