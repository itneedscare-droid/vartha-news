'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCurrentStaffUser, requireStaffUser } from './auth';
import { safeRevalidateTag } from '@/lib/cache';
import {
  ROLES,
  PERMISSIONS,
  ARTICLE_STATUSES,
  ARTICLE_TRANSITIONS,
  normalizeSlug,
  calculateReadTime,
  type ArticleStatus,
  type Article,
  type ArticleVersion,
} from '@vartha/shared';

export interface AdminArticleFilter {
  search?: string;
  status?: ArticleStatus | 'all';
  categoryId?: string;
  authorId?: string;
  priority?: string;
  isBreaking?: boolean;
  sortBy?: 'updated_at' | 'breaking';
  page?: number;
  limit?: number;
}

export interface SaveArticleInput {
  id?: string;
  title: string;
  slug?: string;
  subtitle?: string;
  content: unknown;
  content_plain?: string;
  excerpt?: string;
  category_id?: string;
  thumbnail_url?: string;
  thumbnail_original_id?: string;
  priority?: 'breaking' | 'high' | 'normal' | 'low';
  is_featured?: boolean;
  is_breaking?: boolean;
  seo_title?: string;
  seo_description?: string;
  seo_keywords?: string[];
  source?: string;
  source_url?: string;
  location_name?: string;
  ai_generated_fields?: Record<string, unknown>;
  correction_notice?: string;
  correction_reason?: string;
  locale?: 'kn' | 'en' | string;
  is_autosave?: boolean;
}

/**
 * Lists articles in the CMS with role-based visibility, search, and pagination.
 */
export async function listAdminArticles(filters: AdminArticleFilter = {}) {
  const staff = await requireStaffUser();
  const supabase = await createClient();

  const page = filters.page || 1;
  const limit = filters.limit || 15;
  const offset = (page - 1) * limit;

  let query = supabase
    .from('articles')
    .select(
      `
      id,
      title,
      slug,
      subtitle,
      excerpt,
      status,
      priority,
      is_featured,
      is_breaking,
      thumbnail_url,
      published_at,
      scheduled_at,
      created_at,
      updated_at,
      deleted_at,
      version,
      author:profiles!articles_author_id_fkey(id, full_name, display_name_kn, display_name_en, avatar_url, role),
      category:categories!articles_category_id_fkey(id, name_kn, name_en, slug)
    `,
      { count: 'exact' }
    );

  // Role visibility: Level 1 Reporter only sees own articles, unless published
  if (staff.role === ROLES.REPORTER) {
    if (filters.status && filters.status !== 'all') {
      if (filters.status === 'deleted') {
        query = query.eq('author_id', staff.user.id).not('deleted_at', 'is', null);
      } else {
        query = query.eq('status', filters.status).eq('author_id', staff.user.id).is('deleted_at', null);
      }
    } else {
      query = query.or(`author_id.eq.${staff.user.id},status.eq.published`).is('deleted_at', null);
    }
  } else {
    // Level 2 Editor and Level 3 Chief Editor can view all articles
    if (filters.status && filters.status !== 'all') {
      if (filters.status === 'deleted') {
        query = query.not('deleted_at', 'is', null);
      } else {
        query = query.eq('status', filters.status).is('deleted_at', null);
      }
    } else {
      // By default hide soft-deleted items unless 'deleted' is specifically requested
      query = query.is('deleted_at', null);
    }
  }

  // Author filter
  if (filters.authorId && staff.role !== ROLES.REPORTER) {
    query = query.eq('author_id', filters.authorId);
  }

  // Category filter
  if (filters.categoryId) {
    query = query.eq('category_id', filters.categoryId);
  }

  // Priority filter
  if (filters.priority) {
    query = query.eq('priority', filters.priority);
  }

  // Breaking news filter
  if (filters.isBreaking !== undefined) {
    query = query.eq('is_breaking', filters.isBreaking);
  }

  // Text search on title
  if (filters.search && filters.search.trim()) {
    query = query.ilike('title', `%${filters.search.trim()}%`);
  }

  // Order
  if (filters.sortBy === 'breaking') {
    query = query.order('is_breaking', { ascending: false }).order('updated_at', { ascending: false });
  } else {
    query = query.order('updated_at', { ascending: false });
  }
  query = query.range(offset, offset + limit - 1);

  const { data, error, count } = await query;

  if (error) {
    throw new Error(`Failed to query articles: ${error.message}`);
  }

  return {
    articles: data || [],
    total: count || 0,
    page,
    limit,
    totalPages: Math.ceil((count || 0) / limit),
  };
}

