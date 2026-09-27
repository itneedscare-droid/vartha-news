'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireStaffUser } from './auth';
import { PERMISSIONS, ROLES, type Media } from '@vartha/shared';

export interface ListMediaFilter {
  search?: string;
  mediaType?: 'image' | 'video' | 'audio' | 'document' | 'all';
  page?: number;
  limit?: number;
}

export interface UpdateMediaMetadataInput {
  caption_kn?: string;
  caption_en?: string;
  alt_text_kn?: string;
  alt_text_en?: string;
  credit?: string;
}

/**
 * Lists media items in the newsroom library.
 */
export async function listMediaItems(filters: ListMediaFilter = {}) {
  await requireStaffUser();
  const supabase = await createClient();

  const page = filters.page || 1;
  const limit = filters.limit || 24;
  const offset = (page - 1) * limit;

  let query = supabase
    .from('media')
    .select(
      `
      id,
      file_name,
      file_type,
      file_size,
      media_type,
      storage_path_public,
      thumbnail_path,
      width,
      height,
      alt_text_kn,
      alt_text_en,
      caption_kn,
      caption_en,
      credit,
      created_at,
      uploaded_by,
      uploader:profiles!media_uploaded_by_fkey(full_name, display_name_kn)
    `,
      { count: 'exact' }
    );

  if (filters.mediaType && filters.mediaType !== 'all') {
    query = query.eq('media_type', filters.mediaType);
  }

  if (filters.search && filters.search.trim()) {
    query = query.or(`file_name.ilike.%${filters.search.trim()}%,caption_kn.ilike.%${filters.search.trim()}%`);
  }

  query = query.order('created_at', { ascending: false }).range(offset, offset + limit - 1);

  const { data, error, count } = await query;

  if (error) {
    throw new Error(`Failed to query media library: ${error.message}`);
  }

  return {
    media: (data || []) as unknown as Media[],
    total: count || 0,
    page,
    limit,
    totalPages: Math.ceil((count || 0) / limit),
  };
}

/**
 * Uploads a media file to Supabase storage and registers it in the media table.
 */
