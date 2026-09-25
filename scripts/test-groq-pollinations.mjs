import assert from 'assert';
import { resolve } from 'path';
import { readFileSync } from 'fs';

console.log('========================================================');
console.log('VARTHA — GROQ & POLLINATIONS FREE AI INTEGRATION TESTS');
console.log('========================================================');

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

// 1. PollinationsAIImageProvider Inspection
console.log('\n🎨 Group 1: PollinationsAIImageProvider (Free FLUX.1 Engine)');

const imageProviderPath = resolve('apps/web/src/lib/ai/image-provider.ts');
const imageProviderContent = readFileSync(imageProviderPath, 'utf8');

test('image-provider.ts exports PollinationsAIImageProvider', () => {
  assert(
    imageProviderContent.includes('export class PollinationsAIImageProvider implements AIImageProvider'),
    'PollinationsAIImageProvider must be defined and exported'
  );
});

test('PollinationsAIImageProvider sets model to flux and name to pollinations', () => {
  assert(imageProviderContent.includes("readonly name = 'pollinations'"), 'Provider name must be pollinations');
  assert(imageProviderContent.includes("readonly model = 'flux'"), 'Provider model must be flux');
});

test('PollinationsAIImageProvider isAvailable() returns true without API keys', () => {
  assert(
    imageProviderContent.includes('isAvailable(): boolean {\n    return true;') ||
    imageProviderContent.includes('isAvailable(): boolean {\r\n    return true;'),
    'isAvailable() must return true'
  );
});

test('PollinationsAIImageProvider targets image.pollinations.ai with FLUX and nologo', () => {
  assert(imageProviderContent.includes('https://image.pollinations.ai/prompt/'), 'Must use Pollinations URL');
  assert(imageProviderContent.includes('model=flux'), 'Must specify model=flux');
  assert(imageProviderContent.includes('nologo=true'), 'Must specify nologo=true');
});

test('getAIImageProvider supports pollinations provider type', () => {
  assert(
    imageProviderContent.includes("providerType === 'pollinations'"),
    'getAIImageProvider must handle pollinations'
  );
  assert(
    imageProviderContent.includes('new PollinationsAIImageProvider()'),
    'getAIImageProvider must instantiate PollinationsAIImageProvider'
  );
});

// 2. GroqAIProvider Inspection
console.log('\n⚡ Group 2: GroqAIProvider (Free Llama 3.3 70B Engine)');

const providerPath = resolve('apps/web/src/lib/ai/provider.ts');
const providerContent = readFileSync(providerPath, 'utf8');

test('provider.ts exports GroqAIProvider', () => {
  assert(
    providerContent.includes('export class GroqAIProvider implements AIProvider'),
    'GroqAIProvider must be defined and exported'
  );
});

test('GroqAIProvider sets default model to llama-3.3-70b-versatile', () => {
  assert(
    providerContent.includes("process.env.GROQ_MODEL?.trim() || 'llama-3.3-70b-versatile'"),
    'GroqAIProvider must default to llama-3.3-70b-versatile'
  );
  assert(providerContent.includes("readonly name = 'groq'"), 'Provider name must be groq');
});

test('GroqAIProvider targets api.groq.com/openai/v1/chat/completions', () => {
  assert(
    providerContent.includes('https://api.groq.com/openai/v1/chat/completions'),
    'Must target Groq chat completions endpoint'
  );
  assert(
    providerContent.includes('Authorization: `Bearer ${this.apiKey}`') ||
    providerContent.includes("Authorization: `Bearer ${this.apiKey}`"),
    'Must send Bearer token Authorization header'
  );
});

test('GroqAIProvider supports response_format json_object mode', () => {
  assert(
    providerContent.includes('response_format: jsonMode ? { type: \'json_object\' } : undefined'),
    'Must support json_object mode'
  );
});

