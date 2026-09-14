/**
 * Editorial AI Suggestions & Intelligence Types
 * Phase 11.5 Step 2: Foundation for AI-Assisted Newsroom Operations
 */

export type EditorialAiOperation =
  | 'EDITORIAL_HEADLINE_SUGGESTIONS'
  | 'ARTICLE_SUMMARY'
  | 'SEO_METADATA'
  | 'SOCIAL_COPY'
  | 'EDITORIAL_REVIEW';

export type EditorialAiProviderMode = 'LIVE_AI' | 'MOCK' | 'UNAVAILABLE';

export type EditorialReviewCategory =
  | 'CLAIM_VERIFICATION'
  | 'ATTRIBUTION'
  | 'QUOTE'
  | 'NUMBER'
  | 'DATE_TIME'
  | 'NAME_ENTITY'
  | 'CONTRADICTION'
  | 'HEADLINE_SUPPORT'
  | 'LANGUAGE_CERTAINTY'
  | 'CONTEXT';

export type EditorialReviewSeverity = 'INFO' | 'WARNING' | 'HIGH';

export type EditorialReviewField = 'title' | 'content' | 'excerpt' | 'subtitle' | 'general';

export interface EditorialReviewItem {
  id: string;
  category: EditorialReviewCategory;
  severity: EditorialReviewSeverity;
  field: EditorialReviewField;
  message: string;
  messageEn?: string;
  evidence?: string;
  suggestedAction?: string;
}

export interface EditorialReviewResult {
  items: EditorialReviewItem[];
  summary: string;
  summaryEn?: string;
  sourceHash: string;
  sourceVersion?: number;
  providerMode: EditorialAiProviderMode;
  model: string;
  generatedAt: string;
  isStale?: boolean;
}

export interface HeadlineSuggestion {
  text: string;
  rationale: string;
  type?: 'factual' | 'concise' | 'mobile' | 'seo';
}

export interface SummarySuggestion {
  text: string;
  keyPoints?: string[];
}

export interface SEOMetadataSuggestion {
  title: string;
  description: string;
  keywords: string[];
}

export interface SocialCopySuggestion {
  caption: string;
  hashtags: string[];
}

export interface EditorialAiRequestInput {
  operation: EditorialAiOperation;
  articleId?: string;
  title?: string;
  contentPlain?: string;
  locale?: string;
  subtitle?: string;
  excerpt?: string;
  sourceVersion?: number;
  idempotencyKey?: string;
}

export interface EditorialAiSuggestionsResult {
  operation: EditorialAiOperation;
  providerMode: EditorialAiProviderMode;
  model: string;
  sourceHash: string;
  sourceVersion?: number;
  generatedAt: string;
  isStale?: boolean;
  headlines?: HeadlineSuggestion[];
  summary?: SummarySuggestion;
  seo?: SEOMetadataSuggestion;
  social?: SocialCopySuggestion;
  review?: EditorialReviewResult;
}

export interface EditorialAiProvenance {
  aiAssisted: boolean;
  aiOperation?: EditorialAiOperation;
  aiSourceHash?: string;
  aiSourceVersion?: number;
  aiProvider?: EditorialAiProviderMode;
  aiModel?: string;
  aiGeneratedAt?: string;
}
