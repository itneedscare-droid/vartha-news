/**
 * Vartha Platform Central Branding & Logo Dimension Specifications
 *
 * Provides standardized aspect ratios, dimensions, and guidance for
 * desktop and mobile masthead logos.
 */

export interface LogoDimensionSpec {
  readonly width: number;
  readonly height: number;
  readonly aspectRatio: string;
  readonly labelEn: string;
  readonly labelKn: string;
  readonly descriptionEn: string;
  readonly descriptionKn: string;
  readonly maxFileSizeMb: number;
  readonly allowedFormats: readonly string[];
}

export const LOGO_DIMENSIONS: {
  readonly DESKTOP: LogoDimensionSpec;
  readonly MOBILE: LogoDimensionSpec;
} = {
  DESKTOP: {
    width: 240,
    height: 60,
    aspectRatio: '4:1',
    labelEn: 'Desktop Masthead Logo',
    labelKn: 'ಡೆಸ್ಕ್‌ಟಾಪ್ ಲೋಗೋ',
    descriptionEn: 'Recommended: 240 × 60 px (Aspect Ratio 4:1). PNG, SVG, or WebP with transparent background, max 2MB.',
    descriptionKn: 'ಶಿಫಾರಸು: 240 × 60 ಪಿಕ್ಸೆಲ್ (ಅನುಪಾತ 4:1). ಪಾರದರ್ಶಕ ಹಿನ್ನೆಲೆಯ PNG, SVG ಅಥವಾ WebP, ಗರಿಷ್ಠ 2MB.',
    maxFileSizeMb: 2,
    allowedFormats: ['image/png', 'image/svg+xml', 'image/webp', 'image/jpeg'],
  },
  MOBILE: {
    width: 160,
    height: 40,
    aspectRatio: '4:1',
    labelEn: 'Mobile Masthead Logo',
    labelKn: 'ಮೊಬೈಲ್ ಲೋಗೋ',
    descriptionEn: 'Recommended: 160 × 40 px (Aspect Ratio 4:1). Compact horizontal format optimized for smartphone screens, max 2MB.',
    descriptionKn: 'ಶಿಫಾರಸು: 160 × 40 ಪಿಕ್ಸೆಲ್ (ಅನುಪಾತ 4:1). ಮೊಬೈಲ್ ಪರದೆಗಳಿಗೆ ಸೂಕ್ತವಾದ ಕಾಂಪ್ಯಾಕ್ಟ್ ರೂಪ, ಗರಿಷ್ಠ 2MB.',
    maxFileSizeMb: 2,
    allowedFormats: ['image/png', 'image/svg+xml', 'image/webp', 'image/jpeg'],
  },
} as const;
