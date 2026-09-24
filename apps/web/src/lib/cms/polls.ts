'use server';

import { createClient } from '@/lib/supabase/server';
import { requireStaffUser, type AuthenticatedStaff } from './auth';
import { PERMISSIONS, ROLES } from '@vartha/shared';
import { revalidatePath } from 'next/cache';
import { safeRevalidateTag } from '@/lib/cache';

export type PollStatus =
  | 'draft'
  | 'scheduled'
  | 'active'
  | 'published'
  | 'closed'
  | 'archived'
  | 'deleted';

export interface AdminPollOption {
  id?: string;
  poll_id?: string;
  label_kn: string;
  label_en?: string | null;
  sort_order: number;
  vote_count?: number;
  is_active?: boolean;
}

export interface AdminPoll {
  id: string;
  question_kn: string;
  question_en: string | null;
  description_kn: string | null;
  description_en: string | null;
  status: PollStatus;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  total_votes: number;
  show_results_before_vote: boolean;
  show_results_after_vote: boolean;
  allows_multiple: boolean;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  creator?: {
    id: string;
    full_name: string;
    email: string;
  } | null;
  options?: AdminPollOption[];
}

export interface SavePollInput {
  id?: string;
  question_kn: string;
  question_en?: string | null;
  description_kn?: string | null;
  description_en?: string | null;
  status?: PollStatus;
  is_active?: boolean;
  starts_at?: string | null;
  ends_at?: string | null;
  show_results_before_vote?: boolean;
  show_results_after_vote?: boolean;
  allows_multiple?: boolean;
  options: Array<{
    id?: string;
    label_kn: string;
    label_en?: string | null;
    sort_order: number;
    is_active?: boolean;
  }>;
}

export interface AdminPollFilter {
  search?: string;
  status?: PollStatus | 'all';
  isActive?: boolean | 'all';
  page?: number;
  limit?: number;
}

export interface PollResultsOption {
  option_id: string;
  text_kn: string;
  text_en: string | null;
  vote_count: number;
  percentage: number;
}

export interface PollResultsData {
  poll_id: string;
  question_kn: string;
  question_en: string | null;
  status: string;
  is_active: boolean;
  total_votes: number;
  starts_at: string | null;
  ends_at: string | null;
  results_hidden?: boolean;
  options: PollResultsOption[];
}

/**
 * Ensures the authenticated staff member has permission to view polls.
 */
export async function requirePollViewAccess(): Promise<AuthenticatedStaff> {
  const staff = await requireStaffUser();
  const hasAccess =
    staff.role === ROLES.CHIEF_EDITOR ||
    staff.hasPermission(PERMISSIONS.POLL_VIEW) ||
    staff.hasPermission(PERMISSIONS.POLL_MANAGE) ||
    staff.hasPermission(PERMISSIONS.POLL_CREATE) ||
    staff.hasPermission(PERMISSIONS.POLL_EDIT);

  if (!hasAccess) {
    throw new Error('Unauthorized: You do not have permission to view polls');
  }

  return staff;
}

/**
 * Ensures the authenticated staff member has permission to manage polls.
 */
export async function requirePollManageAccess(): Promise<AuthenticatedStaff> {
  const staff = await requireStaffUser();
  const hasAccess =
    staff.role === ROLES.CHIEF_EDITOR ||
    staff.hasPermission(PERMISSIONS.POLL_MANAGE);

  if (!hasAccess) {
    throw new Error('Unauthorized: Poll management requires Chief Editor permissions');
  }

  return staff;
}

/**
 * Lists polls for the admin control center with search and filtering.
 */
