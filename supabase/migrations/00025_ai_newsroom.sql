-- ==========================================================
-- 00025_ai_newsroom.sql: AI Newsroom Architecture
-- ==========================================================

-- 1. AI Jobs Table
CREATE TABLE ai_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requested_by UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  article_id UUID REFERENCES articles(id) ON DELETE SET NULL,
  submission_id UUID REFERENCES tips(id) ON DELETE SET NULL,
  source_document_id UUID REFERENCES media(id) ON DELETE SET NULL,
  job_type TEXT NOT NULL CHECK (job_type IN (
    'transcription', 'translation', 'headline', 'summary',
    'article_draft', 'seo_metadata', 'social_caption_suggestion',
    'tags', 'keywords', 'document_facts', 'ocr_text',
    'review_warnings', 'duplicate_similarity', 'structured_extraction'
  )),
  status TEXT NOT NULL DEFAULT 'QUEUED' CHECK (status IN (
    'QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED'
  )),
  provider TEXT NOT NULL DEFAULT 'mock',
  model TEXT NOT NULL DEFAULT 'default',
  input_reference JSONB DEFAULT '{}'::jsonb,
  output_reference JSONB DEFAULT '{}'::jsonb,
  error_message TEXT,
  retry_count INTEGER DEFAULT 0,
  idempotency_key TEXT UNIQUE,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ
);

-- Performance Indexes for AI Jobs
CREATE INDEX idx_ai_jobs_requested_by ON ai_jobs(requested_by);
CREATE INDEX idx_ai_jobs_article_id ON ai_jobs(article_id);
CREATE INDEX idx_ai_jobs_status ON ai_jobs(status);
CREATE INDEX idx_ai_jobs_job_type ON ai_jobs(job_type);
CREATE INDEX idx_ai_jobs_created_at ON ai_jobs(created_at DESC);
CREATE INDEX idx_ai_jobs_idempotency_key ON ai_jobs(idempotency_key) WHERE idempotency_key IS NOT NULL;

-- 2. AI Outputs Table (Strictly separated from authoritative editorial tables)
CREATE TABLE ai_outputs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES ai_jobs(id) ON DELETE CASCADE,
  article_id UUID REFERENCES articles(id) ON DELETE SET NULL,
  source_reference JSONB DEFAULT '{}'::jsonb,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  output_type TEXT NOT NULL CHECK (output_type IN (
    'transcription', 'translation', 'headline', 'summary',
    'article_draft', 'seo_metadata', 'social_caption_suggestion',
    'tags', 'keywords', 'document_facts', 'ocr_text',
    'review_warnings', 'duplicate_similarity', 'structured_extraction'
  )),
  structured_output JSONB NOT NULL DEFAULT '{}'::jsonb,
  confidence_metadata JSONB DEFAULT '{}'::jsonb,
  review_status TEXT NOT NULL DEFAULT 'PENDING_REVIEW' CHECK (review_status IN (
    'PENDING_REVIEW', 'ACCEPTED', 'REJECTED', 'PARTIALLY_APPLIED'
  )),
  accepted_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  accepted_at TIMESTAMPTZ,
  rejection_reason TEXT,
  applied_changes JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TRIGGER set_ai_outputs_updated_at
  BEFORE UPDATE ON ai_outputs
  FOR EACH ROW EXECUTE FUNCTION handle_updated_at();

-- Indexes for AI Outputs
CREATE INDEX idx_ai_outputs_job_id ON ai_outputs(job_id);
CREATE INDEX idx_ai_outputs_article_id ON ai_outputs(article_id);
CREATE INDEX idx_ai_outputs_review_status ON ai_outputs(review_status);
CREATE INDEX idx_ai_outputs_output_type ON ai_outputs(output_type);
CREATE INDEX idx_ai_outputs_created_at ON ai_outputs(created_at DESC);

-- 3. AI Document Sources Table (Document -> News Ingestion & Traceability)
CREATE TABLE ai_document_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  media_id UUID REFERENCES media(id) ON DELETE CASCADE,
  article_id UUID REFERENCES articles(id) ON DELETE SET NULL,
  file_type TEXT NOT NULL,
  ocr_status TEXT DEFAULT 'pending' CHECK (ocr_status IN (
    'pending', 'processing', 'completed', 'failed', 'not_applicable'
  )),
  extracted_text TEXT,
  extracted_facts JSONB DEFAULT '{}'::jsonb,
  source_traceability JSONB DEFAULT '{}'::jsonb,
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_ai_doc_sources_media_id ON ai_document_sources(media_id);
CREATE INDEX idx_ai_doc_sources_article_id ON ai_document_sources(article_id);
CREATE INDEX idx_ai_doc_sources_created_by ON ai_document_sources(created_by);

