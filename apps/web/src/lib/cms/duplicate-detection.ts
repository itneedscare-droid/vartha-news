'use server';

import { createClient } from '@/lib/supabase/server';
import { requireStaffUser } from './auth';
import {
  PERMISSIONS,
  type DuplicateCandidate,
  type DuplicateDetectionResult,
  type DuplicateReviewDecision,
} from '@vartha/shared';
import { evaluateDuplicateCandidates } from '../editorial/duplicate-detection/engine';

/**
 * Server action to run deterministic duplicate detection on an article.
 * Enforces staff authentication and granular duplicate_detection.run permission.
 */
export async function runDuplicateDetectionAction(
  articleId: string,
  options?: { candidateLimit?: number }
) {
  const staff = await requireStaffUser();

  if (!staff.hasPermission(PERMISSIONS.DUPLICATE_DETECTION_RUN)) {
    throw new Error('Forbidden: duplicate_detection.run permission required.');
  }

  // Validate articleId UUID format
  if (!articleId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(articleId)) {
    throw new Error('Invalid article ID format.');
  }

  const supabase = await createClient();

  // 1. Fetch target article to evaluate
  const { data: targetArticle, error: targetError } = await (supabase
    .from('articles') as any)
    .select('id, title, content_plain, excerpt, author_id, category_id')
    .eq('id', articleId)
    .single();

  if (targetError || !targetArticle) {
    throw new Error('Article not found or inaccessible.');
  }

  // 2. Authorization check: Reporters (L1) may only run duplicate detection on their own articles
  if (!staff.hasPermission(PERMISSIONS.DUPLICATE_DETECTION_REVIEW) && targetArticle.author_id !== staff.user.id) {
    throw new Error('Forbidden: Reporters may only run duplicate detection on their own articles.');
  }

  // 3. Fetch candidate articles via secure candidate selection RPC with sanitized limit [1, 100]
  const limit = Math.min(Math.max(1, Number(options?.candidateLimit) || 50), 100);
  const { data: candidates, error: candError } = await (supabase as any).rpc(
    'get_duplicate_candidates',
    {
      p_article_id: articleId,
      p_limit: limit,
    }
  );

  if (candError) {
    throw new Error(`Failed to fetch duplicate candidates: ${candError.message}`);
  }

  const candidateList = (candidates || []) as unknown as DuplicateCandidate[];

  // 4. Deterministic comparison engine
  const evaluation = evaluateDuplicateCandidates(
    {
      id: targetArticle.id,
      title: targetArticle.title,
      content_plain: targetArticle.content_plain,
      excerpt: targetArticle.excerpt,
    },
    candidateList
  );

  // 5. Persist detection results idempotently via RPC
  const { data: saveResult, error: saveError } = await (supabase as any).rpc(
    'save_duplicate_detection_results',
    {
      p_article_id: articleId,
      p_results: evaluation.matches,
      p_algorithm_version: 'v1_deterministic',
    }
  );

  if (saveError) {
    throw new Error(`Failed to save duplicate detection results: ${saveError.message}`);
  }

  return {
    success: true,
    article_id: articleId,
    candidates_evaluated: evaluation.candidates_evaluated,
    matches_found: evaluation.matches.length,
    matches: evaluation.matches,
    save_result: saveResult,
  };
}

/**
 * Server action to record human editorial review decision on a duplicate detection result.
 * Enforces duplicate_detection.review permission (restricted to L2/L3).
 */
export async function reviewDuplicateDetectionAction(
  resultId: string,
  decision: DuplicateReviewDecision,
  notes?: string
) {
  const staff = await requireStaffUser();

  if (!staff.hasPermission(PERMISSIONS.DUPLICATE_DETECTION_REVIEW)) {
    throw new Error('Forbidden: duplicate_detection.review permission required (Editors and Chief Editor only).');
  }

  // Validate resultId UUID format
  if (!resultId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(resultId)) {
    throw new Error('Invalid result ID format.');
  }

  // Validate decision enum
  const VALID_DECISIONS: DuplicateReviewDecision[] = [
    'unreviewed',
    'not_duplicate',
    'possible_duplicate',
    'confirmed_duplicate',
  ];
  if (!VALID_DECISIONS.includes(decision)) {
    throw new Error('Invalid review decision.');
  }

  const trimmedNotes = notes ? notes.trim() : null;
  if (trimmedNotes && trimmedNotes.length > 2000) {
    throw new Error('Review notes cannot exceed 2000 characters.');
  }

  const supabase = await createClient();

  const { data, error } = await (supabase as any).rpc(
    'review_duplicate_detection_result',
    {
      p_result_id: resultId,
      p_decision: decision,
      p_notes: trimmedNotes,
    }
  );

  if (error) {
    throw new Error(`Failed to record review decision: ${error.message}`);
  }

  return {
    success: true,
    result: data,
  };
}

