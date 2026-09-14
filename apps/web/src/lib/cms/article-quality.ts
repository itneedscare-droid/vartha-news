'use server';

import { createClient } from '@/lib/supabase/server';
import { requireStaffUser } from './auth';
import {
  PERMISSIONS,
  type ArticleDraftInput,
  type ArticleQualityReport,
} from '@vartha/shared';
import { evaluateArticleQuality } from '../editorial/quality/engine';
import { recordAuditEvent } from './audit';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Server action to run deterministic quality checks on a persisted article.
 *
 * Requirements:
 * - Authenticated staff only.
 * - Strict UUID validation.
 * - L1 ownership restriction (reporters may only check their own articles).
 * - L2/L3 access according to article.edit permissions.
 * - Ephemeral computation: zero raw body stored or returned in audit logs.
 * - Assistive only: never mutates article workflow, status, or content.
 */
export async function runArticleQualityCheckAction(
  articleId: string
): Promise<ArticleQualityReport> {
  const staff = await requireStaffUser();

  // 1. UUID format validation
  if (!articleId || !UUID_REGEX.test(articleId)) {
    throw new Error('Invalid article ID format.');
  }

  const supabase = await createClient();

  // 2. Fetch target article via authorized server client
  const { data: targetArticle, error: targetError } = await (supabase
    .from('articles') as any)
    .select('id, title, content_plain, excerpt, author_id, category_id, slug, locale, status')
    .eq('id', articleId)
    .single();

  if (targetError || !targetArticle) {
    throw new Error('Article not found or inaccessible.');
  }

  // 3. Authorization check: Reporters (L1) may only run checks on their own articles
  const canEditOthers = staff.hasPermission(PERMISSIONS.ARTICLE_EDIT);
  if (!canEditOthers && targetArticle.author_id !== staff.user.id) {
    throw new Error('Forbidden: Reporters may only run quality checks on their own articles.');
  }

  // 4. Run deterministic quality evaluation
  const report = evaluateArticleQuality({
    id: targetArticle.id,
    title: targetArticle.title,
    content_plain: targetArticle.content_plain,
    excerpt: targetArticle.excerpt,
    category_id: targetArticle.category_id,
    slug: targetArticle.slug,
    locale: targetArticle.locale,
  });

  // 5. Record sanitized audit event (zero raw article text logged)
  await recordAuditEvent({
    eventType: 'ARTICLE_QUALITY_CHECK_RUN',
    entityType: 'article',
    entityId: articleId,
    metadata: {
      score: report.score,
      rating: report.rating,
      severityCounts: report.severityCounts,
      warningCount: report.warnings.length,
      algorithmVersion: report.algorithmVersion,
    },
  });

  return report;
}

/**
 * Server action to evaluate the current in-memory draft before or during editing.
 * Useful for unsaved drafts or interactive editorial assistance.
 *
 * Requirements:
 * - Authenticated staff only.
 * - Ephemeral in-memory calculation with zero DB mutation.
 */
export async function evaluateDraftQualityAction(
  draft: ArticleDraftInput
): Promise<ArticleQualityReport> {
  await requireStaffUser();

  return evaluateArticleQuality(draft);
}