export async function listAdminPollsAction(filters: AdminPollFilter = {}): Promise<{
  polls: AdminPoll[];
  total: number;
}> {
  await requirePollViewAccess();
  const supabase = await createClient();
  const sb = supabase as any;

  let query = sb
    .from('polls')
    .select(`
      *,
      creator:profiles!polls_created_by_fkey(id, full_name, email),
      options:poll_options(*)
    `, { count: 'exact' });

  // Exclude soft-deleted by default unless explicitly filtered for 'deleted'
  if (filters.status === 'deleted') {
    query = query.not('deleted_at', 'is', null);
  } else {
    query = query.is('deleted_at', null);
    if (filters.status && filters.status !== 'all') {
      query = query.eq('status', filters.status);
    }
  }

  if (filters.isActive !== undefined && filters.isActive !== 'all') {
    query = query.eq('is_active', Boolean(filters.isActive));
  }

  if (filters.search && filters.search.trim()) {
    const term = `%${filters.search.trim()}%`;
    query = query.or(`question_kn.ilike.${term},question_en.ilike.${term},description_kn.ilike.${term}`);
  }

  query = query.order('created_at', { ascending: false });

  const page = filters.page || 1;
  const limit = filters.limit || 20;
  const offset = (page - 1) * limit;
  query = query.range(offset, offset + limit - 1);

  const { data, error, count } = await query;

  if (error) {
    throw new Error(`Failed to load polls: ${error.message}`);
  }

  return {
    polls: (data || []) as unknown as AdminPoll[],
    total: count || 0,
  };
}

/**
 * Fetches a single poll with all options for editing.
 */
export async function getAdminPollByIdAction(id: string): Promise<AdminPoll> {
  await requirePollViewAccess();
  const supabase = await createClient();
  const sb = supabase as any;

  const { data, error } = await sb
    .from('polls')
    .select(`
      *,
      creator:profiles!polls_created_by_fkey(id, full_name, email),
      options:poll_options(*)
    `)
    .eq('id', id)
    .single();

  if (error || !data) {
    throw new Error(`Poll not found: ${error?.message || 'Access denied'}`);
  }

  // Sort options by sort_order
  if (data.options && Array.isArray(data.options)) {
    data.options.sort((a: any, b: any) => (a.sort_order || 0) - (b.sort_order || 0));
  }

  return data as unknown as AdminPoll;
}

/**
 * Creates or updates a poll with comprehensive server-side validation.
 */
