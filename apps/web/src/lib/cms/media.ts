'use server';

import { createClient } from '@/lib/supabase/server';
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

/**
 * Deletes a media item.
 */
export async function deleteMediaItemAction(id: string) {
  const staff = await requireStaffUser();
  const supabase = await createClient();

  const { data: existingMedia } = await supabase
    .from('media')
    .select('uploaded_by, storage_path_public')
    .eq('id', id)
    .single();

  if (!existingMedia) {
    throw new Error('Media item not found');
  }

  const existing = existingMedia as { uploaded_by: string; storage_path_public: string | null };

  // Permissions check: own media with media.delete, or editor/chief
  if (staff.role === ROLES.REPORTER && existing.uploaded_by !== staff.user.id) {
    throw new Error('Unauthorized: Reporters can only delete their own media items');
  }
  if (!staff.hasPermission(PERMISSIONS.MEDIA_DELETE)) {
    throw new Error('Unauthorized: Missing media deletion permission');
  }

  const { error } = await supabase.from('media').delete().eq('id', id);
  if (error) {
    throw new Error(`Failed to delete media: ${error.message}`);
  }

  return { success: true };
}