/**
 * Gets a single article for editing, with category, author, and version history.
 */
export async function getAdminArticleById(id: string) {
  const staff = await requireStaffUser();
  const supabase = await createClient();

  const { data: articleData, error } = await supabase
    .from('articles')
    .select(`
      *,
      author:profiles!articles_author_id_fkey(id, full_name, display_name_kn, display_name_en, avatar_url, role),
      editor:profiles!articles_editor_id_fkey(id, full_name, display_name_kn, display_name_en),
      category:categories!articles_category_id_fkey(id, name_kn, name_en, slug)
    `)
    .eq('id', id)
    .single();

  if (error || !articleData) {
    throw new Error('Article not found or access denied');
  }

  const article = articleData as unknown as Article;

  // Level 1 Reporter authorization check
  if (staff.role === ROLES.REPORTER && article.author_id !== staff.user.id) {
    throw new Error('Unauthorized: Reporters can only view and edit their own articles');
  }

  // Fetch version history
  const { data: versionsData } = await supabase
    .from('article_versions')
    .select(`
      *,
      creator:profiles!article_versions_created_by_fkey(full_name, display_name_kn)
    `)
    .eq('article_id', id)
    .order('version_number', { ascending: false });

  return {
    article,
    versions: (versionsData || []) as unknown as ArticleVersion[],
  };
}

/**
 * Saves an article draft (create or update) with full validation.
 */
