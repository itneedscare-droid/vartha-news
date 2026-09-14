import type {
  HeadlineOption,
  SummaryBundle,
  TranslationBundle,
  SeoBundle,
  StructuredFact,
  ReviewWarning,
  DuplicateMatchResult,
} from '@vartha/shared';

export interface GenerateHeadlinesInput {
  title?: string;
  content: string;
  locale?: string;
}

export interface GenerateHeadlinesOutput {
  options: HeadlineOption[];
  confidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
}

export interface GenerateSummaryInput {
  title: string;
  content: string;
  locale?: string;
}

export interface GenerateSummaryOutput {
  summary: SummaryBundle;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
}

export interface TranslateContentInput {
  title: string;
  content: string;
  contentRich?: unknown;
  sourceLocale: 'kn' | 'en';
  targetLocale: 'kn' | 'en';
}

export interface TranslateContentOutput {
  translation: TranslationBundle;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
}

export interface GenerateSeoInput {
  title: string;
  content: string;
  categorySlug?: string;
  locale?: string;
}

export interface GenerateSeoOutput {
  seo: SeoBundle;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
}

export interface GenerateSocialCopyInput {
  title: string;
  content: string;
  locale?: string;
}

export interface GenerateSocialCopyOutput {
  caption: string;
  hashtags: string[];
  confidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
}

export interface SuggestTagsInput {
  title: string;
  content: string;
  availableCategories: Array<{ id: string; name_kn: string; name_en: string; slug: string }>;
}

export interface SuggestTagsOutput {
  suggestedCategoryId?: string;
  suggestedCategorySlug?: string;
  tags: string[];
  keywords: string[];
  districtOrTaluk?: string;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
}

export interface ExtractDocumentFactsInput {
  fileName: string;
  fileType: string;
  rawText?: string;
  storagePath?: string;
}

export interface ExtractDocumentFactsOutput {
  extractedText: string;
  ocrApplied: boolean;
  facts: StructuredFact[];
  suggestedDraft: {
    title_kn: string;
    title_en?: string;
    content_plain: string;
    excerpt: string;
  };
  issuingOrganization?: string;
  documentDate?: string;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
}

export interface TranscribeAudioInput {
  audioUrl?: string;
  audioBuffer?: Buffer;
  mimeType: string;
  preferredLanguage?: 'kn' | 'en' | 'kn-en';
}

export interface TranscribeAudioOutput {
  transcript: string;
  detectedLanguage: 'kn' | 'en' | 'kn-en';
  durationSeconds?: number;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
}

export interface ReviewArticleWarningsInput {
  title: string;
  content: string;
  source?: string;
  locale?: string;
}

export interface ReviewArticleWarningsOutput {
  warnings: ReviewWarning[];
  overallStatus: 'CLEAR' | 'REVIEW_SUGGESTED' | 'ATTENTION_REQUIRED';
}

export interface ReviewEditorialInput {
  title: string;
  content: string;
  locale?: string;
  subtitle?: string;
  excerpt?: string;
  source?: string;
}

export interface ReviewEditorialOutput {
  items: Array<{
    id: string;
    category: string;
    severity: 'INFO' | 'WARNING' | 'HIGH';
    field: 'title' | 'content' | 'excerpt' | 'subtitle' | 'general';
    message: string;
    messageEn?: string;
    evidence?: string;
    suggestedAction?: string;
  }>;
  summary: string;
  summaryEn?: string;
  confidence?: 'HIGH' | 'MEDIUM' | 'LOW';
}

export interface DetectDuplicatesInput {
  title: string;
  content: string;
  articleIdToExclude?: string;
  recentArticles: Array<{
    id: string;
    title: string;
    slug: string;
    published_at?: string;
    content_plain?: string;
  }>;
}

export interface DetectDuplicatesOutput {
  result: DuplicateMatchResult;
}

export interface GenerateEmbeddingInput {
  text: string;
}

export interface GenerateEmbeddingOutput {
  embedding: number[]; // 768 dimensions
}

export interface GenerateCreativeImageInput {
  prompt: string;
  negativePrompt?: string;
  aspectRatio: '16:9' | '1:1' | '4:5' | '9:16';
  style?: string;
  variantCount: number;
  seed?: number;
  articleId?: string;
  creativeType: string;
  sourceType?: string;
  categorySlug?: string;
}

export interface GeneratedImageVariant {
  variantIndex: number;
  imageBuffer: Buffer;
  mimeType: string;
  width: number;
  height: number;
  promptUsed: string;
  negativePromptUsed?: string;
  modelUsed: string;
  seed?: number;
}

export interface GenerateCreativeImageOutput {
  variants: GeneratedImageVariant[];
  modelUsed: string;
  provider: string;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
  metadata?: Record<string, unknown>;
}

export interface AIImageProvider {
  readonly name: string;
  readonly model: string;
  isAvailable(): boolean;
  generateImages(input: GenerateCreativeImageInput): Promise<GenerateCreativeImageOutput>;
}
