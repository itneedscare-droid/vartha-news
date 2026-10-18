'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireStaffUser, type AuthenticatedStaff } from './auth';
import { PERMISSIONS, ROLES } from '@vartha/shared';
import { safeRevalidateTag } from '@/lib/cache';

export interface AdPlacementItem {
  id: string;
  code: string;
  label_kn: string | null;
  label_en: string | null;
  width: number | null;
  height: number | null;
  is_active: boolean;
  max_ads: number;
}

export interface AdStats {
  impressions: number;
  clicks: number;
  ctr: number;
}

export interface AdItem {
  id: string;
  title: string;
  advertiser_name: string | null;
  advertiser_contact: string | null;
  placement: string;
  size_code: string | null;
  image_url: string;
  image_mobile_url: string | null;
  destination_url: string | null;
  alt_text: string | null;
  is_active: boolean;
  priority: number;
  start_date: string | null;
  end_date: string | null;
  internal_notes: string | null;
  deleted_at: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
  impressions_count: number;
  clicks_count: number;
  ctr: number;
}

export interface AdSummaryMetrics {
  totalAds: number;
  activeAds: number;
  scheduledAds: number;
  expiredAds: number;
  inactiveAds: number;
  deletedAds: number;
  totalImpressions: number;
  totalClicks: number;
  overallCtr: number;
}

export interface CreateAdInput {
  title: string;
  advertiser_name: string;
  advertiser_contact?: string | null;
  placement: string;
  size_code?: string | null;
  image_url: string;
  image_mobile_url?: string | null;
  destination_url?: string | null;
  alt_text?: string | null;
  is_active?: boolean;
  priority?: number;
  start_date?: string | null;
  end_date?: string | null;
  internal_notes?: string | null;
}

export interface UpdateAdInput extends Partial<CreateAdInput> {
  id: string;
}

export interface AdFilterParams {
  status?: 'all' | 'active' | 'inactive' | 'scheduled' | 'expired' | 'deleted';
  placement?: string;
  search?: string;
}

import { validateDestinationUrl, validateAdSchedule } from '../ads/validation';

/**
 * Server-side guard: Ensures the user is an active staff member with ad management or analytics permissions.
 * L1 (Reporter) and L2 (Editor) without ad permissions are strictly denied.
 */
export async function requireAdAccess(): Promise<AuthenticatedStaff> {
  const staff = await requireStaffUser();

  const hasAccess =
    staff.role === ROLES.CHIEF_EDITOR ||
    staff.hasPermission(PERMISSIONS.AD_CREATE) ||
    staff.hasPermission(PERMISSIONS.AD_EDIT) ||
    staff.hasPermission(PERMISSIONS.AD_DELETE) ||
    staff.hasPermission(PERMISSIONS.AD_ACTIVATE) ||
    staff.hasPermission(PERMISSIONS.AD_DEACTIVATE) ||
    staff.hasPermission(PERMISSIONS.ANALYTICS_VIEW);

  if (!hasAccess) {
    throw new Error('Unauthorized: Missing advertisement management permissions');
  }

  return staff;
}

/**
 * Lists all active placements defined in ad_placements table.
 */
export async function listAdPlacementsAction(): Promise<AdPlacementItem[]> {
  await requireAdAccess();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('ad_placements')
    .select('*')
    .order('code', { ascending: true });

  if (error) {
    throw new Error(`Failed to list ad placements: ${error.message}`);
  }

  return (data || []) as AdPlacementItem[];
}

/**
 * Lists advertisements with optional filtering and computed true stats.
 */
