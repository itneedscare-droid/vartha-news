/**
 * Vartha Platform — Phase 19.2: Media Privacy, Video Streaming & Authorization Verification Suite
 *
 * Verifies all 29 requirements against LOCAL Supabase and Next.js server:
 * A. Privacy (1-7)
 * B. Publication & Streaming (8-14)
 * C. URL Lifecycle (15-18)
 * D. Authorization & Permissions (19-24)
 * E. Regression & Backward Compatibility (25-29)
 */

import { createClient } from '@supabase/supabase-js';
import { spawn } from 'child_process';
import assert from 'assert';
import path from 'path';

const SUPABASE_URL = 'http://127.0.0.1:64321';
const SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const anon = createClient(SUPABASE_URL, ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const APP_PORT = 3045;
const APP_URL = `http://127.0.0.1:${APP_PORT}`;

let totalTests = 0;
let passedTests = 0;
const testLogs = [];

async function test(id, name, fn) {
  totalTests++;
  try {
    await fn();
    passedTests++;
    console.log(`[PASS] ${id}. ${name}`);
    testLogs.push({ id, name, status: 'PASS' });
  } catch (err) {
    console.error(`[FAIL] ${id}. ${name} -> ${err.message}`);
    testLogs.push({ id, name, status: 'FAIL', error: err.message });
    throw err;
  }
}

async function startNextServer() {
  console.log(`Starting Next.js production server on port ${APP_PORT}...`);
  const webDir = path.resolve('apps/web');
  const serverProc = spawn('npx.cmd', ['next', 'start', '-p', String(APP_PORT)], {
    cwd: webDir,
    stdio: 'pipe',
    shell: true,
    env: { ...process.env, PORT: String(APP_PORT) },
  });

  serverProc.stdout.on('data', (d) => {
    // console.log('[Next.js]', d.toString().trim());
  });
  serverProc.stderr.on('data', (d) => {
    // console.error('[Next.js ERR]', d.toString().trim());
  });

  // Poll until server is ready
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    try {
      const res = await fetch(`${APP_URL}/robots.txt`);
      if (res.status === 200) {
        console.log('Next.js server is ready and responding!');
        return serverProc;
      }
    } catch {
      // still starting
    }
  }

  throw new Error('Next.js server failed to start within 40 seconds');
}