export async function uploadMediaItem(formData: FormData) {
  const staff = await requireStaffUser();
  if (!staff.hasPermission(PERMISSIONS.MEDIA_UPLOAD)) {
    throw new Error('Unauthorized: Missing media upload permission');
  }

  const file = formData.get('file') as File | null;
  if (!file) {
    throw new Error('No file provided for upload');
  }

  const captionKn = (formData.get('caption_kn') as string) || '';
  const captionEn = (formData.get('caption_en') as string) || '';
  const altTextKn = (formData.get('alt_text_kn') as string) || '';
  const credit = (formData.get('credit') as string) || '';

  const fileExt = (file.name.split('.').pop() || '').toLowerCase();
  const lowerMime = (file.type || '').toLowerCase();

  // Reject executable, script, HTML, and SVG files to prevent server-side and client-side execution
  const FORBIDDEN_EXTENSIONS = ['exe', 'bat', 'cmd', 'sh', 'php', 'phtml', 'phar', 'py', 'pl', 'jsp', 'cgi', 'html', 'htm', 'shtml', 'xhtml', 'xml', 'svg', 'js', 'mjs', 'ts', 'vbs', 'ps1', 'jar', 'apk', 'war'];
  if (FORBIDDEN_EXTENSIONS.includes(fileExt) || lowerMime === 'text/html' || lowerMime === 'image/svg+xml' || lowerMime.includes('javascript')) {
    throw new Error('Unsafe file type detected. Executable, script, HTML, and SVG uploads are prohibited.');
  }

  // Determine media type and enforce production size and extension boundaries
  let mediaType: 'image' | 'video' | 'audio' | 'document' = 'document';
  if (lowerMime.startsWith('image/')) {
    const ALLOWED_IMAGE_EXTS = ['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif'];
    const ALLOWED_IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'];
    if (!ALLOWED_IMAGE_EXTS.includes(fileExt) || !ALLOWED_IMAGE_MIMES.includes(lowerMime)) {
      throw new Error('Unsupported image format. Allowed: JPEG, PNG, WebP, AVIF, GIF');
    }
    mediaType = 'image';
    if (file.size > 15 * 1024 * 1024) {
      throw new Error('Image file size exceeds maximum limit of 15MB');
    }
  } else if (lowerMime.startsWith('video/')) {
    const ALLOWED_VIDEO_EXTS = ['mp4', 'webm', 'mkv', 'mov'];
    if (!ALLOWED_VIDEO_EXTS.includes(fileExt)) {
      throw new Error('Unsupported video format. Allowed: MP4, WebM, MKV, MOV');
    }
    mediaType = 'video';
    if (file.size > 100 * 1024 * 1024) {
      throw new Error('Video file size exceeds maximum limit of 100MB');
    }
  } else if (lowerMime.startsWith('audio/')) {
    const ALLOWED_AUDIO_EXTS = ['mp3', 'wav', 'ogg', 'm4a', 'aac'];
    if (!ALLOWED_AUDIO_EXTS.includes(fileExt)) {
      throw new Error('Unsupported audio format. Allowed: MP3, WAV, OGG, M4A, AAC');
    }
    mediaType = 'audio';
    if (file.size > 25 * 1024 * 1024) {
      throw new Error('Audio file size exceeds maximum limit of 25MB');
    }
  } else {
    // Document
    if (file.size > 25 * 1024 * 1024) {
      throw new Error('Document file size exceeds maximum limit of 25MB');
    }
    const ALLOWED_DOC_EXTS = ['pdf', 'doc', 'docx', 'txt'];
    if (!ALLOWED_DOC_EXTS.includes(fileExt)) {
      throw new Error('Unsupported document format. Allowed: PDF, DOC, DOCX, TXT');
    }
  }

  const rawBase = file.name.split('.').slice(0, -1).join('.').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
  const cleanFileName = (rawBase || 'upload') + (fileExt ? '.' + fileExt : '');
  const storageKey = `${Date.now()}-${crypto.randomUUID()}-${cleanFileName}`;

  const supabase = await createClient();

  // Upload to public processed bucket
  const fileBuffer = await file.arrayBuffer();
  const { data: storageUpload, error: uploadError } = await supabase.storage
    .from('media-processed')
    .upload(storageKey, fileBuffer, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Storage upload failed: ${uploadError.message}`);
  }

  const { data: publicUrlData } = supabase.storage
    .from('media-processed')
    .getPublicUrl(storageKey);

  const publicUrl = publicUrlData?.publicUrl || '';

  // Insert media record into database
  const { data: mediaRecord, error: dbError } = await (supabase
    .from('media') as any)
    .insert({
      file_name: file.name,
      file_type: file.type,
      file_size: file.size,
      media_type: mediaType,
      storage_path_public: publicUrl,
      thumbnail_path: publicUrl,
      alt_text_kn: altTextKn || null,
      caption_kn: captionKn || null,
      caption_en: captionEn || null,
      credit: credit || null,
      uploaded_by: staff.user.id,
    })
    .select()
    .single();

  if (dbError) {
    throw new Error(`Failed to save media record: ${dbError.message}`);
  }

  return mediaRecord;
}

/**
 * Updates metadata (captions, alt text, photographer credit) for a media item.
 */
export async function updateMediaMetadataAction(id: string, input: UpdateMediaMetadataInput) {
  const staff = await requireStaffUser();
  const supabase = await createClient();

  const { data: existingMedia } = await supabase
    .from('media')
    .select('uploaded_by')
    .eq('id', id)
    .single();

  if (!existingMedia) {
    throw new Error('Media not found');
  }

  const existing = existingMedia as { uploaded_by: string };

  // Reporter can only update own uploads; Editor/Chief can update any
  if (staff.role === ROLES.REPORTER && existing.uploaded_by !== staff.user.id) {
    throw new Error('Unauthorized: You can only edit metadata for your own uploads');
  }

  const { data: updated, error } = await (supabase
    .from('media') as any)
    .update({
      caption_kn: input.caption_kn || null,
      caption_en: input.caption_en || null,
      alt_text_kn: input.alt_text_kn || null,
      alt_text_en: input.alt_text_en || null,
      credit: input.credit || null,
    })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to update media: ${error.message}`);
  }

  return updated;
}

function getStorageKey(url: string | null | undefined): string | null {
  if (!url) return null;
  const marker = '/media-processed/';
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const rawKey = url.substring(idx + marker.length).split('?')[0];
  try {
    return decodeURIComponent(rawKey);
  } catch {
    return rawKey;
  }
}

/**
 * Extracts Supabase Storage object path from a public or CDN URL.
 */
export async function extractStorageKey(url: string | null | undefined): Promise<string | null> {
  return getStorageKey(url);
}

export interface MediaProtectedItem {
  mediaId: string;
  fileName: string;
  reason: string;
  reasonKn: string;
  publishedArticleCount: number;
  publishedArticleTitles: string[];
  activeAdCount: number;
}

export interface MediaDraftItem {
  draftArticleCount: number;
  draftArticleTitles: string[];
  tipCount: number;
  socialCount: number;
}

export interface MediaReferenceCheckResult {
  deletableIds: string[];
  protectedMap: Record<string, MediaProtectedItem>;
  draftReferencesMap: Record<string, MediaDraftItem>;
}

