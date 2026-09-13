'use server';

import { createClient } from '@/lib/supabase/server';
import { requireStaffUser, type AuthenticatedStaff } from './auth';
import { PERMISSIONS, ROLES, type Role } from '@vartha/shared';
import { revalidatePath } from 'next/cache';

export type TipStatus =
  | 'received'
  | 'submitted'
  | 'under_review'
  | 'needs_more_info'
  | 'accepted'
  | 'rejected'
  | 'converted'
  | 'converted_to_draft'
  | 'archived';

export interface TipAttachment {
  id: string;
  file_name: string;
  file_type: string;
  file_size: number | null;
  storage_path: string;
  signed_url?: string | null;
}

export interface AdminTip {
  id: string;
  reference_code: string;
  headline_kn: string | null;
  headline_en: string | null;
  description_kn: string | null;
  description_en: string | null;
  location_text: string | null;
  location_lat: number | null;
  location_lng: number | null;
  is_anonymous: boolean;
  submitter_name: string | null;
  submitter_phone: string | null;
  submitter_email: string | null;
  status: TipStatus;
  urgency?: 'normal' | 'high' | 'urgent' | null;
  category_id?: string | null;
  assigned_to: string | null;
  converted_article_id: string | null;
  admin_notes?: string | null;
  rejection_reason?: string | null;
  source: string;
  submitted_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  category?: {
    id: string;
    name_kn: string;
    name_en: string;
    slug: string;
  } | null;
  assigned_user?: {
    id: string;
    full_name: string;
    email: string;
    role: string;
  } | null;
  reviewer?: {
    id: string;
    full_name: string;
    email: string;
  } | null;
  attachments?: TipAttachment[];
}

export interface AdminTipFilter {
  search?: string;
  status?: TipStatus | 'all';
  urgency?: string | 'all';
  categoryId?: string;
  assignedTo?: string;
  page?: number;
  limit?: number;
}

export interface AssignableStaff {
  id: string;
  full_name: string;
  email: string;
  role: Role;
}

/**
 * Ensures the user has permission to read tips.
 */
export async function requireTipReadAccess(): Promise<AuthenticatedStaff> {
  const staff = await requireStaffUser();
  const hasAccess =
    staff.role === ROLES.CHIEF_EDITOR ||
    staff.hasPermission(PERMISSIONS.TIP_READ) ||
    staff.hasPermission(PERMISSIONS.TIP_REVIEW) ||
    staff.hasPermission(PERMISSIONS.TIP_ASSIGN) ||
    staff.hasPermission(PERMISSIONS.TIP_MANAGE);

  if (!hasAccess) {
    throw new Error('Unauthorized: You do not have permission to access citizen tips');
  }

  return staff;
}

/**
 * Lists citizen tips for the triage dashboard with search, filtering, and privacy redaction.
 */
export async function listAdminTipsAction(filters: AdminTipFilter = {}): Promise<{
  tips: AdminTip[];
  total: number;
}> {
  const staff = await requireTipReadAccess();
  const supabase = await createClient();
  const sb = supabase as any;

  let query = sb
    .from('tips')
    .select(`
      id,
      reference_code,
      headline_kn,
      headline_en,
      description_kn,
      description_en,
      location_text,
      location_lat,
      location_lng,
      is_anonymous,
      status,
      assigned_to,
      converted_article_id,
      source,
      submitted_at,
      created_at,
      assigned_user:profiles!tips_assigned_to_fkey(id, full_name, email, role)
    `, { count: 'exact' });

  // RLS handles visibility, but for non-chief non-reviewers, filter by assigned_to if reporter
  if (staff.role === ROLES.REPORTER && !staff.hasPermission(PERMISSIONS.TIP_MANAGE) && !staff.hasPermission(PERMISSIONS.TIP_REVIEW)) {
    query = query.eq('assigned_to', staff.user.id);
  }

  // Soft deletion filter
  query = query.is('deleted_at', null);

  // Status filter
  if (filters.status && filters.status !== 'all') {
    query = query.eq('status', filters.status);
  }

  // Assigned filter
  if (filters.assignedTo) {
    query = query.eq('assigned_to', filters.assignedTo);
  }

  // Search filter
  if (filters.search && filters.search.trim()) {
    const term = `%${filters.search.trim()}%`;
    query = query.or(`reference_code.ilike.${term},headline_kn.ilike.${term},headline_en.ilike.${term},location_text.ilike.${term}`);
  }

  query = query.order('submitted_at', { ascending: false });

  const page = filters.page || 1;
  const limit = filters.limit || 20;
  const offset = (page - 1) * limit;
  query = query.range(offset, offset + limit - 1);

  const { data, count, error } = await query;

  if (error) {
    throw new Error(`Failed to list tips: ${error.message}`);
  }

  // Sanitize submitter information in list view for privacy protection
  const safeTips = (data || []).map((t: any) => ({
    ...t,
    submitter_name: null,
    submitter_phone: null,
    submitter_email: null,
  })) as AdminTip[];

  return {
    tips: safeTips,
    total: count || 0,
  };
}

