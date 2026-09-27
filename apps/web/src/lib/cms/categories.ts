'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireStaffUser } from './auth';
import { safeRevalidateTag } from '@/lib/cache';
import { PERMISSIONS, normalizeSlug, type Category } from '@vartha/shared';

export interface SaveCategoryInput {
  id?: string;
  name_kn: string;
  name_en?: string;
  slug?: string;
  description_kn?: string;
  description_en?: string;
  sort_order?: number;
  is_active?: boolean;
}

export interface CategoryReferenceCheckResult {
  referencedCategories: Array<{
    categoryId: string;
    categoryNameKn?: string;
    categoryNameEn?: string;
    articleCount: number;
    sampleArticleTitles: string[];
  }>;
  unreferencedCategoryIds: string[];
}

/**
 * Lists all categories for administrative management.
 */
export async function listAdminCategories() {
  await requireStaffUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .order('sort_order', { ascending: true });

  if (error) {
    throw new Error(`Failed to list categories: ${error.message}`);
  }

  return (data || []) as unknown as Category[];
}

/**
 * Creates or updates a news category (Level 3 or category.manage).
 */
export async function saveCategoryAction(input: SaveCategoryInput) {
  const staff = await requireStaffUser();
  if (!staff.hasPermission(PERMISSIONS.CATEGORY_MANAGE)) {
    throw new Error('Unauthorized: Missing category management permission');
  }

  if (!input.name_kn || !input.name_kn.trim()) {
    throw new Error('Kannada category name is required');
  }

  const slug = input.slug?.trim()
    ? normalizeSlug(input.slug)
    : input.name_en?.trim()
    ? normalizeSlug(input.name_en)
    : `category-${Date.now()}`;

  const supabase = await createClient();

  if (input.id) {
    const { data, error } = await (supabase
      .from('categories') as any)
      .update({
        name_kn: input.name_kn.trim(),
        name_en: input.name_en?.trim() || null,
        slug,
        description_kn: input.description_kn?.trim() || null,
        description_en: input.description_en?.trim() || null,
        sort_order: input.sort_order ?? 0,
        is_active: input.is_active ?? true,
      })
      .eq('id', input.id)
      .select()
      .single();

    if (error) throw new Error(`Failed to update category: ${error.message}`);
    safeRevalidateTag('categories');
    if (slug) safeRevalidateTag(`category:${slug}`);
    return data;
  } else {
    const { data, error } = await (supabase
      .from('categories') as any)
      .insert({
        name_kn: input.name_kn.trim(),
        name_en: input.name_en?.trim() || null,
        slug,
        description_kn: input.description_kn?.trim() || null,
        description_en: input.description_en?.trim() || null,
        sort_order: input.sort_order ?? 0,
        is_active: input.is_active ?? true,
      })
      .select()
      .single();

    if (error) throw new Error(`Failed to create category: ${error.message}`);
    safeRevalidateTag('categories');
    if (slug) safeRevalidateTag(`category:${slug}`);
    return data;
  }
}

/**
 * Toggles a category active/inactive status.
 */
export async function toggleCategoryActiveAction(id: string, isActive: boolean) {
  const staff = await requireStaffUser();
  if (!staff.hasPermission(PERMISSIONS.CATEGORY_MANAGE)) {
    throw new Error('Unauthorized: Missing category management permission');
  }

  const supabase = await createClient();
  const { error } = await (supabase
    .from('categories') as any)
    .update({ is_active: isActive })
    .eq('id', id);

  if (error) throw new Error(`Failed to update category status: ${error.message}`);
  safeRevalidateTag('categories');
  return { success: true };
}

/**
 * Checks article references for a list of categories to prevent broken stories and links.
 */
export async function checkCategoryReferencesAction(
  ids: string[]
): Promise<CategoryReferenceCheckResult> {
  await requireStaffUser();

  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return { referencedCategories: [], unreferencedCategoryIds: [] };
  }

  const admin = createAdminClient();

  // Fetch category info for display names
  const { data: categoryRows } = await (admin
    .from('categories') as any)
    .select('id, name_kn, name_en')
    .in('id', uniqueIds);

  const catMap = new Map<string, any>((categoryRows || []).map((c: any) => [c.id, c]));

  // Query articles with category_id in uniqueIds
  const { data: articles } = await (admin
    .from('articles') as any)
    .select('id, title, category_id')
    .in('category_id', uniqueIds);

  const articleGroupMap: Record<string, string[]> = {};
  (articles || []).forEach((art: any) => {
    if (!articleGroupMap[art.category_id]) {
      articleGroupMap[art.category_id] = [];
    }
    articleGroupMap[art.category_id].push(art.title);
  });

  const referencedCategories: CategoryReferenceCheckResult['referencedCategories'] = [];
  const unreferencedCategoryIds: string[] = [];

  for (const id of uniqueIds) {
    const titles = articleGroupMap[id] || [];
    if (titles.length > 0) {
      const cat = catMap.get(id);
      referencedCategories.push({
        categoryId: id,
        categoryNameKn: cat?.name_kn,
        categoryNameEn: cat?.name_en,
        articleCount: titles.length,
        sampleArticleTitles: titles.slice(0, 5),
      });
    } else {
      unreferencedCategoryIds.push(id);
    }
  }

  return {
    referencedCategories,
    unreferencedCategoryIds,
  };
}

