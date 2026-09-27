'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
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
  assigned_to?: string;
  assigned_to_user_ids?: string[];
  priority?: AssignmentPriority;
  deadline?: string;
  instructions?: string;
}

export interface UpdateAssignmentInput {
  title?: string;
  description?: string;
  assigned_to?: string;
  priority?: AssignmentPriority;
  deadline?: string | null;
  instructions?: string | null;
  status?: AssignmentStatus;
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
 * Creates single or bulk story assignments (Level 2 Editor or Level 3 Chief Editor).
 * Prevents duplicate assignments if the user already has an active assignment for the same title.
 * Dispatches notifications and logs audit events.
 */
export async function createBulkAssignmentsAction(input: CreateAssignmentInput) {
  const staff = await requireStaffUser();

  if (staff.role === ROLES.REPORTER) {
    throw new Error('Unauthorized: Reporters cannot create newsroom assignments');
  }

  if (!input.title || !input.title.trim()) {
    throw new Error('Assignment title is required');
  }

  // Deduplicate and resolve target user IDs
  const rawIds = input.assigned_to_user_ids?.length
    ? input.assigned_to_user_ids
    : input.assigned_to
    ? [input.assigned_to]
    : [];

  const targetUserIds = Array.from(new Set(rawIds.map((id) => id.trim()))).filter(Boolean);

  if (targetUserIds.length === 0) {
    throw new Error('At least one staff member must be selected for assignment');
  }

  const supabase = await createClient();
  const admin = createAdminClient();

  // Check for existing active assignments for this title to prevent duplicate assignments
  const { data: existingActive } = await supabase
    .from('assignments')
    .select('assigned_to')
    .eq('title', input.title.trim())
    .in('assigned_to', targetUserIds)
    .in('status', ['assigned', 'in_progress']);

  const alreadyAssignedSet = new Set((existingActive || []).map((a: any) => a.assigned_to));
  const usersToAssign = targetUserIds.filter((id) => !alreadyAssignedSet.has(id));

  const createdAssignmentIds: string[] = [];
  const normalizedDeadline = input.deadline ? new Date(input.deadline).toISOString() : null;

  for (const userId of usersToAssign) {
    const { data: created, error } = await (supabase
      .from('assignments') as any)
      .insert({
        title: input.title.trim(),
        description: input.description?.trim() || null,
        assigned_to: userId,
        priority: input.priority || 'normal',
        status: ASSIGNMENT_STATUSES.ASSIGNED,
        deadline: normalizedDeadline,
        instructions: input.instructions?.trim() || null,
        created_by: staff.user.id,
      })
      .select('id')
      .single();

    if (!error && created?.id) {
      createdAssignmentIds.push(created.id);

      // Send internal notification to assigned staff member
      try {
        await admin.from('notifications').insert({
          user_id: userId,
          type: 'assignment_new',
          channel: 'staff',
          title_kn: 'ಹೊಸ ಸುದ್ದಿ ನಿಯೋಜನೆ',
          title_en: 'New Story Assignment',
          body_kn: input.title.trim(),
          body_en: input.title.trim(),
          data: {
            assignment_id: created.id,
            priority: input.priority || 'normal',
            deadline: normalizedDeadline,
          },
        });
      } catch {
        // Non-blocking notification dispatch
      }
    }
  }

  // Audit log for bulk assignment creation
  try {
    await admin.from('audit_log').insert({
      event_type: 'BULK_ASSIGNMENTS_CREATED',
      entity_type: 'assignment',
      actor_id: staff.user.id,
      metadata: {
        title: input.title.trim(),
        created_count: createdAssignmentIds.length,
        skipped_count: alreadyAssignedSet.size,
        total_requested: targetUserIds.length,
        assigned_user_ids: usersToAssign,
      },
    });
  } catch {
    // Non-blocking audit log
  }

  return {
    success: true,
    createdCount: createdAssignmentIds.length,
    skippedCount: alreadyAssignedSet.size,
    assignmentIds: createdAssignmentIds,
  };
}

/**
 * Creates an assignment (delegates to createBulkAssignmentsAction for consistency).
 */
export async function createAssignmentAction(input: CreateAssignmentInput) {
  const result = await createBulkAssignmentsAction(input);
  return result;
}

/**
 * Modifies an existing assignment (Level 2 Editor or Level 3 Chief Editor).
 */
export async function updateAssignmentAction(id: string, input: UpdateAssignmentInput) {
  const staff = await requireStaffUser();

  if (staff.role === ROLES.REPORTER) {
    throw new Error('Unauthorized: Reporters cannot modify assignment specifications');
  }

  const supabase = await createClient();
  const admin = createAdminClient();

  const { data: existingData, error: fetchErr } = await (supabase
    .from('assignments') as any)
    .select('*')
    .eq('id', id)
    .single();

  const existing = existingData as any;

  if (fetchErr || !existing) {
    throw new Error('Assignment not found');
  }

  const updatePayload: Record<string, unknown> = {};

  if (input.title !== undefined && input.title.trim()) {
    updatePayload.title = input.title.trim();
  }
  if (input.description !== undefined) {
    updatePayload.description = input.description ? input.description.trim() : null;
  }
  if (input.assigned_to !== undefined && input.assigned_to.trim()) {
    updatePayload.assigned_to = input.assigned_to.trim();
  }
  if (input.priority !== undefined) {
    updatePayload.priority = input.priority;
  }
  if (input.deadline !== undefined) {
    updatePayload.deadline = input.deadline ? new Date(input.deadline).toISOString() : null;
  }
  if (input.instructions !== undefined) {
    updatePayload.instructions = input.instructions ? input.instructions.trim() : null;
  }
  if (input.status !== undefined) {
    updatePayload.status = input.status;
  }

  const { data: updated, error: updateErr } = await (supabase
    .from('assignments') as any)
    .update(updatePayload)
    .eq('id', id)
    .select(`
      *,
      assignee:profiles!assignments_assigned_to_fkey(id, full_name, display_name_kn, avatar_url, role),
      creator:profiles!assignments_created_by_fkey(id, full_name, display_name_kn)
    `)
    .single();

  if (updateErr) {
    throw new Error(`Failed to update assignment: ${updateErr.message}`);
  }

  // If reassigned to a new user, dispatch notification
  if (input.assigned_to && input.assigned_to !== existing.assigned_to) {
    try {
      await admin.from('notifications').insert({
        user_id: input.assigned_to,
        type: 'assignment_new',
        channel: 'staff',
        title_kn: 'ಸುದ್ದಿ ನಿಯೋಜನೆ ಮರುಹಂಚಿಕೆ',
        title_en: 'Reassigned Story Assignment',
        body_kn: updated.title,
        body_en: updated.title,
        data: {
          assignment_id: id,
          priority: updated.priority,
          deadline: updated.deadline,
        },
      });
    } catch {
      // Non-blocking notification dispatch
    }
  }

  // Audit log
  try {
    await admin.from('audit_log').insert({
      event_type: 'ASSIGNMENT_UPDATED',
      entity_type: 'assignment',
      entity_id: id,
      actor_id: staff.user.id,
      old_data: existing,
      new_data: updated,
    });
  } catch {
    // Non-blocking audit log
  }

  return updated;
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

/**
 * Deletes or cancels a story assignment (Level 2 Editor or Level 3 Chief Editor).
 * Unlinks any connected article and records an audit log.
 */
export async function deleteAssignmentAction(id: string) {
  const staff = await requireStaffUser();

  if (staff.role === ROLES.REPORTER) {
    throw new Error('Unauthorized: Reporters cannot delete newsroom assignments');
  }

  const supabase = await createClient();
  const admin = createAdminClient();

  const { data: existingData, error: fetchErr } = await (supabase
    .from('assignments') as any)
    .select('id, title, assigned_to, article_id, status')
    .eq('id', id)
    .single();

  const existing = existingData as any;

  if (fetchErr || !existing) {
    throw new Error('Assignment not found');
  }

  // Unlink article if linked
  if (existing.article_id) {
    try {
      await admin
        .from('assignments')
        .update({ article_id: null })
        .eq('id', id);
    } catch {
      // Non-blocking
    }
  }

  const { error: deleteErr } = await admin
    .from('assignments')
    .delete()
    .eq('id', id);

  if (deleteErr) {
    throw new Error(`Failed to delete assignment: ${deleteErr.message}`);
  }

  // Audit log
  try {
    await admin.from('audit_log').insert({
      event_type: 'ASSIGNMENT_DELETED',
      entity_type: 'assignment',
      entity_id: id,
      actor_id: staff.user.id,
      old_data: existing,
    });
  } catch {
    // Non-blocking audit log
  }

  return { success: true };
}