/**
 * Checks all editorial, advertisement, tip, and social references for a set of media IDs.
 * Identifies media protected by published stories or active ads.
 */
export async function checkMediaReferencesAction(ids: string[]): Promise<MediaReferenceCheckResult> {
  await requireStaffUser();

  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return {
      deletableIds: [],
      protectedMap: {},
      draftReferencesMap: {},
    };
  }

  const admin = createAdminClient();

  // 1. Fetch media records for filenames and public URLs
  const { data: mediaRows } = await (admin
    .from('media') as any)
    .select('id, file_name, storage_path_public, thumbnail_path')
    .in('id', uniqueIds);

  const mediaMap = new Map<string, any>((mediaRows || []).map((m: any) => [m.id, m]));
  const publicUrls = (mediaRows || [])
    .map((m: any) => m.storage_path_public)
    .filter(Boolean) as string[];

  // 2. Query articles where thumbnail_original_id in uniqueIds
  const { data: thumbnailArticles } = await (admin
    .from('articles') as any)
    .select('id, title, status, thumbnail_original_id, deleted_at')
    .in('thumbnail_original_id', uniqueIds);

  // 3. Query article_media
  const { data: articleMediaRows } = await (admin
    .from('article_media') as any)
    .select('media_id, article_id')
    .in('media_id', uniqueIds);

  const articleIdsFromMedia = Array.from(
    new Set((articleMediaRows || []).map((am: any) => am.article_id))
  );

  let inlineArticles: any[] = [];
  if (articleIdsFromMedia.length > 0) {
    const { data: inlines } = await (admin
      .from('articles') as any)
      .select('id, title, status, deleted_at')
      .in('id', articleIdsFromMedia);
    inlineArticles = inlines || [];
  }
  const inlineArticleMap = new Map<string, any>(inlineArticles.map((a) => [a.id, a]));

  // 4. Query active advertisements
  let activeAds: any[] = [];
  if (publicUrls.length > 0) {
    const { data: ads } = await (admin
      .from('advertisements') as any)
      .select('id, title, image_url, image_mobile_url, is_active')
      .eq('is_active', true);
    activeAds = (ads || []).filter(
      (ad: any) => publicUrls.includes(ad.image_url) || publicUrls.includes(ad.image_mobile_url)
    );
  }

  // 5. Query tip_media
  const { data: tipMediaRows } = await (admin
    .from('tip_media') as any)
    .select('media_id, tip_id')
    .in('media_id', uniqueIds);

  // 6. Query social_posts
  const { data: socialPostRows } = await (admin
    .from('social_posts') as any)
    .select('id, media_id')
    .in('media_id', uniqueIds);

  // Collate findings
  const protectedMap: Record<string, MediaProtectedItem> = {};
  const draftReferencesMap: Record<string, MediaDraftItem> = {};

  for (const id of uniqueIds) {
    const media = mediaMap.get(id);
    const fileName = media?.file_name || id;
    const mediaUrl = media?.storage_path_public;

    // Published article references
    const publishedTitles: string[] = [];
    const draftTitles: string[] = [];

    // Check thumbnail usage
    (thumbnailArticles || []).forEach((art: any) => {
      if (art.thumbnail_original_id === id) {
        if (art.status === 'published' && !art.deleted_at) {
          publishedTitles.push(art.title);
        } else {
          draftTitles.push(art.title);
        }
      }
    });

    // Check inline article_media usage
    (articleMediaRows || []).forEach((am: any) => {
      if (am.media_id === id) {
        const art = inlineArticleMap.get(am.article_id);
        if (art) {
          if (art.status === 'published' && !art.deleted_at) {
            if (!publishedTitles.includes(art.title)) publishedTitles.push(art.title);
          } else {
            if (!draftTitles.includes(art.title)) draftTitles.push(art.title);
          }
        }
      }
    });

    // Check active advertisements
    const matchingAds = activeAds.filter(
      (ad) => ad.image_url === mediaUrl || ad.image_mobile_url === mediaUrl
    );

    // Check tips and social
    const tipCount = (tipMediaRows || []).filter((t: any) => t.media_id === id).length;
    const socialCount = (socialPostRows || []).filter((s: any) => s.media_id === id).length;

    const isProtected = publishedTitles.length > 0 || matchingAds.length > 0;

    if (isProtected) {
      const reasons: string[] = [];
      const reasonsKn: string[] = [];
      if (publishedTitles.length > 0) {
        reasons.push(`Used in ${publishedTitles.length} published story/stories`);
        reasonsKn.push(`${publishedTitles.length} ಪ್ರಕಟಿತ ಲೇಖನಗಳಲ್ಲಿ ಬಳಕೆಯಲ್ಲಿದೆ`);
      }
      if (matchingAds.length > 0) {
        reasons.push(`Used in ${matchingAds.length} active advertisement(s)`);
        reasonsKn.push(`${matchingAds.length} ಸಕ್ರಿಯ ಜಾಹೀರಾತುಗಳಲ್ಲಿ ಬಳಕೆಯಲ್ಲಿದೆ`);
      }

      protectedMap[id] = {
        mediaId: id,
        fileName,
        reason: reasons.join('; '),
        reasonKn: reasonsKn.join('; '),
        publishedArticleCount: publishedTitles.length,
        publishedArticleTitles: publishedTitles,
        activeAdCount: matchingAds.length,
      };
    }

    if (draftTitles.length > 0 || tipCount > 0 || socialCount > 0) {
      draftReferencesMap[id] = {
        draftArticleCount: draftTitles.length,
        draftArticleTitles: draftTitles,
        tipCount,
        socialCount,
      };
    }
  }

  const deletableIds = uniqueIds.filter((id) => !protectedMap[id]);

  return {
    deletableIds,
    protectedMap,
    draftReferencesMap,
  };
}