-- 4. Enable and Force Row Level Security
ALTER TABLE ai_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_jobs FORCE ROW LEVEL SECURITY;

ALTER TABLE ai_outputs ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_outputs FORCE ROW LEVEL SECURITY;

ALTER TABLE ai_document_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_document_sources FORCE ROW LEVEL SECURITY;

-- 5. Seed Permissions
INSERT INTO permissions (code, description, category) VALUES
  ('ai.use', 'General AI newsroom assistant usage', 'ai'),
  ('ai.transcribe', 'Voice/audio transcription to text', 'ai'),
  ('ai.document_analyze', 'Document analysis and OCR fact extraction', 'ai'),
  ('ai.generate_headline', 'Generate headline suggestions', 'ai'),
  ('ai.generate_summary', 'Generate article summaries and bullet points', 'ai'),
  ('ai.translate', 'Kannada-English translation assistance', 'ai'),
  ('ai.generate_seo', 'Generate SEO metadata and slug suggestions', 'ai'),
  ('ai.detect_duplicates', 'Detect duplicate or similar news content', 'ai'),
  ('ai.review_article', 'Generate editorial review and fact warnings', 'ai')
ON CONFLICT (code) DO NOTHING;

-- Map to Roles
-- Reporter (L1): Basic AI assistance
INSERT INTO role_permissions (role, permission_code)
SELECT 'reporter', code FROM permissions WHERE code IN (
  'ai.use', 'ai.transcribe', 'ai.generate_headline', 'ai.generate_summary'
)
ON CONFLICT (role, permission_code) DO NOTHING;

-- Editor (L2): Reporter permissions + Document analysis, Translation, SEO, Duplicates, Review
INSERT INTO role_permissions (role, permission_code)
SELECT 'editor', code FROM permissions WHERE code IN (
  'ai.use', 'ai.transcribe', 'ai.generate_headline', 'ai.generate_summary',
  'ai.document_analyze', 'ai.translate', 'ai.generate_seo', 'ai.detect_duplicates', 'ai.review_article'
)
ON CONFLICT (role, permission_code) DO NOTHING;

-- Chief Editor (L3): All permissions
INSERT INTO role_permissions (role, permission_code)
SELECT 'chief_editor', code FROM permissions WHERE category = 'ai'
ON CONFLICT (role, permission_code) DO NOTHING;

-- 6. RLS Policies
-- ai_jobs:
-- SELECT: Users see their own jobs, or editors/chief_editors with article.edit / article.approve
CREATE POLICY "ai_jobs_select" ON ai_jobs FOR SELECT TO authenticated
  USING (
    requested_by = (SELECT auth.uid()) OR
    public.has_permission((SELECT auth.uid()), 'article.edit') OR
    public.has_permission((SELECT auth.uid()), 'article.approve')
  );

-- INSERT: Authenticated users with ai.use permission creating their own job
CREATE POLICY "ai_jobs_insert" ON ai_jobs FOR INSERT TO authenticated
  WITH CHECK (
    public.has_permission((SELECT auth.uid()), 'ai.use') AND
    requested_by = (SELECT auth.uid())
  );

-- UPDATE: Users can cancel/update their own jobs, or editors can update status
CREATE POLICY "ai_jobs_update" ON ai_jobs FOR UPDATE TO authenticated
  USING (
    requested_by = (SELECT auth.uid()) OR
    public.has_permission((SELECT auth.uid()), 'article.edit') OR
    public.has_permission((SELECT auth.uid()), 'article.approve')
  );

-- ai_outputs:
-- SELECT: Users see outputs of jobs they can access
CREATE POLICY "ai_outputs_select" ON ai_outputs FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.ai_jobs j
      WHERE j.id = ai_outputs.job_id AND (
        j.requested_by = (SELECT auth.uid()) OR
        public.has_permission((SELECT auth.uid()), 'article.edit') OR
        public.has_permission((SELECT auth.uid()), 'article.approve')
      )
    )
  );

