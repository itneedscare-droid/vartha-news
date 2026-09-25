import type {
  GenerateCreativeImageInput,
  GenerateCreativeImageOutput,
  GeneratedImageVariant,
  AIImageProvider,
} from './types';
import { ProviderUnavailableError, isProductionOrStagingEnvironment } from './provider';

export { ProviderUnavailableError };

/**
 * Aspect ratio resolution mapping for standardized digital news formats.
 */
export const ASPECT_RATIO_DIMENSIONS: Record<
  string,
  { width: number; height: number; label: string }
> = {
  '16:9': { width: 1200, height: 675, label: 'Landscape (16:9)' },
  '1:1': { width: 1080, height: 1080, label: 'Square (1:1)' },
  '4:5': { width: 1080, height: 1350, label: 'Social Portrait (4:5)' },
  '9:16': { width: 1080, height: 1920, label: 'Story / Reel (9:16)' },
};

/**
 * Deterministic Mock AI Image Provider.
 * Generates valid SVG/vector image buffers with editorial branding and metadata watermarks.
 * Safe for offline development, local verification, and automated test pipelines.
 */
export class MockAIImageProvider implements AIImageProvider {
  readonly name = 'mock';
  readonly model = 'mock-image-v1';

  isAvailable(): boolean {
    return true;
  }