test('GroqAIProvider implements all required AIProvider methods', () => {
  const methods = [
    'generateHeadlines',
    'generateSummary',
    'translateContent',
    'generateSeo',
    'generateSocialCopy',
    'suggestTags',
    'extractDocumentFacts',
    'transcribeAudio',
    'reviewArticleWarnings',
    'reviewEditorial',
    'detectDuplicates',
    'generateEmbedding',
  ];
  for (const m of methods) {
    assert(
      providerContent.includes(`async ${m}(`),
      `GroqAIProvider must implement ${m}`
    );
  }
});

test('getAIProvider automatically resolves to groq when GROQ_API_KEY is present or AI_PROVIDER=groq', () => {
  assert(
    providerContent.includes("process.env.GROQ_API_KEY ? 'groq'"),
    'getAIProvider must check for GROQ_API_KEY'
  );
  assert(
    providerContent.includes("providerType === 'groq'"),
    'getAIProvider must handle providerType === groq'
  );
  assert(
    providerContent.includes('new GroqAIProvider()'),
    'getAIProvider must instantiate GroqAIProvider'
  );
});

// 3. Editorial AI providerMode mapping
console.log('\n📝 Group 3: Editorial AI Status & Provider Mode Mapping');

const editorialAiPath = resolve('apps/web/src/lib/cms/editorial-ai.ts');
const editorialAiContent = readFileSync(editorialAiPath, 'utf8');

test('editorial-ai.ts maps groq to LIVE_AI providerMode in requestEditorialSuggestionsAction', () => {
  assert(
    editorialAiContent.includes("provider.name === 'gemini' || provider.name === 'groq'"),
    'editorial-ai.ts must treat groq as LIVE_AI'
  );
});

test('editorial-ai.ts maps groq to LIVE_AI in getEditorialAIStatusAction', () => {
  const count = (editorialAiContent.match(/provider\.name === 'gemini' \|\| provider\.name === 'groq'/g) || []).length;
  assert(count >= 2, 'Both action functions in editorial-ai.ts must treat groq as LIVE_AI');
});

// 4. CreativeService storage extension support
console.log('\n💾 Group 4: CreativeService Storage Extension');

const creativeServicePath = resolve('apps/web/src/lib/ai/creative-service.ts');
const creativeServiceContent = readFileSync(creativeServicePath, 'utf8');

test('creative-service.ts uploads .jpg for image/jpeg from Pollinations', () => {
  assert(
    creativeServiceContent.includes("variant.mimeType === 'image/jpeg'"),
    'Must detect image/jpeg'
  );
  assert(
    creativeServiceContent.includes("? 'jpg'"),
    'Must map image/jpeg to jpg extension'
  );
});

// 5. Environment Example Documentation
console.log('\n📄 Group 5: Environment Example Documentation');

const envExamplePath = resolve('.env.example');
const envExampleContent = readFileSync(envExamplePath, 'utf8');

test('.env.example documents AI_PROVIDER=groq and GROQ_API_KEY', () => {
  assert(envExampleContent.includes('AI_PROVIDER=groq'), 'Documents AI_PROVIDER=groq');
  assert(envExampleContent.includes('GROQ_API_KEY='), 'Documents GROQ_API_KEY');
  assert(envExampleContent.includes('GROQ_MODEL=llama-3.3-70b-versatile'), 'Documents GROQ_MODEL');
});

test('.env.example documents AI_IMAGE_PROVIDER=pollinations', () => {
  assert(envExampleContent.includes('AI_IMAGE_PROVIDER=pollinations'), 'Documents AI_IMAGE_PROVIDER=pollinations');
});

console.log('\n========================================================');
console.log(`📊 TOTAL ASSERTIONS: ${total}`);
console.log(`   PASSED:           ${passed}`);
console.log(`   FAILED:           ${total - passed}`);
console.log('========================================================\n');

if (passed === total) {
  console.log('🎉 ALL GROQ & POLLINATIONS INTEGRATION TESTS PASSED!\n');
} else {
  process.exit(1);
}