export async function saveArticleAction(input: SaveArticleInput) {
  const staff = await requireStaffUser();
  const supabase = await createClient();

  // Validate title
  if (!input.title || !input.title.trim()) {
    throw new Error('Article title / headline is required');
  }

  // Calculate word count and read time
  const plainText = input.content_plain || input.excerpt || '';
  const readTime = calculateReadTime(plainText);
  const wordCount = plainText.trim() ? plainText.trim().split(/\s+/).length : 0;

  // Generate canonical transliterated slug if not provided
  const rawSlug = input.slug?.trim() || normalizeSlug(input.title);
  const slug = rawSlug || `article-${Date.now()}`;

  // Check for Level 3 exclusive fields: breaking and featured
  const isBreaking = staff.role === ROLES.CHIEF_EDITOR ? Boolean(input.is_breaking) : false;
  const isFeatured = (staff.role === ROLES.CHIEF_EDITOR || staff.role === ROLES.EDITOR)
    ? Boolean(input.is_featured)
    : false;

  // Editorial correction recording (for already published articles)
  let aiGeneratedFields = input.ai_generated_fields || {};
  if (input.correction_notice && input.correction_notice.trim()) {
    aiGeneratedFields = {
      ...aiGeneratedFields,
      correction: {
        notice: input.correction_notice.trim(),
        reason: input.correction_reason?.trim() || '',
        corrected_at: new Date().toISOString(),
        corrected_by: staff.user.id,
      },
    };
  }

  // Server-side autosave deduplication: if autosaving without an explicit ID,
  // check if a very recent draft (created in the last 15 minutes) with the same title exists for this author
  if (input.is_autosave && !input.id && staff.user?.id && input.title.trim()) {
    const { data: recentDraft } = await (supabase.from('articles') as any)
      .select('id')
      .eq('author_id', staff.user.id)
      .in('status', ['draft', 'changes_requested'])
      .eq('title', input.title.trim())
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (recentDraft?.id) {
      input.id = recentDraft.id;
    }
  }

  if (input.id) {
    // --- UPDATE EXISTING ARTICLE ---
    const { data: existingData, error: fetchError } = await supabase
      .from('articles')
      .select('author_id, status, version, slug')
      .eq('id', input.id)
      .single();

    if (fetchError || !existingData) {
      throw new Error('Article not found');
    }

    const existing = existingData as { author_id: string; status: string; version: number; slug: string | null };

    // Authorization verification
    if (staff.role === ROLES.REPORTER) {
      if (existing.author_id !== staff.user.id) {
        throw new Error('Unauthorized: You can only edit your own articles');
      }
      if (!['draft', 'changes_requested'].includes(existing.status)) {
        throw new Error('Unauthorized: Reporters cannot edit articles that are under review or published');
      }
    } else if (staff.role === ROLES.EDITOR) {
      if (!staff.hasPermission(PERMISSIONS.ARTICLE_EDIT)) {
        throw new Error('Unauthorized: Missing permission to edit articles');
      }
    }

    const updatePayload: Record<string, unknown> = {
      title: input.title.trim(),
      subtitle: input.subtitle?.trim() || null,
      content: input.content || {},
      content_plain: plainText,
      excerpt: input.excerpt?.trim() || null,
      category_id: input.category_id || null,
      thumbnail_url: input.thumbnail_url || null,
      thumbnail_original_id: input.thumbnail_original_id || null,
      priority: input.priority || 'normal',
      is_featured: isFeatured,
      is_breaking: isBreaking,
      seo_title: input.seo_title?.trim() || null,
      seo_description: input.seo_description?.trim() || null,
      seo_keywords: input.seo_keywords || [],
      source: input.source?.trim() || null,
      source_url: input.source_url?.trim() || null,
      location_name: input.location_name?.trim() || null,
      ai_generated_fields: aiGeneratedFields,
      word_count: wordCount,
      read_time_minutes: readTime,
      editor_id: staff.role !== ROLES.REPORTER ? staff.user.id : undefined,
    };

    if (input.locale && ['kn', 'en'].includes(input.locale)) {
      updatePayload.locale = input.locale;
    }

    // Only update slug if provided and caller is editor/chief
    if (input.slug && (staff.role === ROLES.EDITOR || staff.role === ROLES.CHIEF_EDITOR)) {
      updatePayload.slug = normalizeSlug(input.slug);
    }

    const { data: updatedArticle, error: updateError } = await (supabase
      .from('articles') as any)
      .update(updatePayload)
      .eq('id', input.id)
      .select()
      .single();

    if (updateError) {
      throw new Error(`Failed to update article: ${updateError.message}`);
    }

    // Invalidate public caches if article was or is published
    if (updatedArticle.status === 'published' || existing.status === 'published') {
      safeRevalidateTag('articles');
      safeRevalidateTag('breaking-news');
      const newSlug = updatedArticle.slug;
      const oldSlug = existing.slug;
      if (newSlug) {
        safeRevalidateTag(`article:${newSlug}`);
      }
      if (oldSlug && oldSlug !== newSlug) {
        safeRevalidateTag(`article:${oldSlug}`);
      }
    }

    return updatedArticle;
  } else {
    // --- CREATE NEW ARTICLE ---
    if (!staff.hasPermission(PERMISSIONS.ARTICLE_CREATE)) {
      throw new Error('Unauthorized: Missing article creation permission');
    }

    const newArticlePayload = {
      title: input.title.trim(),
      slug,
      subtitle: input.subtitle?.trim() || null,
      content: input.content || {},
      content_plain: plainText,
      excerpt: input.excerpt?.trim() || null,
      category_id: input.category_id || null,
      author_id: staff.user.id,
      thumbnail_url: input.thumbnail_url || null,
      thumbnail_original_id: input.thumbnail_original_id || null,
      status: ARTICLE_STATUSES.DRAFT,
      priority: input.priority || 'normal',
      is_featured: isFeatured,
      is_breaking: isBreaking,
      seo_title: input.seo_title?.trim() || null,
      seo_description: input.seo_description?.trim() || null,
      seo_keywords: input.seo_keywords || [],
      source: input.source?.trim() || null,
      source_url: input.source_url?.trim() || null,
      location_name: input.location_name?.trim() || null,
      ai_generated_fields: aiGeneratedFields,
      word_count: wordCount,
      read_time_minutes: readTime,
      locale: input.locale && ['kn', 'en'].includes(input.locale) ? input.locale : 'kn',
    };

    const { data: createdArticle, error: insertError } = await (supabase
      .from('articles') as any)
      .insert(newArticlePayload)
      .select()
      .single();

    if (insertError) {
      throw new Error(`Failed to create article: ${insertError.message}`);
    }

    return createdArticle;
  }
}

/**
 * Transitions an article's editorial status with strict workflow and RBAC validation.
 */
