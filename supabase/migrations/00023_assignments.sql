-- ==========================================================
-- 00023_assignments.sql: Reporter Assignments System
-- ==========================================================

CREATE TABLE assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  assigned_to UUID REFERENCES profiles(id) ON DELETE SET NULL,
  article_id UUID REFERENCES articles(id) ON DELETE SET NULL,
  priority TEXT DEFAULT 'normal' CHECK (priority IN ('urgent', 'high', 'normal', 'low')),
  status TEXT DEFAULT 'assigned' CHECK (status IN ('assigned', 'in_progress', 'submitted', 'completed', 'cancelled')),
  deadline TIMESTAMPTZ,
  instructions TEXT,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Trigger to maintain updated_at
CREATE TRIGGER set_assignments_updated_at
  BEFORE UPDATE ON assignments
  FOR EACH ROW EXECUTE FUNCTION handle_updated_at();

-- Performance Indexes
CREATE INDEX idx_assignments_assigned_to ON assignments(assigned_to);
CREATE INDEX idx_assignments_status ON assignments(status);
CREATE INDEX idx_assignments_created_by ON assignments(created_by);
CREATE INDEX idx_assignments_deadline ON assignments(deadline);
CREATE INDEX idx_assignments_article_id ON assignments(article_id);

-- Enable and Force Row Level Security
ALTER TABLE assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE assignments FORCE ROW LEVEL SECURITY;

-- 1. SELECT: Reporters see assignments assigned to them; Editors/Chief Editors see all or created by them
CREATE POLICY "assignments_select" ON assignments FOR SELECT TO authenticated
  USING (
    assigned_to = (SELECT auth.uid()) OR
    created_by = (SELECT auth.uid()) OR
    public.has_permission((SELECT auth.uid()), 'article.approve') OR
    public.has_permission((SELECT auth.uid()), 'user.manage')
  );

-- 2. INSERT: Editors and Chief Editors with article.approve or user.manage
CREATE POLICY "assignments_insert" ON assignments FOR INSERT TO authenticated
  WITH CHECK (
    public.has_permission((SELECT auth.uid()), 'article.approve') OR
    public.has_permission((SELECT auth.uid()), 'user.manage') OR
    public.has_permission((SELECT auth.uid()), 'article.edit')
  );

-- 3. UPDATE:
-- - Assigned reporter can update their own status (e.g. in_progress, submitted)
-- - Editors and Chief Editors can edit assignment details and status
CREATE POLICY "assignments_update" ON assignments FOR UPDATE TO authenticated
  USING (
    assigned_to = (SELECT auth.uid()) OR
    created_by = (SELECT auth.uid()) OR
    public.has_permission((SELECT auth.uid()), 'article.approve') OR
    public.has_permission((SELECT auth.uid()), 'user.manage')
  );

-- 4. DELETE: Level 3 only
CREATE POLICY "assignments_delete" ON assignments FOR DELETE TO authenticated
  USING (public.has_permission((SELECT auth.uid()), 'user.manage'));
