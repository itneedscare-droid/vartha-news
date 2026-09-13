-- ==========================================================
-- 00030_phase10_polls_tips.sql
-- Phase 10 Step 1: Polls & Citizen News Tips — Database Foundation, RBAC, RLS & Security
--
-- Sections:
--  1. Concurrency-safe reference code sequence & generator for tips
--  2. Schema extension for polls, poll_options, poll_votes, and tips
--  3. Data backfill & constraint hardening
--  4. Cross-poll integrity validation trigger for poll_votes
--  5. Atomic secure voting RPC function: submit_poll_vote()
--  6. Secure aggregate results RPC function: get_poll_results()
--  7. Secure public citizen tip submission RPC: submit_citizen_tip()
--  8. Row Level Security (RLS) hardening
--  9. Granular permissions & Chief Editor assignment
-- 10. Audit logging triggers for poll and tip lifecycle events
-- ==========================================================

-- ==========================================================
-- SECTION 1: Reference Code Sequence & Generator
-- ==========================================================

CREATE SEQUENCE IF NOT EXISTS public.tip_reference_seq
  START WITH 1
  INCREMENT BY 1
  MINVALUE 1
  NO MAXVALUE
  CACHE 1;

CREATE OR REPLACE FUNCTION public.generate_tip_reference_code()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Monotonically increasing sequence formatted with current 4-digit Western year
  RETURN 'VRTH-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.tip_reference_seq')::text, 6, '0');
END;
$$;

-- ==========================================================
-- SECTION 2: Schema Extension for Polls & Options
-- ==========================================================

-- 2.1 Polls table extension
ALTER TABLE public.polls
  ADD COLUMN IF NOT EXISTS description_kn TEXT,
  ADD COLUMN IF NOT EXISTS description_en TEXT,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS show_results_before_vote BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS show_results_after_vote BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- Update polls status constraint to support full lifecycle
ALTER TABLE public.polls DROP CONSTRAINT IF EXISTS polls_status_check;
ALTER TABLE public.polls ADD CONSTRAINT polls_status_check
  CHECK (status IN ('draft', 'scheduled', 'active', 'published', 'closed', 'archived', 'deleted'));

-- Automatic updated_at trigger on polls
DROP TRIGGER IF EXISTS handle_polls_updated_at ON public.polls;
CREATE TRIGGER handle_polls_updated_at
  BEFORE UPDATE ON public.polls
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

CREATE OR REPLACE FUNCTION public.handle_poll_defaults()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.show_results_before_vote := COALESCE(NEW.show_results_before_vote, false);
  NEW.show_results_after_vote := COALESCE(NEW.show_results_after_vote, true);
  NEW.is_active := COALESCE(NEW.is_active, false);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_handle_poll_defaults ON public.polls;
CREATE TRIGGER trigger_handle_poll_defaults
  BEFORE INSERT ON public.polls
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_poll_defaults();

-- Indexes for public poll discovery and scheduling
CREATE INDEX IF NOT EXISTS idx_polls_status_active ON public.polls(status, is_active)
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_polls_dates ON public.polls(starts_at, ends_at)
  WHERE deleted_at IS NULL;

-- 2.2 Poll options table extension
ALTER TABLE public.poll_options
  ADD COLUMN IF NOT EXISTS label_kn TEXT,
  ADD COLUMN IF NOT EXISTS label_en TEXT,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- Backfill labels from text columns and vice versa
UPDATE public.poll_options SET label_kn = text_kn WHERE label_kn IS NULL AND text_kn IS NOT NULL;
UPDATE public.poll_options SET label_en = text_en WHERE label_en IS NULL AND text_en IS NOT NULL;
UPDATE public.poll_options SET text_kn = label_kn WHERE text_kn IS NULL AND label_kn IS NOT NULL;

-- Allow bidirectional compatibility between legacy text_kn and new label_kn
ALTER TABLE public.poll_options ALTER COLUMN text_kn DROP NOT NULL;
ALTER TABLE public.poll_options ALTER COLUMN label_kn DROP NOT NULL;

CREATE OR REPLACE FUNCTION public.handle_poll_option_sync()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.label_kn IS NULL AND NEW.text_kn IS NOT NULL THEN
    NEW.label_kn := NEW.text_kn;
  END IF;
  IF NEW.text_kn IS NULL AND NEW.label_kn IS NOT NULL THEN
    NEW.text_kn := NEW.label_kn;
  END IF;
  IF NEW.label_en IS NULL AND NEW.text_en IS NOT NULL THEN
    NEW.label_en := NEW.text_en;
  END IF;
  IF NEW.text_en IS NULL AND NEW.label_en IS NOT NULL THEN
    NEW.text_en := NEW.label_en;
  END IF;

  IF NEW.label_kn IS NULL OR trim(NEW.label_kn) = '' THEN
    RAISE EXCEPTION 'Kannada label or text is required for poll option';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_sync_poll_option_labels ON public.poll_options;
CREATE TRIGGER trigger_sync_poll_option_labels
  BEFORE INSERT OR UPDATE ON public.poll_options
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_poll_option_sync();

-- Automatic updated_at trigger on poll_options
DROP TRIGGER IF EXISTS handle_poll_options_updated_at ON public.poll_options;
CREATE TRIGGER handle_poll_options_updated_at
  BEFORE UPDATE ON public.poll_options
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

