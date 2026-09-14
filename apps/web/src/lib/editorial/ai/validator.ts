import type {
  HeadlineSuggestion,
  SummarySuggestion,
  SEOMetadataSuggestion,
  SocialCopySuggestion,
  EditorialReviewItem,
  EditorialReviewCategory,
  EditorialReviewSeverity,
  EditorialReviewField,
} from '@vartha/shared';

export class MalformedAiOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MalformedAiOutputError';
  }
}

/**
 * Strips potentially dangerous tags or script injections from AI text.
 */
export function sanitizeAiText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '') // strip script blocks entirely
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '') // strip style blocks entirely
    .replace(/<[^>]*>/g, '') // strip remaining HTML tags
    .replace(/javascript:/gi, '')
    .trim();
}

const KANNADA_DIGIT_MAP: Record<string, string> = {
  '೦': '0', '೧': '1', '೨': '2', '೩': '3', '೪': '4',
  '೫': '5', '೬': '6', '೭': '7', '೮': '8', '೯': '9',
};

/**
 * Validates that text complies with newsroom editorial guardrails:
 * - Banned phrase "ತುರ್ತು ಸುದ್ದಿ" strictly disallowed and converted to standardized breaking news text.
 * - Numerals must be Western (0-9), automatically mapping any Kannada numerals.
 */
export function enforceEditorialGuardrails(text: string): string {
  let cleaned = text;
  if (cleaned.includes('ತುರ್ತು ಸುದ್ದಿ')) {
    cleaned = cleaned.replace(/ತುರ್ತು ಸುದ್ದಿ/g, '🔴 ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್');
  }
  // Convert any Kannada numerals to Western numerals
  cleaned = cleaned.replace(/[೦-೯]/g, (ch) => KANNADA_DIGIT_MAP[ch] || ch);
  return cleaned;
}

/**
 * Validates an array of headline suggestions.
 */
export function validateHeadlineSuggestions(raw: unknown): HeadlineSuggestion[] {
  if (!Array.isArray(raw)) {
    throw new MalformedAiOutputError('Headline suggestions output must be an array.');
  }

  const validated: HeadlineSuggestion[] = [];
  const maxItems = Math.min(raw.length, 10);

  for (let i = 0; i < maxItems; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;

    const rawText = (item as any).text || (item as any).headline_kn || (item as any).headline_en || '';
    const text = enforceEditorialGuardrails(sanitizeAiText(rawText));
    if (!text || text.length < 3 || text.length > 250) continue;

    const rawRationale = (item as any).rationale || (item as any).type || '';
    const rationale = sanitizeAiText(rawRationale).slice(0, 500);

    const type = ['factual', 'concise', 'mobile', 'seo'].includes((item as any).type)
      ? (item as any).type
      : undefined;

    validated.push({
      text,
      rationale: rationale || 'ಸಂಪಾದಕೀಯ ಸಲಹೆ (Editorial suggestion)',
      type,
    });
  }

  if (validated.length === 0) {
    throw new MalformedAiOutputError('No valid headline suggestions could be extracted from provider response.');
  }

  return validated;
}

/**
 * Validates a summary suggestion.
 */
export function validateSummarySuggestion(raw: unknown): SummarySuggestion {
  if (!raw || typeof raw !== 'object') {
    throw new MalformedAiOutputError('Summary suggestion output must be an object.');
  }

  const obj = raw as Record<string, any>;
  const rawText = obj.text || obj.short_summary_kn || obj.short_summary_en || obj.dek_kn || obj.dek_en || '';
  const text = enforceEditorialGuardrails(sanitizeAiText(rawText));

  if (!text || text.length < 5 || text.length > 2000) {
    throw new MalformedAiOutputError('Summary suggestion text is empty or outside valid length bounds.');
  }

  let keyPoints: string[] | undefined;
  const rawPoints = obj.keyPoints || obj.key_points_kn || obj.key_points_en;
  if (Array.isArray(rawPoints)) {
    keyPoints = rawPoints
      .map((p) => enforceEditorialGuardrails(sanitizeAiText(p)))
      .filter((p) => p.length >= 3 && p.length <= 300)
      .slice(0, 10);
  }

  return {
    text,
    keyPoints: keyPoints && keyPoints.length > 0 ? keyPoints : undefined,
  };
}

/**
 * Validates SEO metadata suggestion.
 */