export async function transitionArticleStatusAction(
  articleId: string,
  newStatus: ArticleStatus,
  options: {
    reason?: string;
    scheduledAt?: string;
  } = {}
) {
  const staff = await requireStaffUser();
  const supabase = await createClient();

  const { data: articleData, error: fetchError } = await supabase
    .from('articles')
    .select('id, title, slug, status, author_id, published_at, ai_generated_fields')
    .eq('id', articleId)
    .single();

  if (fetchError || !articleData) {
    throw new Error('Article not found');
  }

  const article = articleData as {
    id: string;
    title: string;
    slug: string;
    status: ArticleStatus;
    author_id: string;
    published_at: string | null;
    ai_generated_fields: Record<string, unknown> | null;
  };

  const currentStatus = article.status;

  // 1. Verify valid transition in the state machine
  const allowedNext = ARTICLE_TRANSITIONS[currentStatus] || [];
  if (!allowedNext.includes(newStatus)) {
    throw new Error(
      `Invalid workflow transition from '${currentStatus}' to '${newStatus}'. Allowed: ${allowedNext.join(', ')}`
    );
  }

  // 2. Verify permissions for the transition
  if (newStatus === ARTICLE_STATUSES.SUBMITTED) {
    // Reporter submitting own draft
    if (staff.role === ROLES.REPORTER && article.author_id !== staff.user.id) {
      throw new Error('Unauthorized: You can only submit your own articles');
    }
  } else if (newStatus === ARTICLE_STATUSES.APPROVED) {
    // Only Chief Editor can give final approval
    if (!staff.hasPermission(PERMISSIONS.ARTICLE_APPROVE)) {
      throw new Error('Unauthorized: Missing approval permission');
    }
  } else if (newStatus === ARTICLE_STATUSES.CHANGES_REQUESTED) {
    // Reviewer requests revisions
    if (!staff.hasPermission(PERMISSIONS.ARTICLE_REQUEST_CHANGES)) {
      throw new Error('Unauthorized: Missing permission to request changes');
    }
    if (!options.reason || !options.reason.trim()) {
      throw new Error('A reason is mandatory when requesting changes on an article');
    }
  } else if (newStatus === ARTICLE_STATUSES.DRAFT && (currentStatus === ARTICLE_STATUSES.SUBMITTED || currentStatus === ARTICLE_STATUSES.IN_REVIEW)) {
    // Reviewer rejects article back to draft
    if (!staff.hasPermission(PERMISSIONS.ARTICLE_REJECT)) {
      throw new Error('Unauthorized: Missing permission to reject article');
    }
    if (!options.reason || !options.reason.trim()) {
      throw new Error('A reason is mandatory when rejecting an article');
    }
  } else if (newStatus === ARTICLE_STATUSES.PUBLISHED) {
    // Chief Editor publishes
    if (!staff.hasPermission(PERMISSIONS.ARTICLE_PUBLISH)) {
      throw new Error('Unauthorized: Missing publication permission');
    }
  } else if (newStatus === ARTICLE_STATUSES.SCHEDULED) {
    if (!staff.hasPermission(PERMISSIONS.ARTICLE_PUBLISH)) {
      throw new Error('Unauthorized: Missing publication permission to schedule');
    }
    if (!options.scheduledAt || isNaN(new Date(options.scheduledAt).getTime())) {
      throw new Error('A valid future scheduled date and time is required');
    }
  } else if (newStatus === ARTICLE_STATUSES.UNPUBLISHED || newStatus === ARTICLE_STATUSES.ARCHIVED) {
    if (!staff.hasPermission(PERMISSIONS.ARTICLE_UNPUBLISH)) {
      throw new Error('Unauthorized: Missing unpublish permission');
    }
  } else if (newStatus === ARTICLE_STATUSES.DELETED) {
    if (!staff.hasPermission(PERMISSIONS.ARTICLE_DELETE)) {
      throw new Error('Unauthorized: Missing article deletion permission');
    }
  }

  // 3. Prepare update payload
  const updatePayload: Record<string, unknown> = {
    status: newStatus,
    editor_id: staff.user.id,
    updated_at: new Date().toISOString(),
  };

  if (newStatus === ARTICLE_STATUSES.PUBLISHED) {
    updatePayload.published_at = article.published_at || new Date().toISOString();
    updatePayload.scheduled_at = null;
  } else if (newStatus === ARTICLE_STATUSES.SCHEDULED) {
    updatePayload.scheduled_at = new Date(options.scheduledAt!).toISOString();
  } else if (newStatus === ARTICLE_STATUSES.DELETED) {
    updatePayload.deleted_at = new Date().toISOString();
  } else if (newStatus === ARTICLE_STATUSES.DRAFT && currentStatus === ARTICLE_STATUSES.DELETED) {
    // Restoring from trash
    updatePayload.deleted_at = null;
  }

  // If reason provided, merge with existing ai_generated_fields rather than overwriting
  if (options.reason) {
    const existingAiFields = (article.ai_generated_fields && typeof article.ai_generated_fields === 'object')
      ? (article.ai_generated_fields as Record<string, unknown>)
      : {};
    updatePayload.ai_generated_fields = {
      ...existingAiFields,
      review_note: options.reason.trim(),
      reviewed_by: staff.user.id,
      reviewed_at: new Date().toISOString(),
    };
  }

  const { data: updatedArticle, error: updateError } = await (supabase
    .from('articles') as any)
    .update(updatePayload)
    .eq('id', articleId)
    .select()
    .single();

  if (updateError) {
    throw new Error(`Failed to update status: ${updateError.message}`);
  }

  // Invalidate public caches if article was or is published, or transitioning to/from published
  if (
    newStatus === 'published' ||
    currentStatus === 'published' ||
    newStatus === 'unpublished' ||
    newStatus === 'deleted'
  ) {
    safeRevalidateTag('articles');
    safeRevalidateTag('breaking-news');
    const newSlug = updatedArticle.slug;
    const oldSlug = article.slug;
    if (newSlug) {
      safeRevalidateTag(`article:${newSlug}`);
    }
    if (oldSlug && oldSlug !== newSlug) {
      safeRevalidateTag(`article:${oldSlug}`);
    }
  }

  // Log audit event for status change using admin client
  try {
    const admin = createAdminClient();
    await (admin.from('audit_log') as any).insert({
      event_type: `ARTICLE_${newStatus.toUpperCase()}`,
      entity_type: 'article',
      entity_id: articleId,
      actor_id: staff.user.id,
      old_data: { status: currentStatus },
      new_data: { status: newStatus, reason: options.reason || null },
    });
  } catch {
    // Non-blocking for UI
  }

  // Automatic draft cleanup: upon publication, clean up any remaining duplicate draft records
  // with matching title or slug by the same author (e.g. from autosave race conditions)
  if (newStatus === ARTICLE_STATUSES.PUBLISHED) {
    try {
      const admin = createAdminClient();
      const { data: orphanDrafts } = await admin
        .from('articles')
        .select('id, title, slug')
        .eq('author_id', article.author_id)
        .in('status', ['draft', 'changes_requested'])
        .neq('id', articleId)
        .or(`title.eq."${article.title.replace(/"/g, '')}",slug.eq."${article.slug}"`)
        .is('deleted_at', null);

      if (orphanDrafts && orphanDrafts.length > 0) {
        const orphanIds = orphanDrafts.map((d: any) => d.id);
        await (admin.from('articles') as any)
          .update({
            status: 'deleted',
            deleted_at: new Date().toISOString(),
          })
          .in('id', orphanIds);

        await admin.from('audit_log').insert({
          event_type: 'AUTO_DRAFT_CLEANUP',
          entity_type: 'article',
          entity_id: articleId,
          actor_id: staff.user.id,
          metadata: {
            published_article_id: articleId,
            cleaned_count: orphanIds.length,
            cleaned_draft_ids: orphanIds,
          },
        });
      }
    } catch {
      // Non-blocking for publish flow
    }
  }

  return updatedArticle;
}

