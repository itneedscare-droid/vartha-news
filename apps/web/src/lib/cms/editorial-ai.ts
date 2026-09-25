'use server';

import { createClient } from '@/lib/supabase/server';
import { requireStaffUser } from '@/lib/cms/auth';
import { recordAuditEvent } from '@/lib/cms/audit';
import { getAIProvider, ProviderUnavailableError } from '@/lib/ai/provider';
import {
  computeArticleContentHash,
  validateHeadlineSuggestions,
  validateSummarySuggestion,
  validateSEOMetadataSuggestion,
  validateSocialCopySuggestion,
  validateEditorialReviewResult,
  MalformedAiOutputError,
} from '@/lib/editorial/ai';
import type {
  EditorialAiRequestInput,
  EditorialAiSuggestionsResult,
  EditorialAiProviderMode,
} from '@vartha/shared';

const MAX_TITLE_LENGTH = 1000;
const MAX_CONTENT_LENGTH = 50000;
const MAX_TOTAL_LENGTH = 51000;
const REQUEST_TIMEOUT_MS = 15000;
const EDITORIAL_AI_TIMEOUT_MS = 15000;

/**
 * Server action to request AI editorial suggestions.
 * Strictly enforces:
 * - Staff authentication & RBAC (L1 own articles vs L2/L3 editorial permissions)
 * - Safe input length limits
 * - Strict source content hashing & stale detection
 * - Secure audit logging with data minimization (no raw body or model prompts)
 * - No auto-saving or publishing of content
 */