CREATE INDEX IF NOT EXISTS idx_poll_options_poll_sort ON public.poll_options(poll_id, sort_order)
  WHERE deleted_at IS NULL;

-- 2.3 Poll votes table extension & unique voting constraints
ALTER TABLE public.poll_votes
  ADD COLUMN IF NOT EXISTS voter_token_hash TEXT;

-- Enforce ONE VOTE PER POLL PER VOTER at the database index level
CREATE UNIQUE INDEX IF NOT EXISTS uq_poll_votes_token
  ON public.poll_votes (poll_id, voter_token_hash)
  WHERE voter_token_hash IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_poll_votes_user
  ON public.poll_votes (poll_id, voter_user_id)
  WHERE voter_user_id IS NOT NULL;

-- ==========================================================
-- SECTION 3: Cross-Poll Integrity Validation Trigger
-- ==========================================================

CREATE OR REPLACE FUNCTION public.validate_poll_vote_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_option_poll_id UUID;
  v_option_active BOOLEAN;
  v_poll_status TEXT;
  v_poll_active BOOLEAN;
  v_starts_at TIMESTAMPTZ;
  v_ends_at TIMESTAMPTZ;
  v_deleted_at TIMESTAMPTZ;
BEGIN
  -- 1. Validate Option belongs to the referenced Poll
  SELECT poll_id, is_active INTO v_option_poll_id, v_option_active
  FROM public.poll_options
  WHERE id = NEW.option_id AND deleted_at IS NULL;

  IF v_option_poll_id IS NULL OR v_option_poll_id <> NEW.poll_id THEN
    RAISE EXCEPTION 'Option does not belong to the referenced poll';
  END IF;

  IF v_option_active IS NOT TRUE THEN
    RAISE EXCEPTION 'Option is not active for voting';
  END IF;

  -- 2. Validate Poll active status and schedule windows
  SELECT status, is_active, starts_at, ends_at, deleted_at
  INTO v_poll_status, v_poll_active, v_starts_at, v_ends_at, v_deleted_at
  FROM public.polls
  WHERE id = NEW.poll_id;

  IF v_deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot vote on deleted poll';
  END IF;

  IF v_poll_status NOT IN ('active', 'published') OR v_poll_active IS NOT TRUE THEN
    RAISE EXCEPTION 'Poll is not currently active for voting';
  END IF;

  IF v_starts_at IS NOT NULL AND now() < v_starts_at THEN
    RAISE EXCEPTION 'Poll voting has not started yet';
  END IF;

  IF v_ends_at IS NOT NULL AND now() > v_ends_at THEN
    RAISE EXCEPTION 'Poll voting has ended';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_validate_poll_vote_integrity ON public.poll_votes;
CREATE TRIGGER trigger_validate_poll_vote_integrity
  BEFORE INSERT ON public.poll_votes
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_poll_vote_integrity();

-- ==========================================================
-- SECTION 4: Atomic Secure Voting RPC Function
-- ==========================================================

CREATE OR REPLACE FUNCTION public.submit_poll_vote(
  p_poll_id UUID,
  p_option_id UUID,
  p_voter_token_hash TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_vote_id UUID;
  v_caller_user_id UUID;
BEGIN
  IF p_poll_id IS NULL OR p_option_id IS NULL THEN
    RAISE EXCEPTION 'Poll ID and Option ID are required';
  END IF;

  IF p_voter_token_hash IS NULL OR length(trim(p_voter_token_hash)) < 16 THEN
    RAISE EXCEPTION 'A valid privacy-preserving voter token hash is required';
  END IF;

  v_caller_user_id := (SELECT auth.uid());

  -- Check existing ballot under token hash
  IF EXISTS (
    SELECT 1 FROM public.poll_votes
    WHERE poll_id = p_poll_id AND voter_token_hash = p_voter_token_hash
  ) THEN
    RAISE EXCEPTION 'Voter has already cast a ballot for this poll';
  END IF;

  -- Check existing ballot under authenticated user ID if logged in
  IF v_caller_user_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.poll_votes
    WHERE poll_id = p_poll_id AND voter_user_id = v_caller_user_id
  ) THEN
    RAISE EXCEPTION 'User has already cast a ballot for this poll';
  END IF;

  -- Lock the poll row for update to serialize counter increment and prevent race conditions
  PERFORM 1 FROM public.polls WHERE id = p_poll_id FOR UPDATE;

  -- Insert the vote (before-insert trigger validates schedule and cross-poll option integrity)
  INSERT INTO public.poll_votes (
    id,
    poll_id,
    option_id,
    voter_token_hash,
    voter_user_id,
    created_at
  )
  VALUES (
    gen_random_uuid(),
    p_poll_id,
    p_option_id,
    p_voter_token_hash,
    v_caller_user_id,
    now()
  )
  RETURNING id INTO v_vote_id;

  -- Atomically increment option vote count
  UPDATE public.poll_options
  SET vote_count = vote_count + 1,
      updated_at = now()
  WHERE id = p_option_id;

  -- Atomically increment poll total vote count
  UPDATE public.polls
  SET total_votes = total_votes + 1,
      updated_at = now()
  WHERE id = p_poll_id;

  RETURN jsonb_build_object(
    'success', true,
    'vote_id', v_vote_id,
    'poll_id', p_poll_id,
    'option_id', p_option_id
  );