/**
 * Deletes an article draft (authorized for the author reporter, or any editor/chief_editor).
 * Strictly prevents deleting articles that are published, approved, or scheduled.
 * Safely unlinks from any active assignments.
 */
export async function deleteDraftAction(articleId: string) {
  const staff = await requireStaffUser();
  const supabase = await createClient();
  const admin = createAdminClient();

  // 1. Fetch article to verify existence and draft status
  const { data: articleData, error: fetchErr } = await supabase
    .from('articles')
    .select('id, title, status, author_id, slug, deleted_at')
    .eq('id', articleId)
    .single();

  if (fetchErr || !articleData) {
    throw new Error('Draft article not found');
  }

  const article = articleData as {
    id: string;
    title: string;
    status: string;
    author_id: string;
    slug: string | null;
    deleted_at: string | null;
  };

  // 2. Strict status check: only drafts and changes_requested can be discarded via deleteDraftAction
  const deletableStatuses = ['draft', 'changes_requested'];
  if (!deletableStatuses.includes(article.status)) {
    throw new Error(
      `Cannot delete article: only drafts or articles with changes requested can be discarded. Current status is '${article.status}'. For published articles, use the unpublish/retract workflow.`
    );
  }

  // 3. Authorization check: reporter can only delete own draft; editor/chief_editor can delete any draft
  if (staff.role === ROLES.REPORTER && article.author_id !== staff.user.id) {
    throw new Error('Unauthorized: You can only delete your own draft articles');
  }

  // 4. Safely handle any linked assignments: unlink article_id so assignment remains unblocked
  try {
    await admin
      .from('assignments')
      .update({ article_id: null })
      .eq('article_id', articleId);
  } catch {
    // Non-blocking
  }

  // 5. Soft-delete the draft (set status = 'deleted' and deleted_at = now())
  const { error: deleteErr } = await (supabase.from('articles') as any)
    .update({
      status: 'deleted',
      deleted_at: new Date().toISOString(),
    })
    .eq('id', articleId);

  if (deleteErr) {
    throw new Error(`Failed to delete draft: ${deleteErr.message}`);
  }

  // 6. Invalidate caches
  safeRevalidateTag('articles');
  if (article.slug) {
    safeRevalidateTag(`article:${article.slug}`);
  }

  // 7. Audit log
  try {
    await admin.from('audit_log').insert({
      event_type: 'DRAFT_DELETED',
      entity_type: 'article',
      entity_id: articleId,
      actor_id: staff.user.id,
      old_data: { title: article.title, status: article.status },
    });
  } catch {
    // Non-blocking
  }

  return { success: true };
}