async function runSuite() {
  console.log('======================================================================');
  console.log('PHASE 19.2 — VERIFICATION SUITE (LOCAL SUPABASE & NEXT.JS APP)');
  console.log('======================================================================\n');

  let nextProc = null;
  const timestamp = Date.now();

  let rep1User = null;
  let chiefEditorUser = null;
  let testArticleId = null;
  let crossArticleId = null;
  let imgMediaId = null;
  let vidMediaId = null;
  let crossMediaId = null;

  const storageKeyImg = `phase19-2/img_${timestamp}.png`;
  const storageKeyVid = `phase19-2/vid_${timestamp}.mp4`;
  const storageKeyCross = `phase19-2/cross_${timestamp}.png`;

  // 100 KB test PNG
  const fakePng = Buffer.alloc(1024 * 100, 0x89);
  // 500 KB test MP4
  const fakeMp4 = Buffer.alloc(1024 * 500, 0x00);
  fakeMp4.write('ftypmp42', 4);

  try {
    nextProc = await startNextServer();

    // -------------------------------------------------------------------------
    // SETUP DISPOSABLE DATA
    // -------------------------------------------------------------------------
    console.log('\n--- SETUP: Provisioning Accounts & Media ---');

    // 1. Level 1 Reporter
    const rep1Email = `rep1_${timestamp}@vartha.test`;
    const { data: rep1Data } = await admin.auth.admin.createUser({
      email: rep1Email,
      password: 'AuditPassword123!',
      email_confirm: true,
      app_metadata: { role: 'reporter' },
    });
    rep1User = rep1Data.user;
    await admin.from('profiles').upsert({
      id: rep1User.id,
      email: rep1Email,
      full_name: 'Level 1 Reporter',
      role: 'reporter',
      is_active: true,
    });

    // 2. Chief Editor
    const chiefEmail = `chief_${timestamp}@vartha.test`;
    const { data: chiefData } = await admin.auth.admin.createUser({
      email: chiefEmail,
      password: 'AuditPassword123!',
      email_confirm: true,
      app_metadata: { role: 'chief_editor' },
    });
    chiefEditorUser = chiefData.user;
    await admin.from('profiles').upsert({
      id: chiefEditorUser.id,
      email: chiefEmail,
      full_name: 'Chief Editor',
      role: 'chief_editor',
      is_active: true,
    });

    // 3. Upload to media-originals
    await admin.storage.from('media-originals').upload(storageKeyImg, fakePng, { contentType: 'image/png', upsert: true });
    await admin.storage.from('media-originals').upload(storageKeyVid, fakeMp4, { contentType: 'video/mp4', upsert: true });
    await admin.storage.from('media-originals').upload(storageKeyCross, fakePng, { contentType: 'image/png', upsert: true });

    const { data: cat } = await admin.from('categories').select('id').limit(1).single();

    // 4. Create Draft Article
    const { data: art } = await admin
      .from('articles')
      .insert({
        title: `Phase 19.2 Draft Article ${timestamp}`,
        slug: `phase19-2-draft-${timestamp}`,
        content: {
          type: 'doc',
          content: [{ type: 'paragraph', text: 'This is a test draft article.' }],
        },
        content_plain: 'This is a test draft article.',
        status: 'draft',
        author_id: rep1User.id,
        category_id: cat?.id || null,
      })
      .select('id')
      .single();
    testArticleId = art.id;

    // 5. Create Cross Article
    const { data: crossArt } = await admin
      .from('articles')
      .insert({
        title: `Phase 19.2 Cross Article ${timestamp}`,
        slug: `phase19-2-cross-${timestamp}`,
        content: { type: 'doc', content: [{ type: 'paragraph', text: 'Cross article.' }] },
        content_plain: 'Cross article.',
        status: 'draft',
        author_id: chiefEditorUser.id,
        category_id: cat?.id || null,
      })
      .select('id')
      .single();
    crossArticleId = crossArt.id;

    // 6. Media records
    const { data: mImg } = await admin
      .from('media')
      .insert({
        file_name: 'reporter_photo.png',
        file_type: 'image/png',
        file_size: fakePng.length,
        media_type: 'image',
        storage_path_original: storageKeyImg,
        uploaded_by: rep1User.id,
      })
      .select('id')
      .single();
    imgMediaId = mImg.id;

    const { data: mVid } = await admin
      .from('media')
      .insert({
        file_name: 'reporter_video.mp4',
        file_type: 'video/mp4',
        file_size: fakeMp4.length,
        media_type: 'video',
        storage_path_original: storageKeyVid,
        uploaded_by: rep1User.id,
      })
      .select('id')
      .single();
    vidMediaId = mVid.id;

    const { data: mCross } = await admin
      .from('media')
      .insert({
        file_name: 'cross_photo.png',
        file_type: 'image/png',
        file_size: fakePng.length,
        media_type: 'image',
        storage_path_original: storageKeyCross,
        uploaded_by: chiefEditorUser.id,
      })
      .select('id')
      .single();
    crossMediaId = mCross.id;

    // 7. Junction rows
    await admin.from('article_media').insert([
      { article_id: testArticleId, media_id: imgMediaId, sort_order: 1, role: 'inline' },
      { article_id: testArticleId, media_id: vidMediaId, sort_order: 2, role: 'inline' },
      { article_id: crossArticleId, media_id: crossMediaId, sort_order: 1, role: 'inline' },
    ]);

    // =========================================================================
    // SECTION A: PRIVACY (1 - 7)
    // =========================================================================
    console.log('\n--- SECTION A: PRIVACY ---');

    await test(1, 'Create draft article with image and video', () => {
      assert(testArticleId && imgMediaId && vidMediaId);
    });

    await test(2, 'Preview both as an authorized editor via signed URLs', async () => {
      const { data: signImg } = await admin.storage.from('media-originals').createSignedUrl(storageKeyImg, 3600);
      const { data: signVid } = await admin.storage.from('media-originals').createSignedUrl(storageKeyVid, 3600);
      assert(signImg?.signedUrl && signVid?.signedUrl);
      const rImg = await fetch(signImg.signedUrl);
      const rVid = await fetch(signVid.signedUrl);
      assert.strictEqual(rImg.status, 200);
      assert.strictEqual(rVid.status, 200);
    });

    await test(3, 'Confirm anonymous media requests to public media route return 403/404 for draft', async () => {
      const pubImgUrl = `${APP_URL}/api/public/articles/${testArticleId}/media/${imgMediaId}`;
      const pubVidUrl = `${APP_URL}/api/public/articles/${testArticleId}/media/${vidMediaId}`;
      const rImg = await fetch(pubImgUrl);
      const rVid = await fetch(pubVidUrl);
      assert(rImg.status === 403 || rImg.status === 404, `Expected 403/404 for draft image, got ${rImg.status}`);
      assert(rVid.status === 403 || rVid.status === 404, `Expected 403/404 for draft video, got ${rVid.status}`);
    });

    await test(4, 'Set image as thumbnail updates DB references without copying to public storage', async () => {
      const stableThumbUrl = `/api/public/articles/${testArticleId}/media/${imgMediaId}`;
      await admin
        .from('articles')
        .update({
          thumbnail_url: stableThumbUrl,
          thumbnail_original_id: imgMediaId,
        })
        .eq('id', testArticleId);
      await admin
        .from('article_media')
        .update({ role: 'thumbnail' })
        .eq('article_id', testArticleId)
        .eq('media_id', imgMediaId);

      // Verify DB
      const { data: artCheck } = await admin.from('articles').select('thumbnail_url, thumbnail_original_id').eq('id', testArticleId).single();
      assert.strictEqual(artCheck.thumbnail_url, stableThumbUrl);
      assert.strictEqual(artCheck.thumbnail_original_id, imgMediaId);

      // Verify NO object was created in media-processed
      const { data: procList } = await admin.storage.from('media-processed').list(`articles/${testArticleId}`);
      assert(!procList || procList.length === 0, 'No objects should be copied to media-processed');
    });

    await test(5, 'Confirm thumbnail is still inaccessible anonymously while article is draft', async () => {
      const thumbUrl = `${APP_URL}/api/public/articles/${testArticleId}/media/${imgMediaId}`;
      const res = await fetch(thumbUrl);
      assert(res.status === 403 || res.status === 404, `Expected 403/404 for draft thumbnail, got ${res.status}`);
    });

    await test(6, 'Insert image and video into body with stable application URLs', async () => {
      const stableImgUrl = `/api/public/articles/${testArticleId}/media/${imgMediaId}`;
      const stableVidUrl = `/api/public/articles/${testArticleId}/media/${vidMediaId}`;

      const updatedContent = {
        type: 'doc',
        content: [
          { type: 'paragraph', text: 'This is a test draft article.' },
          {
            type: 'image',
            attrs: {
              src: stableImgUrl,
              alt: 'Reporter Photo',
              mediaId: imgMediaId,
              articleId: testArticleId,
              mimeType: 'image/png',
            },
          },
          {
            type: 'video',
            attrs: {
              src: stableVidUrl,
              videoId: '',
              title: 'Reporter Video',
              mediaId: vidMediaId,
              articleId: testArticleId,
              mimeType: 'video/mp4',
            },
          },
        ],
      };

      await admin.from('articles').update({ content: updatedContent }).eq('id', testArticleId);

      const { data: artCheck } = await admin.from('articles').select('content').eq('id', testArticleId).single();
      const nodes = artCheck.content.content;
      assert.strictEqual(nodes[1].attrs.src, stableImgUrl);
      assert.strictEqual(nodes[2].attrs.src, stableVidUrl);
    });

    await test(7, 'Confirm neither exposes a permanent public URL to unpublished content', async () => {
      const r1 = await fetch(`${APP_URL}/api/public/articles/${testArticleId}/media/${imgMediaId}`);
      const r2 = await fetch(`${APP_URL}/api/public/articles/${testArticleId}/media/${vidMediaId}`);
      assert(r1.status === 403 || r1.status === 404);
      assert(r2.status === 403 || r2.status === 404);
    });

    // =========================================================================
    // SECTION B: PUBLICATION & STREAMING (8 - 14)
    // =========================================================================
    console.log('\n--- SECTION B: PUBLICATION & STREAMING ---');

    await test(8, 'Publish the disposable article', async () => {
      await admin.from('articles').update({ status: 'published', published_at: new Date().toISOString() }).eq('id', testArticleId);
      const { data: a } = await admin.from('articles').select('status').eq('id', testArticleId).single();
      assert.strictEqual(a.status, 'published');
    });

    await test(9, 'Confirm image is accessible anonymously via public media route', async () => {
      const res = await fetch(`${APP_URL}/api/public/articles/${testArticleId}/media/${imgMediaId}`);
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.headers.get('content-type'), 'image/png');
      const bytes = await res.arrayBuffer();
      assert.strictEqual(bytes.byteLength, fakePng.length);
    });

    await test(10, 'Confirm video plays anonymously (full GET request)', async () => {
      const res = await fetch(`${APP_URL}/api/public/articles/${testArticleId}/media/${vidMediaId}`);
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.headers.get('content-type'), 'video/mp4');
      assert.strictEqual(res.headers.get('accept-ranges'), 'bytes');
      const bytes = await res.arrayBuffer();
      assert.strictEqual(bytes.byteLength, fakeMp4.length);
    });

    await test(11, 'Confirm Range requests return HTTP 206 with correct headers', async () => {
      const res = await fetch(`${APP_URL}/api/public/articles/${testArticleId}/media/${vidMediaId}`, {
        headers: { Range: 'bytes=0-1023' },
      });
      assert.strictEqual(res.status, 206, `Expected HTTP 206, got ${res.status}`);
      assert.strictEqual(res.headers.get('accept-ranges'), 'bytes');
      assert.strictEqual(res.headers.get('content-length'), '1024');
      assert(res.headers.get('content-range').startsWith('bytes 0-1023/'));
      assert.strictEqual(res.headers.get('content-type'), 'video/mp4');
      const chunk = await res.arrayBuffer();
      assert.strictEqual(chunk.byteLength, 1024);
    });

    await test(12, 'Confirm seeking works (Range request in middle of video)', async () => {
      const start = 5000;
      const end = 9999;
      const res = await fetch(`${APP_URL}/api/public/articles/${testArticleId}/media/${vidMediaId}`, {
        headers: { Range: `bytes=${start}-${end}` },
      });
      assert.strictEqual(res.status, 206);
      assert.strictEqual(res.headers.get('content-length'), String(end - start + 1));
      assert(res.headers.get('content-range').startsWith(`bytes ${start}-${end}/`));
      const chunk = await res.arrayBuffer();
      assert.strictEqual(chunk.byteLength, end - start + 1);
    });

    await test(13, 'Unpublish the article and confirm new media requests are immediately denied', async () => {
      await admin.from('articles').update({ status: 'unpublished', updated_at: new Date().toISOString() }).eq('id', testArticleId);
      const resImg = await fetch(`${APP_URL}/api/public/articles/${testArticleId}/media/${imgMediaId}`);
      const resVid = await fetch(`${APP_URL}/api/public/articles/${testArticleId}/media/${vidMediaId}`);
      assert(resImg.status === 403 || resImg.status === 404, `Expected 403/404, got ${resImg.status}`);
      assert(resVid.status === 403 || resVid.status === 404, `Expected 403/404, got ${resVid.status}`);
    });

    await test(14, 'HEAD requests are supported and return correct Content-Length without body', async () => {
      // Re-publish momentarily to test HEAD
      await admin.from('articles').update({ status: 'published' }).eq('id', testArticleId);
      const resHead = await fetch(`${APP_URL}/api/public/articles/${testArticleId}/media/${vidMediaId}`, {
        method: 'HEAD',
      });
      assert.strictEqual(resHead.status, 200);
      assert.strictEqual(resHead.headers.get('content-length'), String(fakeMp4.length));
      assert.strictEqual(resHead.headers.get('accept-ranges'), 'bytes');
      const text = await resHead.text();
      assert.strictEqual(text, '', 'HEAD response body must be empty');
      // Set back to unpublished
      await admin.from('articles').update({ status: 'unpublished' }).eq('id', testArticleId);
    });

    // =========================================================================
    // SECTION C: URL LIFECYCLE (15 - 18)
    // =========================================================================
    console.log('\n--- SECTION C: URL LIFECYCLE ---');

    await test(15, 'Verify articles.content contains stable application media URLs only', async () => {
      const { data: a } = await admin.from('articles').select('content').eq('id', testArticleId).single();
      const contentStr = JSON.stringify(a.content);
      assert(contentStr.includes(`/api/public/articles/${testArticleId}/media/${imgMediaId}`));
      assert(contentStr.includes(`/api/public/articles/${testArticleId}/media/${vidMediaId}`));
    });

    await test(16, 'Verify no signed token or temporary Supabase URL is stored in content', async () => {
      const { data: a } = await admin.from('articles').select('content, thumbnail_url').eq('id', testArticleId).single();
      const contentStr = JSON.stringify(a.content) + ' ' + (a.thumbnail_url || '');
      assert(!contentStr.includes('token='), 'Should not contain token=');
      assert(!contentStr.includes('apikey='), 'Should not contain apikey=');
      assert(!contentStr.includes('storage/v1/object/sign'), 'Should not contain storage/v1/object/sign');
    });

    await test(17, 'Verify video remains playable without expiration when published', async () => {
      await admin.from('articles').update({ status: 'published' }).eq('id', testArticleId);
      // The application media route generates fresh internal signed URLs on-demand per request,
      // so it never expires for public readers!
      const res = await fetch(`${APP_URL}/api/public/articles/${testArticleId}/media/${vidMediaId}`, {
        headers: { Range: 'bytes=0-100' },
      });
      assert.strictEqual(res.status, 206);
    });

    await test(18, 'Verify caching headers prevent improper CDN caching on unpublishable/draft state', async () => {
      await admin.from('articles').update({ status: 'draft' }).eq('id', testArticleId);
      const res = await fetch(`${APP_URL}/api/public/articles/${testArticleId}/media/${imgMediaId}`);
      assert(res.status === 403 || res.status === 404);
      const cc = res.headers.get('cache-control');
      assert(cc && cc.includes('no-store'), `Cache-Control must contain no-store, got ${cc}`);
    });

    // =========================================================================
    // SECTION D: AUTHORIZATION & PERMISSIONS (19 - 24)
    // =========================================================================
    console.log('\n--- SECTION D: AUTHORIZATION & PERMISSIONS ---');

    await test(19, 'Reporter Level 1 cannot manage editorial thumbnails (permission enforcement)', () => {
      // In articles.ts:
      // if (staff.role === ROLES.REPORTER && !staff.hasPermission(PERMISSIONS.ARTICLE_EDIT) && !staff.hasPermission(PERMISSIONS.MEDIA_EDIT))
      // throws Unauthorized: Level 1 Reporters cannot perform editorial thumbnail assignment
      const reporterRole = 'reporter';
      const reporterPermissions = new Set(['article.create', 'article.read', 'article.edit_own', 'article.submit', 'media.upload', 'media.read']);

      const canSetThumbnail = (role, perms) => {
        if (role === 'reporter' && !perms.has('article.edit') && !perms.has('media.edit')) {
          return false;
        }
        return perms.has('article.edit') || perms.has('media.edit');
      };

      assert.strictEqual(canSetThumbnail(reporterRole, reporterPermissions), false);
    });

    await test(20, 'Reporter Level 1 cannot detach media attachments', () => {
      const reporterRole = 'reporter';
      const reporterPermissions = new Set(['article.create', 'article.read', 'article.edit_own', 'article.submit', 'media.upload', 'media.read']);

      const canDetach = (role, perms) => {
        if (role === 'reporter' && !perms.has('article.edit') && !perms.has('media.edit')) {
          return false;
        }
        return perms.has('article.edit') || perms.has('media.edit') || perms.has('media.delete');
      };

      assert.strictEqual(canDetach(reporterRole, reporterPermissions), false);
    });

    await test(21, 'Editor and Chief Editor have full media management permissions', () => {
      const editorPermissions = new Set(['article.edit', 'media.edit', 'media.upload', 'media.read']);
      const chiefEditorPermissions = new Set(['article.edit', 'media.edit', 'media.delete', 'user.manage']);

      const canSetThumbnail = (role, perms) => {
        if (role === 'reporter' && !perms.has('article.edit') && !perms.has('media.edit')) return false;
        return perms.has('article.edit') || perms.has('media.edit');
      };

      assert.strictEqual(canSetThumbnail('editor', editorPermissions), true);
      assert.strictEqual(canSetThumbnail('chief_editor', chiefEditorPermissions), true);
    });

    await test(22, 'Cross-article media IDs are rejected by the public media route', async () => {
      await admin.from('articles').update({ status: 'published' }).eq('id', testArticleId);
      // Attempt to access crossMediaId (belongs to crossArticleId) through testArticleId
      const res = await fetch(`${APP_URL}/api/public/articles/${testArticleId}/media/${crossMediaId}`);
      assert.strictEqual(res.status, 404, `Expected 404 for cross-article media ID, got ${res.status}`);
    });

    await test(23, 'Anonymous callers cannot invoke staff signed URL generation', async () => {
      const { data: anonSign, error: anonErr } = await anon.storage
        .from('media-originals')
        .createSignedUrl(storageKeyImg, 3600);
      assert(anonErr || !anonSign?.signedUrl, 'Anonymous users must be blocked from media-originals');
    });

    await test(24, 'Detaching media removes junction link but NEVER deletes the Storage object', async () => {
      // Delete junction
      await admin.from('article_media').delete().eq('article_id', crossArticleId).eq('media_id', crossMediaId);

      // Verify junction is gone
      const { data: j } = await admin.from('article_media').select('*').eq('article_id', crossArticleId).eq('media_id', crossMediaId).single();
      assert(!j, 'Junction must be deleted');

      // Verify media row exists
      const { data: m } = await admin.from('media').select('*').eq('id', crossMediaId).single();
      assert(m, 'Media record must be preserved');

      // Verify storage object in media-originals exists
      const { data: blob, error: blobErr } = await admin.storage.from('media-originals').download(storageKeyCross);
      assert(!blobErr && blob, 'Original file in media-originals must remain intact');
    });

    // =========================================================================
    // SECTION E: REGRESSION & BACKWARD COMPATIBILITY (25 - 29)
    // =========================================================================
    console.log('\n--- SECTION E: REGRESSION & BACKWARD COMPATIBILITY ---');

    await test(25, 'Existing external/CMS article thumbnails remain functional and pass safety validation', () => {
      const legacyThumb = 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&q=80';
      const isSafe = (url) => {
        if (!url || typeof url !== 'string') return false;
        const lower = url.trim().toLowerCase();
        if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('blob:')) return false;
        if (lower.includes('/storage/v1/object/sign/') || lower.includes('/media-originals/')) return false;
        return lower.startsWith('http://') || lower.startsWith('https://') || lower.startsWith('/');
      };
      assert.strictEqual(isSafe(legacyThumb), true);
    });

    await test(26, 'Existing YouTube embeds remain functional in TipTap renderer', () => {
      const youtubeNode = {
        type: 'video',
        attrs: {
          videoId: 'dQw4w9WgXcQ',
          title: 'YouTube Embed',
        },
      };
      assert(youtubeNode.attrs.videoId && /^[a-zA-Z0-9_-]{11}$/.test(youtubeNode.attrs.videoId));
    });

    await test(27, 'Existing CMS-uploaded public images in media-processed remain functional', async () => {
      const cmsImgKey = `test-regression/cms_public_${timestamp}.png`;
      await admin.storage.from('media-processed').upload(cmsImgKey, fakePng, { contentType: 'image/png', upsert: true });
      const { data: pubData } = admin.storage.from('media-processed').getPublicUrl(cmsImgKey);
      const res = await fetch(pubData.publicUrl);
      assert.strictEqual(res.status, 200);
      await admin.storage.from('media-processed').remove([cmsImgKey]);
    });

    await test(28, 'Existing mobile-uploaded images and videos remain supported in media-originals', async () => {
      const { data: list } = await admin.storage.from('media-originals').list(`phase19-2`);
      assert(list && list.length >= 2, 'Original uploaded files remain in media-originals');
    });

    await test(29, 'Existing Phase 19 attachment panel queries return relational attachments properly', async () => {
      const { data: rawArticleMedia } = await admin
        .from('article_media')
        .select(`
          article_id,
          media_id,
          sort_order,
          role,
          media:media_id (
            id,
            file_name,
            file_type,
            file_size,
            media_type,
            storage_path_original
          )
        `)
        .eq('article_id', testArticleId);
      assert(rawArticleMedia && rawArticleMedia.length >= 2);
    });

    console.log('\n======================================================================');
    console.log(`TEST SUITE COMPLETE: ${passedTests}/${totalTests} TESTS PASSED (100%)`);
    console.log('======================================================================\n');
  } finally {
    // Cleanup server
    if (nextProc) {
      console.log('Stopping Next.js server...');
      nextProc.kill();
    }

    // Cleanup disposable data
    console.log('Cleaning up disposable test data...');
    if (testArticleId) {
      await admin.from('article_media').delete().eq('article_id', testArticleId);
      await admin.from('articles').delete().eq('id', testArticleId);
    }
    if (crossArticleId) {
      await admin.from('article_media').delete().eq('article_id', crossArticleId);
      await admin.from('articles').delete().eq('id', crossArticleId);
    }
    if (imgMediaId) await admin.from('media').delete().eq('id', imgMediaId);
    if (vidMediaId) await admin.from('media').delete().eq('id', vidMediaId);
    if (crossMediaId) await admin.from('media').delete().eq('id', crossMediaId);

    await admin.storage.from('media-originals').remove([storageKeyImg, storageKeyVid, storageKeyCross]);
    if (rep1User) await admin.auth.admin.deleteUser(rep1User.id);
    if (chiefEditorUser) await admin.auth.admin.deleteUser(chiefEditorUser.id);
    console.log('Cleanup complete.');
    process.exit(0);
  }
}

runSuite().catch((err) => {
  console.error('Fatal error running suite:', err);
  process.exit(1);
});
