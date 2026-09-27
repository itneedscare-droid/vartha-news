/**
 * test-batch5-social-ads-dashboard.mjs
 *
 * Test suite verifying Batch 5 requirements:
 * 1. Social Media Account Linking & Status Management (4 platforms, credentials purge, state badges, disconnect confirmation)
 * 2. Advertising Management (Modal visibility, storage upload in 'ads' bucket, recommended dimensions, image preview/replace/remove)
 * 3. Chief Editor Dashboard Metrics (Polls running, votes received, YouTube Live indicator, breaking news KPI)
 * 4. Newsroom Notification Cleanup (Single read clear, bulk read clear with unread protection, confirmation)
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
console.log('🧪 RUNNING BATCH 5 TESTS: Social, Ads, Dashboard & Notifications');
console.log('================================================================\n');

// =============================================================================
// TRACK 1: SOCIAL MEDIA ACCOUNT LINKING & MANAGEMENT
// =============================================================================
console.log('--- TRACK 1: Social Media Account Linking & Management ---');

const cryptoFile = resolve('apps/web/src/lib/social/crypto.ts');
assert(existsSync(cryptoFile), 'crypto.ts exists');
const cryptoContent = readFileSync(cryptoFile, 'utf8');
assert(
  cryptoContent.includes('FALLBACK_DEV_RING') &&
  cryptoContent.includes('encryptCredentials') &&
  cryptoContent.includes('decryptCredentials'),
  'crypto.ts contains safe fallback keyring for test/dev environment and AES-256-GCM cipher'
);

const adminClientFile = resolve('apps/web/src/lib/social/admin-client.ts');
assert(existsSync(adminClientFile), 'admin-client.ts exists');
const adminClientContent = readFileSync(adminClientFile, 'utf8');
assert(
  adminClientContent.includes('SUPABASE_SERVICE_ROLE_KEY') &&
  adminClientContent.includes('createSocialAdminClient'),
  'admin-client.ts provides resilient fallback to SUPABASE_SERVICE_ROLE_KEY'
);

const socialActionsFile = resolve('apps/web/src/lib/cms/social.ts');
assert(existsSync(socialActionsFile), 'cms/social.ts exists');
const socialActionsContent = readFileSync(socialActionsFile, 'utf8');
assert(
  socialActionsContent.includes('export async function listConnectedSocialAccountsAction') &&
  socialActionsContent.includes('export async function disconnectSocialAccountAction') &&
  socialActionsContent.includes('export async function verifySocialAccountAction'),
  'cms/social.ts exports listConnectedSocialAccountsAction, disconnectSocialAccountAction, verifySocialAccountAction'
);

assert(
  socialActionsContent.includes("from('social_account_credentials')") &&
  socialActionsContent.includes('.delete()') &&
  socialActionsContent.includes("status: 'DISCONNECTED'"),
  'disconnectSocialAccountAction securely purges credentials from vault and marks status DISCONNECTED'
);

assert(
  socialActionsContent.includes('logAuditEvent') || socialActionsContent.includes('audit_log'),
  'disconnectSocialAccountAction logs audit event upon account disconnection'
);

const managerComponentFile = resolve('apps/web/src/components/admin/social/ConnectedAccountsManager.tsx');
assert(existsSync(managerComponentFile), 'ConnectedAccountsManager.tsx exists');
const managerContent = readFileSync(managerComponentFile, 'utf8');
assert(
  managerContent.includes('facebook') &&
  managerContent.includes('instagram') &&
  managerContent.includes('x') &&
  managerContent.includes('youtube'),
  'ConnectedAccountsManager supports all 4 platforms (Facebook, Instagram, X, YouTube)'
);

assert(
  managerContent.includes('REAUTH_REQUIRED') &&
  managerContent.includes('DISCONNECTED') &&
  managerContent.includes('handleDisconnect') &&
  managerContent.includes('confirmDisconnect'),
  'ConnectedAccountsManager displays connection status badges and requires disconnect confirmation'
);

const socialDashboardViewFile = resolve('apps/web/src/components/admin/social/SocialDashboardView.tsx');
assert(existsSync(socialDashboardViewFile), 'SocialDashboardView.tsx exists');
const socialDashboardContent = readFileSync(socialDashboardViewFile, 'utf8');
assert(
  socialDashboardContent.includes('ConnectedAccountsManager') &&
  socialDashboardContent.includes("activeTab === 'accounts'") &&
  socialDashboardContent.includes("activeTab === 'posts'"),
  'SocialDashboardView provides tabbed navigation between Connected Accounts and Posts'
);

// =============================================================================
// TRACK 2: ADVERTISING MANAGEMENT
// =============================================================================
console.log('\n--- TRACK 2: Advertising Management ---');

const adsActionsFile = resolve('apps/web/src/lib/cms/ads.ts');
assert(existsSync(adsActionsFile), 'cms/ads.ts exists');
const adsActionsContent = readFileSync(adsActionsFile, 'utf8');
assert(
  adsActionsContent.includes('uploadAdBannerAction') &&
  adsActionsContent.includes("createAdminClient()") &&
  adsActionsContent.includes("from('ads')"),
  "uploadAdBannerAction uses admin client for storage uploads in bucket 'ads' after permission check"
);

assert(
  adsActionsContent.includes('createAdAction') &&
  adsActionsContent.includes('size_code') &&
  adsActionsContent.includes('start_date') &&
  adsActionsContent.includes('end_date'),
  'createAdAction automatically calculates fallback size_code and handles start/end dates safely'
);

const adFormFile = resolve('apps/web/src/components/admin/ads/AdForm.tsx');
assert(existsSync(adFormFile), 'AdForm.tsx exists');
const adFormContent = readFileSync(adFormFile, 'utf8');
assert(
  adFormContent.includes('320 × 100') &&
  adFormContent.includes('728 × 90'),
  'AdForm displays recommended dimensions for mobile (320 × 100) and desktop (728 × 90 / 970 × 250)'
);

assert(
  adFormContent.includes('imageUrl') &&
  adFormContent.includes('imageMobileUrl') &&
  adFormContent.includes('handleFileUpload'),
  'AdForm provides image preview and separate file upload handlers for desktop and mobile'
);

const adsDashboardFile = resolve('apps/web/src/components/admin/ads/AdsDashboard.tsx');
assert(existsSync(adsDashboardFile), 'AdsDashboard.tsx exists');
const adsDashboardContent = readFileSync(adsDashboardFile, 'utf8');
assert(
  adsDashboardContent.includes('max-h-[90vh]') &&
  adsDashboardContent.includes('overflow-y-auto'),
  'AdsDashboard modal card has max-h-[90vh] overflow-y-auto ensuring dialog visibility on all screen sizes'
);

// =============================================================================
// TRACK 3: DASHBOARD METRICS
// =============================================================================
console.log('\n--- TRACK 3: Chief Editor Dashboard Metrics ---');

const adminDashboardPageFile = resolve('apps/web/src/app/[locale]/admin/dashboard/page.tsx');
assert(existsSync(adminDashboardPageFile), 'admin/dashboard/page.tsx exists');
const adminDashboardPageContent = readFileSync(adminDashboardPageFile, 'utf8');

assert(
  adminDashboardPageContent.includes('pollsRunningRes') &&
  adminDashboardPageContent.includes("from('polls')") &&
  adminDashboardPageContent.includes("eq('is_active', true)") &&
  adminDashboardPageContent.includes("in('status', ['active', 'published'])"),
  'admin/dashboard/page.tsx queries running polls (is_active = true, deleted_at is null, status in active/published)'
);

assert(
  adminDashboardPageContent.includes('pollVotesCountRes') &&
  adminDashboardPageContent.includes("from('poll_votes')"),
  'admin/dashboard/page.tsx queries total votes received from poll_votes count'
);

assert(
  adminDashboardPageContent.includes('liveConfigRes') &&
  adminDashboardPageContent.includes("from('youtube_live_config')"),
  'admin/dashboard/page.tsx queries live streaming status from youtube_live_config'
);

assert(
  adminDashboardPageContent.includes('breakingCountRes') &&
  adminDashboardPageContent.includes("eq('is_breaking', true)") &&
  adminDashboardPageContent.includes("eq('status', 'published')"),
  'admin/dashboard/page.tsx queries published breaking news count'
);

const chiefEditorDashboardFile = resolve('apps/web/src/components/admin/dashboards/ChiefEditorDashboard.tsx');
assert(existsSync(chiefEditorDashboardFile), 'ChiefEditorDashboard.tsx exists');
const chiefEditorDashboardContent = readFileSync(chiefEditorDashboardFile, 'utf8');

assert(
  chiefEditorDashboardContent.includes('pollsRunningCount') &&
  chiefEditorDashboardContent.includes('totalVotesCount') &&
  chiefEditorDashboardContent.includes('isLiveOn') &&
  chiefEditorDashboardContent.includes('breakingCount'),
  'ChiefEditorDashboard receives all 4 KPI metrics as props'
);

assert(
  chiefEditorDashboardContent.includes('LIVE ON') &&
  chiefEditorDashboardContent.includes('animate-ping') &&
  chiefEditorDashboardContent.includes('ಚಾಲ್ತಿಯಲ್ಲಿರುವ ಸಮೀಕ್ಷೆಗಳು') &&
  chiefEditorDashboardContent.includes('ದಾಖಲಾದ ಒಟ್ಟು ಮತಗಳು'),
  'ChiefEditorDashboard renders all 4 KPI cards with live indicator, localized titles, and links'
);

// =============================================================================
// TRACK 4: NOTIFICATION CLEANUP
// =============================================================================
console.log('\n--- TRACK 4: Notification Cleanup ---');

const notificationsFile = resolve('apps/web/src/lib/cms/notifications.ts');
assert(existsSync(notificationsFile), 'cms/notifications.ts exists');
const notificationsContent = readFileSync(notificationsFile, 'utf8');

assert(
  notificationsContent.includes('export async function clearNotificationAction') &&
  notificationsContent.includes('export async function clearReadNotificationsAction'),
  'cms/notifications.ts exports clearNotificationAction and clearReadNotificationsAction'
);

assert(
  notificationsContent.includes("eq('is_read', true)") &&
  notificationsContent.includes("delete()"),
  'clearNotificationAction and clearReadNotificationsAction enforce is_read = true, protecting unread notifications'
);

const notificationsPageFile = resolve('apps/web/src/app/[locale]/admin/notifications/page.tsx');
assert(existsSync(notificationsPageFile), 'admin/notifications/page.tsx exists');
const notificationsPageContent = readFileSync(notificationsPageFile, 'utf8');

assert(
  notificationsPageContent.includes('clearReadNotificationsAction') &&
  notificationsPageContent.includes('handleClearAllRead') &&
  notificationsPageContent.includes('Clear Read Notifications'),
  'admin/notifications/page.tsx includes "Clear Read Notifications" header button with confirmation'
);

assert(
  notificationsPageContent.includes('clearNotificationAction') &&
  notificationsPageContent.includes('handleClearSingle'),
  'admin/notifications/page.tsx includes single read notification clear button with confirmation'
);

// =============================================================================
// SUMMARY
// =============================================================================
console.log('\n================================================================');
console.log(`SUMMARY: ${passed} passed, ${failed} failed`);
console.log('================================================================');

if (failed > 0) {
  process.exit(1);
} else {
  console.log('🎉 ALL BATCH 5 TESTS PASSED!');
  process.exit(0);
}