END;
$$;

-- ==========================================================
-- SECTION 5: Secure Aggregate Results RPC Function
-- ==========================================================

-- Drop any existing variants to ensure clean signature registration
DROP FUNCTION IF EXISTS public.get_poll_results(UUID);
DROP FUNCTION IF EXISTS public.get_poll_results(UUID, TEXT);

CREATE OR REPLACE FUNCTION public.get_poll_results(
  p_poll_id UUID,
  p_voter_token_hash TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
  v_caller_id UUID;
  v_is_staff BOOLEAN := false;
  v_has_voted BOOLEAN := false;
  v_poll RECORD;
  v_options JSONB;
  v_is_active_window BOOLEAN;
  v_is_closed BOOLEAN;
BEGIN
  IF p_poll_id IS NULL THEN
    RETURN NULL;
  END IF;

  v_caller_id := (SELECT auth.uid());

  -- Check staff authorization using the established RBAC system
  IF v_caller_id IS NOT NULL THEN
    v_is_staff := (
      public.has_permission(v_caller_id, 'poll.manage') OR
      public.has_permission(v_caller_id, 'poll.results') OR
      public.has_permission(v_caller_id, 'poll.view')
    );
  END IF;

  SELECT id, question_kn, question_en, description_kn, description_en,
         status, is_active, starts_at, ends_at,
         total_votes, show_results_before_vote, show_results_after_vote, deleted_at
  INTO v_poll
  FROM public.polls
  WHERE id = p_poll_id;

  IF v_poll.id IS NULL THEN
    RETURN NULL;
  END IF;

  -- Non-staff callers must strictly satisfy public visibility, scheduling, and voting rules
  IF NOT v_is_staff THEN
    -- 1. Soft-deleted polls are never visible to the public
    IF v_poll.deleted_at IS NOT NULL THEN
      RETURN NULL;
    END IF;

    -- 2. Draft polls are strictly hidden from the public
    IF v_poll.status = 'draft' THEN
      RETURN NULL;
    END IF;

    -- 3. Inactive polls (is_active = false) are hidden from the public
    IF v_poll.is_active IS NOT TRUE THEN
      RETURN NULL;
    END IF;

    -- 4. Scheduled future polls are hidden from the public until voting begins
    IF v_poll.status = 'scheduled' OR (v_poll.starts_at IS NOT NULL AND now() < v_poll.starts_at) THEN
      RETURN NULL;
    END IF;

    -- Determine closed vs active lifecycle status
    v_is_closed := (v_poll.status IN ('closed', 'archived') OR (v_poll.ends_at IS NOT NULL AND now() > v_poll.ends_at));
    v_is_active_window := (v_poll.status IN ('active', 'published') AND NOT v_is_closed);

    -- Determine if the caller has cast a ballot
    -- A. Authenticated user ballot verification
    IF v_caller_id IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1 FROM public.poll_votes
        WHERE poll_id = p_poll_id AND voter_user_id = v_caller_id
      ) INTO v_has_voted;
    END IF;

    -- B. Anonymous voter device token hash ballot verification
    IF NOT v_has_voted AND p_voter_token_hash IS NOT NULL AND length(trim(p_voter_token_hash)) >= 16 THEN
      SELECT EXISTS (
        SELECT 1 FROM public.poll_votes
        WHERE poll_id = p_poll_id AND voter_token_hash = p_voter_token_hash
      ) INTO v_has_voted;
    END IF;

    -- 5. Active Poll Results Visibility Rule:
    -- If show_results_before_vote is FALSE, results are hidden until a ballot is cast
    IF v_is_active_window THEN
      IF v_poll.show_results_before_vote IS NOT TRUE AND NOT v_has_voted THEN
        RETURN jsonb_build_object(
          'poll_id', v_poll.id,
          'question_kn', v_poll.question_kn,
          'question_en', v_poll.question_en,
          'description_kn', v_poll.description_kn,
          'description_en', v_poll.description_en,
          'status', v_poll.status,
          'is_active', v_poll.is_active,
          'total_votes', v_poll.total_votes,
          'results_hidden', true,
          'has_voted', false,
          'message', 'Results are hidden until a vote is cast'
        );
      END IF;
    END IF;

    -- 6. Closed Poll Results Visibility Rule:
    -- If show_results_after_vote is FALSE, results remain private even after conclusion
    IF v_is_closed THEN
      IF v_poll.show_results_after_vote IS NOT TRUE THEN
        RETURN jsonb_build_object(
          'poll_id', v_poll.id,
          'question_kn', v_poll.question_kn,
          'question_en', v_poll.question_en,
          'description_kn', v_poll.description_kn,
          'description_en', v_poll.description_en,
          'status', v_poll.status,
          'is_active', v_poll.is_active,
          'total_votes', v_poll.total_votes,
          'results_hidden', true,
          'has_voted', v_has_voted,
          'message', 'Results for this closed poll are private'
        );
      END IF;
    END IF;
  END IF;

  -- Compile aggregate option percentages without exposing individual voters
  SELECT jsonb_agg(
    jsonb_build_object(
      'option_id', id,
      'label_kn', COALESCE(label_kn, text_kn),
      'label_en', COALESCE(label_en, text_en),
      'sort_order', sort_order,
      'vote_count', vote_count,
      'percentage', CASE
        WHEN v_poll.total_votes > 0 THEN round((vote_count::numeric / v_poll.total_votes::numeric) * 100.0, 1)
        ELSE 0.0
      END
    ) ORDER BY sort_order ASC
  )
  INTO v_options
  FROM public.poll_options
  WHERE poll_id = p_poll_id AND is_active = true AND deleted_at IS NULL;

  RETURN jsonb_build_object(
    'poll_id', v_poll.id,
    'question_kn', v_poll.question_kn,
    'question_en', v_poll.question_en,
    'description_kn', v_poll.description_kn,
    'description_en', v_poll.description_en,
    'status', v_poll.status,
    'is_active', v_poll.is_active,
    'total_votes', v_poll.total_votes,
    'results_hidden', false,
    'has_voted', v_has_voted,
    'options', COALESCE(v_options, '[]'::jsonb)
  );