export async function requestEditorialSuggestionsAction(
  input: EditorialAiRequestInput
): Promise<{ data?: EditorialAiSuggestionsResult; error?: string }> {
  const startTime = Date.now();

  try {
    // 1. Enforce authenticated staff user
    const staff = await requireStaffUser();

    // 2. Validate input parameters
    if (!input || !input.operation) {
      return { error: 'Invalid request: Operation type is required.' };
    }

    const validOperations = [
      'EDITORIAL_HEADLINE_SUGGESTIONS',
      'ARTICLE_SUMMARY',
      'SEO_METADATA',
      'SOCIAL_COPY',
      'EDITORIAL_REVIEW',
    ];
    if (!validOperations.includes(input.operation)) {
      return { error: `Invalid operation: ${input.operation}` };
    }

    let effectiveTitle = (input.title || '').trim();
    let effectiveContent = (input.contentPlain || '').trim();
    const effectiveLocale = (input.locale || 'kn').trim();
    const effectiveSubtitle = (input.subtitle || '').trim();
    const effectiveExcerpt = (input.excerpt || '').trim();
    let effectiveVersion = input.sourceVersion;

    const supabase = await createClient();

    // 3. If articleId is supplied, enforce RBAC ownership and permissions (IDOR protection)
    if (input.articleId) {
      const { data: article, error: artErr } = await (supabase.from('articles') as any)
        .select('id, author_id, title, content_plain, locale, status, version')
        .eq('id', input.articleId)
        .maybeSingle();

      if (artErr || !article) {
        return { error: 'Article not found or access denied.' };
      }

      // If user is reporter (L1), they can only request for their own articles
      if (staff.profile.role === 'reporter' && article.author_id !== staff.user.id) {
        if (!staff.permissions.has('article.edit') && !staff.permissions.has('article.review')) {
          return { error: "Forbidden: You do not have permission to request AI suggestions for another reporter's article." };
        }
      }

      // Default missing title/content to database values if not provided
      if (!effectiveTitle && article.title) effectiveTitle = article.title;
      if (!effectiveContent && article.content_plain) effectiveContent = article.content_plain;
      if (effectiveVersion === undefined && article.version !== undefined) {
        effectiveVersion = article.version;
      }
    }

    // 4. Input bounds check
    if (!effectiveTitle && !effectiveContent) {
      return { error: 'Article title or content is required to generate editorial suggestions.' };
    }

    if (effectiveTitle.length > MAX_TITLE_LENGTH) {
      return { error: `Title exceeds maximum allowed length of ${MAX_TITLE_LENGTH} characters.` };
    }

    if (effectiveContent.length > MAX_CONTENT_LENGTH) {
      return { error: `Content exceeds maximum allowed size of ${MAX_CONTENT_LENGTH} characters.` };
    }

    if ((effectiveTitle.length + effectiveContent.length) > MAX_TOTAL_LENGTH) {
      return { error: 'Combined title and content exceeds maximum allowed payload size.' };
    }

    // 5. Compute deterministic source hash
    // Suggestions depend strictly on (title, content, locale).
    // Editorial review additionally incorporates (subtitle, excerpt).
    const sourceHash = computeArticleContentHash(
      effectiveTitle,
      effectiveContent,
      effectiveLocale,
      input.operation === 'EDITORIAL_REVIEW' ? effectiveSubtitle : undefined,
      input.operation === 'EDITORIAL_REVIEW' ? effectiveExcerpt : undefined
    );

    // 6. Resolve AI provider
    const provider = getAIProvider();
    const providerMode: EditorialAiProviderMode =
      provider.name === 'mock'
        ? 'MOCK'
        : provider.name === 'gemini' || provider.name === 'groq'
        ? 'LIVE_AI'
        : 'UNAVAILABLE';

    if (providerMode === 'UNAVAILABLE' || !provider.isAvailable()) {
      return { error: 'AI provider is unavailable or not configured in this environment.' };
    }

    // 7. Execute AI Operation with bounded timeout
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('AI suggestion request timed out.')), EDITORIAL_AI_TIMEOUT_MS)
    );

    const result: EditorialAiSuggestionsResult = {
      operation: input.operation,
      providerMode,
      model: provider.model,
      sourceHash,
      sourceVersion: effectiveVersion,
      generatedAt: new Date().toISOString(),
      isStale: false,
    };

    let suggestionCount = 0;

    switch (input.operation) {
      case 'EDITORIAL_HEADLINE_SUGGESTIONS': {
        const aiCall = provider.generateHeadlines({
          title: effectiveTitle,
          content: effectiveContent,
          locale: effectiveLocale,
        });
        const res = await Promise.race([aiCall, timeoutPromise]);
        const headlines = validateHeadlineSuggestions(res.options);
        result.headlines = headlines;
        suggestionCount = headlines.length;
        break;
      }

      case 'ARTICLE_SUMMARY': {
        const aiCall = provider.generateSummary({
          title: effectiveTitle,
          content: effectiveContent,
          locale: effectiveLocale,
        });
        const res = await Promise.race([aiCall, timeoutPromise]);
        const summary = validateSummarySuggestion(res.summary);
        result.summary = summary;
        suggestionCount = 1;
        break;
      }

      case 'SEO_METADATA': {
        const aiCall = provider.generateSeo({
          title: effectiveTitle,
          content: effectiveContent,
          locale: effectiveLocale,
        });
        const res = await Promise.race([aiCall, timeoutPromise]);
        const seo = validateSEOMetadataSuggestion(res.seo);
        result.seo = seo;
        suggestionCount = 1;
        break;
      }

      case 'SOCIAL_COPY': {
        const aiCall = provider.generateSocialCopy({
          title: effectiveTitle,
          content: effectiveContent,
          locale: effectiveLocale,
        });
        const res = await Promise.race([aiCall, timeoutPromise]);
        const social = validateSocialCopySuggestion(res);
        result.social = social;
        suggestionCount = 1;
        break;
      }

      case 'EDITORIAL_REVIEW': {
        const aiCall = provider.reviewEditorial({
          title: effectiveTitle,
          content: effectiveContent,
          locale: effectiveLocale,
          subtitle: effectiveSubtitle || undefined,
          excerpt: effectiveExcerpt || undefined,
        });
        const res = await Promise.race([aiCall, timeoutPromise]);
        const validated = validateEditorialReviewResult(res, {
          title: effectiveTitle,
          subtitle: effectiveSubtitle,
          excerpt: effectiveExcerpt,
          content: effectiveContent,
        });
        result.review = {
          items: validated.items,
          summary: validated.summary,
          summaryEn: validated.summaryEn,
          sourceHash,
          sourceVersion: effectiveVersion,
          providerMode,
          model: provider.model,
          generatedAt: new Date().toISOString(),
          isStale: false,
        };
        suggestionCount = validated.items.length;
        break;
      }
    }

    const durationMs = Date.now() - startTime;

    // 8. Log sanitized audit event (strictly no raw article body or model prompts)
    try {
      const eventType =
        input.operation === 'EDITORIAL_REVIEW'
          ? 'AI_EDITORIAL_REVIEW_REQUESTED'
          : 'AI_EDITORIAL_SUGGESTION_REQUESTED';

      await recordAuditEvent({
        eventType,
        entityType: 'article',
        entityId: input.articleId || undefined,
        metadata: {
          operation: input.operation,
          provider_mode: providerMode,
          model: provider.model,
          source_hash: sourceHash,
          source_version: effectiveVersion,
          suggestion_count: suggestionCount,
          duration_ms: durationMs,
          user_id: staff.user.id,
        },
      });
    } catch {
      // Audit log failure should not break editor functionality
    }

    return { data: result };
  } catch (err: any) {
    console.error('[EDITORIAL_AI_ERROR]', err?.message || err);
    if (err instanceof ProviderUnavailableError) {
      return { error: 'AI provider is unavailable or unconfigured in this environment.' };
    }
    if (err instanceof MalformedAiOutputError) {
      return { error: `AI suggestion failed: ${err.message}` };
    }
    const rawMsg = String(err?.message || '');
    if (rawMsg.includes('timed out') || rawMsg.includes('timeout') || rawMsg.includes('AbortError')) {
      return { error: 'AI suggestion request timed out. Please try again.' };
    }
    if (rawMsg.includes('quota') || rawMsg.includes('429') || rawMsg.includes('ResourceExhausted')) {
      return { error: 'AI provider rate limit exceeded. Please try again later.' };
    }
    if (rawMsg.includes('401') || rawMsg.includes('invalid_api_key') || rawMsg.includes('Invalid API Key')) {
      return { error: 'Groq API Key is invalid or not authorized (HTTP 401). Please verify your GROQ_API_KEY in Vercel.' };
    }
    if (rawMsg.includes('Groq API returned')) {
      return { error: rawMsg };
    }
    if (rawMsg.includes('Failed to parse Groq')) {
      return { error: rawMsg };
    }
    if (rawMsg.includes('Forbidden') || rawMsg.includes('Unauthorized') || rawMsg.includes('not have permission')) {
      return { error: rawMsg };
    }
    // Return informative sanitized error
    return { error: `Failed to generate AI editorial suggestions: ${rawMsg || 'provider failure'}` };
  }
}

/**
 * Server action to query active AI provider status.
 */
export async function getEditorialAIStatusAction(): Promise<{
  providerMode: EditorialAiProviderMode;
  model: string;
  isAvailable: boolean;
}> {
  try {
    await requireStaffUser();
  } catch {
    return { providerMode: 'UNAVAILABLE', model: 'none', isAvailable: false };
  }

  const provider = getAIProvider();
  const providerMode: EditorialAiProviderMode =
    provider.name === 'mock'
      ? 'MOCK'
      : provider.name === 'gemini' || provider.name === 'groq'
      ? 'LIVE_AI'
      : 'UNAVAILABLE';

  return {
    providerMode,
    model: provider.model,
    isAvailable: provider.isAvailable(),
  };
}
