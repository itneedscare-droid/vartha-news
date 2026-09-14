/**
 * Editorial AI Suggestions & Intelligence Types
 * Phase 11.5 Step 2: Foundation for AI-Assisted Newsroom Operations
 */

export type EditorialAiOperation =
  | 'EDITORIAL_HEADLINE_SUGGESTIONS'
  | 'ARTICLE_SUMMARY'
  | 'SEO_METADATA'
  | 'SOCIAL_COPY';

export type EditorialAiProviderMode = 'LIVE_AI' | 'MOCK' | 'UNAVAILABLE';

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
