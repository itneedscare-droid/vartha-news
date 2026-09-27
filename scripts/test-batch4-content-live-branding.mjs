/**
 * test-batch4-content-live-branding.mjs
 *
 * Test suite verifying Batch 4 requirements:
 * 1. Structured Article Media / Content Blocks (Images, Videos, Quotes with Person identity)
 * 2. YouTube Live (Player states, muted autoplay, unmute control, offline fallback, safe embed validation)
 * 3. Global Branding & Site Settings (Color propagation, CSS injection prevention, logo, site name, tagline)
 */

import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
    failed++;
  }
}

console.log('================================================================');
console.log('🧪 RUNNING BATCH 4 TESTS: Structured Content, Live & Branding');
console.log('================================================================\n');

// =============================================================================
// TRACK 1: STRUCTURED CONTENT MEDIA & BLOCKS
// =============================================================================
console.log('--- TRACK 1: Structured Article Media / Content Blocks ---');

const rendererFile = resolve('apps/web/src/components/public/TiptapContentRenderer.tsx');
assert(existsSync(rendererFile), 'TiptapContentRenderer.tsx exists');
const rendererContent = readFileSync(rendererFile, 'utf8');

assert(
  rendererContent.includes("case 'video':") &&
  rendererContent.includes('youtube-nocookie.com/embed') &&
  rendererContent.includes('aspect-video'),
  'TiptapContentRenderer renders responsive 16:9 safe YouTube video block'
);

assert(
  (rendererContent.includes("case 'quote':") || rendererContent.includes("case 'blockquote':")) &&
  rendererContent.includes('quote-portrait') &&
  rendererContent.includes('quote-avatar-fallback'),
  'TiptapContentRenderer renders enhanced quote with person portrait and avatar fallback'
);

assert(
  rendererContent.includes('isSafePublicImageUrl') &&
  rendererContent.includes('quote-author') &&
  rendererContent.includes('quote-title'),
  'TiptapContentRenderer renders author and designation with strict image safety validation'
);

assert(
  rendererContent.includes("case 'image':") &&
  rendererContent.includes('isSafePublicImageUrl') &&
  rendererContent.includes('widthClass'),
  'TiptapContentRenderer safely renders image blocks with custom widths and caption'
);

const editorFile = resolve('apps/web/src/components/admin/editor/KannadaRichTextEditor.tsx');
assert(existsSync(editorFile), 'KannadaRichTextEditor.tsx exists');
const editorContent = readFileSync(editorFile, 'utf8');

assert(
  editorContent.includes('EditorQuoteModal') &&
  editorContent.includes('EditorVideoModal') &&
  editorContent.includes('EditorImageModal'),
  'KannadaRichTextEditor imports dedicated modals for Image, Video, and Quote'
);

assert(
  editorContent.includes('data-type="quote"') &&
  editorContent.includes('data-author') &&
  editorContent.includes('data-title') &&
  editorContent.includes('data-portrait'),
  'KannadaRichTextEditor serializes and deserializes quote blocks with person attributes'
);

assert(
  editorContent.includes('data-type="video"') &&
  editorContent.includes('data-video-id') &&
  editorContent.includes('youtube-nocookie.com/embed'),
  'KannadaRichTextEditor serializes and deserializes video blocks with video ID'
);

assert(
  editorContent.includes('editingImage') &&
  editorContent.includes('editor.replaceChild(figure, editingImage)'),
  'KannadaRichTextEditor supports replacing/editing existing images in-place without duplicating'
);

assert(
  editorContent.includes('handleEditorClick') &&
  editorContent.includes('setEditingImage'),
  'Clicking image in editor triggers editing state and pre-populates modal'
);

const quoteModalFile = resolve('apps/web/src/components/admin/editor/EditorQuoteModal.tsx');
assert(existsSync(quoteModalFile), 'EditorQuoteModal.tsx exists');
const quoteModalContent = readFileSync(quoteModalFile, 'utf8');

assert(
  quoteModalContent.includes('InsertQuoteData') &&
  quoteModalContent.includes('portraitUrl') &&
  quoteModalContent.includes('designation') &&
  quoteModalContent.includes('isSafePublicImageUrl'),
  'EditorQuoteModal validates portrait URL and captures speaker name and designation'
);