END;
$$;

-- ==========================================================
-- SECTION 6: Schema Extension for Citizen Tips
-- ==========================================================

ALTER TABLE public.tips
  ADD COLUMN IF NOT EXISTS reference_code TEXT,
  ADD COLUMN IF NOT EXISTS headline_kn TEXT,
  ADD COLUMN IF NOT EXISTS headline_en TEXT,
  ADD COLUMN IF NOT EXISTS description_kn TEXT,
  ADD COLUMN IF NOT EXISTS description_en TEXT,
  ADD COLUMN IF NOT EXISTS location_text TEXT,
  ADD COLUMN IF NOT EXISTS is_anonymous BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS consent_given BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS consent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'web',
  ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- Backfill reference codes on any legacy rows
UPDATE public.tips
SET reference_code = public.generate_tip_reference_code()
WHERE reference_code IS NULL;

-- Enforce NOT NULL and UNIQUE on reference_code
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_tips_reference_code'
  ) THEN
    ALTER TABLE public.tips ADD CONSTRAINT uq_tips_reference_code UNIQUE (reference_code);
  END IF;
END $$;

ALTER TABLE public.tips ALTER COLUMN reference_code SET NOT NULL;

-- Backfill legacy title and description
UPDATE public.tips SET headline_kn = title WHERE headline_kn IS NULL AND title IS NOT NULL;
UPDATE public.tips SET description_kn = description WHERE description_kn IS NULL AND description IS NOT NULL;

-- Update tips status lifecycle constraint
ALTER TABLE public.tips DROP CONSTRAINT IF EXISTS tips_status_check;
ALTER TABLE public.tips ADD CONSTRAINT tips_status_check
  CHECK (status IN ('received', 'submitted', 'under_review', 'needs_more_info', 'accepted', 'rejected', 'converted', 'converted_to_draft', 'archived'));

-- Auto-assign reference_code, consent_at, submitted_at before insert
CREATE OR REPLACE FUNCTION public.handle_tip_before_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.reference_code IS NULL OR trim(NEW.reference_code) = '' THEN
    NEW.reference_code := public.generate_tip_reference_code();
  END IF;

  IF NEW.consent_given IS TRUE AND NEW.consent_at IS NULL THEN
    NEW.consent_at := now();
  END IF;

  IF NEW.submitted_at IS NULL THEN
    NEW.submitted_at := now();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_tip_before_insert ON public.tips;
CREATE TRIGGER trigger_tip_before_insert
  BEFORE INSERT ON public.tips
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_tip_before_insert();

-- Automatic updated_at trigger on tips
DROP TRIGGER IF EXISTS handle_tips_updated_at ON public.tips;
CREATE TRIGGER handle_tips_updated_at
  BEFORE UPDATE ON public.tips
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- ==========================================================
-- SECTION 7: Secure Public Citizen Tip Submission RPC Function
-- ==========================================================