export interface BulkDeleteDraftsOptions {
  draftIds?: string[];
  deleteAllDrafts?: boolean;
}

/**
 * Bulk deletes article drafts (authorized for reporter for own drafts, editor/chief_editor for all drafts).
 * Strictly protects published, scheduled, approved, or in-review articles.
 * Safely unlinks active assignments, soft-deletes drafts, and records audit trail.
 */
export async function bulkDeleteDraftsAction(options: BulkDeleteDraftsOptions = {}) {
  const staff = await requireStaffUser();
  const supabase = await createClient();
  const admin = createAdminClient();

  // 1. Build query to select candidate drafts only
  let query = supabase
    .from('articles')
    .select('id, title, author_id, status, slug')
    .in('status', ['draft', 'changes_requested'])
    .is('deleted_at', null);

  // Reporters can only delete their own drafts
  if (staff.role === ROLES.REPORTER) {
    query = query.eq('author_id', staff.user.id);
  }

  if (options.draftIds && options.draftIds.length > 0) {
    query = query.in('id', options.draftIds);
  }

  const { data: targets, error: fetchErr } = await query;
  if (fetchErr) {
    throw new Error(`Failed to query drafts for deletion: ${fetchErr.message}`);
  }

  const draftsToDelete = (targets || []) as Array<{
    id: string;
    title: string;
    author_id: string;
    status: string;
    slug: string | null;
  }>;

  if (draftsToDelete.length === 0) {
    return { success: true, count: 0 };
  }

  const targetIds = draftsToDelete.map((d) => d.id);

  // 2. Unlink any active assignments safely
  try {
    await admin
      .from('assignments')
      .update({ article_id: null })
      .in('article_id', targetIds);
  } catch {
    // Non-blocking
  }

  // 3. Soft-delete target drafts
  const nowIso = new Date().toISOString();
  const { error: deleteErr } = await (supabase.from('articles') as any)
    .update({
      status: 'deleted',
      deleted_at: nowIso,
    })
    .in('id', targetIds);

  if (deleteErr) {
    throw new Error(`Bulk draft deletion failed: ${deleteErr.message}`);
  }

  // 4. Invalidate caches
  safeRevalidateTag('articles');
  for (const d of draftsToDelete) {
    if (d.slug) {
      safeRevalidateTag(`article:${d.slug}`);
    }
  }

  // 5. Record audit log
  try {
    await admin.from('audit_log').insert({
      event_type: 'BULK_DRAFTS_DELETED',
      entity_type: 'article',
      actor_id: staff.user.id,
      metadata: {
        count: draftsToDelete.length,
        deleted_ids: targetIds,
        titles: draftsToDelete.slice(0, 10).map((d) => d.title),
      },
    });
  } catch {
    // Non-blocking
  }

  return { success: true, count: draftsToDelete.length };
}

/**
 * Permanently deletes an article from the database (Level 3 only with explicit confirmation).
 */