/**
 * Bulk deletes media items with reference-safety protection, Supabase storage object cleanup,
 * and comprehensive audit logging.
 */
export async function bulkDeleteMediaAction(ids: string[]) {
  const staff = await requireStaffUser();

  if (!staff.hasPermission(PERMISSIONS.MEDIA_DELETE)) {
    throw new Error('Unauthorized: Missing media deletion permission');
  }

  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return { success: true, deletedCount: 0, deletedIds: [], skippedProtectedCount: 0 };
  }

  const admin = createAdminClient();

  // If user is reporter, they can only delete their own uploads
  if (staff.role === ROLES.REPORTER) {
    const { data: ownMedia } = await admin
      .from('media')
      .select('id, uploaded_by')
      .in('id', uniqueIds);

    const unauthorized = (ownMedia || []).some((m: any) => m.uploaded_by !== staff.user.id);
    if (unauthorized || (ownMedia || []).length !== uniqueIds.length) {
      throw new Error('Unauthorized: Reporters can only delete their own uploaded media');
    }
  }

  // Run reference safety check
  const check = await checkMediaReferencesAction(uniqueIds);
  const deletableIds = check.deletableIds;
  const protectedCount = Object.keys(check.protectedMap).length;

  if (deletableIds.length === 0) {
    throw new Error(
      'Cannot delete: all selected media items are currently protected by published articles or active advertisements'
    );
  }

  // Fetch storage paths for deletable items to clean up storage objects
  const { data: mediaToDelete } = await (admin
    .from('media') as any)
    .select('id, storage_path_public, thumbnail_path')
    .in('id', deletableIds);

  const storageKeysToRemove: string[] = [];
  (mediaToDelete || []).forEach((m: any) => {
    const pubKey = getStorageKey(m.storage_path_public);
    if (pubKey) storageKeysToRemove.push(pubKey);
    const thumbKey = getStorageKey(m.thumbnail_path);
    if (thumbKey && thumbKey !== pubKey) storageKeysToRemove.push(thumbKey);
  });

  // Remove files from Supabase Storage
  if (storageKeysToRemove.length > 0) {
    try {
      await admin.storage
        .from('media-processed')
        .remove(storageKeysToRemove);
    } catch {
      // Non-blocking storage cleanup failure
    }
  }

  // Unlink any draft thumbnail references
  try {
    await admin
      .from('articles')
      .update({ thumbnail_original_id: null })
      .in('thumbnail_original_id', deletableIds);
  } catch {
    // Non-blocking
  }

  // Delete records from media table (article_media, tip_media cascade on delete)
  const { error: dbDeleteErr } = await admin
    .from('media')
    .delete()
    .in('id', deletableIds);

  if (dbDeleteErr) {
    throw new Error(`Failed to delete media records: ${dbDeleteErr.message}`);
  }

  // Log audit event
  try {
    await admin.from('audit_log').insert({
      event_type: 'BULK_MEDIA_DELETED',
      entity_type: 'media',
      actor_id: staff.user.id,
      metadata: {
        requested_count: uniqueIds.length,
        deleted_count: deletableIds.length,
        deleted_ids: deletableIds,
        skipped_protected_count: protectedCount,
        skipped_protected_ids: Object.keys(check.protectedMap),
      },
    });
  } catch {
    // Non-blocking audit log
  }

  return {
    success: true,
    deletedCount: deletableIds.length,
    deletedIds: deletableIds,
    skippedProtectedCount: protectedCount,
  };
}

/**
 * Deletes a single media item with reference safety check and storage cleanup.
 */
export async function deleteMediaItemAction(id: string) {
  const result = await bulkDeleteMediaAction([id]);
  return { success: result.deletedCount > 0 };
}
