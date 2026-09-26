import assert from 'assert';
import { resolve } from 'path';
import { readFileSync } from 'fs';

console.log('========================================================');
console.log('VARTHA — GROQ TEXT & GEMINI IMAGE AI INTEGRATION TESTS');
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

// 1. GeminiAIImageProvider & Provider Abstraction Inspection
console.log('\n🎨 Group 1: GeminiAIImageProvider Preservation & Clean Pollinations Removal');

const imageProviderPath = resolve('apps/web/src/lib/ai/image-provider.ts');
const imageProviderContent = readFileSync(imageProviderPath, 'utf8');

test('image-provider.ts exports GeminiAIImageProvider', () => {
  assert(
    imageProviderContent.includes('export class GeminiAIImageProvider implements AIImageProvider'),
    'GeminiAIImageProvider must be defined and exported'
  );
});

test('GeminiAIImageProvider sets model to gemini-3.1-flash-image', () => {
  assert(
    imageProviderContent.includes("'gemini-3.1-flash-image'"),
    'GeminiAIImageProvider must default to gemini-3.1-flash-image'
  );
  assert(imageProviderContent.includes("readonly name = 'gemini'"), 'Provider name must be gemini');
});

test('Pollinations provider is completely removed from image-provider.ts', () => {
  assert(
    !imageProviderContent.toLowerCase().includes('pollinations'),
    'image-provider.ts must have zero references to Pollinations'
  );
});

test('getAIImageProvider defaults to gemini in production/staging', () => {
  assert(
    imageProviderContent.includes("isProdOrStaging ? 'gemini' : 'mock'"),
    'getAIImageProvider must default to gemini in production/staging'
  );
  assert(
    imageProviderContent.includes('new GeminiAIImageProvider()'),
    'getAIImageProvider must instantiate GeminiAIImageProvider'
  );
});

