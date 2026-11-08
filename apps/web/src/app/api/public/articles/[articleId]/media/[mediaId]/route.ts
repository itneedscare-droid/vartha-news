import { NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ articleId: string; mediaId: string }> }
) {
  return handleMediaRequest(request, context, 'GET');
}

export async function HEAD(
  request: NextRequest,
  context: { params: Promise<{ articleId: string; mediaId: string }> }
) {
  return handleMediaRequest(request, context, 'HEAD');
}

async function handleMediaRequest(
  request: NextRequest,
  context: { params: Promise<{ articleId: string; mediaId: string }> },
  method: 'GET' | 'HEAD'
) {
  const { articleId, mediaId } = await context.params;

  // 1. Strict UUID validation
  if (!UUID_REGEX.test(articleId) || !UUID_REGEX.test(mediaId)) {
    return new Response('Not Found', {
      status: 404,
      headers: { 'Cache-Control': 'private, no-cache, no-store, must-revalidate' },
    });
  }

  const admin = createAdminClient();

  // 2. Verify article exists and is exactly 'published'
  const { data: article, error: artError } = await (admin.from('articles') as any)
    .select('id, status, thumbnail_original_id')
    .eq('id', articleId)
    .single();

  if (artError || !article) {
    return new Response('Not Found', {
      status: 404,
      headers: { 'Cache-Control': 'private, no-cache, no-store, must-revalidate' },
    });
  }

  // Unpublished, draft, submitted, review, deleted articles must fail closed (403/404)
  if (article.status !== 'published') {
    return new Response('Forbidden', {
      status: 403,
      headers: { 'Cache-Control': 'private, no-cache, no-store, must-revalidate' },
    });
  }

  // 3. Verify media belongs to this article:
  // Either through article_media junction OR as thumbnail_original_id
  const isThumbnail = article.thumbnail_original_id === mediaId;
  let isLinked = isThumbnail;

  if (!isLinked) {
    const { data: link } = await (admin.from('article_media') as any)
      .select('article_id, media_id')
      .eq('article_id', articleId)
      .eq('media_id', mediaId)
      .single();
    if (link) {
      isLinked = true;
    }
  }

  if (!isLinked) {
    return new Response('Not Found', {
      status: 404,
      headers: { 'Cache-Control': 'private, no-cache, no-store, must-revalidate' },
    });
  }

  // 4. Fetch media metadata
  const { data: media, error: mediaError } = await (admin.from('media') as any)
    .select('id, file_name, file_type, media_type, storage_path_original')
    .eq('id', mediaId)
    .single();

  if (mediaError || !media || !media.storage_path_original) {
    return new Response('Not Found', {
      status: 404,
      headers: { 'Cache-Control': 'private, no-cache, no-store, must-revalidate' },
    });
  }

  // 5. Secure internal signed URL (60s lifetime strictly between server & private storage)
  const { data: signData, error: signError } = await admin.storage
    .from('media-originals')
    .createSignedUrl(media.storage_path_original, 60);

  if (signError || !signData?.signedUrl) {
    return new Response('Storage Error', {
      status: 502,
      headers: { 'Cache-Control': 'private, no-cache, no-store, must-revalidate' },
    });
  }

  // 6. Forward request with Range header support for video streaming & seeking
  const rangeHeader = request.headers.get('range');
  const upstreamHeaders: HeadersInit = {};
  if (rangeHeader) {
    upstreamHeaders['Range'] = rangeHeader;
  }

  const upstreamRes = await fetch(signData.signedUrl, {
    method,
    headers: upstreamHeaders,
  });

  if (!upstreamRes.ok && upstreamRes.status !== 206) {
    return new Response('Media Retrieval Error', {
      status: upstreamRes.status,
      headers: { 'Cache-Control': 'private, no-cache, no-store, must-revalidate' },
    });
  }

  // 7. Build client response headers
  const responseHeaders = new Headers();
  responseHeaders.set(
    'Content-Type',
    upstreamRes.headers.get('content-type') || media.file_type || 'application/octet-stream'
  );
  responseHeaders.set('Accept-Ranges', 'bytes');

  const contentLength = upstreamRes.headers.get('content-length');
  if (contentLength) {
    responseHeaders.set('Content-Length', contentLength);
  }

  const contentRange = upstreamRes.headers.get('content-range');
  if (contentRange) {
    responseHeaders.set('Content-Range', contentRange);
  }

  const etag = upstreamRes.headers.get('etag');
  if (etag) {
    responseHeaders.set('ETag', etag);
  }

  const lastModified = upstreamRes.headers.get('last-modified');
  if (lastModified) {
    responseHeaders.set('Last-Modified', lastModified);
  }

  // Strict no-store caching ensures media cannot remain cached after article unpublication
  responseHeaders.set('Cache-Control', 'private, no-cache, no-store, must-revalidate');

  if (method === 'HEAD') {
    return new Response(null, {
      status: upstreamRes.status,
      headers: responseHeaders,
    });
  }

  // Stream upstream body directly to client without buffering in server memory
  return new Response(upstreamRes.body, {
    status: upstreamRes.status,
    headers: responseHeaders,
  });
}