/**
 * Fetches full detail for a single tip, including secure signed URLs for attachments.
 */
export async function getAdminTipByIdAction(id: string): Promise<AdminTip> {
  const staff = await requireTipReadAccess();
  const supabase = await createClient();
  const sb = supabase as any;

  const { data: tipData, error } = await sb
    .from('tips')
    .select(`
      *,
      assigned_user:profiles!tips_assigned_to_fkey(id, full_name, email, role),
      reviewer:profiles!tips_reviewed_by_fkey(id, full_name, email)
    `)
    .eq('id', id)
    .single();

  if (error || !tipData) {
    throw new Error(`Tip not found: ${error?.message || 'Access denied'}`);
  }

  // Level 1 Reporter can only view their own assigned tip
  if (staff.role === ROLES.REPORTER && !staff.hasPermission(PERMISSIONS.TIP_MANAGE) && !staff.hasPermission(PERMISSIONS.TIP_REVIEW)) {
    if (tipData.assigned_to !== staff.user.id) {
      throw new Error('Unauthorized: You can only view tips assigned to you');
    }
  }

  // Query attachments from storage.objects under the tip's folder
  const folderPath = `${id}`;
  const { data: fileList } = await supabase.storage
    .from('tip-attachments')
    .list(folderPath, { limit: 20 });

  const attachments: TipAttachment[] = [];

  if (fileList && fileList.length > 0) {
    for (const file of fileList) {
      if (!file.name || file.name === '.emptyFolderPlaceholder') continue;

      const filePath = `${folderPath}/${file.name}`;
      // Generate temporary signed URL (valid for 15 minutes / 900 seconds)
      const { data: signedData } = await supabase.storage
        .from('tip-attachments')
        .createSignedUrl(filePath, 900);

      attachments.push({
        id: file.id || file.name,
        file_name: file.name,
        file_type: file.metadata?.mimetype || 'application/octet-stream',
        file_size: file.metadata?.size || null,
        storage_path: filePath,
        signed_url: signedData?.signedUrl || null,
      });
    }
  }

  // Respect anonymous status: if is_anonymous is true, submitter contact info is scrubbed
  const isAnonymous = Boolean(tipData.is_anonymous);
  const canViewContact =
    !isAnonymous &&
    (staff.role === ROLES.CHIEF_EDITOR ||
      staff.hasPermission(PERMISSIONS.TIP_REVIEW) ||
      staff.hasPermission(PERMISSIONS.TIP_MANAGE));

  return {
    ...tipData,
    submitter_name: canViewContact ? tipData.submitter_name : null,
    submitter_phone: canViewContact ? tipData.submitter_phone : null,
    submitter_email: canViewContact ? tipData.submitter_email : null,
    attachments,
  } as unknown as AdminTip;
}

/**
 * Updates citizen tip status (under_review, needs_more_info, accepted, rejected, archived).
 * Enforces mandatory reason for rejection or needs_more_info.
 */