export async function permanentDeleteArticleAction(articleId: string) {
  const staff = await requireStaffUser();
  if (staff.role !== ROLES.CHIEF_EDITOR) {
    throw new Error('Unauthorized: Only the Chief Editor can permanently delete articles');
  }

  const supabase = await createClient();

  // Query slug before deletion for cache tag invalidation
  const { data: toDelete } = await (supabase.from('articles') as any)
    .select('slug')
    .eq('id', articleId)
    .maybeSingle();

  const { error } = await supabase.from('articles').delete().eq('id', articleId);

  if (error) {
    throw new Error(`Failed to permanently delete article: ${error.message}`);
  }

  safeRevalidateTag('articles');
  safeRevalidateTag('breaking-news');
  if (toDelete?.slug) {
    safeRevalidateTag(`article:${toDelete.slug}`);
  }

  // Audit log permanent deletion
  try {
    const admin = createAdminClient();
    await admin.from('audit_log').insert({
      event_type: 'ARTICLE_PERMANENTLY_DELETED',
      entity_type: 'article',
      entity_id: articleId,
      actor_id: staff.user.id,
    });
  } catch {
    // Non-blocking
  }

  return { success: true };
}

/**
 * Toggles an article's breaking news status directly without opening the editor.
 * Strict RBAC: Editors and Chief Editors only. Reporters cannot toggle breaking status.
 * Must NOT unpublish, retract, or delete the article.
 * Generates audit log with BREAKING_STATUS_REMOVED or BREAKING_STATUS_ADDED.
 */
export async function toggleArticleBreakingAction(
  articleId: string,
  isBreaking: boolean
): Promise<{ success: boolean; is_breaking: boolean; error?: string }> {
  const staff = await requireStaffUser();

  const canManageBreaking =
    staff.role === ROLES.CHIEF_EDITOR ||
    staff.role === ROLES.EDITOR ||
    staff.hasPermission(PERMISSIONS.ARTICLE_EDIT);

  if (!canManageBreaking) {
    throw new Error('Unauthorized: Only Editors and Chief Editors can manage breaking news status');
  }

  const admin = createAdminClient();

  // Fetch article state
  const { data: article, error: fetchErr } = await (admin.from('articles') as any)
    .select('id, title, is_breaking, status, slug')
    .eq('id', articleId)
    .maybeSingle();

  if (fetchErr || !article) {
    throw new Error(`Article not found: ${fetchErr?.message || articleId}`);
  }

  // Update ONLY is_breaking and updated_at. Status and publication state remain untouched.
  const { error: updateErr } = await (admin.from('articles') as any)
    .update({
      is_breaking: isBreaking,
      updated_at: new Date().toISOString(),
    })
    .eq('id', articleId);

  if (updateErr) {
    throw new Error(`Failed to update breaking status: ${updateErr.message}`);
  }

  // Record audit log
  try {
    await (admin.from('audit_log') as any).insert({
      event_type: isBreaking ? 'BREAKING_STATUS_ADDED' : 'BREAKING_STATUS_REMOVED',
      entity_type: 'article',
      entity_id: articleId,
      actor_id: staff.user.id,
      old_data: { is_breaking: article.is_breaking, status: article.status },
      new_data: { is_breaking: isBreaking, status: article.status },
      metadata: { title: article.title, direct_action: true },
    });
  } catch {
    // Non-blocking
  }

  // Revalidate caches
  try {
    safeRevalidateTag('public-breaking-news');
    safeRevalidateTag('breaking-news');
    safeRevalidateTag('articles');
    if (article.slug) {
      safeRevalidateTag(`article:${article.slug}`);
    }
  } catch {
    // Non-blocking
  }

  return { success: true, is_breaking: isBreaking };
}

/**
 * Bulk unpublishes multiple published articles.
 * Editors and Chief Editors only.
 */