export async function savePollAction(input: SavePollInput): Promise<AdminPoll> {
  const staff = await requireStaffUser();

  // Permission checks
  if (input.id) {
    const canEdit =
      staff.role === ROLES.CHIEF_EDITOR ||
      staff.hasPermission(PERMISSIONS.POLL_EDIT) ||
      staff.hasPermission(PERMISSIONS.POLL_MANAGE);
    if (!canEdit) {
      throw new Error('Unauthorized: Missing permission to edit polls');
    }
  } else {
    const canCreate =
      staff.role === ROLES.CHIEF_EDITOR ||
      staff.hasPermission(PERMISSIONS.POLL_CREATE) ||
      staff.hasPermission(PERMISSIONS.POLL_MANAGE);
    if (!canCreate) {
      throw new Error('Unauthorized: Missing permission to create polls');
    }
  }

  // Validation
  if (!input.question_kn || !input.question_kn.trim()) {
    throw new Error('Poll question in Kannada is required');
  }

  if (!input.options || input.options.length < 2) {
    throw new Error('A minimum of 2 poll options is required');
  }

  for (let i = 0; i < input.options.length; i++) {
    const opt = input.options[i];
    if (!opt.label_kn || !opt.label_kn.trim()) {
      throw new Error(`Option ${i + 1} requires a Kannada label`);
    }
  }

  // Date window validation
  if (input.starts_at && input.ends_at) {
    const start = new Date(input.starts_at).getTime();
    const end = new Date(input.ends_at).getTime();
    if (end <= start) {
      throw new Error('Poll end date must be after the start date');
    }
  }

  // Activation requirement validation
  if (input.is_active) {
    const canActivate =
      staff.role === ROLES.CHIEF_EDITOR ||
      staff.hasPermission(PERMISSIONS.POLL_ACTIVATE) ||
      staff.hasPermission(PERMISSIONS.POLL_MANAGE);
    if (!canActivate) {
      throw new Error('Unauthorized: Missing permission to activate polls');
    }
  }

  const supabase = await createClient();
  const sb = supabase as any;

  let pollId = input.id;

  if (pollId) {
    // Check existing poll state
    const { data: existing, error: checkErr } = await sb
      .from('polls')
      .select('id, status, deleted_at')
      .eq('id', pollId)
      .single();

    if (checkErr || !existing) {
      throw new Error('Poll not found');
    }

    if (existing.deleted_at) {
      throw new Error('Cannot edit a deleted poll');
    }

    // Update poll
    const { error: updateErr } = await sb
      .from('polls')
      .update({
        question_kn: input.question_kn.trim(),
        question_en: input.question_en?.trim() || null,
        description_kn: input.description_kn?.trim() || null,
        description_en: input.description_en?.trim() || null,
        status: input.status || (input.is_active ? 'active' : 'draft'),
        is_active: Boolean(input.is_active),
        starts_at: input.starts_at || null,
        ends_at: input.ends_at || null,
        show_results_before_vote: Boolean(input.show_results_before_vote),
        show_results_after_vote: input.show_results_after_vote !== false,
        allows_multiple: Boolean(input.allows_multiple),
        updated_by: staff.user.id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', pollId);

    if (updateErr) {
      throw new Error(`Failed to update poll: ${updateErr.message}`);
    }
  } else {
    // Insert new poll
    const { data: newPoll, error: insertErr } = await sb
      .from('polls')
      .insert({
        question_kn: input.question_kn.trim(),
        question_en: input.question_en?.trim() || null,
        description_kn: input.description_kn?.trim() || null,
        description_en: input.description_en?.trim() || null,
        status: input.status || (input.is_active ? 'active' : 'draft'),
        is_active: Boolean(input.is_active),
        starts_at: input.starts_at || null,
        ends_at: input.ends_at || null,
        show_results_before_vote: Boolean(input.show_results_before_vote),
        show_results_after_vote: input.show_results_after_vote !== false,
        allows_multiple: Boolean(input.allows_multiple),
        created_by: staff.user.id,
        updated_by: staff.user.id,
      })
      .select('id')
      .single();

    if (insertErr || !newPoll) {
      throw new Error(`Failed to create poll: ${insertErr?.message}`);
    }

    pollId = newPoll.id;
  }

  // Synchronize options
  // 1. Fetch current options
  const { data: existingOptions } = await sb
    .from('poll_options')
    .select('id')
    .eq('poll_id', pollId);

  const existingIds = new Set<string>((existingOptions || []).map((o: any) => String(o.id)));
  const incomingIds = new Set<string>(input.options.filter((o) => o.id).map((o) => o.id!));

  // Options to remove
  const idsToDelete = [...existingIds].filter((id) => !incomingIds.has(id));
  if (idsToDelete.length > 0) {
    await sb.from('poll_options').delete().in('id', idsToDelete);
  }

  // Upsert incoming options
  for (let idx = 0; idx < input.options.length; idx++) {
    const opt = input.options[idx];
    const optionPayload = {
      poll_id: pollId,
      label_kn: opt.label_kn.trim(),
      text_kn: opt.label_kn.trim(),
      label_en: opt.label_en?.trim() || null,
      text_en: opt.label_en?.trim() || null,
      sort_order: opt.sort_order ?? idx,
      is_active: opt.is_active !== false,
      updated_at: new Date().toISOString(),
    };

    if (opt.id && existingIds.has(opt.id)) {
      await sb
        .from('poll_options')
        .update(optionPayload)
        .eq('id', opt.id);
    } else {
      await sb
        .from('poll_options')
        .insert({
          ...optionPayload,
          vote_count: 0,
        });
    }
  }

  revalidatePath('/admin/polls');
  safeRevalidateTag('polls');
  return getAdminPollByIdAction(pollId!);
}

/**
 * Updates poll lifecycle status (e.g. activate, close, archive).
 */
export async function updatePollStatusAction(
  id: string,
  newStatus: PollStatus
): Promise<AdminPoll> {
  const staff = await requireStaffUser();

  // Permission authorization based on target status
  if (newStatus === 'active') {
    const canActivate =
      staff.role === ROLES.CHIEF_EDITOR ||
      staff.hasPermission(PERMISSIONS.POLL_ACTIVATE) ||
      staff.hasPermission(PERMISSIONS.POLL_MANAGE);
    if (!canActivate) {
      throw new Error('Unauthorized: Missing permission to activate poll');
    }
  } else if (newStatus === 'closed') {
    const canClose =
      staff.role === ROLES.CHIEF_EDITOR ||
      staff.hasPermission(PERMISSIONS.POLL_CLOSE) ||
      staff.hasPermission(PERMISSIONS.POLL_MANAGE);
    if (!canClose) {
      throw new Error('Unauthorized: Missing permission to close poll');
    }
  } else {
    const canManage =
      staff.role === ROLES.CHIEF_EDITOR ||
      staff.hasPermission(PERMISSIONS.POLL_MANAGE);
    if (!canManage) {
      throw new Error('Unauthorized: Status change requires Chief Editor permission');
    }
  }

  const supabase = await createClient();
  const sb = supabase as any;

  // Check existing poll state to prevent modifying deleted polls
  const { data: existing, error: checkErr } = await sb
    .from('polls')
    .select('id, deleted_at')
    .eq('id', id)
    .single();

  if (checkErr || !existing) {
    throw new Error('Poll not found');
  }

  if (existing.deleted_at) {
    throw new Error('Cannot update status of a deleted poll');
  }

  const updateData: Record<string, any> = {
    status: newStatus,
    updated_by: staff.user.id,
    updated_at: new Date().toISOString(),
  };

  if (newStatus === 'active') {
    updateData.is_active = true;
  } else if (newStatus === 'closed' || newStatus === 'archived' || newStatus === 'deleted') {
    updateData.is_active = false;
  }

  const { error } = await sb
    .from('polls')
    .update(updateData)
    .eq('id', id);

  if (error) {
    throw new Error(`Failed to update poll status: ${error.message}`);
  }

  revalidatePath('/admin/polls');
  safeRevalidateTag('polls');
  return getAdminPollByIdAction(id);
}

/**
 * Soft-deletes a poll.
 */
export async function deletePollAction(id: string): Promise<void> {
  const staff = await requireStaffUser();

  const canDelete =
    staff.role === ROLES.CHIEF_EDITOR ||
    staff.hasPermission(PERMISSIONS.POLL_DELETE) ||
    staff.hasPermission(PERMISSIONS.POLL_MANAGE);

  if (!canDelete) {
    throw new Error('Unauthorized: Missing permission to delete polls');
  }

  const supabase = await createClient();
  const sb = supabase as any;

  const { error } = await sb
    .from('polls')
    .update({
      deleted_at: new Date().toISOString(),
      status: 'deleted',
      is_active: false,
      updated_by: staff.user.id,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);

  if (error) {
    throw new Error(`Failed to delete poll: ${error.message}`);
  }

  revalidatePath('/admin/polls');
  safeRevalidateTag('polls');
}



/**
 * Retrieves aggregate poll results strictly through get_poll_results RPC.
 * Never queries raw poll_votes.
 */
export async function getAdminPollResultsAction(pollId: string): Promise<PollResultsData> {
  const staff = await requireStaffUser();

  const canViewResults =
    staff.role === ROLES.CHIEF_EDITOR ||
    staff.hasPermission(PERMISSIONS.POLL_RESULTS) ||
    staff.hasPermission(PERMISSIONS.POLL_MANAGE) ||
    staff.hasPermission(PERMISSIONS.POLL_VIEW);

  if (!canViewResults) {
    throw new Error('Unauthorized: Missing permission to view poll results');
  }

  const supabase = await createClient();
  const sb = supabase as any;

  const { data, error } = await sb.rpc('get_poll_results', {
    p_poll_id: pollId,
  });

  if (error) {
    throw new Error(`Failed to load poll results: ${error.message}`);
  }

  if (!data) {
    throw new Error('Poll results not found or unavailable');
  }

  return data as unknown as PollResultsData;
}