export function validateSEOMetadataSuggestion(raw: unknown): SEOMetadataSuggestion {
  if (!raw || typeof raw !== 'object') {
    throw new MalformedAiOutputError('SEO metadata output must be an object.');
  }

  const obj = raw as Record<string, any>;
  const rawTitle = obj.title || obj.seo_title_kn || obj.seo_title_en || '';
  const title = enforceEditorialGuardrails(sanitizeAiText(rawTitle)).slice(0, 120);

  const rawDesc = obj.description || obj.seo_description_kn || obj.seo_description_en || '';
  const description = enforceEditorialGuardrails(sanitizeAiText(rawDesc)).slice(0, 320);

  let keywords: string[] = [];
  if (Array.isArray(obj.keywords)) {
    keywords = obj.keywords
      .map((k: unknown) => sanitizeAiText(k).toLowerCase())
      .filter((k: string) => k.length >= 2 && k.length <= 50)
      .slice(0, 20);
  }

  if (!title && !description) {
    throw new MalformedAiOutputError('SEO metadata lacks valid title and description.');
  }

  return {
    title,
    description,
    keywords,
  };
}

/**
 * Validates social copy suggestion.
 */
export function validateSocialCopySuggestion(raw: unknown): SocialCopySuggestion {
  if (!raw || typeof raw !== 'object') {
    throw new MalformedAiOutputError('Social copy output must be an object.');
  }

  const obj = raw as Record<string, any>;
  const rawCaption = obj.caption || obj.text || obj.social_preview_text || '';
  const caption = enforceEditorialGuardrails(sanitizeAiText(rawCaption)).slice(0, 1000);

  if (!caption || caption.length < 5) {
    throw new MalformedAiOutputError('Social caption is empty or too short.');
  }

  let hashtags: string[] = [];
  if (Array.isArray(obj.hashtags)) {
    hashtags = obj.hashtags
      .map((h: unknown) => {
        const str = sanitizeAiText(h);
        return str.startsWith('#') ? str : `#${str}`;
      })
      .filter((h: string) => h.length >= 2 && h.length <= 50)
      .slice(0, 15);
  }

  return {
    caption,
    hashtags,
  };
}

const VALID_REVIEW_CATEGORIES: EditorialReviewCategory[] = [
  'CLAIM_VERIFICATION',
  'ATTRIBUTION',
  'QUOTE',
  'NUMBER',
  'DATE_TIME',
  'NAME_ENTITY',
  'CONTRADICTION',
  'HEADLINE_SUPPORT',
  'LANGUAGE_CERTAINTY',
  'CONTEXT',
];

const VALID_REVIEW_SEVERITIES: EditorialReviewSeverity[] = ['INFO', 'WARNING', 'HIGH'];

const VALID_REVIEW_FIELDS: EditorialReviewField[] = ['title', 'content', 'excerpt', 'subtitle', 'general'];

/**
 * Validates editorial review result.
 * Enforces:
 * - Output must be an object containing items array and summary.
 * - Maximum 20 review items.
 * - Evidence strictly bounded to max 300 characters.
 * - No truth score, accuracy percentage, or "factually true/false" certification allowed.
 * - Kannada/Western numeral guardrails.
 */