export async function listAdminAdsAction(filters: AdFilterParams = {}): Promise<AdItem[]> {
  await requireAdAccess();
  const supabase = await createClient();
  const nowIso = new Date().toISOString();

  let query = supabase.from('advertisements').select('*');

  // Status filtering
  if (filters.status === 'deleted') {
    query = query.not('deleted_at', 'is', null);
  } else {
    // Non-deleted ads by default
    query = query.is('deleted_at', null);

    if (filters.status === 'active') {
      query = query
        .eq('is_active', true)
        .or(`start_date.is.null,start_date.lte.${nowIso}`)
        .or(`end_date.is.null,end_date.gte.${nowIso}`);
    } else if (filters.status === 'inactive') {
      query = query.eq('is_active', false);
    } else if (filters.status === 'scheduled') {
      query = query.gt('start_date', nowIso);
    } else if (filters.status === 'expired') {
      query = query.lt('end_date', nowIso);
    }
  }

  // Placement filter
  if (filters.placement && filters.placement !== 'all') {
    query = query.eq('placement', filters.placement);
  }

  // Search filter
  if (filters.search && filters.search.trim()) {
    const s = filters.search.trim();
    query = query.or(`title.ilike.%${s}%,advertiser_name.ilike.%${s}%`);
  }

  query = query.order('priority', { ascending: false }).order('created_at', { ascending: false });

  const { data: ads, error } = await (query as any);

  if (error) {
    throw new Error(`Failed to list advertisements: ${error.message}`);
  }

  const adsList = (ads || []) as any[];
  if (adsList.length === 0) {
    return [];
  }

  // Fetch true impression & click counts for returned ads
  const adIds = adsList.map((a) => a.id);

  // Impressions counts
  const { data: impData } = await (supabase.from('ad_impressions') as any)
    .select('ad_id')
    .in('ad_id', adIds);

  const impList = (impData || []) as Array<{ ad_id: string }>;
  const impMap = new Map<string, number>();
  for (const row of impList) {
    impMap.set(row.ad_id, (impMap.get(row.ad_id) || 0) + 1);
  }

  // Clicks counts
  const { data: clickData } = await (supabase.from('ad_clicks') as any)
    .select('ad_id')
    .in('ad_id', adIds);

  const clickList = (clickData || []) as Array<{ ad_id: string }>;
  const clickMap = new Map<string, number>();
  for (const row of clickList) {
    clickMap.set(row.ad_id, (clickMap.get(row.ad_id) || 0) + 1);
  }

  return adsList.map((ad) => {
    const impressions = impMap.get(ad.id) || 0;
    const clicks = clickMap.get(ad.id) || 0;
    const ctr = impressions > 0 ? Number(((clicks / impressions) * 100).toFixed(2)) : 0;

    return {
      ...ad,
      impressions_count: impressions,
      clicks_count: clicks,
      ctr,
    };
  });
}

/**
 * Calculates summary metrics for the advertisement dashboard.
 * Real numbers from DB; no fabrication.
 */
export async function getAdminAdsSummaryAction(): Promise<AdSummaryMetrics> {
  await requireAdAccess();
  const supabase = await createClient();
  const now = new Date().getTime();

  // Fetch all ads (including soft-deleted)
  const { data: allAds, error: adsError } = await (supabase.from('advertisements') as any)
    .select('id, is_active, start_date, end_date, deleted_at');

  if (adsError) {
    throw new Error(`Failed to query ads summary: ${adsError.message}`);
  }

  const adRows = (allAds || []) as Array<{
    id: string;
    is_active: boolean;
    start_date: string | null;
    end_date: string | null;
    deleted_at: string | null;
  }>;

  let totalAds = 0;
  let activeAds = 0;
  let scheduledAds = 0;
  let expiredAds = 0;
  let inactiveAds = 0;
  let deletedAds = 0;

  for (const ad of adRows) {
    if (ad.deleted_at) {
      deletedAds++;
      continue;
    }

    totalAds++;

    const start = ad.start_date ? new Date(ad.start_date).getTime() : null;
    const end = ad.end_date ? new Date(ad.end_date).getTime() : null;

    if (start && start > now) {
      scheduledAds++;
    } else if (end && end < now) {
      expiredAds++;
    }

    if (ad.is_active) {
      const isCurrentlyRunning = (!start || start <= now) && (!end || end >= now);
      if (isCurrentlyRunning) {
        activeAds++;
      }
    } else {
      inactiveAds++;
    }
  }

  // Count total impressions
  const { count: totalImpressionsCount } = await supabase
    .from('ad_impressions')
    .select('*', { count: 'exact', head: true });

  // Count total clicks
  const { count: totalClicksCount } = await supabase
    .from('ad_clicks')
    .select('*', { count: 'exact', head: true });

  const totalImpressions = totalImpressionsCount || 0;
  const totalClicks = totalClicksCount || 0;
  const overallCtr =
    totalImpressions > 0 ? Number(((totalClicks / totalImpressions) * 100).toFixed(2)) : 0;

  return {
    totalAds,
    activeAds,
    scheduledAds,
    expiredAds,
    inactiveAds,
    deletedAds,
    totalImpressions,
    totalClicks,
    overallCtr,
  };
}