export async function updateTipStatusAction(
  id: string,
  newStatus: TipStatus,
  reason?: string,
  adminNotes?: string
): Promise<AdminTip> {
  const staff = await requireStaffUser();

  const canReview =
    staff.role === ROLES.CHIEF_EDITOR ||
    staff.hasPermission(PERMISSIONS.TIP_REVIEW) ||
    staff.hasPermission(PERMISSIONS.TIP_MANAGE);

  if (!canReview) {
    throw new Error('Unauthorized: Missing permission to review or change tip status');
  }

  // Validate mandatory reason for rejected and needs_more_info
  if ((newStatus === 'rejected' || newStatus === 'needs_more_info') && (!reason || !reason.trim())) {
    throw new Error(`A clear reason is required when setting status to '${newStatus}'`);
  }

  const supabase = await createClient();
  const sb = supabase as any;

  const updateData: Record<string, any> = {
    status: newStatus,
    reviewed_at: new Date().toISOString(),
    reviewed_by: staff.user.id,
    updated_at: new Date().toISOString(),
  };

  const { error } = await sb
    .from('tips')
    .update(updateData)
    .eq('id', id);

  if (error) {
    throw new Error(`Failed to update tip status: ${error.message}`);
  }

  try {
    await sb.rpc('log_audit_event', {
      p_event_type: 'TIP_STATUS_UPDATED',
      p_entity_type: 'tips',
      p_entity_id: id,
      p_actor_id: staff.user.id,
      p_new_data: { status: newStatus, reason: reason?.trim() || null, admin_notes: adminNotes?.trim() || null },
      p_metadata: { reason: reason?.trim() || null },
    });
  } catch {
    // Non-fatal audit log catch
  }

  revalidatePath('/admin/tips');
  return getAdminTipByIdAction(id);
}

/**
 * Assigns a tip to an active staff member.
 */