export async function bulkUnpublishArticlesAction(
  articleIds: string[]
): Promise<{ success: boolean; count: number; error?: string }> {
  if (!articleIds || articleIds.length === 0) {
    return { success: true, count: 0 };
  }

  const staff = await requireStaffUser();
  const canUnpublish =
    staff.role === ROLES.CHIEF_EDITOR ||
    staff.role === ROLES.EDITOR ||
    staff.hasPermission(PERMISSIONS.ARTICLE_UNPUBLISH);

  if (!canUnpublish) {
    throw new Error('Unauthorized: Only Editors and Chief Editors can unpublish articles');
  }

  const admin = createAdminClient();

  // Find articles to unpublish that are currently published
  const { data: articles, error: fetchErr } = await (admin.from('articles') as any)
    .select('id, title, slug, status')
    .in('id', articleIds)
    .eq('status', ARTICLE_STATUSES.PUBLISHED)
    .is('deleted_at', null);

  if (fetchErr) {
    throw new Error(`Failed to query articles for bulk unpublish: ${fetchErr.message}`);
  }

  if (!articles || articles.length === 0) {
    return { success: true, count: 0 };
  }

  const validIds = articles.map((a: any) => a.id);
  const now = new Date().toISOString();

  const { error: updateErr } = await (admin.from('articles') as any)
    .update({
      status: ARTICLE_STATUSES.UNPUBLISHED,
      editor_id: staff.user.id,
      updated_at: now,
    })
    .in('id', validIds);

  if (updateErr) {
    throw new Error(`Bulk unpublish update failed: ${updateErr.message}`);
  }

  // Cache invalidation
  try {
    safeRevalidateTag('articles');
    safeRevalidateTag('breaking-news');
    safeRevalidateTag('public-breaking-news');
    for (const art of articles) {
      if (art.slug) {
        safeRevalidateTag(`article:${art.slug}`);
      }
    }
  } catch {
    // Non-blocking
  }

  // Audit logging
  try {
    const auditRows = articles.map((a: any) => ({
      event_type: 'ARTICLE_UNPUBLISHED',
      entity_type: 'article',
      entity_id: a.id,
      actor_id: staff.user.id,
      old_data: { status: a.status },
      new_data: { status: ARTICLE_STATUSES.UNPUBLISHED, bulk: true },
      metadata: { title: a.title, bulk_count: articles.length },
    }));
    await (admin.from('audit_log') as any).insert(auditRows);
  } catch {
    // Non-blocking
  }

  return { success: true, count: articles.length };
}

/**
 * Bulk moves articles to trash (soft-delete).
 * Chief Editor & Editor can trash any article.
 * Reporters can only trash their own draft/changes_requested articles.
 */
export async function bulkTrashArticlesAction(
  articleIds: string[]
): Promise<{ success: boolean; count: number; error?: string }> {
  if (!articleIds || articleIds.length === 0) {
    return { success: true, count: 0 };
  }

  const staff = await requireStaffUser();
  const canTrashAny =
    staff.role === ROLES.CHIEF_EDITOR ||
    staff.role === ROLES.EDITOR ||
    staff.hasPermission(PERMISSIONS.ARTICLE_DELETE);

  const admin = createAdminClient();

  // Fetch articles to evaluate permissions and cache invalidation
  let query = (admin.from('articles') as any)
    .select('id, title, slug, status, author_id')
    .in('id', articleIds)
    .is('deleted_at', null);

  if (!canTrashAny) {
    // Reporter: only own drafts or changes_requested
    query = query
      .eq('author_id', staff.user.id)
      .in('status', [ARTICLE_STATUSES.DRAFT, ARTICLE_STATUSES.CHANGES_REQUESTED]);
  }

  const { data: articles, error: fetchErr } = await query;

  if (fetchErr) {
    throw new Error(`Failed to query articles for bulk trash: ${fetchErr.message}`);
  }

  if (!articles || articles.length === 0) {
    return { success: true, count: 0 };
  }

  const validIds = articles.map((a: any) => a.id);
  const now = new Date().toISOString();

  const { error: updateErr } = await (admin.from('articles') as any)
    .update({
      status: ARTICLE_STATUSES.DELETED,
      deleted_at: now,
      updated_at: now,
    })
    .in('id', validIds);

  if (updateErr) {
    throw new Error(`Bulk trash update failed: ${updateErr.message}`);
  }

  // Cache invalidation
  try {
    safeRevalidateTag('articles');
    safeRevalidateTag('breaking-news');
    safeRevalidateTag('public-breaking-news');
    for (const art of articles) {
      if (art.slug) {
        safeRevalidateTag(`article:${art.slug}`);
      }
    }
  } catch {
    // Non-blocking
  }

  // Audit logging
  try {
    const auditRows = articles.map((a: any) => ({
      event_type: 'ARTICLE_DELETED',
      entity_type: 'article',
      entity_id: a.id,
      actor_id: staff.user.id,
      old_data: { status: a.status },
      new_data: { status: ARTICLE_STATUSES.DELETED, bulk: true },
      metadata: { title: a.title, bulk_count: articles.length },
    }));
    await (admin.from('audit_log') as any).insert(auditRows);
  } catch {
    // Non-blocking
  }

  return { success: true, count: articles.length };
}