/**
 * Retrieves a single ad by ID along with its true stats and audit history.
 */
export async function getAdByIdAction(id: string): Promise<{
  ad: AdItem;
  auditHistory: Array<{
    id: string;
    event_type: string;
    created_at: string;
    actor_id: string | null;
    old_data: any;
    new_data: any;
  }>;
}> {
  await requireAdAccess();
  const supabase = await createClient();

  const { data: ad, error } = await supabase
    .from('advertisements')
    .select('*')
    .eq('id', id)
    .single();

  if (error || !ad) {
    throw new Error(`Advertisement not found: ${error?.message || id}`);
  }

  // Impressions count
  const { count: impCount } = await supabase
    .from('ad_impressions')
    .select('*', { count: 'exact', head: true })
    .eq('ad_id', id);

  // Clicks count
  const { count: clickCount } = await supabase
    .from('ad_clicks')
    .select('*', { count: 'exact', head: true })
    .eq('ad_id', id);

  const impressions_count = impCount || 0;
  const clicks_count = clickCount || 0;
  const ctr = impressions_count > 0 ? Number(((clicks_count / impressions_count) * 100).toFixed(2)) : 0;

  // Audit history
  const { data: auditData } = await supabase
    .from('audit_log')
    .select('id, event_type, created_at, actor_id, old_data, new_data')
    .eq('entity_type', 'advertisements')
    .eq('entity_id', id)
    .order('created_at', { ascending: false })
    .limit(20);

  return {
    ad: {
      ...(ad as any),
      impressions_count,
      clicks_count,
      ctr,
    },
    auditHistory: auditData || [],
  };
}

/**
 * Creates a new advertisement.
 * Enforces 'ad.create' permission.
 */