  async generateImages(input: GenerateCreativeImageInput): Promise<GenerateCreativeImageOutput> {
    const variantCount = Math.max(1, Math.min(4, input.variantCount || 1));
    const dimensions = ASPECT_RATIO_DIMENSIONS[input.aspectRatio] || {
      width: 1200,
      height: 675,
      label: input.aspectRatio,
    };

    const variants: GeneratedImageVariant[] = [];

    // Distinct palette combinations for visual diversity among mock variants
    const colorPalettes = [
      { bg1: '#0f172a', bg2: '#1e3a8a', accent: '#38bdf8', badge: '#1d4ed8' },
      { bg1: '#111827', bg2: '#374151', accent: '#f59e0b', badge: '#b45309' },
      { bg1: '#064e3b', bg2: '#065f46', accent: '#34d399', badge: '#047857' },
      { bg1: '#4c0519', bg2: '#831843', accent: '#fb7185', badge: '#be123c' },
    ];

    for (let i = 0; i < variantCount; i++) {
      const variantIndex = i + 1;
      const palette = colorPalettes[i % colorPalettes.length];
      const seed = input.seed ? input.seed + i : 1000 + i * 37;

      // Generate a rich SVG asset
      const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dimensions.width} ${dimensions.height}" width="${dimensions.width}" height="${dimensions.height}">
  <defs>
    <linearGradient id="grad${i}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${palette.bg1}" />
      <stop offset="100%" stop-color="${palette.bg2}" />
    </linearGradient>
    <pattern id="grid${i}" width="60" height="60" patternUnits="userSpaceOnUse">
      <path d="M 60 0 L 0 0 0 60" fill="none" stroke="${palette.accent}" stroke-width="0.7" opacity="0.15" />
    </pattern>
  </defs>

  <!-- Background -->
  <rect width="${dimensions.width}" height="${dimensions.height}" fill="url(#grad${i})" />
  <rect width="${dimensions.width}" height="${dimensions.height}" fill="url(#grid${i})" />

  <!-- Center Decorative Frame -->
  <rect x="40" y="40" width="${dimensions.width - 80}" height="${dimensions.height - 80}" rx="16" fill="none" stroke="${palette.accent}" stroke-width="2" opacity="0.3" />

  <!-- Platform Watermark Banner -->
  <g transform="translate(60, 80)">
    <rect width="320" height="36" rx="6" fill="${palette.badge}" opacity="0.9" />
    <text x="16" y="24" fill="#ffffff" font-family="sans-serif" font-size="14" font-weight="bold" letter-spacing="1">
      ವಾರ್ತಾ • AI CREATIVE STUDIO
    </text>
  </g>

  <!-- Aspect Ratio & Variant Indicator -->
  <g transform="translate(${dimensions.width - 240}, 80)">
    <rect width="180" height="36" rx="6" fill="#1e293b" opacity="0.85" />
    <text x="90" y="24" fill="#f8fafc" font-family="sans-serif" font-size="13" font-weight="bold" text-anchor="middle">
      ${dimensions.label} | V${variantIndex}
    </text>
  </g>

  <!-- Central Title / Prompt Display -->
  <g transform="translate(60, ${dimensions.height / 2 - 40})">
    <text x="0" y="0" fill="#f8fafc" font-family="sans-serif" font-size="28" font-weight="bold">
      ${escapeXml(truncateText(input.prompt, 70))}
    </text>
    <text x="0" y="32" fill="${palette.accent}" font-family="sans-serif" font-size="16">
      Type: ${escapeXml(input.creativeType || 'ARTICLE_THUMBNAIL')} | Model: ${this.model} | Seed: ${seed}
    </text>
  </g>

  <!-- Bottom AI Compliance Disclaimer -->
  <g transform="translate(60, ${dimensions.height - 90})">
    <rect width="${dimensions.width - 120}" height="40" rx="6" fill="#020617" opacity="0.8" />
    <text x="20" y="25" fill="#94a3b8" font-family="sans-serif" font-size="12">
      ⚠️ AI-ASSISTED CREATIVE ASSET • EDITORIAL REVIEW REQUIRED BEFORE PUBLISHING • NON-DESTRUCTIVE TEXT OVERLAYS
    </text>
  </g>
</svg>
`.trim();

      variants.push({
        variantIndex,
        imageBuffer: Buffer.from(svg, 'utf-8'),
        mimeType: 'image/svg+xml',
        width: dimensions.width,
        height: dimensions.height,
        promptUsed: input.prompt,
        negativePromptUsed: input.negativePrompt,
        modelUsed: this.model,
        seed,
      });
    }

    return {
      variants,
      modelUsed: this.model,
      provider: this.name,
      confidence: 'HIGH',
      metadata: {
        mock: true,
        variantCount: variants.length,
        aspectRatio: input.aspectRatio,
        generatedAt: new Date().toISOString(),
      },
    };
  }
}

/**
 * Gemini Live AI Image Provider.
 * Model is strictly configuration-driven with documented production recommended default:
 * GEMINI_IMAGE_MODEL=gemini-3.1-flash-image
 * Supports configurable model override and never hardcodes model values.
 * Does NOT use Imagen or any deprecated Imagen-specific endpoints.
 */
export class GeminiAIImageProvider implements AIImageProvider {
  readonly name = 'gemini';
  readonly model: string;
  private apiKey: string | null = null;

  constructor(modelOverride?: string) {
    this.apiKey = process.env.GEMINI_API_KEY?.trim() || null;
    // Configuration-driven model resolution with recommended default
    this.model =
      modelOverride ||
      process.env.GEMINI_IMAGE_MODEL?.trim() ||
      'gemini-3.1-flash-image';
  }

  isAvailable(): boolean {
    return Boolean(this.apiKey && this.apiKey.length > 0);
  }

  private ensureAvailable() {
    if (!this.isAvailable()) {
      throw new ProviderUnavailableError(
        'Gemini AI Image Provider is not available: GEMINI_API_KEY is not configured on the server.'
      );
    }
  }

  async generateImages(input: GenerateCreativeImageInput): Promise<GenerateCreativeImageOutput> {
    this.ensureAvailable();

    const variantCount = Math.max(1, Math.min(4, input.variantCount || 1));
    const dimensions = ASPECT_RATIO_DIMENSIONS[input.aspectRatio] || {
      width: 1200,
      height: 675,
      label: input.aspectRatio,
    };

    // Construct newsroom-compliant image generation prompt
    // Enforcing strict instruction: clean photorealistic or editorial style, no garbled typography
    const augmentedPrompt = [
      `Professional news editorial visual for Kannada news publication.`,
      `Context: ${input.prompt}.`,
      input.style ? `Visual Style: ${input.style}.` : `Visual Style: High quality editorial digital illustration or photojournalism style.`,
      `Aspect Ratio: ${input.aspectRatio} (${dimensions.width}x${dimensions.height}).`,
      `Strict Newsroom Constraint: DO NOT include rendered text, garbled letters, fake signatures, or burnt-in words in the generated image. Pure visual composition only.`,
    ].join(' ');

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent?key=${this.apiKey}`;

    const variants: GeneratedImageVariant[] = [];

    // Attempt generation across variants
    for (let i = 0; i < variantCount; i++) {
      const variantIndex = i + 1;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 30000); // 30s timeout for image models

      try {
        const promptText =
          variantCount > 1
            ? `${augmentedPrompt} (Variant variation ${variantIndex} of ${variantCount})`
            : augmentedPrompt;

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: promptText,
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.7,
              responseModalities: ['IMAGE', 'TEXT'],
            },
          }),
        });

        if (!res.ok) {
          const errorBody = await res.text().catch(() => '');
          throw new Error(
            `Gemini Image API returned HTTP ${res.status} for model ${this.model}: ${errorBody.slice(0, 300)}`
          );
        }

        const data = await res.json();
        const candidate = data?.candidates?.[0];
        const parts = candidate?.content?.parts || [];

        // Search for image bytes in candidate parts
        let imageBuffer: Buffer | null = null;
        let mimeType = 'image/png';

        for (const part of parts) {
          if (part.inlineData?.data) {
            imageBuffer = Buffer.from(part.inlineData.data, 'base64');
            mimeType = part.inlineData.mimeType || 'image/png';
            break;
          }
        }

        if (!imageBuffer) {
          throw new Error(
            `Gemini Image Model ${this.model} did not return inline image data in response.`
          );
        }

        variants.push({
          variantIndex,
          imageBuffer,
          mimeType,
          width: dimensions.width,
          height: dimensions.height,
          promptUsed: augmentedPrompt,
          negativePromptUsed: input.negativePrompt,
          modelUsed: this.model,
          seed: input.seed ? input.seed + i : undefined,
        });
      } finally {
        clearTimeout(timeout);
      }
    }

    return {
      variants,
      modelUsed: this.model,
      provider: this.name,
      confidence: 'HIGH',
      metadata: {
        model: this.model,
        variantCount: variants.length,
        aspectRatio: input.aspectRatio,
        generatedAt: new Date().toISOString(),
      },
    };
  }
}