-- INSERT: Authenticated staff with ai.use
CREATE POLICY "ai_outputs_insert" ON ai_outputs FOR INSERT TO authenticated
  WITH CHECK (
    public.has_permission((SELECT auth.uid()), 'ai.use')
  );

-- UPDATE: Authenticated staff with ai.use (for human review state updates)
CREATE POLICY "ai_outputs_update" ON ai_outputs FOR UPDATE TO authenticated
  USING (
    public.has_permission((SELECT auth.uid()), 'ai.use')
  );

-- ai_document_sources:
CREATE POLICY "ai_doc_sources_select" ON ai_document_sources FOR SELECT TO authenticated
  USING (
    created_by = (SELECT auth.uid()) OR
    public.has_permission((SELECT auth.uid()), 'ai.document_analyze')
  );

CREATE POLICY "ai_doc_sources_insert" ON ai_document_sources FOR INSERT TO authenticated
  WITH CHECK (
    public.has_permission((SELECT auth.uid()), 'ai.document_analyze') AND
    created_by = (SELECT auth.uid())
  );

CREATE POLICY "ai_doc_sources_update" ON ai_document_sources FOR UPDATE TO authenticated
  USING (
    created_by = (SELECT auth.uid()) OR
    public.has_permission((SELECT auth.uid()), 'ai.document_analyze')
  );

-- 7. Stored Procedure for Human Review & Apply to Article
CREATE OR REPLACE FUNCTION public.apply_ai_output_to_article(
  p_output_id UUID,
  p_article_id UUID,
  p_fields JSONB
) RETURNS BOOLEAN AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_output RECORD;
  v_article RECORD;
BEGIN
  -- 1. Fetch AI output and verify existence and review state
  SELECT * INTO v_output FROM public.ai_outputs WHERE id = p_output_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'AI output not found with id %', p_output_id;
  END IF;

  -- 2. Verify article existence
  SELECT * INTO v_article FROM public.articles WHERE id = p_article_id AND deleted_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Article not found with id %', p_article_id;
  END IF;

  -- 3. Authorization check: must be author with edit_own, or editor with article.edit
  IF v_article.author_id = v_user_id THEN
    IF NOT public.has_permission(v_user_id, 'article.edit_own') THEN
      RAISE EXCEPTION 'User lacks article.edit_own permission';
    END IF;
  ELSE
    IF NOT public.has_permission(v_user_id, 'article.edit') THEN
      RAISE EXCEPTION 'User lacks article.edit permission on this article';
    END IF;
  END IF;

  -- 4. Update AI output to ACCEPTED with applied audit data
  UPDATE public.ai_outputs
  SET
    review_status = 'ACCEPTED',
    accepted_by = v_user_id,
    accepted_at = now(),
    applied_changes = p_fields,
    updated_at = now()
  WHERE id = p_output_id;

  -- 5. Apply accepted fields dynamically to the article
  UPDATE public.articles
  SET
    title = COALESCE(p_fields->>'title', title),
    subtitle = COALESCE(p_fields->>'subtitle', subtitle),
    excerpt = COALESCE(p_fields->>'excerpt', excerpt),
    seo_title = COALESCE(p_fields->>'seo_title', seo_title),
    seo_description = COALESCE(p_fields->>'seo_description', seo_description),
    category_id = COALESCE((p_fields->>'category_id')::uuid, category_id),
    content = CASE WHEN p_fields ? 'content' THEN p_fields->'content' ELSE content END,
    content_plain = COALESCE(p_fields->>'content_plain', content_plain),
    ai_generated_fields = COALESCE(ai_generated_fields, '{}'::jsonb) || jsonb_build_object(
      'last_ai_output_id', p_output_id,
      'last_applied_at', now(),
      'applied_by', v_user_id
    ),
    updated_at = now()
  WHERE id = p_article_id;

  -- 6. Log audit event
  PERFORM public.log_audit_event(
    'AI_OUTPUT_APPLIED',
    'articles',
    p_article_id,
    v_user_id,
    jsonb_build_object('output_id', p_output_id, 'output_type', v_output.output_type),
    p_fields,
    jsonb_build_object('job_id', v_output.job_id, 'provider', v_output.provider)
  );

  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