export async function createAdAction(input: CreateAdInput): Promise<AdItem> {
  const staff = await requireStaffUser();
  if (staff.role !== ROLES.CHIEF_EDITOR && !staff.hasPermission(PERMISSIONS.AD_CREATE)) {
    throw new Error('Unauthorized: Missing ad creation permission');
  }

  if (!input.title || !input.title.trim()) {
    throw new Error('Ad title is required');
  }

  if (!input.advertiser_name || !input.advertiser_name.trim()) {
    throw new Error('Advertiser name is required');
  }

  if (!input.image_url || !input.image_url.trim()) {
    throw new Error('Ad banner image URL is required');
  }

  if (!input.placement || !input.placement.trim()) {
    throw new Error('Ad placement is required');
  }

  const urlCheck = validateDestinationUrl(input.destination_url);
  if (!urlCheck.valid) {
    throw new Error(urlCheck.error || 'Invalid destination URL');
  }

  const schedCheck = validateAdSchedule(input.start_date, input.end_date);
  if (!schedCheck.valid) {
    throw new Error(schedCheck.error || 'Invalid schedule dates');
  }

  const supabase = await createClient();

  // Verify placement exists in ad_placements
  const { data: placementExists } = await supabase
    .from('ad_placements')
    .select('code, width, height')
    .eq('code', input.placement.trim())
    .maybeSingle();

  if (!placementExists) {
    throw new Error(`Invalid placement code: '${input.placement}' does not exist`);
  }

  const defaultSize = (placementExists as any)?.width && (placementExists as any)?.height
    ? `${(placementExists as any).width}x${(placementExists as any).height}`
    : null;

  const payload = {
    title: input.title.trim(),
    advertiser_name: input.advertiser_name.trim(),
    advertiser_contact: input.advertiser_contact?.trim() || null,
    placement: input.placement.trim(),
    size_code: input.size_code?.trim() || defaultSize,
    image_url: input.image_url.trim(),
    image_mobile_url: input.image_mobile_url?.trim() || null,
    destination_url: input.destination_url?.trim() || null,
    alt_text: input.alt_text?.trim() || null,
    is_active: input.is_active ?? false,
    priority: typeof input.priority === 'number' ? Math.max(0, Math.floor(input.priority)) : 0,
    start_date: input.start_date && !isNaN(Date.parse(input.start_date)) ? new Date(input.start_date).toISOString() : null,
    end_date: input.end_date && !isNaN(Date.parse(input.end_date)) ? new Date(input.end_date).toISOString() : null,
    internal_notes: input.internal_notes?.trim() || null,
    created_by: staff.user.id,
  };

  const { data, error } = await (supabase.from('advertisements') as any)
    .insert(payload)
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to create advertisement: ${error.message}`);
  }

  safeRevalidateTag('ads');
  if (input.placement) {
    safeRevalidateTag(`ad:${input.placement.trim()}`);
  }

  return {
    ...(data as any),
    impressions_count: 0,
    clicks_count: 0,
    ctr: 0,
  };
}

/**
 * Updates an existing advertisement.
 * Enforces 'ad.edit' permission.
 */
export async function updateAdAction(input: UpdateAdInput): Promise<AdItem> {
  const staff = await requireStaffUser();
  if (staff.role !== ROLES.CHIEF_EDITOR && !staff.hasPermission(PERMISSIONS.AD_EDIT)) {
    throw new Error('Unauthorized: Missing ad edit permission');
  }

  if (!input.id) {
    throw new Error('Ad ID is required for update');
  }

  const updateFields: Record<string, any> = {
    updated_by: staff.user.id,
    updated_at: new Date().toISOString(),
  };

  if (input.title !== undefined) {
    if (!input.title.trim()) throw new Error('Ad title cannot be empty');
    updateFields.title = input.title.trim();
  }

  if (input.advertiser_name !== undefined) {
    if (!input.advertiser_name.trim()) throw new Error('Advertiser name cannot be empty');
    updateFields.advertiser_name = input.advertiser_name.trim();
  }

  if (input.advertiser_contact !== undefined) {
    updateFields.advertiser_contact = input.advertiser_contact?.trim() || null;
  }

  if (input.placement !== undefined) {
    if (!input.placement.trim()) throw new Error('Placement cannot be empty');
    updateFields.placement = input.placement.trim();
  }

  if (input.size_code !== undefined) {
    updateFields.size_code = input.size_code?.trim() || null;
  }

  if (input.image_url !== undefined) {
    if (!input.image_url.trim()) throw new Error('Image URL cannot be empty');
    updateFields.image_url = input.image_url.trim();
  }

  if (input.image_mobile_url !== undefined) {
    updateFields.image_mobile_url = input.image_mobile_url?.trim() || null;
  }

  if (input.destination_url !== undefined) {
    const urlCheck = validateDestinationUrl(input.destination_url);
    if (!urlCheck.valid) {
      throw new Error(urlCheck.error || 'Invalid destination URL');
    }
    updateFields.destination_url = input.destination_url?.trim() || null;
  }

  if (input.alt_text !== undefined) {
    updateFields.alt_text = input.alt_text?.trim() || null;
  }

  if (input.is_active !== undefined) {
    updateFields.is_active = Boolean(input.is_active);
  }

  if (input.priority !== undefined) {
    updateFields.priority = Math.max(0, Math.floor(Number(input.priority) || 0));
  }

  if (input.start_date !== undefined || input.end_date !== undefined) {
    const schedCheck = validateAdSchedule(input.start_date, input.end_date);
    if (!schedCheck.valid) {
      throw new Error(schedCheck.error || 'Invalid schedule dates');
    }
    if (input.start_date !== undefined) {
      updateFields.start_date = input.start_date ? new Date(input.start_date).toISOString() : null;
    }
    if (input.end_date !== undefined) {
      updateFields.end_date = input.end_date ? new Date(input.end_date).toISOString() : null;
    }
  }

  if (input.internal_notes !== undefined) {
    updateFields.internal_notes = input.internal_notes?.trim() || null;
  }

  const supabase = await createClient();

  const { data, error } = await (supabase.from('advertisements') as any)
    .update(updateFields)
    .eq('id', input.id)
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to update advertisement: ${error.message}`);
  }

  // Get current stats
  const { count: impCount } = await supabase
    .from('ad_impressions')
    .select('*', { count: 'exact', head: true })
    .eq('ad_id', input.id);

  const { count: clickCount } = await supabase
    .from('ad_clicks')
    .select('*', { count: 'exact', head: true })
    .eq('ad_id', input.id);

  const impressions_count = impCount || 0;
  const clicks_count = clickCount || 0;
  const ctr = impressions_count > 0 ? Number(((clicks_count / impressions_count) * 100).toFixed(2)) : 0;

  safeRevalidateTag('ads');
  if (input.placement) {
    safeRevalidateTag(`ad:${input.placement.trim()}`);
  }

  return {
    ...(data as any),
    impressions_count,
    clicks_count,
    ctr,
  };
}

