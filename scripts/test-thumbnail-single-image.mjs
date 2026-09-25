import { readFileSync } from 'fs';
import { resolve } from 'path';
import assert from 'assert';

console.log('====================================================');
console.log('VARTHA — AI THUMBNAIL STUDIO SINGLE IMAGE TEST SUITE');
console.log('====================================================');

let passed = 0;
let total = 0;

function test(description, fn) {
  total++;
  try {
    fn();
    passed++;
    console.log(`  ✅ PASS: ${description}`);
  } catch (err) {
    console.error(`  ❌ FAIL: ${description}`);
    console.error(`     Error: ${err.message}`);
    process.exitCode = 1;
  }
}

// 1. CreativeService & GenerateCreativeInput
console.log('\n📦 Group 1: CreativeService & Idempotency Bypass');

const creativeServicePath = resolve('apps/web/src/lib/ai/creative-service.ts');
const creativeServiceContent = readFileSync(creativeServicePath, 'utf8');

test('GenerateCreativeInput defines optional skipIdempotency boolean', () => {
  assert(
    creativeServiceContent.includes('skipIdempotency?: boolean;'),
    'GenerateCreativeInput should declare skipIdempotency?: boolean;'
  );
});

test('CreativeService defaults variantCount to 1 (not 3)', () => {
  assert(
    creativeServiceContent.includes('input.variantCount || 1'),
    'CreativeService should default variantCount to 1'
  );
  assert(
    !creativeServiceContent.includes('input.variantCount || 3'),
    'CreativeService should not default variantCount to 3'
  );
});

test('CreativeService idempotency check is skipped when skipIdempotency is truthy', () => {
  assert(
    creativeServiceContent.includes('if (!input.skipIdempotency) {'),
    'Idempotency check should be gated on !input.skipIdempotency'
  );
});

test('CreativeService retains AIC-01 schema compliance', () => {
  assert(!creativeServiceContent.includes('ai_provider:'), 'Must not use ai_provider column');
  assert(!creativeServiceContent.includes('ai_model:'), 'Must not use ai_model column');
  assert(creativeServiceContent.includes('provider: imageProvider.name,'), 'Uses DB column provider');
  assert(creativeServiceContent.includes('model: imageProvider.model,'), 'Uses DB column model');
  assert(creativeServiceContent.includes("status: 'DRAFT'"), 'Uses uppercase DRAFT');
});

// 2. Image Providers (Mock & Gemini)
console.log('\n🎨 Group 2: AI Image Providers (Single Image Default)');

const imageProviderPath = resolve('apps/web/src/lib/ai/image-provider.ts');
const imageProviderContent = readFileSync(imageProviderPath, 'utf8');

test('MockAIImageProvider defaults variantCount to 1 (not 3)', () => {
  assert(
    imageProviderContent.includes('MockAIImageProvider') &&
      imageProviderContent.includes('Math.max(1, Math.min(4, input.variantCount || 1))'),
    'Mock provider should default variantCount to 1'
  );
});

test('GeminiAIImageProvider defaults variantCount to 1 (not 3)', () => {
  assert(
    imageProviderContent.includes('GeminiAIImageProvider') &&
      imageProviderContent.includes('Math.max(1, Math.min(4, input.variantCount || 1))'),
    'Gemini provider should default variantCount to 1'
  );
});

test('GeminiAIImageProvider omits variation suffix when variantCount is 1', () => {
  assert(
    imageProviderContent.includes('variantCount > 1'),
    'Gemini provider should conditionally append variation suffix only when variantCount > 1'
  );
  assert(
    imageProviderContent.includes(': augmentedPrompt'),
    'Gemini provider should use clean prompt for single variant'
  );
});

// 3. API Route Rate-Limit Sanitization & Logging
console.log('\n🛡️ Group 3: Creatives API Route Error Sanitization');

const apiRoutePath = resolve('apps/web/src/app/api/ai/creatives/route.ts');
const apiRouteContent = readFileSync(apiRoutePath, 'utf8');

test('Creatives POST route logs [AI_CREATIVE_ERROR] server-side', () => {
  assert(
    apiRouteContent.includes("console.error('[AI_CREATIVE_ERROR]'"),
    'POST route should log [AI_CREATIVE_ERROR]'
  );
});

test('Creatives POST route maps 429/quota to friendly rate-limit message with HTTP 429', () => {
  assert(
    apiRouteContent.includes('HTTP 429') &&
      apiRouteContent.includes('RESOURCE_EXHAUSTED') &&
      apiRouteContent.includes('AI image generation is temporarily rate-limited. Please try again later.') &&
      apiRouteContent.includes('{ status: 429 }'),
    'POST route should return sanitized 429 response'
  );
});

// 4. ThumbnailSelectorModal UI & Workflow
console.log('\n🖼️ Group 4: ThumbnailSelectorModal Single-Image Workflow');

const modalPath = resolve('apps/web/src/components/admin/editor/ThumbnailSelectorModal.tsx');
const modalContent = readFileSync(modalPath, 'utf8');