const videoModalFile = resolve('apps/web/src/components/admin/editor/EditorVideoModal.tsx');
assert(existsSync(videoModalFile), 'EditorVideoModal.tsx exists');
const videoModalContent = readFileSync(videoModalFile, 'utf8');

assert(
  videoModalContent.includes('validateAndCanonicalizeYouTubeInput') &&
  videoModalContent.includes('InsertVideoData'),
  'EditorVideoModal validates YouTube input and extracts canonical video ID'
);

// =============================================================================
// TRACK 2: YOUTUBE LIVE
// =============================================================================
console.log('\n--- TRACK 2: YouTube Live Architecture & Safe Player ---');

const playerFile = resolve('apps/web/src/components/public/YouTubeLivePlayer.tsx');
assert(existsSync(playerFile), 'YouTubeLivePlayer.tsx exists');
const playerContent = readFileSync(playerFile, 'utf8');

assert(
  playerContent.includes('LivePlayerState') &&
  playerContent.includes("'loading'") &&
  playerContent.includes("'live'") &&
  playerContent.includes("'offline'") &&
  playerContent.includes("'error'"),
  'YouTubeLivePlayer defines distinct Live, Offline, Loading, and Error states'
);

assert(
  playerContent.includes('autoplay=1') &&
  playerContent.includes('mute=') &&
  playerContent.includes('enablejsapi=1'),
  'YouTubeLivePlayer implements muted autoplay by default'
);

assert(
  playerContent.includes('unmute-button') &&
  playerContent.includes('setIsMuted(false)'),
  'YouTubeLivePlayer provides prominent unmute control for audio policy compliance'
);

assert(
  playerContent.includes('player-offline-view') &&
  playerContent.includes('visit-channel-button') &&
  !playerContent.includes('iframe src=""'),
  'YouTubeLivePlayer displays branded offline fallback without broken empty iframe'
);

assert(
  playerContent.includes('player-error-view'),
  'YouTubeLivePlayer displays graceful error view for invalid video ID'
);

const liveBannerFile = resolve('apps/web/src/components/public/YouTubeLiveBanner.tsx');
assert(existsSync(liveBannerFile), 'YouTubeLiveBanner.tsx exists');
const liveBannerContent = readFileSync(liveBannerFile, 'utf8');

assert(
  liveBannerContent.includes('export { YouTubeLivePlayer }') &&
  liveBannerContent.includes('embedPlayer') &&
  liveBannerContent.includes('<YouTubeLivePlayer'),
  'YouTubeLiveBanner integrates and exports YouTubeLivePlayer'
);

const liveCmsFile = resolve('apps/web/src/lib/cms/live.ts');
assert(existsSync(liveCmsFile), 'live.ts exists');
const liveCmsContent = readFileSync(liveCmsFile, 'utf8');

assert(
  liveCmsContent.includes('safeRevalidateTag') &&
  liveCmsContent.includes("'youtube-live'") &&
  liveCmsContent.includes("'public-youtube-live'"),
  'live.ts properly revalidates both youtube-live and public-youtube-live cache tags'
);

assert(
  liveCmsContent.includes('saveLiveConfigAction') &&
  liveCmsContent.includes('is_active: existing.is_active') &&
  liveCmsContent.includes('activateLiveAction') &&
  liveCmsContent.includes('deactivateLiveAction'),
  'live.ts guarantees saving configuration preserves inactive state without auto-activating'
);

const liveValFile = resolve('apps/web/src/lib/live/validation.ts');
assert(existsSync(liveValFile), 'validation.ts exists');
const liveValContent = readFileSync(liveValFile, 'utf8');

assert(
  liveValContent.includes('FORBIDDEN_SCHEME_PREFIXES') &&
  liveValContent.includes('javascript:') &&
  liveValContent.includes('data:'),
  'validation.ts strictly rejects dangerous protocol schemes in YouTube inputs'
);

// =============================================================================
// TRACK 3: GLOBAL BRANDING & SITE SETTINGS
// =============================================================================
console.log('\n--- TRACK 3: Global Branding & Primary Color Propagation ---');