CREATE OR REPLACE FUNCTION public.submit_citizen_tip(
  p_headline_kn TEXT DEFAULT NULL,
  p_headline_en TEXT DEFAULT NULL,
  p_description_kn TEXT DEFAULT NULL,
  p_description_en TEXT DEFAULT NULL,
  p_location_text TEXT DEFAULT NULL,
  p_location_lat DOUBLE PRECISION DEFAULT NULL,
  p_location_lng DOUBLE PRECISION DEFAULT NULL,
  p_submitter_name TEXT DEFAULT NULL,
  p_submitter_phone TEXT DEFAULT NULL,
  p_submitter_email TEXT DEFAULT NULL,
  p_is_anonymous BOOLEAN DEFAULT false,
  p_consent_given BOOLEAN DEFAULT false,
  p_source TEXT DEFAULT 'web'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID := gen_random_uuid();
  v_ref TEXT;
  v_desc TEXT;
  v_title TEXT;
BEGIN
  -- Mandatory consent check
  IF p_consent_given IS NOT TRUE THEN
    RAISE EXCEPTION 'Consent to submission terms is required';
  END IF;

  -- Validate minimum content
  v_desc := COALESCE(p_description_kn, p_description_en);
  IF v_desc IS NULL OR length(trim(v_desc)) < 5 THEN
    RAISE EXCEPTION 'A description of at least 5 characters is required';
  END IF;

  v_title := COALESCE(p_headline_kn, p_headline_en, 'Citizen Tip');
  v_ref := public.generate_tip_reference_code();

  -- Insert with server-controlled defaults:
  -- Staff moderation fields are strictly forced to NULL.
  -- Status is strictly initialized to 'submitted'.
  INSERT INTO public.tips (
    id,
    reference_code,
    status,
    title,
    headline_kn,
    headline_en,
    description,
    description_kn,
    description_en,
    location_name,
    location_text,
    location_lat,
    location_lng,
    submitter_name,
    submitter_phone,
    submitter_email,
    is_anonymous,
    consent_given,
    consent_at,
    source,
    submitted_at,
    assigned_to,
    converted_article_id,
    reviewed_at,
    reviewed_by,
    created_at,
    updated_at,
    deleted_at
  )
  VALUES (
    v_id,
    v_ref,
    'submitted',
    v_title,
    p_headline_kn,
    p_headline_en,
    v_desc,
    p_description_kn,
    p_description_en,
    p_location_text,
    p_location_text,
    p_location_lat,
    p_location_lng,
    CASE WHEN p_is_anonymous IS TRUE THEN NULL ELSE p_submitter_name END,
    CASE WHEN p_is_anonymous IS TRUE THEN NULL ELSE p_submitter_phone END,
    CASE WHEN p_is_anonymous IS TRUE THEN NULL ELSE p_submitter_email END,
    COALESCE(p_is_anonymous, false),
    true,
    now(),
    COALESCE(p_source, 'web'),
    now(),
    NULL,
    NULL,
    NULL,
    NULL,
    now(),
    now(),
    NULL
  );

  RETURN jsonb_build_object(
    'success', true,
    'id', v_id,
    'reference_code', v_ref
  );
END;
$$;

-- ==========================================================
-- SECTION 8: Row Level Security (RLS) Hardening
-- ==========================================================

-- 8.1 Polls RLS
DROP POLICY IF EXISTS "polls_select" ON public.polls;
CREATE POLICY "polls_select" ON public.polls
  FOR SELECT TO anon, authenticated
  USING (
    ((status IN ('active', 'published') OR is_active = true) AND deleted_at IS NULL AND (starts_at IS NULL OR starts_at <= now()) AND (ends_at IS NULL OR ends_at >= now()))
    OR public.has_permission((SELECT auth.uid()), 'poll.manage')
    OR created_by = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "polls_insert" ON public.polls;
CREATE POLICY "polls_insert" ON public.polls
  FOR INSERT TO authenticated
  WITH CHECK (public.has_permission((SELECT auth.uid()), 'poll.manage'));

DROP POLICY IF EXISTS "polls_update" ON public.polls;
CREATE POLICY "polls_update" ON public.polls
  FOR UPDATE TO authenticated
  USING (public.has_permission((SELECT auth.uid()), 'poll.manage'))
  WITH CHECK (public.has_permission((SELECT auth.uid()), 'poll.manage'));

DROP POLICY IF EXISTS "polls_delete" ON public.polls;
CREATE POLICY "polls_delete" ON public.polls
  FOR DELETE TO authenticated
  USING (public.has_permission((SELECT auth.uid()), 'poll.manage'));

-- 8.2 Poll options RLS
DROP POLICY IF EXISTS "poll_options_select" ON public.poll_options;
CREATE POLICY "poll_options_select" ON public.poll_options
  FOR SELECT TO anon, authenticated
  USING (
    is_active = true AND deleted_at IS NULL AND EXISTS (
      SELECT 1 FROM public.polls
      WHERE polls.id = poll_options.poll_id
        AND (((polls.status IN ('active', 'published') OR polls.is_active = true) AND polls.deleted_at IS NULL AND (polls.starts_at IS NULL OR polls.starts_at <= now()) AND (polls.ends_at IS NULL OR polls.ends_at >= now()))
        OR public.has_permission((SELECT auth.uid()), 'poll.manage')
        OR polls.created_by = (SELECT auth.uid()))
    )
  );

DROP POLICY IF EXISTS "poll_options_manage" ON public.poll_options;
CREATE POLICY "poll_options_manage" ON public.poll_options
  FOR ALL TO authenticated
  USING (public.has_permission((SELECT auth.uid()), 'poll.manage'))
  WITH CHECK (public.has_permission((SELECT auth.uid()), 'poll.manage'));

-- 8.3 Poll votes RLS (Public direct access completely blocked)
DROP POLICY IF EXISTS "poll_votes_select" ON public.poll_votes;
CREATE POLICY "poll_votes_select" ON public.poll_votes
  FOR SELECT TO authenticated
  USING (
    public.has_permission((SELECT auth.uid()), 'poll.manage')
    OR public.has_permission((SELECT auth.uid()), 'poll.results')
  );

DROP POLICY IF EXISTS "poll_votes_insert" ON public.poll_votes;
CREATE POLICY "poll_votes_insert" ON public.poll_votes
  FOR INSERT TO authenticated
  WITH CHECK (public.has_permission((SELECT auth.uid()), 'poll.manage'));

-- 8.4 Tips RLS (Private citizen data, public direct read blocked)
DROP POLICY IF EXISTS "tips_select" ON public.tips;
CREATE POLICY "tips_select" ON public.tips
  FOR SELECT TO authenticated
  USING (
    public.has_permission((SELECT auth.uid()), 'tip.manage')
    OR public.has_permission((SELECT auth.uid()), 'tip.review')
    OR public.has_permission((SELECT auth.uid()), 'tip.assign')
    OR (
      public.has_permission((SELECT auth.uid()), 'tip.read')
      AND assigned_to = (SELECT auth.uid())
    )
  );

-- Direct client INSERT is completely blocked. Submissions must proceed through submit_citizen_tip()
DROP POLICY IF EXISTS "tips_insert" ON public.tips;
CREATE POLICY "tips_insert" ON public.tips
  FOR INSERT TO authenticated
  WITH CHECK (public.has_permission((SELECT auth.uid()), 'tip.manage'));

DROP POLICY IF EXISTS "tips_update" ON public.tips;
CREATE POLICY "tips_update" ON public.tips
  FOR UPDATE TO authenticated
  USING (public.has_permission((SELECT auth.uid()), 'tip.manage'))
  WITH CHECK (public.has_permission((SELECT auth.uid()), 'tip.manage'));

DROP POLICY IF EXISTS "tips_delete" ON public.tips;
CREATE POLICY "tips_delete" ON public.tips
  FOR DELETE TO authenticated
  USING (public.has_permission((SELECT auth.uid()), 'tip.manage'));

-- ==========================================================
-- SECTION 8.5: Storage RLS Hardening for tip-attachments
-- ==========================================================

UPDATE storage.buckets
SET public = false,
    file_size_limit = 52428800, -- 50 MB
    allowed_mime_types = ARRAY[
      'image/jpeg', 'image/png', 'image/webp', 'image/heic',
      'video/mp4', 'video/quicktime',
      'audio/mpeg', 'audio/wav', 'audio/aac', 'audio/m4a', 'audio/ogg',
      'application/pdf'
    ]
WHERE id = 'tip-attachments';

DROP POLICY IF EXISTS "tips_attachments_insert" ON storage.objects;
DROP POLICY IF EXISTS "tips_attachments_select" ON storage.objects;
DROP POLICY IF EXISTS "tips_attachments_update" ON storage.objects;
DROP POLICY IF EXISTS "tips_attachments_delete" ON storage.objects;

-- Helper to safely validate tip attachment upload rights without exposing tips table RLS
CREATE OR REPLACE FUNCTION public.can_upload_tip_attachment(p_object_name TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
  v_tip_id_str TEXT;
BEGIN
  IF p_object_name IS NULL THEN
    RETURN false;
  END IF;

  v_tip_id_str := (storage.foldername(p_object_name))[1];
  IF v_tip_id_str IS NULL OR length(v_tip_id_str) < 32 THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.tips
    WHERE tips.id::text = v_tip_id_str
      AND tips.status IN ('received', 'submitted')
      AND tips.submitted_at >= now() - interval '2 hours'
      AND tips.deleted_at IS NULL
  );
END;
$$;

-- Helper to safely validate tip attachment read rights based on role and assignment
CREATE OR REPLACE FUNCTION public.can_read_tip_attachment(p_object_name TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
  v_caller_id UUID;
  v_tip_id_str TEXT;
  v_tip_id UUID;
BEGIN
  IF p_object_name IS NULL OR p_object_name LIKE '%..%' OR p_object_name LIKE '/%' THEN
    RETURN false;
  END IF;

  v_caller_id := (SELECT auth.uid());
  IF v_caller_id IS NULL THEN
    RETURN false;
  END IF;

  v_tip_id_str := (storage.foldername(p_object_name))[1];
  IF v_tip_id_str IS NULL OR length(v_tip_id_str) <> 36 THEN
    RETURN false;
  END IF;

  BEGIN
    v_tip_id := v_tip_id_str::uuid;
  EXCEPTION WHEN OTHERS THEN
    RETURN false;
  END;

  -- Ensure tip exists and is not soft-deleted
  IF NOT EXISTS (SELECT 1 FROM public.tips WHERE id = v_tip_id AND deleted_at IS NULL) THEN
    RETURN false;
  END IF;

  -- Chief Editor or review staff
  IF public.has_permission(v_caller_id, 'tip.manage') OR public.has_permission(v_caller_id, 'tip.review') THEN
    RETURN true;
  END IF;

  -- Assigned staff
  RETURN EXISTS (
    SELECT 1 FROM public.tips
    WHERE id = v_tip_id
      AND assigned_to = v_caller_id
      AND deleted_at IS NULL
  );
END;
$$;

-- Citizen uploads: Only allowed if target tip exists, was recently submitted (within 2 hours), and is awaiting triage
CREATE POLICY "tips_attachments_insert" ON storage.objects
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    bucket_id = 'tip-attachments'
    AND public.can_upload_tip_attachment(name)
  );

-- Attachment Access: Authenticated staff with review/manage permissions or assigned reporter
CREATE POLICY "tips_attachments_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'tip-attachments'
    AND public.can_read_tip_attachment(name)
  );

-- Attachment Deletion: Strictly Chief Editor with tip.manage
CREATE POLICY "tips_attachments_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'tip-attachments'
    AND public.has_permission((SELECT auth.uid()), 'tip.manage')
  );

