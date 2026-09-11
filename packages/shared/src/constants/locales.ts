export const LOCALES = {
  KANNADA: 'kn',
  ENGLISH: 'en',
} as const;

export type Locale = (typeof LOCALES)[keyof typeof LOCALES];

export const DEFAULT_LOCALE: Locale = LOCALES.KANNADA;

export const SUPPORTED_LOCALES: Locale[] = [LOCALES.KANNADA, LOCALES.ENGLISH];

export const LOCALE_LABELS: Record<Locale, { native: string; english: string }> = {
  [LOCALES.KANNADA]: { native: 'ಕನ್ನಡ', english: 'Kannada' },
  [LOCALES.ENGLISH]: { native: 'English', english: 'English' },
};
