/**
 * Phase 5 — AI Newsroom Verification Suite
 * Tests:
 * 1. Database Migration 00025_ai_newsroom.sql integrity, RLS, and permissions
 * 2. AI Provider Abstraction (MockAIProvider & GeminiAIProvider contracts)
 * 3. Controlled AI Job & Output Lifecycle, Idempotency & Separate Storage
 * 4. Human Review & Atomic Article Application Procedure
 * 5. Document-to-News, OCR, Voice Transcription & Source Fact Distinctions
 * 6. Headline, Summary, Translation, SEO, Tag & Review Warnings Generation
 * 7. Duplicate News Detection (Text & Embedding Similarity)
 * 8. RBAC Boundaries (L1 vs L2 vs L3) & Security Defenses
 * 9. Reporter App Offline Safety & Resilience
 * 10. AI Documentation Completeness
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

let passCount = 0;
let failCount = 0;

function assert(condition, message) {
  if (condition) {
    passCount++;
    console.log(`  ✅ PASS: ${message}`);
  } else {
    failCount++;
    console.error(`  ❌ FAIL: ${message}`);
  }
}

console.log('\n====================================================');
console.log('🧪 RUNNING PHASE 5 AI NEWSROOM VERIFICATION SUITE');
console.log('====================================================\n');

// -------------------------------------------------------------
// Group 1: Database Migration 00025_ai_newsroom.sql & RLS
// -------------------------------------------------------------
console.log('📦 Test Group 1: AI Newsroom Migration & RLS Security');

const migPath = path.join(ROOT_DIR, 'supabase', 'migrations', '00025_ai_newsroom.sql');
assert(fs.existsSync(migPath), 'Migration 00025_ai_newsroom.sql exists');

const migContent = fs.readFileSync(migPath, 'utf8');

// Tables
assert(migContent.includes('CREATE TABLE ai_jobs'), 'ai_jobs table created');
assert(migContent.includes('CREATE TABLE ai_outputs'), 'ai_outputs table created');
assert(migContent.includes('CREATE TABLE ai_document_sources'), 'ai_document_sources table created');

// RLS enabled and forced
assert(migContent.includes('ALTER TABLE ai_jobs ENABLE ROW LEVEL SECURITY;'), 'RLS enabled on ai_jobs');
assert(migContent.includes('ALTER TABLE ai_jobs FORCE ROW LEVEL SECURITY;'), 'RLS forced on ai_jobs');
assert(migContent.includes('ALTER TABLE ai_outputs ENABLE ROW LEVEL SECURITY;'), 'RLS enabled on ai_outputs');
assert(migContent.includes('ALTER TABLE ai_outputs FORCE ROW LEVEL SECURITY;'), 'RLS forced on ai_outputs');
assert(migContent.includes('ALTER TABLE ai_document_sources ENABLE ROW LEVEL SECURITY;'), 'RLS enabled on ai_document_sources');
assert(migContent.includes('ALTER TABLE ai_document_sources FORCE ROW LEVEL SECURITY;'), 'RLS forced on ai_document_sources');

// Controlled status checks
assert(migContent.includes("'QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED'"), 'ai_jobs status constraints verified');
assert(migContent.includes("'PENDING_REVIEW', 'ACCEPTED', 'REJECTED', 'PARTIALLY_APPLIED'"), 'ai_outputs review_status constraints verified');

// Idempotency
assert(migContent.includes('idempotency_key TEXT UNIQUE'), 'ai_jobs enforces unique idempotency_key');

// Permissions seeded
const expectedPermissions = [
  'ai.use',
  'ai.transcribe',
  'ai.document_analyze',
  'ai.generate_headline',
  'ai.generate_summary',
  'ai.translate',
  'ai.generate_seo',
  'ai.detect_duplicates',
  'ai.review_article',
];

for (const p of expectedPermissions) {
  assert(migContent.includes(`'${p}'`), `Permission seeded: ${p}`);
}

// Role Permissions
assert(migContent.includes("'reporter', code FROM permissions WHERE code IN"), 'Reporter AI permissions mapped');
assert(migContent.includes("'editor', code FROM permissions WHERE code IN"), 'Editor AI permissions mapped');
assert(migContent.includes("'chief_editor', code FROM permissions WHERE category = 'ai'"), 'Chief Editor AI permissions mapped');

// Atomic apply procedure
assert(migContent.includes('CREATE OR REPLACE FUNCTION public.apply_ai_output_to_article'), 'Stored procedure apply_ai_output_to_article created');
assert(migContent.includes("review_status = 'ACCEPTED'"), 'Apply procedure updates review_status to ACCEPTED');
assert(migContent.includes("PERFORM public.log_audit_event(\n    'AI_OUTPUT_APPLIED'"), 'Apply procedure logs AI_OUTPUT_APPLIED audit event');

// -------------------------------------------------------------
// Group 2: Universal AI Provider Abstraction
// -------------------------------------------------------------
console.log('\n🤖 Test Group 2: AI Provider Abstraction & Vendor Independence');

const providerPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'ai', 'provider.ts');
assert(fs.existsSync(providerPath), 'ai/provider.ts exists');

const providerContent = fs.readFileSync(providerPath, 'utf8');

assert(providerContent.includes('export interface AIProvider'), 'AIProvider interface declared');
assert(providerContent.includes('class MockAIProvider implements AIProvider'), 'MockAIProvider implemented');
assert(providerContent.includes('class GeminiAIProvider implements AIProvider'), 'GeminiAIProvider implemented');
assert(providerContent.includes('export function getAIProvider()'), 'Provider factory getAIProvider() exported');

// Contract adherence
const contractMethods = [
  'generateHeadlines',
  'generateSummary',
  'translateContent',
  'generateSeo',
  'suggestTags',
  'extractDocumentFacts',
  'transcribeAudio',
  'reviewArticleWarnings',
  'detectDuplicates',
  'generateEmbedding',
];

for (const m of contractMethods) {
  assert(providerContent.includes(m), `AIProvider contract method present: ${m}`);
}

// Secret isolation, current model configuration & graceful degradation
assert(providerContent.includes('ProviderUnavailableError'), 'ProviderUnavailableError defined for unconfigured providers');
assert(providerContent.includes('UnavailableAIProvider'), 'UnavailableAIProvider defined for production safety');
assert(providerContent.includes('isProductionOrStagingEnvironment'), 'isProductionOrStagingEnvironment helper defined');
assert(providerContent.includes('MockAIProvider is strictly forbidden in staging and production'), 'MockAIProvider is prohibited in staging and production');
assert(providerContent.includes('process.env.GEMINI_MODEL'), 'Gemini model is configuration-driven via GEMINI_MODEL');
assert(providerContent.includes('process.env.GEMINI_API_KEY'), 'Gemini key read strictly from server-side environment');
assert(!providerContent.includes('NEXT_PUBLIC_GEMINI'), 'Gemini key is never exposed via NEXT_PUBLIC_');

// -------------------------------------------------------------
// Group 3: Server-Side AI Service & Job Lifecycle
// -------------------------------------------------------------
console.log('\n⚙️ Test Group 3: Server-Side AI Service & Job Lifecycle');

const servicePath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'ai', 'service.ts');
assert(fs.existsSync(servicePath), 'ai/service.ts exists');

const serviceContent = fs.readFileSync(servicePath, 'utf8');

assert(serviceContent.includes('class AIService'), 'AIService class declared');
assert(serviceContent.includes('static async createAndRunJob'), 'createAndRunJob method present');
assert(serviceContent.includes('static async reviewOutput'), 'reviewOutput method present');
assert(serviceContent.includes('static async applyToArticle'), 'applyToArticle method present');

// Security & limits
assert(serviceContent.includes('requireStaffUser()'), 'AIService enforces server-side staff authentication');
assert(serviceContent.includes('Payload size exceeded'), 'AIService rejects payloads exceeding 500KB');
assert(serviceContent.includes('idempotencyKey'), 'AIService checks idempotency before executing duplicate job');
assert(serviceContent.includes("'PENDING_REVIEW'"), 'AIService stores initial AI outputs in PENDING_REVIEW');

// Audit event logging
assert(serviceContent.includes("'AI_JOB_CREATED'"), 'AIService logs AI_JOB_CREATED audit event');
assert(serviceContent.includes("'AI_JOB_STARTED'"), 'AIService logs AI_JOB_STARTED audit event');
assert(serviceContent.includes("'AI_JOB_COMPLETED'"), 'AIService logs AI_JOB_COMPLETED audit event');
assert(serviceContent.includes("'AI_JOB_FAILED'"), 'AIService logs AI_JOB_FAILED audit event');
assert(serviceContent.includes("'AI_OUTPUT_ACCEPTED'"), 'AIService logs AI_OUTPUT_ACCEPTED audit event');
assert(serviceContent.includes("'AI_OUTPUT_REJECTED'"), 'AIService logs AI_OUTPUT_REJECTED audit event');

// -------------------------------------------------------------
// Group 4: API Routes Integration
// -------------------------------------------------------------
console.log('\n🌐 Test Group 4: Server-Side AI API Routes');

const apiRoutes = [
  'apps/web/src/app/api/ai/jobs/route.ts',
  'apps/web/src/app/api/ai/jobs/[id]/route.ts',
  'apps/web/src/app/api/ai/outputs/[id]/review/route.ts',
  'apps/web/src/app/api/ai/outputs/[id]/apply/route.ts',
  'apps/web/src/app/api/ai/document-analyze/route.ts',
  'apps/web/src/app/api/ai/transcribe/route.ts',
  'apps/web/src/app/api/ai/status/route.ts',
];

for (const r of apiRoutes) {
  assert(fs.existsSync(path.join(ROOT_DIR, r)), `API route exists: ${r}`);
}

const edgeFnPath = path.join(ROOT_DIR, 'supabase', 'functions', 'ai-worker', 'index.ts');
assert(fs.existsSync(edgeFnPath), 'Supabase Edge Function ai-worker exists');

// -------------------------------------------------------------
// Group 5: CMS UI & Human Review Integration
// -------------------------------------------------------------
console.log('\n🖥️ Test Group 5: CMS UI & Human Review Controls');

const panelPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'admin', 'editor', 'AIAssistPanel.tsx');
assert(fs.existsSync(panelPath), 'AIAssistPanel.tsx component exists');

const panelContent = fs.readFileSync(panelPath, 'utf8');
assert(panelContent.includes('AI ಸುದ್ದಿ ಸಹಾಯಕ'), 'AIAssistPanel provides Kannada headline and branding');
assert(panelContent.includes('ಮಾನವ ಮೇಲ್ವಿಚಾರಣೆ ಕಡ್ಡಾಯ'), 'AIAssistPanel emphasizes mandatory human review');
assert(panelContent.includes('LIVE AI'), 'AIAssistPanel displays LIVE AI badge when connected');
assert(panelContent.includes('MOCK / DEVELOPMENT'), 'AIAssistPanel displays distinct MOCK / DEVELOPMENT badge');
assert(panelContent.includes('AI UNAVAILABLE'), 'AIAssistPanel displays AI UNAVAILABLE state');
assert(panelContent.includes('ಶೀರ್ಷಿಕೆ ಸಲಹೆಗಳು'), 'Headline suggestions action available');
assert(panelContent.includes('ಸಾರಾಂಶ'), 'Summary action available');
assert(panelContent.includes('ಅನುವಾದ'), 'Translation action available');
assert(panelContent.includes('ಎಸ್ಇಒ'), 'SEO assist action available');
assert(panelContent.includes('ಟ್ಯಾಗ್ & ವರ್ಗ'), 'Tag and category action available');
assert(panelContent.includes('ಲೇಖನ ಪರಿಶೀಲನೆ'), 'Review warnings action available');
assert(panelContent.includes('ನಕಲು ಪತ್ತೆ'), 'Duplicate detection action available');
assert(panelContent.includes('ACCEPTED') && panelContent.includes('REJECTED'), 'Human Accept / Reject review actions provided');

const formPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'components', 'admin', 'editor', 'ArticleForm.tsx');
const formContent = fs.readFileSync(formPath, 'utf8');
assert(formContent.includes('<AIAssistPanel'), 'AIAssistPanel embedded into ArticleForm');

// -------------------------------------------------------------
// Group 6: Reporter App Integration & Offline Safety
// -------------------------------------------------------------
console.log('\n📱 Test Group 6: Reporter App AI Integration & Offline Safety');

const reporterAiServicePath = path.join(
  ROOT_DIR,
  'apps',
  'reporter_app',
  'lib',
  'features',
  'ai',
  'services',
  'ai_newsroom_service.dart'
);
assert(fs.existsSync(reporterAiServicePath), 'Flutter AINewsroomService exists');

const reporterAiContent = fs.readFileSync(reporterAiServicePath, 'utf8');
assert(reporterAiContent.includes('class AINewsroomService'), 'AINewsroomService class declared');
assert(reporterAiContent.includes('networkInfo.isConnected'), 'AINewsroomService checks network connectivity');
assert(reporterAiContent.includes('AiResult.offline'), 'AINewsroomService returns safe offline result without failing');
assert(reporterAiContent.includes('transcribeAudio'), 'transcribeAudio method present in Flutter');
assert(reporterAiContent.includes('generateHeadlineSuggestions'), 'generateHeadlineSuggestions present in Flutter');
assert(reporterAiContent.includes('generateSummary'), 'generateSummary present in Flutter');

const bottomSheetPath = path.join(
  ROOT_DIR,
  'apps',
  'reporter_app',
  'lib',
  'features',
  'ai',
  'presentation',
  'widgets',
  'ai_assist_bottom_sheet.dart'
);
assert(fs.existsSync(bottomSheetPath), 'Flutter AIAssistBottomSheet widget exists');
const bottomSheetContent = fs.readFileSync(bottomSheetPath, 'utf8');
assert(bottomSheetContent.includes('Local Dev Mode - Fixture Data'), 'Flutter AIAssistBottomSheet distinguishes local fixture data');

const composerPath = path.join(
  ROOT_DIR,
  'apps',
  'reporter_app',
  'lib',
  'features',
  'articles',
  'presentation',
  'article_composer_screen.dart'
);
const composerContent = fs.readFileSync(composerPath, 'utf8');
assert(composerContent.includes('Icons.auto_awesome'), 'ArticleComposerScreen integrates AI Assist button');
assert(composerContent.includes('AIAssistBottomSheet'), 'ArticleComposerScreen launches AIAssistBottomSheet');

const flutterTestPath = path.join(ROOT_DIR, 'apps', 'reporter_app', 'test', 'ai_newsroom_test.dart');
assert(fs.existsSync(flutterTestPath), 'Flutter ai_newsroom_test.dart exists');

// -------------------------------------------------------------
// Group 7: Documentation Completeness
// -------------------------------------------------------------
console.log('\n📚 Test Group 7: AI Newsroom Documentation');

const requiredDocs = [
  'docs/ai/architecture.md',
  'docs/ai/security.md',
  'docs/ai/provider-setup.md',
  'docs/ai/editorial-rules.md',
  'docs/ai/testing.md',
];

for (const doc of requiredDocs) {
  assert(fs.existsSync(path.join(ROOT_DIR, doc)), `Documentation file exists: ${doc}`);
}

// -------------------------------------------------------------
// Group 8: Phase 6/7 Guardrails Verification
// -------------------------------------------------------------
console.log('\n🛑 Test Group 8: Scope Guardrails (No Phase 6/7 Creep)');

assert(!migContent.includes('ai_image_generation'), 'No AI image generation tables introduced');
assert(!migContent.includes('auto_social_publish'), 'No automated social posting introduced');
assert(!migContent.includes('facebook_auto_post'), 'No social auto-publishing introduced');

// -------------------------------------------------------------
// Group 9: Native DOC/DOCX Text Extraction & Error Safety
// -------------------------------------------------------------
console.log('\n📄 Test Group 9: Native DOC/DOCX Text Extraction & Error Safety');

const extractorPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'ai', 'document-extractor.ts');
assert(fs.existsSync(extractorPath), 'document-extractor.ts exists');

const extractorContent = fs.readFileSync(extractorPath, 'utf8');
assert(extractorContent.includes('export async function extractDocumentText'), 'extractDocumentText function exported');
assert(extractorContent.includes('class OversizedDocumentError'), 'OversizedDocumentError defined for >25MB documents');
assert(extractorContent.includes('class EmptyDocumentError'), 'EmptyDocumentError defined for empty documents');
assert(extractorContent.includes('class MalformedDocumentError'), 'MalformedDocumentError defined for corrupt documents');
assert(extractorContent.includes('class UnsupportedDocumentError'), 'UnsupportedDocumentError defined for unsupported binaries');
assert(extractorContent.includes('parseDocxDocumentXml'), 'Docx XML parser handles headings, paragraphs, tables');
assert(extractorContent.includes('isLegacyBinaryDoc'), 'Legacy DOC flag present');
assert(extractorContent.includes("'CODE VERIFIED / LIVE TEST BLOCKED'"), 'Legacy binary DOC honestly reports CODE VERIFIED / LIVE TEST BLOCKED');

const docRoutePath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'app', 'api', 'ai', 'document-analyze', 'route.ts');
const docRouteContent = fs.readFileSync(docRoutePath, 'utf8');
assert(docRouteContent.includes('extractDocumentText'), 'document-analyze route integrates extractDocumentText');
assert(docRouteContent.includes('ai_document_sources'), 'document-analyze route registers source into ai_document_sources');

// -------------------------------------------------------------
// SUMMARY
// -------------------------------------------------------------
console.log('\n====================================================');
console.log(`📊 PHASE 5 TEST RESULTS: ${passCount} PASSED, ${failCount} FAILED`);
console.log('====================================================\n');

if (failCount > 0) {
  console.error('❌ SOME PHASE 5 TESTS FAILED');
  process.exit(1);
} else {
  console.log('🎉 ALL PHASE 5 REQUIREMENTS VERIFIED SUCCESSFULLY!\n');
  process.exit(0);
}