export async function assignTipAction(
  id: string,
  assignedToUserId: string | null
): Promise<AdminTip> {
  const staff = await requireStaffUser();

  const canAssign =
    staff.role === ROLES.CHIEF_EDITOR ||
    staff.hasPermission(PERMISSIONS.TIP_ASSIGN) ||
    staff.hasPermission(PERMISSIONS.TIP_MANAGE);

  if (!canAssign) {
    throw new Error('Unauthorized: Missing permission to assign citizen tips');
  }

  const supabase = await createClient();
  const sb = supabase as any;

  // If assigning to a user, verify the target is an active staff profile
  if (assignedToUserId) {
    const { data: targetUser, error: userErr } = await sb
      .from('profiles')
      .select('id, role, is_active')
      .eq('id', assignedToUserId)
      .single();

    if (userErr || !targetUser || !targetUser.is_active) {
      throw new Error('Cannot assign tip: Target staff account is invalid or inactive');
    }

    if (!['reporter', 'editor', 'chief_editor'].includes(targetUser.role)) {
      throw new Error('Cannot assign tip: Target account is not a staff member');
    }
  }

  const { error } = await sb
    .from('tips')
    .update({
      assigned_to: assignedToUserId,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);

  if (error) {
    throw new Error(`Failed to assign tip: ${error.message}`);
  }

  revalidatePath('/admin/tips');
  return getAdminTipByIdAction(id);
}

/**
 * Converts a citizen tip into an unpublished article draft atomically via RPC.
 * Guaranteed:
 * 1. Server-side authorization check (tip.review or tip.manage)
 * 2. Strictly unpublished draft (status = 'draft', published_at = null)
 * 3. Atomic concurrency safety via SELECT ... FOR UPDATE row locking
 * 4. Prevents duplicate articles or orphaned state
 */
export async function convertTipToArticleDraftAction(
  tipId: string
): Promise<{ articleId: string; referenceCode: string }> {
  const staff = await requireStaffUser();

  const canConvert =
    staff.role === ROLES.CHIEF_EDITOR ||
    staff.hasPermission(PERMISSIONS.TIP_REVIEW) ||
    staff.hasPermission(PERMISSIONS.TIP_MANAGE);

  if (!canConvert) {
    throw new Error('Unauthorized: Missing permission to convert tip to article draft');
  }

  const supabase = await createClient();
  const sb = supabase as any;

  const { data, error } = await sb.rpc('convert_tip_to_draft_article', {
    p_tip_id: tipId,
  });

  if (error) {
    throw new Error(`Failed to convert tip to article draft: ${error.message}`);
  }

  revalidatePath('/admin/tips');
  revalidatePath('/admin/articles');

  return {
    articleId: data.article_id,
    referenceCode: data.reference_code,
  };
}

/**
 * Generates a short-lived signed URL for a tip attachment with strict authorization and path validation.
 * Prevents arbitrary bucket access, path traversal, and unauthorized cross-tip inspection.
 */
export async function getTipAttachmentSignedUrlAction(
  tipId: string,
  fileName: string
): Promise<{ signedUrl: string }> {
  const staff = await requireTipReadAccess();

  // Validate tipId format (UUID)
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!tipId || !uuidRegex.test(tipId)) {
    throw new Error('Invalid tip ID format');
  }

  // Sanitize and validate fileName (prevent path traversal: no slashes, no backslashes, no .., valid safe characters)
  if (!fileName || typeof fileName !== 'string') {
    throw new Error('Invalid file name');
  }
  const cleanFileName = fileName.trim();
  if (
    cleanFileName.includes('/') ||
    cleanFileName.includes('\\') ||
    cleanFileName.includes('..') ||
    !/^[a-zA-Z0-9._-]+$/.test(cleanFileName)
  ) {
    throw new Error('Invalid or unsafe file name');
  }

  const supabase = await createClient();
  const sb = supabase as any;

  // Verify tip exists, not deleted, and verify caller access rights
  const { data: tip, error: tipErr } = await sb
    .from('tips')
    .select('id, assigned_to, deleted_at')
    .eq('id', tipId)
    .single();

  if (tipErr || !tip) {
    throw new Error('Tip not found or access denied');
  }

  if (tip.deleted_at) {
    throw new Error('Cannot access attachments for deleted tips');
  }

  // L1 Reporter can only view their own assigned tip attachments
  if (
    staff.role === ROLES.REPORTER &&
    !staff.hasPermission(PERMISSIONS.TIP_MANAGE) &&
    !staff.hasPermission(PERMISSIONS.TIP_REVIEW)
  ) {
    if (tip.assigned_to !== staff.user.id) {
      throw new Error('Unauthorized: You can only access attachments for tips assigned to you');
    }
  }

  // Verify the file actually exists in the tip's directory
  const filePath = `${tipId}/${cleanFileName}`;
  const { data: files, error: listErr } = await supabase.storage
    .from('tip-attachments')
    .list(tipId, { search: cleanFileName });

  const exists = files?.some((f: any) => f.name === cleanFileName);
  if (listErr || !exists) {
    throw new Error('Attachment not found');
  }

  // Generate short-lived signed URL (900 seconds / 15 minutes)
  const { data: signedData, error: signErr } = await supabase.storage
    .from('tip-attachments')
    .createSignedUrl(filePath, 900);

  if (signErr || !signedData?.signedUrl) {
    throw new Error(`Failed to generate signed attachment URL: ${signErr?.message}`);
  }

  return { signedUrl: signedData.signedUrl };
}

/**
 * Lists active staff members available for tip assignment.
 */
export async function listAssignableStaffAction(): Promise<AssignableStaff[]> {
  await requireTipReadAccess();
  const supabase = await createClient();
  const sb = supabase as any;

  const { data, error } = await sb
    .from('profiles')
    .select('id, full_name, email, role')
    .in('role', ['reporter', 'editor', 'chief_editor'])
    .eq('is_active', true)
    .order('full_name', { ascending: true });

  if (error) {
    throw new Error(`Failed to load staff list: ${error.message}`);
  }

  return (data || []) as AssignableStaff[];
}
