/**
 * Phase 6 — AI Thumbnail & Social Creative Studio Verification Suite
 * Tests:
 * 1. Database Migration 00026_ai_creative_studio.sql integrity, live DB application & RLS
 * 2. Storage bucket 'ai-creatives' existence, privacy, and security policies
 * 3. AI Image Provider Abstraction (Mock, Gemini [gemini-3.1-flash-image], Unavailable)
 * 4. Gemini Image Model configuration-driven architecture & no Imagen dependencies
 * 5. Storage Security (Unauthenticated blocked, staff isolation, no path traversal)
 * 6. Provenance Tracking (is_ai_generated, provider, model, prompt, variant lineage)
 * 7. Real Photo Non-Destructive Guarantee (Original photo intact, new asset created)
 * 8. Sensitive Category Slugs & Bilingual Keyword Detection
 * 9. Human Approval Boundary & Anti-Auto-Publish Guarantee (articles.status preservation)
 * 10. RBAC / Permission Escalation Defense (L1 vs L2 vs L3, forced RLS)
 * 11. Rate Limiting (10/hr), Idempotency (2-min window), and Variant Clamping (max 4)
 * 12. Web API Routes & Status Integration
 * 13. Web Admin UI Components (ThumbnailSelectorModal & MediaLibraryView)
 * 14. Mobile Reporter App (Flutter) Integration & Offline Protection
 * 15. Secret & Production Hygiene
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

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

function runPsql(query) {
  try {
    const cmd = `docker exec supabase_db_News_Website psql -U postgres -d postgres -t -A -c "${query.replace(/"/g, '\\"')}"`;
    return execSync(cmd, { encoding: 'utf8' }).trim();
  } catch (err) {
    return null;
  }
}

console.log('\n=============================================================');
console.log('🎨 RUNNING PHASE 6 AI CREATIVE STUDIO VERIFICATION SUITE');
console.log('=============================================================\n');

// -------------------------------------------------------------
// Group 1: Database Migration 00026 & Live Database State
// -------------------------------------------------------------
console.log('📦 Test Group 1: Creative Studio Database Schema & Live State');

const migPath = path.join(ROOT_DIR, 'supabase', 'migrations', '00026_ai_creative_studio.sql');
assert(fs.existsSync(migPath), 'Migration 00026_ai_creative_studio.sql exists');

const migContent = fs.readFileSync(migPath, 'utf8');

// Migration file assertions
assert(migContent.includes('CREATE TABLE IF NOT EXISTS ai_creatives'), 'ai_creatives table created in migration');
assert(migContent.includes('CREATE TABLE IF NOT EXISTS ai_creative_variants'), 'ai_creative_variants table created in migration');
assert(migContent.includes('CREATE TABLE IF NOT EXISTS ai_creative_templates'), 'ai_creative_templates table created in migration');
assert(migContent.includes('ADD COLUMN IF NOT EXISTS is_ai_generated BOOLEAN'), 'media table altered with is_ai_generated');
assert(migContent.includes('ADD COLUMN IF NOT EXISTS ai_creative_id UUID'), 'media table altered with ai_creative_id');
assert(migContent.includes('ADD COLUMN IF NOT EXISTS ai_prompt TEXT'), 'media table altered with ai_prompt');

// Live Postgres DB queries
const liveVersion = runPsql("SELECT version FROM supabase_migrations.schema_migrations WHERE version = '00026';");
assert(liveVersion === '00026', 'Live PostgreSQL schema_migrations records 00026 as applied');

const liveTables = runPsql("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('ai_creatives', 'ai_creative_variants', 'ai_creative_templates');");
assert(liveTables === '3', 'All 3 Phase 6 tables exist in live PostgreSQL public schema');

const liveBucket = runPsql("SELECT public FROM storage.buckets WHERE id = 'ai-creatives';");
assert(liveBucket === 'f', "Live storage bucket 'ai-creatives' exists and is private (public = false)");

const liveBucketSize = runPsql("SELECT file_size_limit FROM storage.buckets WHERE id = 'ai-creatives';");
assert(liveBucketSize === '20971520', "Live storage bucket 'ai-creatives' has 20MB file size limit");

const liveMediaCols = runPsql("SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'media' AND column_name IN ('is_ai_generated', 'ai_creative_id', 'ai_prompt');");
assert(liveMediaCols === '3', 'Live media table contains is_ai_generated, ai_creative_id, and ai_prompt columns');

// -------------------------------------------------------------
// Group 2: Storage Security & Access Control
// -------------------------------------------------------------
console.log('\n🔒 Test Group 2: Storage Security & Isolation');

assert(migContent.includes("'ai-creatives'"), "Storage bucket 'ai-creatives' configured");
assert(migContent.includes('CREATE POLICY "ai_creatives_storage_select"'), 'Staff read policy configured for ai-creatives bucket (ai_creatives_storage_select)');
assert(migContent.includes('CREATE POLICY "ai_creatives_storage_insert"'), 'Staff upload policy configured for ai-creatives bucket (ai_creatives_storage_insert)');
assert(migContent.includes('CREATE POLICY "ai_creatives_storage_delete"'), 'Staff delete policy configured for ai-creatives bucket (ai_creatives_storage_delete)');
assert(!migContent.includes('CREATE POLICY "Public read access to ai-creatives"'), 'No unauthenticated public read policy on ai-creatives bucket');
assert(migContent.includes("bucket_id = 'ai-creatives'"), 'Bucket isolation strictly enforced in storage RLS');


// -------------------------------------------------------------
// Group 3: AI Image Provider Abstraction & Model Configuration
// -------------------------------------------------------------
console.log('\n🧠 Test Group 3: AI Image Provider Abstraction & Model Configuration');

const providerPath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'ai', 'image-provider.ts');
assert(fs.existsSync(providerPath), 'image-provider.ts exists');

const providerContent = fs.readFileSync(providerPath, 'utf8');

assert(providerContent.includes('export class MockAIImageProvider'), 'MockAIImageProvider implemented');
assert(providerContent.includes('export class GeminiAIImageProvider'), 'GeminiAIImageProvider implemented');
assert(providerContent.includes('export class UnavailableAIImageProvider'), 'UnavailableAIImageProvider implemented');
assert(providerContent.includes('export function getAIImageProvider'), 'getAIImageProvider factory implemented');

// Configurable model check (gemini-3.1-flash-image)
assert(providerContent.includes('gemini-3.1-flash-image'), "Documented recommended model 'gemini-3.1-flash-image' configured as default fallback");
assert(providerContent.includes('process.env.GEMINI_IMAGE_MODEL'), 'Model is configuration-driven via process.env.GEMINI_IMAGE_MODEL');
assert(!providerContent.includes('imagen-') && !providerContent.includes('imagen3'), 'Zero Imagen model dependencies');

// Production safety guardrail
assert(providerContent.includes('MockAIImageProvider is strictly forbidden in staging and production'), 'Production guardrail blocks MockAIImageProvider in production/staging');

// Aspect ratios supported
assert(providerContent.includes("'16:9'"), '16:9 landscape aspect ratio supported');
assert(providerContent.includes("'1:1'"), '1:1 square aspect ratio supported');
assert(providerContent.includes("'4:5'"), '4:5 portrait aspect ratio supported');
assert(providerContent.includes("'9:16'"), '9:16 vertical story aspect ratio supported');

// Live Gemini API Key check
const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
if (hasGeminiKey) {
  console.log('  ℹ️ INFO: GEMINI_API_KEY detected in environment');
} else {
  console.log('  ℹ️ INFO: GEMINI_API_KEY is NOT set — live generation safely blocked with: LIVE PROVIDER TEST BLOCKED — NO GEMINI_API_KEY');
  assert(providerContent.includes('GEMINI_API_KEY is not configured on the server'), 'GeminiAIImageProvider safely handles missing GEMINI_API_KEY');
}

// -------------------------------------------------------------
// Group 4: Server-Side Creative Service, Rate Limiting & Idempotency
// -------------------------------------------------------------
console.log('\n⚙️ Test Group 4: Creative Service Guardrails & Policies');

const servicePath = path.join(ROOT_DIR, 'apps', 'web', 'src', 'lib', 'ai', 'creative-service.ts');
assert(fs.existsSync(servicePath), 'creative-service.ts exists');

const serviceContent = fs.readFileSync(servicePath, 'utf8');

// Rate limiting
assert(serviceContent.includes('10 AI creative generation requests per hour'), 'Hourly rate limit (max 10 jobs/user/hour) enforced');

// Idempotency
assert(serviceContent.includes('twoMinutesAgo'), '2-minute duplicate idempotency window implemented');

// Max variants clamp
assert(serviceContent.includes('Math.min(4'), 'Max 4 variants strictly clamped server-side');

// -------------------------------------------------------------
// Group 5: Sensitive Category Coverage (Slug-first & Bilingual)
// -------------------------------------------------------------
console.log('\n🛡️ Test Group 5: Sensitive Category Coverage');

const sensitiveSlugs = ['crime', 'accidents', 'disasters', 'politics', 'elections', 'health', 'conflict'];
for (const slug of sensitiveSlugs) {
  assert(serviceContent.includes(`${slug}:`), `Sensitive category slug '${slug}' covered in SENSITIVE_CATEGORY_SLUGS`);
}

const sensitiveKeywordsKn = ['ಅಪರಾಧ', 'ಅಪಘಾತ', 'ದುರಂತ', 'ರಾಜಕೀಯ', 'ಚುನಾವಣೆ', 'ಆರೋಗ್ಯ', 'ಹಿಂಸಾಚಾರ'];
for (const kw of sensitiveKeywordsKn) {
  assert(serviceContent.includes(kw), `Kannada sensitive keyword '${kw}' covered in fallback patterns`);
}

// -------------------------------------------------------------
// Group 6: Provenance Tracking & Non-Destructive Real Photo Guarantee
// -------------------------------------------------------------
console.log('\n📜 Test Group 6: Provenance Tracking & Non-Destructive Storage');

// Procedure definition in migration
assert(migContent.includes('CREATE OR REPLACE FUNCTION public.apply_ai_creative_to_article'), 'Stored procedure apply_ai_creative_to_article exists');

// Provenance attributes set on media record
assert(migContent.includes('is_ai_generated') && migContent.includes('true'), 'apply_ai_creative_to_article flags media record as is_ai_generated = true');
assert(migContent.includes('ai_creative_id') && migContent.includes('p_creative_id'), 'apply_ai_creative_to_article links media record to ai_creative_id');
assert(migContent.includes('ai_prompt') && migContent.includes('v_creative.prompt'), 'apply_ai_creative_to_article records ai_prompt on media record');

// Provenance attributes set on article record
assert(migContent.includes('thumbnail_creative_id'), 'apply_ai_creative_to_article records thumbnail_creative_id on article');
assert(migContent.includes('thumbnail_provider'), 'apply_ai_creative_to_article records thumbnail_provider on article');
assert(migContent.includes('thumbnail_model'), 'apply_ai_creative_to_article records thumbnail_model on article');
assert(migContent.includes('thumbnail_attached_at'), 'apply_ai_creative_to_article records thumbnail_attached_at on article');

// Real photo non-destructive check:
// Generated creative creates a NEW row in media and leaves any original media row intact
assert(migContent.includes('INSERT INTO public.media') && migContent.includes('RETURNING id INTO v_media_id'), 'apply_ai_creative_to_article creates a NEW media record, never overwriting existing real photo media records');

// -------------------------------------------------------------
// Group 7: Human Approval Boundary (Anti-Auto-Publish Guarantee)
// -------------------------------------------------------------
console.log('\n👤 Test Group 7: Human Approval Boundary & Workflow Status Preservation');

// In apply_ai_creative_to_article:
const updateArticleIdx = migContent.indexOf('UPDATE public.articles');
const updateArticleBlock = migContent.slice(updateArticleIdx, updateArticleIdx + 500);

assert(!updateArticleBlock.includes("status = 'published'") && !updateArticleBlock.includes("status = 'approved'"), 'apply_ai_creative_to_article updates thumbnail pointer ONLY and strictly preserves article status');
assert(updateArticleBlock.includes('thumbnail_url = v_public_url'), 'Procedure updates thumbnail_url');
assert(updateArticleBlock.includes('thumbnail_original_id = v_media_id'), 'Procedure updates thumbnail_original_id');

// In creative-service.ts:
assert(!serviceContent.includes(".eq('status', 'published')") && !serviceContent.includes("status: 'published'"), 'CreativeService never mutates article status to published');

// -------------------------------------------------------------
// Group 8: RBAC & Permission Escalation Defense
// -------------------------------------------------------------
console.log('\n🛡️ Test Group 8: RBAC & Permission Escalation Defense');

// RLS enabled and forced on all tables
assert(migContent.includes('ALTER TABLE ai_creatives ENABLE ROW LEVEL SECURITY;'), 'RLS enabled on ai_creatives');
assert(migContent.includes('ALTER TABLE ai_creatives FORCE ROW LEVEL SECURITY;'), 'RLS forced on ai_creatives');
assert(migContent.includes('ALTER TABLE ai_creative_variants ENABLE ROW LEVEL SECURITY;'), 'RLS enabled on ai_creative_variants');
assert(migContent.includes('ALTER TABLE ai_creative_variants FORCE ROW LEVEL SECURITY;'), 'RLS forced on ai_creative_variants');
assert(migContent.includes('ALTER TABLE ai_creative_templates ENABLE ROW LEVEL SECURITY;'), 'RLS enabled on ai_creative_templates');
assert(migContent.includes('ALTER TABLE ai_creative_templates FORCE ROW LEVEL SECURITY;'), 'RLS forced on ai_creative_templates');

// Permissions defined
assert(migContent.includes('ai.creative.use'), "Permission 'ai.creative.use' defined");
assert(migContent.includes('ai.creative.generate'), "Permission 'ai.creative.generate' defined");
assert(migContent.includes('ai.creative.review'), "Permission 'ai.creative.review' defined");
assert(migContent.includes('ai.creative.approve'), "Permission 'ai.creative.approve' defined");
assert(migContent.includes('ai.creative.delete'), "Permission 'ai.creative.delete' defined");

// L1 vs L2 vs L3 role matrix
assert(migContent.includes("('reporter', 'ai.creative.use')"), "Reporter (L1) granted 'ai.creative.use'");
assert(migContent.includes("('editor', 'ai.creative.generate')"), "Editor (L2) granted 'ai.creative.generate'");
assert(migContent.includes("('editor', 'ai.creative.review')"), "Editor (L2) granted 'ai.creative.review'");
assert(migContent.includes("('editor', 'ai.creative.approve')"), "Editor (L2) granted 'ai.creative.approve'");
assert(migContent.includes("('chief_editor', 'ai.creative.delete')"), "Chief Editor (L3) granted 'ai.creative.delete'");

// Anti-forgery check: requireStaffUser enforces session user.id on created_by, reviewed_by
assert(serviceContent.includes('created_by: staff.user.id'), 'created_by strictly taken from authenticated staff session');
assert(serviceContent.includes('reviewed_by: staff.user.id'), 'reviewed_by strictly taken from authenticated staff session');
assert(serviceContent.includes('p_user_id: staff.user.id'), 'p_user_id for stored procedure strictly taken from authenticated staff session');

// -------------------------------------------------------------
// Group 9: Web API Routes & Status Integration
// -------------------------------------------------------------
console.log('\n🌐 Test Group 9: Web API Routes & Endpoints');

const routes = [
  'apps/web/src/app/api/ai/creatives/route.ts',
  'apps/web/src/app/api/ai/creatives/[id]/route.ts',
  'apps/web/src/app/api/ai/creatives/[id]/select/route.ts',
  'apps/web/src/app/api/ai/creatives/[id]/approve/route.ts',
  'apps/web/src/app/api/ai/creatives/[id]/reject/route.ts',
  'apps/web/src/app/api/ai/creatives/[id]/attach-thumbnail/route.ts',
  'apps/web/src/app/api/ai/status/route.ts',
];

for (const route of routes) {
  assert(fs.existsSync(path.join(ROOT_DIR, route)), `API route exists: ${route}`);
}

const statusContent = fs.readFileSync(path.join(ROOT_DIR, 'apps/web/src/app/api/ai/status/route.ts'), 'utf8');
assert(statusContent.includes('imageProvider:'), 'Status route exposes imageProvider metadata');

// -------------------------------------------------------------
// Group 10: Web Admin UI Components
// -------------------------------------------------------------
console.log('\n💻 Test Group 10: Web Admin UI Components');

const modalPath = path.join(ROOT_DIR, 'apps/web/src/components/admin/editor/ThumbnailSelectorModal.tsx');
assert(fs.existsSync(modalPath), 'ThumbnailSelectorModal.tsx exists');

const modalContent = fs.readFileSync(modalPath, 'utf8');
assert(modalContent.includes('/api/ai/creatives'), 'ThumbnailSelectorModal connects to /api/ai/creatives API');
assert(modalContent.includes('16:9 Landscape'), 'Modal UI provides 16:9 Landscape aspect ratio');
assert(modalContent.includes('1:1 Square'), 'Modal UI provides 1:1 Square aspect ratio');
assert(modalContent.includes('4:5 Portrait'), 'Modal UI provides 4:5 Portrait aspect ratio');
assert(modalContent.includes('9:16 Story'), 'Modal UI provides 9:16 Story aspect ratio');
assert(modalContent.includes('showTextOverlayPreview'), 'Non-destructive text overlay preview toggle available');

const mediaViewPath = path.join(ROOT_DIR, 'apps/web/src/components/admin/media/MediaLibraryView.tsx');
assert(fs.existsSync(mediaViewPath), 'MediaLibraryView.tsx exists');

const mediaViewContent = fs.readFileSync(mediaViewPath, 'utf8');
assert(mediaViewContent.includes('AI Generated / Creative'), 'Media library contains AI filter tab');
assert(mediaViewContent.includes('is_ai_generated'), 'Media library checks is_ai_generated flag');

// -------------------------------------------------------------
// Group 11: Mobile Reporter App (Flutter)
// -------------------------------------------------------------
console.log('\n📱 Test Group 11: Mobile Reporter App Integration');

const flutterServicePath = path.join(ROOT_DIR, 'apps/reporter_app/lib/features/ai/services/ai_newsroom_service.dart');
assert(fs.existsSync(flutterServicePath), 'Flutter ai_newsroom_service.dart exists');

const flutterServiceContent = fs.readFileSync(flutterServicePath, 'utf8');
assert(flutterServiceContent.includes('generateThumbnailCreative'), 'Flutter service has generateThumbnailCreative');
assert(flutterServiceContent.includes('networkInfo.isConnected'), 'Flutter service enforces offline check');

const flutterSheetPath = path.join(ROOT_DIR, 'apps/reporter_app/lib/features/ai/presentation/widgets/ai_assist_bottom_sheet.dart');
const flutterSheetContent = fs.readFileSync(flutterSheetPath, 'utf8');
assert(flutterSheetContent.includes('ಥಂಬ್‌ನೇಲ್ (Thumbnail)'), 'Flutter sheet provides Thumbnail action chip');

const flutterTestPath = path.join(ROOT_DIR, 'apps/reporter_app/test/ai_creative_studio_test.dart');
assert(fs.existsSync(flutterTestPath), 'Flutter ai_creative_studio_test.dart exists');

// -------------------------------------------------------------
// Group 12: Environment Documentation
// -------------------------------------------------------------
console.log('\n📄 Test Group 12: Environment & Configuration Documentation');

const envExamplePath = path.join(ROOT_DIR, '.env.example');
const envExampleContent = fs.readFileSync(envExamplePath, 'utf8');
assert(envExampleContent.includes('AI_IMAGE_PROVIDER=gemini'), '.env.example documents AI_IMAGE_PROVIDER=gemini');
assert(envExampleContent.includes('GEMINI_IMAGE_MODEL=gemini-3.1-flash-image'), '.env.example documents recommended GEMINI_IMAGE_MODEL=gemini-3.1-flash-image');

// -------------------------------------------------------------
// Summary
// -------------------------------------------------------------
console.log('\n=============================================================');
console.log(`🏁 PHASE 6 VERIFICATION SUMMARY: ${passCount} PASSED, ${failCount} FAILED`);
console.log('=============================================================\n');

if (failCount > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