/**
 * Toggles an advertisement's active state.
 * Enforces 'ad.activate' / 'ad.deactivate' permissions.
 */
export async function toggleAdActiveAction(id: string, isActive: boolean): Promise<{ success: boolean; is_active: boolean }> {
  const staff = await requireStaffUser();

  if (isActive) {
    if (staff.role !== ROLES.CHIEF_EDITOR && !staff.hasPermission(PERMISSIONS.AD_ACTIVATE)) {
      throw new Error('Unauthorized: Missing ad activation permission');
    }
  } else {
    if (staff.role !== ROLES.CHIEF_EDITOR && !staff.hasPermission(PERMISSIONS.AD_DEACTIVATE)) {
      throw new Error('Unauthorized: Missing ad deactivation permission');
    }
  }

  const supabase = await createClient();

  const { error } = await (supabase.from('advertisements') as any)
    .update({
      is_active: isActive,
      updated_by: staff.user.id,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);

  if (error) {
    throw new Error(`Failed to toggle ad status: ${error.message}`);
  }

  safeRevalidateTag('ads');

  return { success: true, is_active: isActive };
}

/**
 * Soft-deletes an advertisement.
 * Enforces 'ad.delete' permission.
 */
export async function deleteAdAction(id: string): Promise<{ success: boolean }> {
  const staff = await requireStaffUser();
  if (staff.role !== ROLES.CHIEF_EDITOR && !staff.hasPermission(PERMISSIONS.AD_DELETE)) {
    throw new Error('Unauthorized: Missing ad delete permission');
  }

  const supabase = await createClient();

  const { error } = await (supabase.from('advertisements') as any)
    .update({
      deleted_at: new Date().toISOString(),
      is_active: false,
      updated_by: staff.user.id,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);

  if (error) {
    throw new Error(`Failed to delete advertisement: ${error.message}`);
  }

  safeRevalidateTag('ads');

  return { success: true };
}

/**
 * Restores a soft-deleted advertisement.
 * Enforces 'ad.edit' or 'ad.delete' permission.
 */
export async function restoreAdAction(id: string): Promise<{ success: boolean }> {
  const staff = await requireStaffUser();
  if (
    staff.role !== ROLES.CHIEF_EDITOR &&
    !staff.hasPermission(PERMISSIONS.AD_EDIT) &&
    !staff.hasPermission(PERMISSIONS.AD_DELETE)
  ) {
    throw new Error('Unauthorized: Missing permission to restore advertisement');
  }

  const supabase = await createClient();

  const { error } = await (supabase.from('advertisements') as any)
    .update({
      deleted_at: null,
      updated_by: staff.user.id,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);

  if (error) {
    throw new Error(`Failed to restore advertisement: ${error.message}`);
  }

  safeRevalidateTag('ads');

  return { success: true };
}

/**
 * Permanently hard-deletes an ad (only allowed if already soft-deleted).
 * Enforces 'ad.delete' permission.
 */
export async function permanentDeleteAdAction(id: string): Promise<{ success: boolean }> {
  const staff = await requireStaffUser();
  if (staff.role !== ROLES.CHIEF_EDITOR && !staff.hasPermission(PERMISSIONS.AD_DELETE)) {
    throw new Error('Unauthorized: Missing permission to permanently delete advertisement');
  }

  const supabase = await createClient();

  const { error } = await supabase
    .from('advertisements')
    .delete()
    .eq('id', id)
    .not('deleted_at', 'is', null);

  if (error) {
    throw new Error(`Failed to permanently delete advertisement: ${error.message}`);
  }

  safeRevalidateTag('ads');

  return { success: true };
}

/**
 * Uploads an ad banner image to the Supabase storage 'ads' bucket.
 * Max file size: 10MB.
 * Allowed formats: JPEG, PNG, WebP, GIF.
 */
export async function uploadAdBannerAction(formData: FormData): Promise<{ success: boolean; url: string }> {
  const staff = await requireStaffUser();
  if (
    staff.role !== ROLES.CHIEF_EDITOR &&
    !staff.hasPermission(PERMISSIONS.AD_CREATE) &&
    !staff.hasPermission(PERMISSIONS.AD_EDIT)
  ) {
    throw new Error('Unauthorized: Missing ad banner upload permission');
  }

  const file = formData.get('file') as File | null;
  if (!file) {
    throw new Error('No file provided');
  }

  const maxBytes = 10 * 1024 * 1024; // 10MB
  if (file.size > maxBytes) {
    throw new Error('File size exceeds 10MB limit');
  }

  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Invalid file format. Only JPEG, PNG, WebP, and GIF images are permitted');
  }

  const cleanName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
  const storagePath = `banners/${Date.now()}-${cleanName}`;

  const admin = createAdminClient();
  const fileBuffer = await file.arrayBuffer();

  const { error: uploadError } = await admin.storage
    .from('ads')
    .upload(storagePath, fileBuffer, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Banner upload failed: ${uploadError.message}`);
  }

  const { data: publicUrlData } = admin.storage
    .from('ads')
    .getPublicUrl(storagePath);

  if (!publicUrlData?.publicUrl) {
    throw new Error('Failed to obtain public URL for uploaded banner');
  }

  // Register in media table so it appears in Media Library under Advertisement assets
  try {
    await (admin.from('media') as any).insert({
      file_name: cleanName,
      file_type: file.type,
      file_size: file.size,
      media_type: 'image',
      storage_path_original: storagePath,
      storage_path_public: publicUrlData.publicUrl,
      thumbnail_path: publicUrlData.publicUrl,
      caption_en: 'Advertisement Creative',
      caption_kn: 'ಜಾಹೀರಾತು ಕಲಾಕೃತಿ',
      credit: 'Advertisement',
      uploaded_by: staff.user.id,
    });
    safeRevalidateTag('media');
  } catch {
    // Non-blocking for banner upload
  }

  return { success: true, url: publicUrlData.publicUrl };
}