/**
 * Bulk deletes categories with reference awareness:
 * - Categories referenced by articles are safely archived (is_active = false) to preserve historical news links.
 * - Categories with no articles are hard-deleted.
 * - Logs audit events for both operations.
 */
export async function bulkDeleteCategoriesAction(
  ids: string[],
  options: { forceArchiveReferenced?: boolean } = { forceArchiveReferenced: true }
) {
  const staff = await requireStaffUser();
  if (!staff.hasPermission(PERMISSIONS.CATEGORY_MANAGE)) {
    throw new Error('Unauthorized: Missing category management permission');
  }

  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return {
      success: true,
      deletedCount: 0,
      archivedCount: 0,
      deletedCategoryIds: [],
      archivedCategoryIds: [],
    };
  }

  const admin = createAdminClient();

  // Run reference check
  const check = await checkCategoryReferencesAction(uniqueIds);
  const referencedIds = check.referencedCategories.map((rc) => rc.categoryId);
  const unreferencedIds = check.unreferencedCategoryIds;

  let archivedCount = 0;
  let deletedCount = 0;

  // 1. Safely archive categories that have articles attached
  if (referencedIds.length > 0 && options.forceArchiveReferenced !== false) {
    const { error: archiveErr } = await (admin
      .from('categories') as any)
      .update({ is_active: false })
      .in('id', referencedIds);

    if (!archiveErr) {
      archivedCount = referencedIds.length;
      for (const refCat of check.referencedCategories) {
        try {
          await admin.from('audit_log').insert({
            event_type: 'CATEGORY_ARCHIVED',
            entity_type: 'category',
            entity_id: refCat.categoryId,
            actor_id: staff.user.id,
            metadata: {
              article_count: refCat.articleCount,
              category_name_kn: refCat.categoryNameKn,
              category_name_en: refCat.categoryNameEn,
              reason: 'Referenced by existing news articles; archived to preserve URLs & SEO',
            },
          });
        } catch {
          // Non-blocking audit log
        }
      }
    }
  }

  // 2. Permanently delete categories with 0 articles
  if (unreferencedIds.length > 0) {
    const { error: deleteErr } = await (admin
      .from('categories') as any)
      .delete()
      .in('id', unreferencedIds);

    if (!deleteErr) {
      deletedCount = unreferencedIds.length;
      for (const unrefId of unreferencedIds) {
        try {
          await admin.from('audit_log').insert({
            event_type: 'CATEGORY_DELETED',
            entity_type: 'category',
            entity_id: unrefId,
            actor_id: staff.user.id,
            metadata: {
              article_count: 0,
              reason: 'Unreferenced category removed permanently',
            },
          });
        } catch {
          // Non-blocking audit log
        }
      }
    }
  }

  // 3. Log aggregate bulk event
  try {
    await admin.from('audit_log').insert({
      event_type: 'BULK_CATEGORIES_DELETED',
      entity_type: 'category',
      actor_id: staff.user.id,
      metadata: {
        total_requested: uniqueIds.length,
        deleted_count: deletedCount,
        archived_count: archivedCount,
        deleted_ids: unreferencedIds,
        archived_ids: referencedIds,
      },
    });
  } catch {
    // Non-blocking audit log
  }

  safeRevalidateTag('categories');

  return {
    success: true,
    deletedCount,
    archivedCount,
    deletedCategoryIds: unreferencedIds,
    archivedCategoryIds: referencedIds,
  };
}

/**
 * Deletes or archives a single category with reference safety.
 */
export async function deleteCategoryAction(id: string) {
  const result = await bulkDeleteCategoriesAction([id], { forceArchiveReferenced: true });
  return {
    success: result.deletedCount > 0 || result.archivedCount > 0,
    wasArchived: result.archivedCount > 0,
    wasDeleted: result.deletedCount > 0,
  };
}