-- ==========================================================
-- SECTION 9: Permissions Matrix & Chief Editor Assignment
-- ==========================================================

INSERT INTO public.permissions (code, description, category) VALUES
  ('poll.view', 'View polls in admin', 'polls'),
  ('poll.activate', 'Activate and deactivate polls', 'polls'),
  ('poll.close', 'Close active polls', 'polls'),
  ('poll.results', 'View detailed poll results', 'polls'),
  ('poll.delete', 'Soft-delete polls', 'polls'),
  ('tip.review', 'Review citizen tip submissions', 'tips')
ON CONFLICT (code) DO NOTHING;

-- Assign management permissions exclusively to chief_editor
INSERT INTO public.role_permissions (role, permission_code)
SELECT 'chief_editor', code FROM public.permissions
WHERE code IN (
  'poll.view', 'poll.activate', 'poll.close', 'poll.results', 'poll.delete', 'poll.manage',
  'tip.review', 'tip.manage'
)
ON CONFLICT (role, permission_code) DO NOTHING;

-- Clean up any historical management permissions from lower tiers
DELETE FROM public.role_permissions
WHERE role IN ('reporter', 'editor')
  AND permission_code IN ('poll.manage', 'tip.manage', 'poll.activate', 'poll.close');

-- ==========================================================
-- SECTION 10: Audit Logging Triggers
-- ==========================================================