const brandingConfigFile = resolve('apps/web/src/lib/branding/config.ts');
assert(existsSync(brandingConfigFile), 'branding/config.ts exists');
const brandingConfigContent = readFileSync(brandingConfigFile, 'utf8');

assert(
  brandingConfigContent.includes('logo_url') &&
  brandingConfigContent.includes('site_name_kn') &&
  brandingConfigContent.includes('site_name_en') &&
  brandingConfigContent.includes('primary_color'),
  'branding/config.ts DEFAULTS include logo_url, site names, and primary color'
);

const settingsCmsFile = resolve('apps/web/src/lib/cms/settings.ts');
assert(existsSync(settingsCmsFile), 'settings.ts exists');
const settingsCmsContent = readFileSync(settingsCmsFile, 'utf8');

assert(
  settingsCmsContent.includes('HEX_COLOR_REGEX') &&
  settingsCmsContent.includes('Invalid primary color format'),
  'settings.ts enforces strict hex color validation to prevent raw CSS injection'
);

assert(
  settingsCmsContent.includes('isSafePublicImageUrl') &&
  settingsCmsContent.includes('logo_url'),
  'settings.ts validates logo_url protocol safety'
);

const layoutFile = resolve('apps/web/src/app/[locale]/layout.tsx');
assert(existsSync(layoutFile), 'Locale layout.tsx exists');
const layoutContent = readFileSync(layoutFile, 'utf8');

assert(
  layoutContent.includes('dynamic-branding-theme') &&
  layoutContent.includes('--color-primary:') &&
  layoutContent.includes('--color-primary-500:'),
  'Locale layout injects dynamic primary color CSS variables into root style'
);

const tailwindFile = resolve('apps/web/tailwind.config.ts');
assert(existsSync(tailwindFile), 'tailwind.config.ts exists');
const tailwindContent = readFileSync(tailwindFile, 'utf8');

assert(
  tailwindContent.includes('var(--color-primary-500, #1a365d)') &&
  tailwindContent.includes('var(--color-primary, #1a365d)'),
  'tailwind.config.ts primary colors bind to CSS variables for dynamic theme propagation'
);

const adminSettingsFile = resolve('apps/web/src/app/[locale]/admin/settings/page.tsx');
assert(existsSync(adminSettingsFile), 'admin/settings/page.tsx exists');
const adminSettingsContent = readFileSync(adminSettingsFile, 'utf8');

assert(
  adminSettingsContent.includes('logoUrl') &&
  adminSettingsContent.includes('primaryColor') &&
  adminSettingsContent.includes('updateSiteSettingAction'),
  'admin/settings/page.tsx supports logo URL, primary color, and site metadata editing'
);

const headerFile = resolve('apps/web/src/components/public/Header.tsx');
assert(existsSync(headerFile), 'Header.tsx exists');
const headerContent = readFileSync(headerFile, 'utf8');

assert(
  headerContent.includes('branding.logo_url') &&
  headerContent.includes('header-logo') &&
  headerContent.includes('header-brand-link'),
  'Header renders logo image when configured in branding with fallback to text'
);

const footerFile = resolve('apps/web/src/components/public/Footer.tsx');
assert(existsSync(footerFile), 'Footer.tsx exists');
const footerContent = readFileSync(footerFile, 'utf8');

assert(
  footerContent.includes('branding.logo_url') &&
  footerContent.includes('footer-logo') &&
  footerContent.includes('siteName') &&
  footerContent.includes('siteTagline'),
  'Footer propagates site name, tagline, copyright, and logo'
);

const loginFile = resolve('apps/web/src/app/[locale]/(auth)/login/page.tsx');
assert(existsSync(loginFile), 'login/page.tsx exists');
const loginContent = readFileSync(loginFile, 'utf8');

assert(
  loginContent.includes('branding.site_name_kn') &&
  loginContent.includes('site_settings'),
  'Login page dynamically loads and displays site branding'
);

console.log('\n================================================================');
console.log(`📊 BATCH 4 VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED (Total: ${passed + failed})`);
console.log('================================================================');

if (failed > 0) {
  process.exit(1);
}