/**
 * Pollinations Live AI Image Provider.
 * Generates photorealistic and editorial news visuals using FLUX.1.
 * 100% free, requires zero API keys, and has no quota limits.
 */
export class PollinationsAIImageProvider implements AIImageProvider {
  readonly name = 'pollinations';
  readonly model = 'flux';

  isAvailable(): boolean {
    return true;
  }

  async generateImages(input: GenerateCreativeImageInput): Promise<GenerateCreativeImageOutput> {
    const variantCount = Math.max(1, Math.min(4, input.variantCount || 1));
    const dimensions = ASPECT_RATIO_DIMENSIONS[input.aspectRatio] || {
      width: 1200,
      height: 675,
      label: input.aspectRatio,
    };

    const augmentedPrompt = [
      `Professional news editorial visual for Kannada news publication.`,
      `Context: ${input.prompt}.`,
      input.style ? `Visual Style: ${input.style}.` : `Visual Style: High quality editorial photojournalism documentary style.`,
      `Aspect Ratio: ${input.aspectRatio} (${dimensions.width}x${dimensions.height}).`,
      `Strict Newsroom Constraint: DO NOT include rendered text, garbled letters, fake signatures, logos, or burnt-in words in the generated image. Pure visual composition only.`,
    ].join(' ');

    const variants: GeneratedImageVariant[] = [];

    for (let i = 0; i < variantCount; i++) {
      const variantIndex = i + 1;
      const seed = input.seed ? input.seed + i : Math.floor(Math.random() * 1000000) + 1;
      const promptText =
        variantCount > 1
          ? `${augmentedPrompt} (Variant variation ${variantIndex} of ${variantCount})`
          : augmentedPrompt;

      const encodedPrompt = encodeURIComponent(promptText);
      const url = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=${dimensions.width}&height=${dimensions.height}&model=flux&nologo=true&seed=${seed}`;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 35000); // 35s timeout for FLUX

      try {
        const res = await fetch(url, {
          method: 'GET',
          signal: controller.signal,
        });

        if (!res.ok) {
          const errorBody = await res.text().catch(() => '');
          throw new Error(
            `Pollinations Image API returned HTTP ${res.status} for model ${this.model}: ${errorBody.slice(0, 200)}`
          );
        }

        const arrayBuffer = await res.arrayBuffer();
        const imageBuffer = Buffer.from(arrayBuffer);
        const contentType = res.headers.get('content-type') || 'image/jpeg';
        const mimeType = contentType.includes('png') ? 'image/png' : 'image/jpeg';

        variants.push({
          variantIndex,
          imageBuffer,
          mimeType,
          width: dimensions.width,
          height: dimensions.height,
          promptUsed: promptText,
          negativePromptUsed: input.negativePrompt,
          modelUsed: this.model,
          seed,
        });
      } finally {
        clearTimeout(timeout);
      }
    }

    return {
      variants,
      modelUsed: this.model,
      provider: this.name,
      confidence: 'HIGH',
      metadata: {
        model: this.model,
        variantCount: variants.length,
        aspectRatio: input.aspectRatio,
        generatedAt: new Date().toISOString(),
      },
    };
  }
}

/**
 * Unavailable AI Image Provider.
 * Active in production or staging when live credentials are not present.
 * Prevents silent fallback to mock data in production environments.
 */
export class UnavailableAIImageProvider implements AIImageProvider {
  readonly name = 'unavailable';
  readonly model = 'none';
  readonly reason: string;

  constructor(reason: string) {
    this.reason = reason;
  }

  isAvailable(): boolean {
    return false;
  }

  async generateImages(): Promise<GenerateCreativeImageOutput> {
    throw new ProviderUnavailableError(this.reason);
  }
}

// Global cached provider reference
let cachedImageProvider: AIImageProvider | null = null;

/**
 * Factory to resolve the active AI Image Provider.
 * Respects configuration: AI_IMAGE_PROVIDER (pollinations | gemini | mock).
 * Protects production/staging environments against fabricated mock assets.
 */
export function getAIImageProvider(): AIImageProvider {
  if (cachedImageProvider) return cachedImageProvider;

  const isProdOrStaging = isProductionOrStagingEnvironment();
  const providerType = (
    process.env.AI_IMAGE_PROVIDER || (isProdOrStaging ? 'pollinations' : 'mock')
  )
    .toLowerCase()
    .trim();

  if (providerType === 'pollinations') {
    cachedImageProvider = new PollinationsAIImageProvider();
  } else if (providerType === 'gemini') {
    const gemini = new GeminiAIImageProvider();
    if (!gemini.isAvailable()) {
      if (isProdOrStaging) {
        cachedImageProvider = new UnavailableAIImageProvider(
          'Live Gemini AI Image Provider is unavailable: GEMINI_API_KEY is not configured on the server. AI creative features remain safely disabled.'
        );
      } else {
        cachedImageProvider = gemini;
      }
    } else {
      cachedImageProvider = gemini;
    }
  } else if (providerType === 'mock') {
    if (isProdOrStaging) {
      cachedImageProvider = new UnavailableAIImageProvider(
        'MockAIImageProvider is strictly forbidden in staging and production environments to prevent fabricated outputs. Configure AI_IMAGE_PROVIDER=pollinations or gemini.'
      );
    } else {
      cachedImageProvider = new MockAIImageProvider();
    }
  } else {
    if (isProdOrStaging) {
      cachedImageProvider = new PollinationsAIImageProvider();
    } else {
      cachedImageProvider = new MockAIImageProvider();
    }
  }

  return cachedImageProvider;
}

/**
 * Test utility to reset or inject custom AIImageProvider.
 */
export function resetAIImageProviderForTesting(provider?: AIImageProvider) {
  cachedImageProvider = provider || null;
}

// Helper utilities for SVG generation
function truncateText(text: string, maxLength: number): string {
  if (!text) return '';
  return text.length > maxLength ? text.substring(0, maxLength) + '...' : text;
}

function escapeXml(unsafe: string): string {
  if (!unsafe) return '';
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