-- 10.1 Polls audit trigger
CREATE OR REPLACE FUNCTION public.audit_poll_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID;
BEGIN
  v_actor_id := (SELECT auth.uid());

  IF TG_OP = 'INSERT' THEN
    PERFORM public.log_audit_event(
      'POLL_CREATED',
      'polls',
      NEW.id,
      v_actor_id,
      NULL,
      jsonb_build_object(
        'question_kn', NEW.question_kn,
        'question_en', NEW.question_en,
        'status', NEW.status,
        'is_active', NEW.is_active
      )
    );
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.is_active = false AND NEW.is_active = true THEN
      PERFORM public.log_audit_event('POLL_ACTIVATED', 'polls', NEW.id, v_actor_id, jsonb_build_object('is_active', false), jsonb_build_object('is_active', true));
    ELSIF OLD.is_active = true AND NEW.is_active = false THEN
      PERFORM public.log_audit_event('POLL_DEACTIVATED', 'polls', NEW.id, v_actor_id, jsonb_build_object('is_active', true), jsonb_build_object('is_active', false));
    ELSIF OLD.status <> 'closed' AND NEW.status = 'closed' THEN
      PERFORM public.log_audit_event('POLL_CLOSED', 'polls', NEW.id, v_actor_id, jsonb_build_object('status', OLD.status), jsonb_build_object('status', NEW.status));
    ELSIF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
      PERFORM public.log_audit_event('POLL_DELETED', 'polls', NEW.id, v_actor_id);
    ELSIF OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL THEN
      PERFORM public.log_audit_event('POLL_RESTORED', 'polls', NEW.id, v_actor_id);
    ELSE
      PERFORM public.log_audit_event(
        'POLL_UPDATED',
        'polls',
        NEW.id,
        v_actor_id,
        jsonb_build_object('question_kn', OLD.question_kn, 'status', OLD.status),
        jsonb_build_object('question_kn', NEW.question_kn, 'status', NEW.status)
      );
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM public.log_audit_event('POLL_DELETED', 'polls', OLD.id, v_actor_id);
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trigger_audit_poll_changes ON public.polls;
CREATE TRIGGER trigger_audit_poll_changes
  AFTER INSERT OR UPDATE OR DELETE ON public.polls
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_poll_changes();

-- 10.2 Tips audit trigger
CREATE OR REPLACE FUNCTION public.audit_tip_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID;
BEGIN
  v_actor_id := (SELECT auth.uid());

  IF TG_OP = 'INSERT' THEN
    -- Public tip submission: v_actor_id is NULL representing anonymous citizen
    PERFORM public.log_audit_event(
      'TIP_SUBMITTED',
      'tips',
      NEW.id,
      v_actor_id,
      NULL,
      jsonb_build_object(
        'reference_code', NEW.reference_code,
        'status', NEW.status,
        'source', NEW.source
      )
    );
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.status IS DISTINCT FROM NEW.status THEN
      PERFORM public.log_audit_event(
        CASE NEW.status
          WHEN 'under_review' THEN 'TIP_REVIEW_STARTED'
          WHEN 'needs_more_info' THEN 'TIP_NEEDS_MORE_INFO'
          WHEN 'accepted' THEN 'TIP_ACCEPTED'
          WHEN 'rejected' THEN 'TIP_REJECTED'
          WHEN 'converted' THEN 'TIP_CONVERTED_TO_DRAFT'
          WHEN 'converted_to_draft' THEN 'TIP_CONVERTED_TO_DRAFT'
          WHEN 'archived' THEN 'TIP_ARCHIVED'
          ELSE 'TIP_STATUS_CHANGED'
        END,
        'tips',
        NEW.id,
        v_actor_id,
        jsonb_build_object('status', OLD.status),
        jsonb_build_object('status', NEW.status)
      );
    ELSE
      PERFORM public.log_audit_event(
        'TIP_UPDATED',
        'tips',
        NEW.id,
        v_actor_id,
        jsonb_build_object('assigned_to', OLD.assigned_to),
        jsonb_build_object('assigned_to', NEW.assigned_to)
      );
    END IF;
    RETURN NEW;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trigger_audit_tip_changes ON public.tips;