test('Modal sends variantCount: 1 to API', () => {
  assert(
    modalContent.includes('variantCount: 1,'),
    'Modal should pass variantCount: 1'
  );
  assert(
    !modalContent.includes('variantCount: 3,'),
    'Modal must not pass variantCount: 3'
  );
});

test('Modal button label is Generate Image / ಚಿತ್ರ ರಚಿಸಿ (not 3 Variants)', () => {
  assert(
    modalContent.includes("'ಚಿತ್ರ ರಚಿಸಿ' : 'Generate Image'"),
    'Button label must say Generate Image / ಚಿತ್ರ ರಚಿಸಿ'
  );
  assert(
    !modalContent.includes('Generate 3 Variants'),
    'Button label must not say Generate 3 Variants'
  );
  assert(
    !modalContent.includes('3 ರೂಪಾಂತರಗಳನ್ನು ರಚಿಸಿ'),
    'Button label must not say 3 ರೂಪಾಂತರಗಳನ್ನು ರಚಿಸಿ'
  );
});

test('Modal has double-click protection via isGenerating guard', () => {
  assert(
    modalContent.includes('if (isGenerating || !aiPrompt.trim()) return;'),
    'handleGenerateAiImage must guard against concurrent clicks'
  );
});

test('Modal displays single image card preview (no 3-card grid)', () => {
  assert(
    !modalContent.includes('grid-cols-1 sm:grid-cols-3 gap-3'),
    'Should not use 3-column variant cards grid'
  );
  assert(
    modalContent.includes('Generated Image') || modalContent.includes('ರಚಿಸಲಾದ ಚಿತ್ರ'),
    'Should show Generated Image header'
  );
});

test('Modal footer provides USE THIS IMAGE action', () => {
  assert(
    modalContent.includes('USE THIS IMAGE') && modalContent.includes('ಈ ಚಿತ್ರವನ್ನು ಬಳಸಿ'),
    'Modal footer must provide USE THIS IMAGE button'
  );
  assert(
    !modalContent.includes('USE THIS (SELECTED VARIANT)'),
    'Modal footer should not say USE THIS (SELECTED VARIANT)'
  );
});

test('Modal footer provides GENERATE ANOTHER action with skipIdempotency: true', () => {
  assert(
    modalContent.includes('GENERATE ANOTHER') && modalContent.includes('ಮತ್ತೊಂದು ಚಿತ್ರ ರಚಿಸಿ'),
    'Modal footer must provide GENERATE ANOTHER button'
  );
  assert(
    modalContent.includes('handleGenerateAiImage(true)'),
    'GENERATE ANOTHER button must invoke handleGenerateAiImage(true) with skipIdempotency'
  );
});

test('Modal sanitizes rate limit errors in client catch block', () => {
  assert(
    modalContent.includes('AI image generation is temporarily rate-limited. Please try again later.'),
    'Modal must display sanitized rate limit message'
  );
});

test('handleUseSelectedVariant registers selection with backend', () => {
  assert(
    modalContent.includes('/api/ai/creatives/${creativeId}/select'),
    'handleUseSelectedVariant should notify select endpoint'
  );
});

// 5. Editorial AI Untouched Audit
console.log('\n🔒 Group 5: Editorial AI Integrity Audit (Strict Scope Isolation)');

const providerPath = resolve('apps/web/src/lib/ai/provider.ts');
const providerContent = readFileSync(providerPath, 'utf8');

test('apps/web/src/lib/ai/provider.ts is untouched and preserves thought-part filtering', () => {
  assert(providerContent.includes('part?.thought'), 'Thought part filtering must be preserved');
  assert(providerContent.includes('gemini-3.8-flash'), 'Text model default must be preserved');
});

const editorialAiPath = resolve('apps/web/src/lib/cms/editorial-ai.ts');
const editorialAiContent = readFileSync(editorialAiPath, 'utf8');

test('apps/web/src/lib/cms/editorial-ai.ts is untouched', () => {
  assert(editorialAiContent.includes('requestEditorialSuggestionsAction'), 'Editorial AI action preserved');
});

const assistPanelPath = resolve('apps/web/src/components/admin/editor/AIAssistPanel.tsx');
const assistPanelContent = readFileSync(assistPanelPath, 'utf8');

test('apps/web/src/components/admin/editor/AIAssistPanel.tsx is untouched', () => {
  assert(assistPanelContent.includes('runEditorialSuggestion'), 'AIAssistPanel preserved');
  assert(assistPanelContent.includes('Suggest Headlines'), 'Editorial buttons preserved');
});

console.log('\n====================================================');
console.log(`📊 TOTAL ASSERTIONS: ${total}`);
console.log(`   PASSED:           ${passed}`);
console.log(`   FAILED:           ${total - passed}`);
console.log('====================================================\n');

if (passed === total) {
  console.log('🎉 ALL AI THUMBNAIL STUDIO SINGLE-IMAGE TESTS PASSED!\n');
} else {
  process.exit(1);
}