/**
 * Fetches existing duplicate detection results for an article.
 * Respects RLS and server-side author boundary (L1 reporters can only view their own; L2/L3 can view all).
 */
export async function getArticleDuplicateResults(
  articleId: string
): Promise<DuplicateDetectionResult[]> {
  const staff = await requireStaffUser();

  if (!staff.hasPermission(PERMISSIONS.DUPLICATE_DETECTION_VIEW)) {
    throw new Error('Forbidden: duplicate_detection.view permission required.');
  }

  // Validate articleId UUID format
  if (!articleId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(articleId)) {
    throw new Error('Invalid article ID format.');
  }

  const supabase = await createClient();

  // Defense-in-depth: L1 reporters can only view results for their own authored articles
  const canReview = staff.hasPermission(PERMISSIONS.DUPLICATE_DETECTION_REVIEW);
  if (!canReview) {
    const { data: art, error: artErr } = await (supabase
      .from('articles') as any)
      .select('author_id')
      .eq('id', articleId)
      .single();

    if (artErr || !art || art.author_id !== staff.user.id) {
      throw new Error('Forbidden: Reporters can only view duplicate detection results for their own articles.');
    }
  }

  const { data, error } = await (supabase
    .from('duplicate_detection_results') as any)
    .select('*')
    .eq('article_id', articleId)
    .order('score', { ascending: false });

  if (error) {
    throw new Error(`Failed to load duplicate detection results: ${error.message}`);
  }

  return (data || []) as unknown as DuplicateDetectionResult[];
}

/**
 * Server action to fetch candidate article details for side-by-side comparison.
 * Enforces staff authentication, view permission, and L1 author-privacy boundaries.
 * Reporters (L1) cannot view unpublished candidates of other authors.
 */
export async function getCandidateComparisonAction(candidateId: string) {
  const staff = await requireStaffUser();

  if (!staff.hasPermission(PERMISSIONS.DUPLICATE_DETECTION_VIEW)) {
    throw new Error('Forbidden: duplicate_detection.view permission required.');
  }

  // Validate candidateId UUID format
  if (!candidateId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(candidateId)) {
    throw new Error('Invalid candidate ID format.');
  }

  const supabase = await createClient();

  const { data: article, error } = await (supabase
    .from('articles') as any)
    .select(`
      id,
      title,
      excerpt,
      content_plain,
      status,
      published_at,
      created_at,
      author_id,
      author:profiles!articles_author_id_fkey(full_name, display_name_kn),
      category:categories!articles_category_id_fkey(name_kn, name_en)
    `)
    .eq('id', candidateId)
    .single();

  if (error || !article) {
    throw new Error('Candidate article not found or inaccessible.');
  }

  // Security boundary: L1 reporters cannot view unpublished candidates from other authors
  const canReview = staff.hasPermission(PERMISSIONS.DUPLICATE_DETECTION_REVIEW);
  if (!canReview && article.status !== 'published' && article.author_id !== staff.user.id) {
    throw new Error('Forbidden: Reporters cannot inspect unpublished candidate articles from other authors.');
  }

  return {
    id: article.id,
    title: article.title,
    excerpt: article.excerpt || '',
    content_plain: article.content_plain || '',
    status: article.status,
    published_at: article.published_at,
    created_at: article.created_at,
    author_name: article.author?.display_name_kn || article.author?.full_name || 'Staff Writer',
    category_name: article.category?.name_kn || article.category?.name_en || '',
  };
}