CREATE TRIGGER trigger_audit_tip_changes
  AFTER INSERT OR UPDATE ON public.tips
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_tip_changes();

-- ==========================================================
-- SECTION 11: Atomic Tip to Draft Article Conversion RPC
-- ==========================================================

CREATE OR REPLACE FUNCTION public.convert_tip_to_draft_article(
  p_tip_id UUID,
  p_category_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID;
  v_tip RECORD;
  v_article_id UUID;
  v_title TEXT;
  v_plain TEXT;
  v_content JSONB;
  v_slug TEXT;
  v_category_id UUID;
  v_author_id UUID;
BEGIN
  v_caller_id := (SELECT auth.uid());

  -- Verify caller authorization
  IF v_caller_id IS NULL OR NOT (
    public.has_permission(v_caller_id, 'tip.review') OR
    public.has_permission(v_caller_id, 'tip.manage')
  ) THEN
    RAISE EXCEPTION 'Unauthorized: Missing permission to convert citizen tip to draft article';
  END IF;

  -- Lock the tip row FOR UPDATE to guarantee absolute concurrency safety
  SELECT id, reference_code, headline_kn, headline_en, description, description_kn, description_en,
         location_text, location_lat, location_lng, status, assigned_to, converted_article_id, deleted_at
  INTO v_tip
  FROM public.tips
  WHERE id = p_tip_id
  FOR UPDATE;

  IF v_tip.id IS NULL THEN
    RAISE EXCEPTION 'Citizen tip not found';
  END IF;

  IF v_tip.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot convert deleted citizen tip';
  END IF;

  IF v_tip.status = 'rejected' THEN
    RAISE EXCEPTION 'Cannot convert rejected citizen tip';
  END IF;

  IF v_tip.converted_article_id IS NOT NULL OR v_tip.status IN ('converted', 'converted_to_draft') THEN
    RAISE EXCEPTION 'This citizen tip has already been converted to an article';
  END IF;

  -- Title and Content derivation
  v_title := COALESCE(NULLIF(trim(v_tip.headline_kn), ''), NULLIF(trim(v_tip.headline_en), ''), 'ಸುದ್ದಿ ಸುಳಿವು ' || v_tip.reference_code);
  v_plain := COALESCE(NULLIF(trim(v_tip.description_kn), ''), NULLIF(trim(v_tip.description_en), ''), NULLIF(trim(v_tip.description), ''), '');

  v_content := jsonb_build_object(
    'time', (extract(epoch from now()) * 1000)::bigint,
    'blocks', jsonb_build_array(
      jsonb_build_object(
        'type', 'paragraph',
        'data', jsonb_build_object('text', v_plain)
      )
    )
  );

  v_slug := 'citizen-draft-' || lower(regexp_replace(v_tip.reference_code, '[^a-zA-Z0-9]+', '-', 'g')) || '-' || substring(gen_random_uuid()::text from 1 for 8);

  v_category_id := COALESCE(p_category_id, (SELECT id FROM public.categories WHERE is_active = true ORDER BY sort_order LIMIT 1));
  v_author_id := COALESCE(v_tip.assigned_to, v_caller_id);

  v_article_id := gen_random_uuid();

  -- Insert unpublished draft article (STRICTLY draft, NEVER published)
  INSERT INTO public.articles (
    id,
    title,
    slug,
    content,
    content_plain,
    excerpt,
    category_id,
    author_id,
    editor_id,
    status,
    priority,
    is_breaking,
    is_featured,
    source,
    source_url,
    location_name,
    location_lat,
    location_lng,
    locale,
    published_at,
    created_at,
    updated_at
  ) VALUES (
    v_article_id,
    v_title,
    v_slug,
    v_content,
    v_plain,
    substring(v_plain from 1 for 160),
    v_category_id,
    v_author_id,
    v_caller_id,
    'draft',
    'normal',
    false,
    false,
    'citizen_tip',
    'tip:' || v_tip.reference_code,
    v_tip.location_text,
    v_tip.location_lat,
    v_tip.location_lng,
    'kn',
    NULL,
    now(),
    now()
  );

  -- Update tip atomically
  UPDATE public.tips
  SET status = 'converted',
      converted_article_id = v_article_id,
      reviewed_at = now(),
      reviewed_by = v_caller_id,
      updated_at = now()
  WHERE id = p_tip_id;

  -- Audit log event
  INSERT INTO public.audit_log (event_type, entity_type, entity_id, actor_id, new_data, metadata)
  VALUES (
    'TIP_CONVERTED_TO_ARTICLE',
    'tips',
    p_tip_id,
    v_caller_id,
    jsonb_build_object('status', 'converted', 'converted_article_id', v_article_id),
    jsonb_build_object('article_id', v_article_id, 'reference_code', v_tip.reference_code)
  );

  RETURN jsonb_build_object(
    'article_id', v_article_id,
    'reference_code', v_tip.reference_code,
    'status', 'converted'
  );
END;
$$;
