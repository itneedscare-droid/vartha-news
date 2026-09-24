'use server';

import { createClient } from '@/lib/supabase/server';
import { requireStaffUser } from './auth';
import { safeRevalidateTag } from '@/lib/cache';
import {
  type ArticleCorrection,
} from '@vartha/shared';

export interface CreateCorrectionInput {
  articleId: string;
  correctionTextKn: string;
  titleKn?: string;
  correctionTextEn?: string;
  titleEn?: string;
  affectedField?: string;
  versionNumber?: number;
}

export interface UpdateCorrectionInput {
  correctionId: string;
  correctionTextKn: string;
  titleKn?: string;
  correctionTextEn?: string;
  titleEn?: string;
  affectedField?: string;
}

/**
 * Lists all editorial corrections recorded for an article.
 */
export async function listArticleCorrections(articleId: string): Promise<ArticleCorrection[]> {
  await requireStaffUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('article_corrections')
    .select(`
      *,
      creator:profiles!article_corrections_created_by_fkey(full_name, display_name_kn),
      publisher:profiles!article_corrections_published_by_fkey(full_name, display_name_kn)
    `)
    .eq('article_id', articleId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Failed to fetch article corrections: ${error.message}`);
  }

  return (data || []) as unknown as ArticleCorrection[];
}

/**
 * Creates a new editorial correction in draft status.
 */
export async function createArticleCorrectionAction(
  input: CreateCorrectionInput
): Promise<{ success: boolean; id?: string; error?: string }> {
  await requireStaffUser();
  const supabase = await createClient();

  const { data, error } = await (supabase as any).rpc('create_article_correction', {
    p_article_id: input.articleId,
    p_correction_text_kn: input.correctionTextKn,
    p_title_kn: input.titleKn || 'ತಿದ್ದುಪಡಿ',
    p_correction_text_en: input.correctionTextEn || null,
    p_title_en: input.titleEn || null,
    p_affected_field: input.affectedField || 'general',
    p_version_number: input.versionNumber || null,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true, id: (data as any)?.id };
}

/**
 * Updates an existing editorial correction draft.
 */
export async function updateArticleCorrectionAction(
  input: UpdateCorrectionInput
): Promise<{ success: boolean; id?: string; error?: string }> {
  await requireStaffUser();
  const supabase = await createClient();

  const { data, error } = await (supabase as any).rpc('update_article_correction', {
    p_correction_id: input.correctionId,
    p_correction_text_kn: input.correctionTextKn,
    p_title_kn: input.titleKn || null,
    p_correction_text_en: input.correctionTextEn || null,
    p_title_en: input.titleEn || null,
    p_affected_field: input.affectedField || null,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true, id: (data as any)?.id };
}

/**
 * Publishes an editorial correction (requires article.publish permission / Chief Editor).
 */
export async function publishArticleCorrectionAction(
  correctionId: string
): Promise<{ success: boolean; id?: string; error?: string }> {
  await requireStaffUser();
  const supabase = await createClient();

  const { data, error } = await (supabase as any).rpc('publish_article_correction', {
    p_correction_id: correctionId,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  safeRevalidateTag('corrections');
  safeRevalidateTag('articles');

  return { success: true, id: (data as any)?.id };
}

/**
 * Retracts / unpublishes an editorial correction (requires article.publish permission / Chief Editor).
 */
export async function retractArticleCorrectionAction(
  correctionId: string,
  reason?: string
): Promise<{ success: boolean; id?: string; error?: string }> {
  await requireStaffUser();
  const supabase = await createClient();

  const { data, error } = await (supabase as any).rpc('retract_article_correction', {
    p_correction_id: correctionId,
    p_reason: reason || null,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  safeRevalidateTag('corrections');
  safeRevalidateTag('articles');

  return { success: true, id: (data as any)?.id };
}