export function validateEditorialReviewResult(
  raw: unknown,
  sourceSnapshot?: { title?: string; content?: string; subtitle?: string; excerpt?: string } | string
): {
  items: EditorialReviewItem[];
  summary: string;
  summaryEn?: string;
} {
  if (!raw || typeof raw !== 'object') {
    throw new MalformedAiOutputError('Editorial review output must be an object.');
  }

  const obj = raw as Record<string, any>;

  const FORBIDDEN_KEYS = [
    'truth_score',
    'accuracy_score',
    'truthScore',
    'accuracyScore',
    'accuracy',
    'is_true',
    'is_false',
    'isTrue',
    'isFalse',
    'verification_status',
    'verificationStatus',
  ];

  // Reject any unauthorized "truth scores" or "accuracy metrics" in top-level object
  for (const key of FORBIDDEN_KEYS) {
    if (key in obj) {
      throw new MalformedAiOutputError(`Editorial review must not contain truth or accuracy scores: "${key}"`);
    }
  }

  const FORBIDDEN_AUTHORITATIVE_PHRASES = [
    'factually true',
    'factually false',
    'verified by ai',
    'ai verified',
    'ai approved',
    'ai fact checked',
    'truth score',
    'accuracy score',
  ];

  const checkTextForBannedPhrases = (text: string) => {
    const lower = text.toLowerCase();
    for (const phrase of FORBIDDEN_AUTHORITATIVE_PHRASES) {
      if (lower.includes(phrase)) {
        throw new MalformedAiOutputError(`Forbidden authoritative certification phrase: "${phrase}"`);
      }
    }
  };

  const rawSummary = obj.summary || 'ಸಂಪಾದಕೀಯ ವಿಮರ್ಶೆ ಸಿದ್ಧವಾಗಿದೆ.';
  checkTextForBannedPhrases(rawSummary);
  const summary = enforceEditorialGuardrails(sanitizeAiText(rawSummary)).slice(0, 500);

  const rawSummaryEn = obj.summaryEn || obj.summary_en;
  if (rawSummaryEn) checkTextForBannedPhrases(rawSummaryEn);
  const summaryEn = rawSummaryEn ? sanitizeAiText(rawSummaryEn).slice(0, 500) : undefined;

  const rawItems = obj.items;
  if (!Array.isArray(rawItems)) {
    throw new MalformedAiOutputError('Editorial review items must be an array.');
  }

  const items: EditorialReviewItem[] = [];
  const maxItems = Math.min(rawItems.length, 20);

  for (let i = 0; i < maxItems; i++) {
    const item = rawItems[i];
    if (!item || typeof item !== 'object') continue;

    // Check nested item object for forbidden keys
    for (const key of FORBIDDEN_KEYS) {
      if (key in item) {
        throw new MalformedAiOutputError(`Editorial review item must not contain truth or accuracy metrics: "${key}"`);
      }
    }

    const rawCategory = (item as any).category;
    if (rawCategory && !VALID_REVIEW_CATEGORIES.includes(rawCategory)) {
      throw new MalformedAiOutputError(`Unknown category: ${rawCategory}`);
    }

    const rawMessage = (item as any).message || (item as any).warning_kn || (item as any).title || '';
    checkTextForBannedPhrases(rawMessage);
    const message = enforceEditorialGuardrails(sanitizeAiText(rawMessage)).slice(0, 500);
    if (!message || message.length < 3) continue;

    const category: EditorialReviewCategory = VALID_REVIEW_CATEGORIES.includes(rawCategory)
      ? rawCategory
      : 'CLAIM_VERIFICATION';

    const rawSeverity = String((item as any).severity || 'WARNING').toUpperCase();
    const severity: EditorialReviewSeverity = VALID_REVIEW_SEVERITIES.includes(rawSeverity as any)
      ? (rawSeverity as EditorialReviewSeverity)
      : 'WARNING';

    const rawField = (item as any).field;
    const field: EditorialReviewField = VALID_REVIEW_FIELDS.includes(rawField)
      ? rawField
      : 'content';

    let evidence: string | undefined = undefined;
    const rawEvidence = (item as any).evidence || (item as any).source_quote;
    if (rawEvidence && typeof rawEvidence === 'string') {
      checkTextForBannedPhrases(rawEvidence);
      const sanitizedEvidence = enforceEditorialGuardrails(sanitizeAiText(rawEvidence)).slice(0, 300).trim();
      if (sanitizedEvidence.length > 0) {
        if (sourceSnapshot) {
          const fullSource = typeof sourceSnapshot === 'string'
            ? sourceSnapshot
            : [
                sourceSnapshot.title || '',
                sourceSnapshot.subtitle || '',
                sourceSnapshot.content || '',
                sourceSnapshot.excerpt || '',
              ].join('\n');

          // Deterministic source integrity check: evidence must be an authentic substring of source text
          if (fullSource.includes(sanitizedEvidence)) {
            evidence = sanitizedEvidence;
          } else {
            // Fabricated, altered, or external evidence stripped for safety
            evidence = undefined;
          }
        } else {
          evidence = sanitizedEvidence;
        }
      }
    }

    const rawAction = (item as any).suggestedAction || (item as any).suggested_action;
    if (rawAction && typeof rawAction === 'string') {
      checkTextForBannedPhrases(rawAction);
    }
    const suggestedAction = rawAction
      ? enforceEditorialGuardrails(sanitizeAiText(rawAction)).slice(0, 300)
      : undefined;

    const rawMessageEn = (item as any).messageEn || (item as any).message_en;
    if (rawMessageEn) {
      checkTextForBannedPhrases(rawMessageEn);
    }
    const messageEn = rawMessageEn ? sanitizeAiText(rawMessageEn).slice(0, 500) : undefined;

    items.push({
      id: (item as any).id && typeof (item as any).id === 'string' ? (item as any).id : `rev-${items.length + 1}`,
      category,
      severity,
      field,
      message,
      messageEn,
      evidence: evidence && evidence.length > 0 ? evidence : undefined,
      suggestedAction: suggestedAction && suggestedAction.length > 0 ? suggestedAction : undefined,
    });
  }

  if (items.length === 0) {
    throw new MalformedAiOutputError('No valid editorial review items could be extracted from provider response.');
  }

  return {
    items,
    summary,
    summaryEn,
  };
}
