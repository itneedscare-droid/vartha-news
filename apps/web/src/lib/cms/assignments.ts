'use server';

import { createClient } from '@/lib/supabase/server';
import { requireStaffUser } from './auth';
import {
  ROLES,
  ASSIGNMENT_STATUSES,
  ASSIGNMENT_TRANSITIONS,
  type Assignment,
  type AssignmentStatus,
  type AssignmentPriority,
} from '@vartha/shared';

export interface CreateAssignmentInput {
  title: string;
  description?: string;
  assigned_to: string;
  priority?: AssignmentPriority;
  deadline?: string;
  instructions?: string;
}

export interface ListAssignmentsFilter {
  status?: AssignmentStatus | 'all';
  assignedTo?: string;
}

/**
 * Lists assignments with role-appropriate scoping.
 */
export async function listAssignmentsAction(filters: ListAssignmentsFilter = {}) {
  const staff = await requireStaffUser();
  const supabase = await createClient();

  let query = supabase
    .from('assignments')
    .select(`
      *,
      assignee:profiles!assignments_assigned_to_fkey(id, full_name, display_name_kn, avatar_url, role),
      creator:profiles!assignments_created_by_fkey(id, full_name, display_name_kn)
    `);

  // Level 1 Reporter only sees assignments assigned to them
  if (staff.role === ROLES.REPORTER) {
    query = query.eq('assigned_to', staff.user.id);
  } else if (filters.assignedTo) {
    query = query.eq('assigned_to', filters.assignedTo);
  }

  if (filters.status && filters.status !== 'all') {
    query = query.eq('status', filters.status);
  }

  query = query.order('created_at', { ascending: false });

  const { data, error } = await query;

  if (error) {
    throw new Error(`Failed to query assignments: ${error.message}`);
  }

  return (data || []) as unknown as Assignment[];
}

/**
 * Creates a story assignment (Level 2 Editor or Level 3 Chief Editor).
 */
export async function createAssignmentAction(input: CreateAssignmentInput) {
  const staff = await requireStaffUser();

  if (staff.role === ROLES.REPORTER) {
    throw new Error('Unauthorized: Reporters cannot create newsroom assignments');
  }

  if (!input.title || !input.title.trim()) {
    throw new Error('Assignment title is required');
  }

  if (!input.assigned_to) {
    throw new Error('Assignee reporter must be selected');
  }

  const supabase = await createClient();

  const { data, error } = await (supabase
    .from('assignments') as any)
    .insert({
      title: input.title.trim(),
      description: input.description?.trim() || null,
      assigned_to: input.assigned_to,
      priority: input.priority || 'normal',
      status: ASSIGNMENT_STATUSES.ASSIGNED,
      deadline: input.deadline ? new Date(input.deadline).toISOString() : null,
      instructions: input.instructions?.trim() || null,
      created_by: staff.user.id,
    })
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to create assignment: ${error.message}`);
  }

  return data;
}

/**
 * Updates an assignment's status (Reporter progress or Editor completion).
 */
export async function updateAssignmentStatusAction(id: string, newStatus: AssignmentStatus) {
  const staff = await requireStaffUser();
  const supabase = await createClient();

  const { data: existingAssignment } = await supabase
    .from('assignments')
    .select('assigned_to, status')
    .eq('id', id)
    .single();

  if (!existingAssignment) {
    throw new Error('Assignment not found');
  }

  const existing = existingAssignment as { assigned_to: string | null; status: AssignmentStatus };

  // Reporter can only update assignments assigned to them
  if (staff.role === ROLES.REPORTER && existing.assigned_to !== staff.user.id) {
    throw new Error('Unauthorized: You can only update your own assignments');
  }

  const currentStatus = existing.status;
  const allowedNext = ASSIGNMENT_TRANSITIONS[currentStatus] || [];

  if (!allowedNext.includes(newStatus)) {
    throw new Error(
      `Invalid assignment status transition from '${currentStatus}' to '${newStatus}'`
    );
  }

  const { data: updated, error } = await (supabase
    .from('assignments') as any)
    .update({ status: newStatus })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to update assignment status: ${error.message}`);
  }

  return updated;
}
