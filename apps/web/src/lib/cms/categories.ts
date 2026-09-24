'use server';

import { createClient } from '@/lib/supabase/server';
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
