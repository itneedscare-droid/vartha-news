'use server';

import { createClient } from '@/lib/supabase/server';
import { requireStaffUser } from './auth';
import {
  type ArticleVersion,
} from '@vartha/shared';

/**
 * Lists all immutable versions for a specific article.
 */
export async function listArticleVersions(articleId: string): Promise<ArticleVersion[]> {
  await requireStaffUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('article_versions')
    .select(`
      *,
      creator:profiles!article_versions_created_by_fkey(full_name, display_name_kn)
    `)
    .eq('article_id', articleId)
    .order('version_number', { ascending: false });

  if (error) {
    throw new Error(`Failed to fetch article versions: ${error.message}`);
  }

  return (data || []) as unknown as ArticleVersion[];
}

/**
 * Fetches a single specific version snapshot by version number.
 */
export async function getArticleVersion(
  articleId: string,
  versionNumber: number
): Promise<ArticleVersion | null> {
  await requireStaffUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('article_versions')
    .select(`
      *,
      creator:profiles!article_versions_created_by_fkey(full_name, display_name_kn)
    `)
    .eq('article_id', articleId)
    .eq('version_number', versionNumber)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return data as unknown as ArticleVersion;
}

/**
 * Server action to safely restore an article to a historical version.
 * Calls the secure restore_article_version RPC which:
 * 1. Checks permissions (article.publish for published articles, article.edit for others)
 * 2. Locks article row FOR UPDATE
 * 3. Applies restorable editorial fields only
 * 4. Preserves operational state (id, author_id, published_at, etc.)
 * 5. Creates a new immutable version snapshot referencing the restored version
 * 6. Logs ARTICLE_VERSION_RESTORED in audit log
 */
export async function restoreArticleVersionAction(
  articleId: string,
  targetVersion: number,
  reason?: string
): Promise<{ success: boolean; error?: string; restored_version?: number; new_version?: number }> {
  const staff = await requireStaffUser();
  const supabase = await createClient();

  const { data, error } = await (supabase as any).rpc('restore_article_version', {
    p_article_id: articleId,
    p_target_version: targetVersion,
    p_change_reason: reason || `Restored from version ${targetVersion} by ${staff.profile.full_name}`,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  const result = data as { success: boolean; restored_from_version: number; new_version: number };
  return {
    success: true,
    restored_version: result.restored_from_version,
    new_version: result.new_version,
  };
}

export { diffArticleVersions } from '@vartha/shared';