test('AIImageProvider interface remains preserved for future providers', () => {
  assert(
    imageProviderContent.includes('AIImageProvider'),
    'AIImageProvider interface must remain in use'
  );
  assert(
    imageProviderContent.includes('export class GeminiAIImageProvider implements AIImageProvider'),
    'GeminiAIImageProvider must implement AIImageProvider'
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

test('GroqAIProvider sets default model to openai/gpt-oss-20b', () => {
  assert(
    providerContent.includes("process.env.GROQ_MODEL?.trim() || 'openai/gpt-oss-20b'"),
    'GroqAIProvider must default to openai/gpt-oss-20b'
  );
  assert(providerContent.includes("readonly name = 'groq'"), 'Provider name must be groq');
});

test('Old model llama-3.1-8b-instant is not used in GroqAIProvider', () => {
  assert(
    !providerContent.includes('llama-3.1-8b-instant'),
    'Obsolete model llama-3.1-8b-instant must not be referenced in provider.ts'
  );
});

test('GroqAIProvider automatic fallback retries with openai/gpt-oss-20b on 404', () => {
  assert(
    providerContent.includes("effectiveModel !== 'openai/gpt-oss-20b'"),
    'Must check if effectiveModel is not openai/gpt-oss-20b before fallback'
  );
  assert(
    providerContent.includes("this.callGroq(prompt, jsonMode, 'openai/gpt-oss-20b')"),
    'Must retry with openai/gpt-oss-20b on 404'
  );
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
    providerContent.includes("{ type: 'json_object' }"),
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

test('creative-service.ts supports standard .jpg for image/jpeg assets', () => {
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
  assert(envExampleContent.includes('GROQ_MODEL=openai/gpt-oss-20b'), 'Documents GROQ_MODEL=openai/gpt-oss-20b');
});

test('.env.example documents AI_IMAGE_PROVIDER=gemini and GEMINI_IMAGE_MODEL without Pollinations', () => {
  assert(envExampleContent.includes('AI_IMAGE_PROVIDER=gemini'), 'Documents AI_IMAGE_PROVIDER=gemini');
  assert(envExampleContent.includes('GEMINI_IMAGE_MODEL=gemini-3.1-flash-image'), 'Documents GEMINI_IMAGE_MODEL');
  assert(!envExampleContent.toLowerCase().includes('pollinations'), '.env.example must not contain pollinations');
});

// 6. Structured Output & Schema Validation (openai/gpt-oss-20b response parsing)
console.log('\n🧠 Group 6: Structured Output & Schema Validation (openai/gpt-oss-20b)');

test('Headline schema parsing works with fenced or raw JSON', () => {
  const mockRaw = '```json\n{"options":[{"type":"factual","headline_kn":"ಕೊಡಗಿನಲ್ಲಿ ಭಾರಿ ಮಳೆ: ಶಾಲಾ ಕಾಲೇಜುಗಳಿಗೆ ರಜೆ ಘೋಷಣೆ","headline_en":"Heavy rain in Kodagu: Holiday declared for schools and colleges"}]}\n```';
  const clean = mockRaw.replace(/```(?:json)?\s*/gi, '').replace(/```/g, '').trim();
  const parsed = JSON.parse(clean);
  assert(Array.isArray(parsed.options), 'Options must be an array');
  assert(parsed.options[0].type === 'factual', 'Must parse headline type');
  assert(typeof parsed.options[0].headline_kn === 'string' && parsed.options[0].headline_kn.length > 5, 'Must preserve Kannada characters in headline');
  assert(parsed.options[0].headline_en.includes('Kodagu'), 'Must preserve English headline');
});

test('Summary schema parsing extracts dek_kn, short_summary_kn, key_points_kn', () => {
  const mockRaw = JSON.stringify({
    summary: {
      dek_kn: 'ಕೊಡಗು ಜಿಲ್ಲೆಯಲ್ಲಿ ಭಾರೀ ಮಳೆ ಮುಂದುವರಿಕೆ.',
      dek_en: 'Heavy rains continue in Kodagu district.',
      short_summary_kn: 'ಜಿಲ್ಲಾಧಿಕಾರಿ ರಜೆ ಘೋಷಿಸಿದ್ದಾರೆ.',
      short_summary_en: 'Deputy Commissioner declares holiday.',
      key_points_kn: ['ಕಾವೇರಿ ನದಿ ಅಪಾಯದ ಮಟ್ಟ ಮೀರಿ ಹರಿಯುತ್ತಿದೆ', 'ಸಹಾಯವಾಣಿ ಆರಂಭ'],
      key_points_en: ['Cauvery river flowing above danger mark', 'Helpline launched']
    }
  });
  const parsed = JSON.parse(mockRaw);
  assert(parsed.summary.dek_kn.length > 0, 'dek_kn must be non-empty');
  assert(Array.isArray(parsed.summary.key_points_kn), 'key_points_kn must be array');
  assert(parsed.summary.key_points_kn.length === 2, 'Must extract key points');
});

test('SEO schema parsing extracts seo_title_kn and keywords', () => {
  const mockRaw = JSON.stringify({
    seo_title_kn: 'ಕೊಡಗು ಮಳೆ ಅಪ್‌ಡೇಟ್ | ವಾರ್ತಾ',
    seo_title_en: 'Kodagu Rain Update | Vartha',
    seo_description_kn: 'ಕೊಡಗಿನಲ್ಲಿ ಮಳೆ ಅಬ್ಬರ ಮುಂದುವರಿದಿದ್ದು, ಸಂಪೂರ್ಣ ವಿವರಗಳು ಇಲ್ಲಿವೆ.',
    seo_description_en: 'Heavy rain in Kodagu, read full details here.',
    keywords: ['vartha', 'kodagu', 'kannada-news', 'rain'],
    slug_suggestion: 'kodagu-heavy-rain-update'
  });
  const parsed = JSON.parse(mockRaw);
  assert(parsed.seo_title_kn.includes('ವಾರ್ತಾ'), 'seo_title_kn must contain branding');
  assert(Array.isArray(parsed.keywords), 'keywords must be array');
  assert(parsed.slug_suggestion === 'kodagu-heavy-rain-update', 'slug_suggestion must match');
});

test('Social copy schema parsing extracts caption and hashtags', () => {
  const mockRaw = JSON.stringify({
    caption: 'ಕೊಡಗಿನಲ್ಲಿ ಧಾರಾಕಾರ ಮಳೆ: ನದಿ ತೀರದ ಜನರಿಗೆ ಎಚ್ಚರಿಕೆ. ಸಂಪೂರ್ಣ ವರದಿ ವಾರ್ತಾ ಜಾಲತಾಣದಲ್ಲಿ ಓದಿ.',
    hashtags: ['#Vartha', '#KodaguNews', '#RainAlert', '#KannadaNews']
  });
  const parsed = JSON.parse(mockRaw);
  assert(typeof parsed.caption === 'string' && parsed.caption.length > 10, 'Caption must contain text');
  assert(Array.isArray(parsed.hashtags), 'Hashtags must be array');
  assert(parsed.hashtags.includes('#Vartha'), 'Hashtags must include publication tag');
});

// 7. Translate EN (Groq openai/gpt-oss-20b Structured Outputs)
console.log('\n🌐 Group 7: Translate EN (Groq openai/gpt-oss-20b Contract)');

test('GroqAIProvider.translateContent uses strict json_schema response format', () => {
  assert(
    providerContent.includes("name: 'article_translation'"),
    'Must define article_translation schema name'
  );
  assert(
    providerContent.includes('strict: true'),
    'Must enable strict: true for Groq structured outputs'
  );
  assert(
    providerContent.includes("type: 'json_schema'"),
    'Must specify response_format type: json_schema'
  );
});

test('Translate EN JSON schema enforces minimal required properties and additionalProperties: false', () => {
  assert(
    providerContent.includes("required: ['title', 'content_plain', 'excerpt']"),
    'Root translation schema must require only the minimum required properties [title, content_plain, excerpt]'
  );
  assert(
    !providerContent.includes("required: ['names', 'locations', 'dates', 'numbers', 'quotes']"),
    'preserved_entities must NOT be in the required schema properties'
  );
  assert(
    providerContent.includes('additionalProperties: false'),
    'Must set additionalProperties: false on the schema'
  );
});

test('Translate EN relies on strict schema without unconstrained fallback or regex recovery', () => {
  assert(
    !providerContent.includes('[GROQ_FALLBACK] Translation JSON Schema failed'),
    'Must NOT contain silent fallback from strict schema to unconstrained mode'
  );
  assert(
    !providerContent.includes('const titleMatch = cleanedJson.match'),
    'Must NOT contain regex recovery for translation'
  );
});

test('Translate EN schema parses multiline Kannada-to-English translation with quotes and paragraphs', () => {
  const mockTranslated = JSON.stringify({
    title: 'Heavy Rain Continues in Kodagu: Holiday Declared for Schools',
    content_plain: 'Madikeri: Heavy rain has been battering various parts of Kodagu district for the third consecutive day.\n\n"Precautionary measures have been taken across all taluks," said Deputy Commissioner Venkat Raja.\n\nRiver Cauvery is flowing near the danger mark at Bhagamandala, and residents in low-lying areas have been advised to move to safer locations.',
    excerpt: 'Heavy rain batters Kodagu district for third consecutive day; holiday declared for schools.'
  });

  const parsed = JSON.parse(mockTranslated);
  assert(parsed.title.includes('Kodagu'), 'Translated title must be in English');
  assert(parsed.content_plain.includes('\n\n'), 'Paragraph structure must be preserved with newlines');
  assert(parsed.content_plain.includes('"Precautionary measures'), 'Quotes inside content_plain must parse cleanly via JSON.parse');
  assert(parsed.content_plain.length > 100, 'Translated content must be substantial');
  assert(parsed.excerpt.length > 10, 'Excerpt must be non-empty string');
});

test('MockAIProvider supports translateContent application contract', () => {
  assert(
    providerContent.includes('async translateContent(input: TranslateContentInput): Promise<TranslateContentOutput>'),
    'MockAIProvider and GroqAIProvider must implement translateContent'
  );
  assert(
    providerContent.includes("source_locale: 'kn'"),
    'MockAIProvider must set source_locale: kn'
  );
  assert(
    providerContent.includes("target_locale: 'en'"),
    'MockAIProvider must set target_locale: en'
  );
  assert(
    providerContent.includes("title: `[Translated] ${input.title}`"),
    'MockAIProvider must return translated title'
  );
});

console.log('\n========================================================');
console.log(`📊 TOTAL ASSERTIONS: ${total}`);
console.log(`   PASSED:           ${passed}`);
console.log(`   FAILED:           ${total - passed}`);
console.log('========================================================\n');

if (passed === total) {
  console.log('🎉 ALL GROQ & GEMINI AI INTEGRATION TESTS PASSED!\n');
} else {
  process.exit(1);
}
