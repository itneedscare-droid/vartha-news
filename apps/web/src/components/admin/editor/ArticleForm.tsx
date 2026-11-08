'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { KannadaRichTextEditor, type KannadaRichTextEditorHandle } from './KannadaRichTextEditor';
import { ThumbnailSelectorModal } from './ThumbnailSelectorModal';
import { AutoSaveManager, type AutoSaveStatus } from './AutoSaveManager';
import { ArticleWorkflowBar } from './ArticleWorkflowBar';
import { VersionHistoryModal } from './VersionHistoryModal';
import { EditorialCorrectionModal } from './EditorialCorrectionModal';
import { AIAssistPanel } from './AIAssistPanel';
import { DuplicateDetectionPanel } from './DuplicateDetectionPanel';
import { ArticleQualityPanel } from './ArticleQualityPanel';
import {
  saveArticleAction,
  transitionArticleStatusAction,
  permanentDeleteArticleAction,
  deleteDraftAction,
  setArticleThumbnailFromAttachmentAction,
  prepareArticleAttachmentForBodyAction,
  detachArticleMediaAction,
  getArticleMediaSignedUrlAction,
  type ArticleAttachment,
} from '@/lib/cms/articles';
import {
  ROLES,
  ARTICLE_STATUSES,
  normalizeSlug,
  type Role,
  type Article,
  type ArticleVersion,
  type Category,
  type ArticleStatus,
  type ArticleQualityReport,
} from '@vartha/shared';

interface ArticleFormProps {
  initialArticle?: (Article & { article_media?: ArticleAttachment[] }) | null;
  categories: Category[];
  role: Role;
  userId: string;
  versions?: ArticleVersion[];
  attachments?: ArticleAttachment[];
  locale?: string;
}

const KODAGU_TALUKS = [
  { id: 'madikeri', labelKn: 'ಮಡಿಕೇರಿ (Madikeri)' },
  { id: 'virajpet', labelKn: 'ವಿರಾಜಪೇಟೆ (Virajpet)' },
  { id: 'somwarpet', labelKn: 'ಸೋಮವಾರಪೇಟೆ (Somwarpet)' },
  { id: 'kushalnagar', labelKn: 'ಕುಶಾಲನಗರ (Kushalnagar)' },
  { id: 'ponnampet', labelKn: 'ಪೊನ್ನಂಪೇಟೆ (Ponnampet)' },
];

export function ArticleForm({
  initialArticle,
  categories,
  role,
  userId,
  versions = [],
  attachments = [],
  locale = 'kn',
}: ArticleFormProps) {
  const router = useRouter();

  // Form Fields
  const [title, setTitle] = useState(initialArticle?.title || '');
  const [slug, setSlug] = useState(initialArticle?.slug || '');
  const [subtitle, setSubtitle] = useState(initialArticle?.subtitle || '');
  const [categoryId, setCategoryId] = useState(initialArticle?.category_id || categories[0]?.id || '');
  const [locationName, setLocationName] = useState(initialArticle?.location_name || '');
  const [priority, setPriority] = useState<'breaking' | 'high' | 'normal' | 'low'>(
    (initialArticle?.priority as any) || 'normal'
  );
  const [isFeatured, setIsFeatured] = useState(Boolean(initialArticle?.is_featured));
  const [isBreaking, setIsBreaking] = useState(Boolean(initialArticle?.is_breaking));
  const [thumbnailUrl, setThumbnailUrl] = useState(initialArticle?.thumbnail_url || '');
  const [thumbnailOriginalId, setThumbnailOriginalId] = useState<string | null>(
    initialArticle?.thumbnail_original_id || null
  );
  const [source, setSource] = useState(initialArticle?.source || '');
  const [sourceUrl, setSourceUrl] = useState(initialArticle?.source_url || '');
  const [seoTitle, setSeoTitle] = useState(initialArticle?.seo_title || '');
  const [seoDescription, setSeoDescription] = useState(initialArticle?.seo_description || '');

  // Rich Content State & Editor Reference
  const [contentDoc, setContentDoc] = useState<unknown>(initialArticle?.content || {});
  const [contentPlain, setContentPlain] = useState(initialArticle?.content_plain || '');
  const editorRef = useRef<KannadaRichTextEditorHandle>(null);

  // Reporter Attachments State
  const [articleAttachments, setArticleAttachments] = useState<ArticleAttachment[]>(
    attachments.length > 0
      ? attachments
      : (initialArticle as any)?.article_media || []
  );
  const [activePreviewMedia, setActivePreviewMedia] = useState<ArticleAttachment | null>(null);
  const [mediaActionLoading, setMediaActionLoading] = useState<string | null>(null);
  const [mediaActionMessage, setMediaActionMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Metadata & Correction
  const [aiGeneratedFields, setAiGeneratedFields] = useState<Record<string, unknown>>(
    (initialArticle?.ai_generated_fields as any) || {}
  );
  const [correctionNotice, setCorrectionNotice] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [duplicateMatchesCount, setDuplicateMatchesCount] = useState<number>(0);
  const [qualityReport, setQualityReport] = useState<ArticleQualityReport | null>(null);

  // Modals & Controls
  const [thumbnailModalOpen, setThumbnailModalOpen] = useState(false);
  const [versionModalOpen, setVersionModalOpen] = useState(false);
  const [correctionModalOpen, setCorrectionModalOpen] = useState(false);

  // Status & Auto-save
  const [currentArticleId, setCurrentArticleId] = useState<string | undefined>(initialArticle?.id);
  const currentArticleIdRef = React.useRef<string | undefined>(initialArticle?.id);
  const isSavingRef = React.useRef<boolean>(false);

  // Article Content Language (Kannada-first by default)
  const [articleLocale, setArticleLocale] = useState<string>(
    initialArticle?.locale || (locale === 'en' ? 'en' : 'kn')
  );

  const [currentStatus, setCurrentStatus] = useState<ArticleStatus>(
    (initialArticle?.status as ArticleStatus) || ARTICLE_STATUSES.DRAFT
  );
  const [autoSaveStatus, setAutoSaveStatus] = useState<AutoSaveStatus>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Auto slug generation from title if not already customized
  useEffect(() => {
    if (!initialArticle && title && !slug) {
      setSlug(normalizeSlug(title));
    }
  }, [title, slug, initialArticle]);

  // Debounced auto-save effect
  useEffect(() => {
    if (!title.trim()) return;

    const timer = setTimeout(async () => {
      // Auto-save silently only for drafts or changes requested
      if (!['draft', 'changes_requested'].includes(currentStatus)) return;
      if (isSavingRef.current) return;

      isSavingRef.current = true;
      setAutoSaveStatus('saving');
      try {
        const targetId = currentArticleId || currentArticleIdRef.current;
        const saved = await saveArticleAction({
          id: currentArticleId || currentArticleIdRef.current,
          title,
          slug,
          subtitle,
          content: contentDoc,
          content_plain: contentPlain,
          category_id: categoryId,
          thumbnail_url: thumbnailUrl,
          thumbnail_original_id: thumbnailOriginalId || undefined,
          priority,
          is_featured: isFeatured,
          is_breaking: isBreaking,
          seo_title: seoTitle,
          seo_description: seoDescription,
          source,
          source_url: sourceUrl,
          location_name: locationName,
          ai_generated_fields: aiGeneratedFields,
          locale: articleLocale,
          is_autosave: true,
        });

        const savedId = (saved as any)?.id;
        if (savedId) {
          currentArticleIdRef.current = savedId;
          if (!currentArticleId) {
            setCurrentArticleId(savedId);
            const targetPath =
              locale === 'en'
                ? `/en/admin/articles/${savedId}/edit`
                : `/admin/articles/${savedId}/edit`;
            window.history.replaceState(null, '', targetPath);
          }
        }

        setAutoSaveStatus('saved');
        setLastSavedAt(new Date());
      } catch {
        setAutoSaveStatus('error');
      } finally {
        isSavingRef.current = false;
      }
    }, 25000); // 25s auto-save interval

    return () => clearTimeout(timer);
  }, [
    title,
    slug,
    subtitle,
    contentDoc,
    contentPlain,
    categoryId,
    thumbnailUrl,
    thumbnailOriginalId,
    priority,
    isFeatured,
    isBreaking,
    seoTitle,
    seoDescription,
    source,
    locationName,
    currentStatus,
    currentArticleId,
    aiGeneratedFields,
    sourceUrl,
    locale,
    articleLocale,
  ]);

  // Manual save
  async function handleSaveDraft() {
    if (!title.trim()) {
      alert(locale === 'kn' ? 'ದಯವಿಟ್ಟು ಲೇಖನದ ಶೀರ್ಷಿಕೆಯನ್ನು ನಮೂದಿಸಿ' : 'Please enter article title');
      return;
    }

    if (isSavingRef.current) return;
    setIsSubmitting(true);
    isSavingRef.current = true;
    setAutoSaveStatus('saving');
    try {
      const targetId = currentArticleIdRef.current || currentArticleId;
      const saved = await saveArticleAction({
        id: targetId,
        title,
        slug,
        subtitle,
        content: contentDoc,
        content_plain: contentPlain,
        category_id: categoryId,
        thumbnail_url: thumbnailUrl,
        thumbnail_original_id: thumbnailOriginalId || undefined,
        priority,
        is_featured: isFeatured,
        is_breaking: isBreaking,
        seo_title: seoTitle,
        seo_description: seoDescription,
        source,
        source_url: sourceUrl,
        location_name: locationName,
        ai_generated_fields: aiGeneratedFields,
        correction_notice: correctionNotice,
        correction_reason: correctionReason,
        locale: articleLocale,
      });

      const savedId = (saved as any)?.id;
      if (savedId) {
        currentArticleIdRef.current = savedId;
        if (!currentArticleId) {
          setCurrentArticleId(savedId);
          const targetPath = locale === 'en'
            ? `/en/admin/articles/${savedId}/edit`
            : `/admin/articles/${savedId}/edit`;
          window.history.replaceState(null, '', targetPath);
        }
      }

      setAutoSaveStatus('saved');
      setLastSavedAt(new Date());
    } catch (err: any) {
      setAutoSaveStatus('error');
      alert(`Save error: ${err.message}`);
    } finally {
      setIsSubmitting(false);
      isSavingRef.current = false;
    }
  }

  // Handle workflow transition
  async function handleTransitionStatus(
    newStatus: ArticleStatus,
    options?: { reason?: string; scheduledAt?: string }
  ) {
    let targetId = currentArticleIdRef.current || currentArticleId;
    if (!targetId) {
      isSavingRef.current = true;
      const saved = await saveArticleAction({
        title,
        slug,
        subtitle,
        content: contentDoc,
        content_plain: contentPlain,
        category_id: categoryId,
        thumbnail_url: thumbnailUrl,
        thumbnail_original_id: thumbnailOriginalId || undefined,
        priority,
        is_featured: isFeatured,
        is_breaking: isBreaking,
        seo_title: seoTitle,
        seo_description: seoDescription,
        source,
        source_url: sourceUrl,
        location_name: locationName,
        ai_generated_fields: aiGeneratedFields,
        locale: articleLocale,
      });
      targetId = (saved as any)?.id;
      if (targetId) {
        currentArticleIdRef.current = targetId;
        setCurrentArticleId(targetId);
        const targetPath = locale === 'en'
          ? `/en/admin/articles/${targetId}/edit`
          : `/admin/articles/${targetId}/edit`;
        window.history.replaceState(null, '', targetPath);
      }
      isSavingRef.current = false;
    }

    if (!targetId) return;

    setIsSubmitting(true);
    try {
      const updated = await transitionArticleStatusAction(targetId, newStatus, options);
      if (updated) {
        setCurrentStatus(newStatus);
        if (newStatus === ARTICLE_STATUSES.PUBLISHED) {
          alert(
            locale === 'kn'
              ? 'ಲೇಖನವನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಪ್ರಕಟಿಸಲಾಗಿದೆ!'
              : 'Article has been successfully published!'
          );
        } else {
          alert(
            locale === 'kn'
              ? `ಸ್ಥಿತಿಯನ್ನು '${newStatus}' ಗೆ ಯಶಸ್ವಿಯಾಗಿ ನವೀಕರಿಸಲಾಗಿದೆ`
              : `Status successfully updated to '${newStatus}'`
          );
        }
        router.refresh();
      }
    } catch (err: any) {
      alert(`Status transition failed: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  }

  // Handle draft deletion (soft-deletes draft and unlinks active assignments)
  async function handleDeleteDraft() {
    const targetId = currentArticleId;
    if (!targetId) return;

    setIsSubmitting(true);
    try {
      await deleteDraftAction(targetId);
      alert(
        locale === 'kn'
          ? 'ಕರಡನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಅಳಿಸಲಾಗಿದೆ'
          : 'Draft article successfully deleted'
      );
      const targetPath = locale === 'en' ? '/en/admin/articles' : '/admin/articles';
      router.push(targetPath);
    } catch (err: any) {
      alert(`Draft deletion failed: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  }

  // Handle permanent deletion
  async function handlePermanentDelete() {
    if (!currentArticleId) return;
    try {
      await permanentDeleteArticleAction(currentArticleId);
      router.push(locale === 'en' ? '/en/admin/articles' : '/admin/articles');
    } catch (err: any) {
      alert(`Deletion error: ${err.message}`);
    }
  }

  // Handle version restoration
  function handleVersionRestored(restoredVersion: ArticleVersion) {
    if (restoredVersion.title) setTitle(restoredVersion.title);
    if (restoredVersion.subtitle !== undefined) setSubtitle(restoredVersion.subtitle || '');
    if (restoredVersion.slug) setSlug(restoredVersion.slug);
    if (restoredVersion.category_id) setCategoryId(restoredVersion.category_id);
    if (restoredVersion.content) setContentDoc(restoredVersion.content);
    if (restoredVersion.content_plain) setContentPlain(restoredVersion.content_plain);
    if (restoredVersion.thumbnail_url !== undefined) setThumbnailUrl(restoredVersion.thumbnail_url || '');
    if ((restoredVersion as any).thumbnail_original_id !== undefined) setThumbnailOriginalId((restoredVersion as any).thumbnail_original_id || null);
    if (restoredVersion.source !== undefined) setSource(restoredVersion.source || '');
    if (restoredVersion.seo_title !== undefined) setSeoTitle(restoredVersion.seo_title || '');
    if (restoredVersion.seo_description !== undefined) setSeoDescription(restoredVersion.seo_description || '');
    if (restoredVersion.is_breaking !== undefined) setIsBreaking(Boolean(restoredVersion.is_breaking));
    if (restoredVersion.is_featured !== undefined) setIsFeatured(Boolean(restoredVersion.is_featured));
    if (restoredVersion.priority !== undefined) setPriority((restoredVersion.priority as any) || 'normal');
    router.refresh();
  }

  // Handle Setting Attachment as Article Thumbnail
  async function handleSetThumbnail(att: ArticleAttachment) {
    const articleId = currentArticleIdRef.current || currentArticleId || initialArticle?.id;
    if (!articleId) {
      alert(locale === 'kn' ? 'ದಯವಿಟ್ಟು ಮೊದಲು ಲೇಖನವನ್ನು ಉಳಿಸಿ' : 'Please save the article draft first');
      return;
    }

    setMediaActionLoading(att.media_id);
    setMediaActionMessage(null);
    try {
      const res = await setArticleThumbnailFromAttachmentAction({
        articleId,
        mediaId: att.media_id,
      });

      if (res.success && res.thumbnailUrl) {
        setThumbnailUrl(res.thumbnailUrl);
        setThumbnailOriginalId(res.thumbnailOriginalId);
        setArticleAttachments((prev) =>
          prev.map((item) =>
            item.media_id === att.media_id
              ? { ...item, role: 'thumbnail', preview_url: res.previewUrl || res.thumbnailUrl }
              : { ...item, role: item.role === 'thumbnail' ? 'inline' : item.role }
          )
        );
        setMediaActionMessage({
          type: 'success',
          text: locale === 'kn' ? 'ಚಿತ್ರವನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಥಂಬ್‌ನೇಲ್ ಆಗಿ ಹೊಂದಿಸಲಾಗಿದೆ' : 'Image designated as article thumbnail',
        });
      }
    } catch (err: any) {
      setMediaActionMessage({
        type: 'error',
        text: err.message || 'Failed to set thumbnail',
      });
    } finally {
      setMediaActionLoading(null);
    }
  }

  // Handle Inserting Attachment into Article Body
  async function handleInsertIntoBody(att: ArticleAttachment) {
    const articleId = currentArticleIdRef.current || currentArticleId || initialArticle?.id;
    if (!articleId) {
      alert(locale === 'kn' ? 'ದಯವಿಟ್ಟು ಮೊದಲು ಲೇಖನವನ್ನು ಉಳಿಸಿ' : 'Please save the article draft first');
      return;
    }

    setMediaActionLoading(att.media_id);
    setMediaActionMessage(null);
    try {
      const res = await prepareArticleAttachmentForBodyAction({
        articleId,
        mediaId: att.media_id,
      });

      if (res.mediaType === 'image') {
        editorRef.current?.insertImage({
          url: res.url,
          altText: res.altText || res.fileName,
          caption: res.caption || '',
          width: '100%',
          aspectRatio: 'original',
          mediaId: res.mediaId,
          articleId: res.articleId,
          mimeType: res.fileType,
        });
      } else if (res.mediaType === 'video') {
        editorRef.current?.insertVideo({
          src: res.url,
          videoId: '',
          title: res.title || res.fileName,
          mediaId: res.mediaId,
          articleId: res.articleId,
          mimeType: res.fileType,
        });
      }

      setMediaActionMessage({
        type: 'success',
        text: locale === 'kn' ? 'ಲಗತ್ತನ್ನು ಲೇಖನದ ಒಡಲಿಗೆ ಸೇರಿಸಲಾಗಿದೆ' : 'Attachment inserted into editor body',
      });

      const editorEl = document.getElementById('article-body-editor');
      if (editorEl) {
        editorEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    } catch (err: any) {
      setMediaActionMessage({
        type: 'error',
        text: err.message || 'Failed to insert attachment into body',
      });
    } finally {
      setMediaActionLoading(null);
    }
  }

  // Handle Detaching Attachment from Article
  async function handleDetachAttachment(att: ArticleAttachment) {
    const articleId = currentArticleIdRef.current || currentArticleId || initialArticle?.id;
    if (!articleId) return;

    const confirmMsg =
      locale === 'kn'
        ? 'ಈ ಲಗತ್ತನ್ನು ಲೇಖನದಿಂದ ತೆಗೆದುಹಾಕಲು ಖಚಿತಪಡಿಸಿ? (ಗಮನಿಸಿ: ಮೂಲ ಸ್ಟೋರೇಜ್ ಫೈಲ್ ಅಳಿಸಲಾಗುವುದಿಲ್ಲ)'
        : 'Are you sure you want to detach this attachment from the article? (Note: The original storage file will not be deleted)';

    if (!window.confirm(confirmMsg)) return;

    setMediaActionLoading(att.media_id);
    setMediaActionMessage(null);
    try {
      await detachArticleMediaAction({
        articleId,
        mediaId: att.media_id,
      });

      setArticleAttachments((prev) => prev.filter((item) => item.media_id !== att.media_id));

      if (thumbnailOriginalId === att.media_id) {
        setThumbnailOriginalId(null);
        setThumbnailUrl('');
      }

      setMediaActionMessage({
        type: 'success',
        text: locale === 'kn' ? 'ಲಗತ್ತನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಪ್ರತ್ಯೇಕಿಸಲಾಗಿದೆ' : 'Attachment detached from article',
      });
    } catch (err: any) {
      setMediaActionMessage({
        type: 'error',
        text: err.message || 'Failed to detach attachment',
      });
    } finally {
      setMediaActionLoading(null);
    }
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-16">
      {/* Top action header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div>
          <h2 className="text-2xl font-black text-gray-900 tracking-tight">
            {initialArticle
              ? locale === 'kn'
                ? 'ಲೇಖನ ಸಂಪಾದನೆ (Edit Article)'
                : 'Edit Article'
              : locale === 'kn'
              ? 'ಹೊಸ ಲೇಖನ ರಚನೆ (Create Article)'
              : 'Create Article'}
          </h2>
          <p className="text-xs text-gray-500">
            {locale === 'kn'
              ? 'ಕನ್ನಡ-ಮೊದಲು ವರದಿಗಾರಿಕೆ ಮತ್ತು ಸಂಪಾದಕೀಯ ಕಾರ್ಯಕ್ಷೇತ್ರ'
              : 'Kannada-first newsroom authoring and editorial workspace'}
          </p>
        </div>

        {/* History & Correction Actions */}
        <div className="flex items-center gap-2">
          {initialArticle && (
            <>
              <button
                type="button"
                onClick={() => setVersionModalOpen(true)}
                className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>{locale === 'kn' ? 'ಆವೃತ್ತಿ ಇತಿಹಾಸ (v' + (initialArticle.version || 1) + ')' : 'Version History (v' + (initialArticle.version || 1) + ')'}</span>
              </button>

              <button
                type="button"
                onClick={() => setCorrectionModalOpen(true)}
                className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold rounded-lg border border-amber-200 transition-colors flex items-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <span>📝 {locale === 'kn' ? 'ತಿದ್ದುಪಡಿಗಳು' : 'Corrections'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('duplicate-detection-section');
                  if (el) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }
                }}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                <span>🔍</span>
                <span>{locale === 'kn' ? 'ಡುಪ್ಲಿಕೇಟ್ ಪರಿಶೀಲನೆ' : 'Duplicate Check'}</span>
                {duplicateMatchesCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-200 text-amber-900 font-mono">
                    {duplicateMatchesCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('quality-panel-section');
                  if (el) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }
                }}
                className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-semibold rounded-lg border border-blue-200 transition-colors flex items-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <span>📊</span>
                <span>{locale === 'kn' ? 'ಗುಣಮಟ್ಟ' : 'Quality'}</span>
                {qualityReport && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-blue-200 text-blue-900 font-mono">
                    {qualityReport.score}
                  </span>
                )}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Auto-Save & Recovery Bar */}
      <AutoSaveManager
        status={autoSaveStatus}
        lastSavedAt={lastSavedAt}
        draftKey={currentArticleId || 'new_article'}
        currentData={{ title, subtitle, contentDoc, contentPlain }}
        onRecoverLocalDraft={(recovered) => {
          if (recovered.title) setTitle(recovered.title);
          if (recovered.subtitle) setSubtitle(recovered.subtitle);
        }}
        locale={locale}
        isPublished={currentStatus === ARTICLE_STATUSES.PUBLISHED}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* LEFT COLUMN: Main Editor (8 cols) */}
        <div className="lg:col-span-8 space-y-6">
          {/* 1. Article Headline & Language Selection */}
          <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs space-y-4">
            {/* Language Switcher */}
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div>
                <span className="text-xs font-bold text-gray-700 block">
                  {locale === 'kn' ? 'ಲೇಖನದ ಭಾಷೆ (Article Language)' : 'Article Language'}
                </span>
                <span className="text-[10px] text-gray-400">
                  {locale === 'kn' ? 'ಕನ್ನಡ-ಮೊದಲ ವಿನ್ಯಾಸ' : 'Kannada-first newsroom format'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 bg-gray-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setArticleLocale('kn')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    articleLocale === 'kn'
                      ? 'bg-primary-600 text-white shadow-xs'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  ಕನ್ನಡ (Kannada)
                </button>
                <button
                  type="button"
                  onClick={() => setArticleLocale('en')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    articleLocale === 'en'
                      ? 'bg-primary-600 text-white shadow-xs'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  English
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                {articleLocale === 'en'
                  ? locale === 'kn' ? 'ಮುಖ್ಯ ಶೀರ್ಷಿಕೆ (English Headline) *' : 'Headline (English) *'
                  : locale === 'kn' ? 'ಮುಖ್ಯ ಶೀರ್ಷಿಕೆ (Kannada Headline) *' : 'Headline (Kannada) *'}
              </label>
              <input
                id="article-title-input"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  articleLocale === 'en'
                    ? 'Enter clear and accurate English headline...'
                    : locale === 'kn'
                    ? 'ಆಕರ್ಷಕ ಮತ್ತು ನಿಖರವಾದ ಕನ್ನಡ ಶೀರ್ಷಿಕೆ ನಮೂದಿಸಿ...'
                    : 'Enter clear Kannada headline...'
                }
                className="w-full text-xl font-bold p-3.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 font-sans"
                required
              />
            </div>

            {/* 2. Subtitle */}
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                {locale === 'kn' ? 'ಉಪಶೀರ್ಷಿಕೆ (Subtitle / Deck)' : 'Subtitle / Deck'}
              </label>
              <input
                id="article-subtitle-input"
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder={locale === 'kn' ? 'ಸುದ್ದಿಯ ಸಂಕ್ಷಿಪ್ತ ಮುಖ್ಯಾಂಶ...' : 'Brief story lead or context...'}
                className="w-full text-sm p-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
              />
            </div>
          </div>

          {/* AI Newsroom Assist Panel */}
          <AIAssistPanel
            articleId={initialArticle?.id}
            title={title}
            content={contentPlain}
            locale={articleLocale}
            slug={slug}
            sourceVersion={initialArticle?.version || 1}
            categories={categories}
            currentCategoryId={categoryId}
            role={role}
            existingSubtitle={subtitle}
            existingExcerpt={initialArticle?.excerpt || ''}
            existingSeoTitle={seoTitle}
            existingSeoDescription={seoDescription}
            onApplyTitle={(newTitle) => setTitle(newTitle)}
            onApplySummary={(dek, excerpt) => {
              setSubtitle(dek);
            }}
            onApplySeo={(sTitle, sDesc, keywords, sSlug) => {
              setSeoTitle(sTitle);
              setSeoDescription(sDesc);
              if (sSlug) setSlug(sSlug);
            }}
            onApplySocial={(caption, hashtags) => {
              // Stored or feedback
            }}
            onApplyCategory={(catId) => setCategoryId(catId)}
            onApplyTranslation={(tTitle, tPlain) => {
              setTitle(tTitle);
              setContentPlain(tPlain);
            }}
            onAiAssisted={(provenance) => {
              setAiGeneratedFields((prev) => ({ ...prev, ...provenance }));
            }}
          />

          {/* 3. Kannada Rich Text Editor */}
          <div id="article-body-editor" className="space-y-2">
            <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
              {locale === 'kn' ? 'ಲೇಖನದ ವಿವರವಾದ ಸುದ್ದಿ (Article Body) *' : 'Article Body *'}
            </label>
            <KannadaRichTextEditor
              ref={editorRef}
              initialContent={initialArticle?.content}
              initialPlainText={initialArticle?.content_plain || ''}
              onChange={(doc, plain) => {
                setContentDoc(doc);
                setContentPlain(plain);
              }}
              locale={locale}
            />
          </div>

          {/* 4. Reporter Attachments Panel (Phase 19) */}
          <div
            id="reporter-attachments-section"
            className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-100">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-black text-gray-900 tracking-tight flex items-center gap-2">
                    <span className="text-lg">📎</span>
                    <span>
                      {locale === 'kn'
                        ? 'ವರದಿಗಾರರ ಲಗತ್ತುಗಳು (Reporter Attachments)'
                        : 'Reporter Attachments'}
                    </span>
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-primary-100 text-primary-800">
                    {articleAttachments.length}
                  </span>
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  {locale === 'kn'
                    ? 'ವರದಿಗಾರರು ಮೊಬೈಲ್ ಮೂಲಕ ಸಲ್ಲಿಸಿದ ಮೂಲ ಚಿತ್ರಗಳು ಮತ್ತು ವೀಡಿಯೋಗಳು (Field Footage & Attachments)'
                    : 'Field footage, images, and videos submitted by the reporter via mobile app'}
                </p>
              </div>

              {mediaActionMessage && (
                <div
                  className={`text-xs px-3 py-1.5 rounded-lg flex items-center gap-1.5 font-medium ${
                    mediaActionMessage.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
                >
                  <span>{mediaActionMessage.type === 'success' ? '✓' : '⚠️'}</span>
                  <span>{mediaActionMessage.text}</span>
                </div>
              )}
            </div>

            {articleAttachments.length === 0 ? (
              <div className="py-8 text-center bg-gray-50 rounded-xl border border-dashed border-gray-200 text-gray-400 text-xs">
                {locale === 'kn'
                  ? 'ಈ ಲೇಖನಕ್ಕೆ ಯಾವುದೇ ಮೊಬೈಲ್ ಲಗತ್ತುಗಳಿಲ್ಲ (No reporter attachments linked)'
                  : 'No reporter attachments found for this article.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {articleAttachments.map((att) => {
                  const isImage = att.media?.media_type === 'image';
                  const isVideo = att.media?.media_type === 'video';
                  const isCurrentThumb = Boolean(
                    (thumbnailOriginalId && thumbnailOriginalId === att.media_id) ||
                    (thumbnailUrl && att.preview_url && thumbnailUrl === att.preview_url)
                  );
                  const isLoading = mediaActionLoading === att.media_id;
                  const displaySize = att.media?.file_size
                    ? att.media.file_size > 1024 * 1024
                      ? `${(att.media.file_size / (1024 * 1024)).toFixed(2)} MB`
                      : `${(att.media.file_size / 1024).toFixed(1)} KB`
                    : 'Unknown size';

                  return (
                    <div
                      key={att.media_id}
                      className={`relative flex flex-col rounded-xl border transition-all overflow-hidden bg-white ${
                        isCurrentThumb
                          ? 'border-emerald-400 ring-2 ring-emerald-400/20 shadow-xs'
                          : 'border-gray-200 hover:border-gray-300 shadow-xs'
                      }`}
                    >
                      {/* Media Player / Image Thumbnail Area */}
                      <div className="relative aspect-video bg-gray-950 flex items-center justify-center overflow-hidden">
                        {isImage && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={att.preview_url || att.signed_url || ''}
                            alt={att.media?.file_name || 'Attachment'}
                            className="w-full h-full object-contain cursor-pointer hover:scale-105 transition-transform"
                            onClick={() => setActivePreviewMedia(att)}
                          />
                        )}

                        {isVideo && (
                          <video
                            src={att.preview_url || att.signed_url || ''}
                            controls
                            preload="metadata"
                            className="w-full h-full object-contain"
                            onError={async () => {
                              const articleId = currentArticleIdRef.current || currentArticleId || initialArticle?.id;
                              if (articleId) {
                                try {
                                  const refreshed = await getArticleMediaSignedUrlAction(articleId, att.media_id);
                                  if (refreshed?.signedUrl) {
                                    setArticleAttachments((prev) =>
                                      prev.map((item) =>
                                        item.media_id === att.media_id
                                          ? { ...item, preview_url: refreshed.signedUrl, signed_url: refreshed.signedUrl }
                                          : item
                                      )
                                    );
                                  }
                                } catch {
                                  // Handled gracefully
                                }
                              }
                            }}
                          />
                        )}

                        {/* Badges on preview */}
                        <div className="absolute top-2 left-2 flex items-center gap-1.5 z-10">
                          <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-black/70 text-white backdrop-blur-xs flex items-center gap-1">
                            {isImage ? '🖼️ ಚಿತ್ರ' : isVideo ? '🎥 ವೀಡಿಯೋ' : '📁 ಫೈಲ್'}
                          </span>
                          {isCurrentThumb && (
                            <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-600 text-white shadow-xs">
                              ⭐ {locale === 'kn' ? 'ಮುಖ್ಯ ಥಂಬ್‌ನೇಲ್' : 'Thumbnail'}
                            </span>
                          )}
                        </div>

                        <div className="absolute top-2 right-2 z-10">
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-black/60 text-gray-200">
                            #{att.sort_order + 1}
                          </span>
                        </div>
                      </div>

                      {/* File Metadata Details */}
                      <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h4
                              className="text-xs font-bold text-gray-900 truncate"
                              title={att.media?.file_name}
                            >
                              {att.media?.file_name}
                            </h4>
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-gray-500 mt-1">
                            <span className="font-mono">{displaySize}</span>
                            <span>•</span>
                            <span className="uppercase text-[10px] font-semibold">{att.media?.file_type}</span>
                          </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center gap-1.5">
                          {/* 1. Preview Button */}
                          <button
                            type="button"
                            onClick={() => setActivePreviewMedia(att)}
                            className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 transition-colors flex items-center gap-1"
                            title="Full Screen Preview"
                          >
                            <span>🔍</span>
                            <span>{locale === 'kn' ? 'ಪೂರ್ವವೀಕ್ಷಣೆ' : 'Preview'}</span>
                          </button>

                          {/* 2. Set as Thumbnail (Images only) */}
                          {isImage && (
                            <button
                              type="button"
                              onClick={() => handleSetThumbnail(att)}
                              disabled={isLoading || isCurrentThumb}
                              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1 ${
                                isCurrentThumb
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                                  : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 disabled:opacity-50'
                              }`}
                              title="Set as Article Thumbnail"
                            >
                              <span>⭐</span>
                              <span>
                                {isCurrentThumb
                                  ? locale === 'kn'
                                    ? 'ಥಂಬ್‌ನೇಲ್ ಆಗಿದೆ'
                                    : 'Is Thumbnail'
                                  : locale === 'kn'
                                  ? 'ಥಂಬ್‌ನೇಲ್ ಮಾಡಿ'
                                  : 'Set Thumbnail'}
                              </span>
                            </button>
                          )}

                          {/* 3. Insert into Article Body */}
                          <button
                            type="button"
                            onClick={() => handleInsertIntoBody(att)}
                            disabled={isLoading}
                            className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 transition-colors flex items-center gap-1 disabled:opacity-50"
                            title="Insert into KannadaRichTextEditor"
                          >
                            <span>✏️</span>
                            <span>{locale === 'kn' ? 'ಲೇಖನಕ್ಕೆ ಸೇರಿಸಿ' : 'Insert to Body'}</span>
                          </button>

                          {/* 4. Remove from Article */}
                          <button
                            type="button"
                            onClick={() => handleDetachAttachment(att)}
                            disabled={isLoading}
                            className="px-2 py-1 text-xs font-semibold rounded-lg text-rose-600 hover:bg-rose-50 transition-colors ml-auto flex items-center gap-1 disabled:opacity-50"
                            title="Detach from this article"
                          >
                            <span>🗑️</span>
                            <span>{locale === 'kn' ? 'ತೆಗೆದುಹಾಕಿ' : 'Remove'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Metadata & Settings (4 cols) */}
        <div className="lg:col-span-4 space-y-6">
          {/* Thumbnail Section with REQUIRED prompt workflow */}
          <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                {locale === 'kn' ? 'ಮುಖ್ಯ ಥಂಬ್‌ನೇಲ್ (Thumbnail)' : 'Article Thumbnail'}
              </label>
              <button
                type="button"
                onClick={() => setThumbnailModalOpen(true)}
                className="text-xs font-bold text-primary-600 hover:text-primary-800"
              >
                {thumbnailUrl ? (locale === 'kn' ? 'ಚಿತ್ರ ಬದಲಿಸಿ' : 'Change') : (locale === 'kn' ? 'ಚಿತ್ರ ಸೇರಿಸಿ' : '+ Select')}
              </button>
            </div>

            {thumbnailUrl ? (
              <div className="relative aspect-video rounded-xl overflow-hidden bg-gray-100 shadow-xs border border-gray-200 group">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={
                    articleAttachments.find((a) => a.media_id === thumbnailOriginalId)?.preview_url ||
                    articleAttachments.find((a) => a.media_id === thumbnailOriginalId)?.signed_url ||
                    thumbnailUrl
                  }
                  alt="Thumbnail"
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setThumbnailModalOpen(true)}
                  className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-bold"
                >
                  {locale === 'kn' ? 'ಥಂಬ್‌ನೇಲ್ ಬದಲಿಸಿ' : 'Change Thumbnail'}
                </button>
              </div>
            ) : (
              <div
                onClick={() => setThumbnailModalOpen(true)}
                className="aspect-video rounded-xl border-2 border-dashed border-gray-300 hover:border-primary-500 bg-gray-50 flex flex-col items-center justify-center cursor-pointer transition-colors p-4 text-center"
              >
                <svg className="w-8 h-8 text-gray-400 mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                <span className="text-xs font-bold text-gray-600">
                  {locale === 'kn' ? 'ಥಂಬ್‌ನೇಲ್ ಆಯ್ಕೆಮಾಡಿ' : 'Select Thumbnail'}
                </span>
                <span className="text-[10px] text-gray-400 mt-0.5">
                  AI Preview • Upload • Media Library
                </span>
              </div>
            )}
          </div>

          {/* Category & Region */}
          <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs space-y-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                {locale === 'kn' ? 'ವರ್ಗ (Category) *' : 'Category *'}
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full text-sm p-2.5 bg-gray-50 border border-gray-300 rounded-xl focus:ring-primary-500"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {locale === 'kn' ? c.name_kn : c.name_en || c.name_kn}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                {locale === 'kn' ? 'ತಾಲ್ಲೂಕು / ಪ್ರದೇಶ (Taluk / Region)' : 'Taluk / Region'}
              </label>
              <select
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                className="w-full text-sm p-2.5 bg-gray-50 border border-gray-300 rounded-xl focus:ring-primary-500"
              >
                <option value="">{locale === 'kn' ? '-- ಆಯ್ಕೆಮಾಡಿ --' : '-- None / General --'}</option>
                {KODAGU_TALUKS.map((t) => (
                  <option key={t.id} value={t.labelKn}>
                    {t.labelKn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Editorial Controls (Priority, Breaking, Featured) */}
          <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs space-y-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                {locale === 'kn' ? 'ಆದ್ಯತೆ (Priority)' : 'Priority'}
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as any)}
                className="w-full text-sm p-2.5 bg-gray-50 border border-gray-300 rounded-xl focus:ring-primary-500"
              >
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="breaking">Breaking</option>
                <option value="low">Low</option>
              </select>
            </div>

            {/* Level 3 Breaking News Switch */}
            {role === ROLES.CHIEF_EDITOR && (
              <div className="pt-2 border-t border-gray-100 space-y-3">
                <label className="flex items-center justify-between cursor-pointer">
                  <div>
                    <span className="text-xs font-bold text-red-600 block">
                      🚨 {locale === 'kn' ? 'ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್ (Breaking News)' : 'Breaking News Flag'}
                    </span>
                    <span className="text-[10px] text-gray-400">
                      {locale === 'kn' ? 'ಮುಖಪುಟದ ಟಿಕ್ಕರ್‌ನಲ್ಲಿ ಕಾಣಿಸುತ್ತದೆ' : 'Shows in homepage breaking ticker'}
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={isBreaking}
                    onChange={(e) => setIsBreaking(e.target.checked)}
                    className="w-4 h-4 rounded text-red-600 focus:ring-red-500 border-gray-300"
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer">
                  <div>
                    <span className="text-xs font-bold text-primary-700 block">
                      ⭐ {locale === 'kn' ? 'ವಿಶೇಷ ವರದಿ (Featured)' : 'Featured Story'}
                    </span>
                    <span className="text-[10px] text-gray-400">
                      {locale === 'kn' ? 'ಮುಖಪುಟದ ಹೀರೋ ವಿಭಾಗದಲ್ಲಿ ಪ್ರದರ್ಶನ' : 'Lead story presentation'}
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={isFeatured}
                    onChange={(e) => setIsFeatured(e.target.checked)}
                    className="w-4 h-4 rounded text-primary-600 focus:ring-primary-500 border-gray-300"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Duplicate Detection (Editorial Intelligence) */}
          <div id="duplicate-detection-section">
            <DuplicateDetectionPanel
              articleId={initialArticle?.id}
              role={role}
              locale={articleLocale}
              title={title}
              contentPlain={contentPlain}
              excerpt={initialArticle?.excerpt || ''}
              categoryName={categories.find((c) => c.id === categoryId)?.name_kn}
              onMatchesCountChange={setDuplicateMatchesCount}
            />
          </div>

          {/* Article Quality & Review Warnings (Editorial Intelligence) */}
          <div id="quality-panel-section">
            <ArticleQualityPanel
              articleId={initialArticle?.id}
              role={role}
              locale={articleLocale}
              title={title}
              contentPlain={contentPlain}
              excerpt={initialArticle?.excerpt || ''}
              categoryId={categoryId}
              slug={slug}
              onReportChange={setQualityReport}
            />
          </div>

          {/* Source Attribution */}
          <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs space-y-3">
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                {locale === 'kn' ? 'ಚಿತ್ರ / ಸುದ್ದಿ ಕೃಪೆ (Source Credit)' : 'Source Credit'}
              </label>
              <input
                type="text"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="e.g. ವಾರ್ತಾ ಬ್ಯೂರೋ / PTI"
                className="w-full text-xs p-2.5 border border-gray-300 rounded-lg"
              />
            </div>
          </div>

          {/* SEO & Slug Settings */}
          <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs space-y-3">
            <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
              {locale === 'kn' ? 'ಎಸ್‌ಇಒ ಮತ್ತು ಲಿಂಕ್ (SEO & URL)' : 'SEO & URL'}
            </h4>

            <div>
              <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                {locale === 'kn' ? 'ಇಂಗ್ಲಿಷ್ ಯುಆರ್‌ಎಲ್ ಸ್ಲಗ್ (Transliterated Slug)' : 'URL Slug'}
              </label>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(normalizeSlug(e.target.value))}
                placeholder="kodagu-rain-update-2026"
                className="w-full text-xs p-2 border border-gray-300 rounded-lg font-mono text-gray-700"
                disabled={role === ROLES.REPORTER && Boolean(initialArticle)}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                SEO Description
              </label>
              <textarea
                rows={2}
                value={seoDescription}
                onChange={(e) => setSeoDescription(e.target.value)}
                className="w-full text-xs p-2 border border-gray-300 rounded-lg"
                placeholder="Search engine summary..."
              />
            </div>
          </div>
        </div>
      </div>

      {/* Workflow Actions Sticky Bar */}
      <ArticleWorkflowBar
        articleId={currentArticleId}
        currentStatus={currentStatus}
        role={role}
        isSaving={isSubmitting}
        onSaveDraft={handleSaveDraft}
        onTransitionStatus={handleTransitionStatus}
        onPermanentDelete={handlePermanentDelete}
        onDeleteDraft={handleDeleteDraft}
        locale={locale}
      />

      {/* Modals */}
      <ThumbnailSelectorModal
        isOpen={thumbnailModalOpen}
        onClose={() => setThumbnailModalOpen(false)}
        onSelect={(url, mediaId, isAi, prompt) => {
          setThumbnailUrl(url);
          if (mediaId) {
            setThumbnailOriginalId(mediaId);
          }
          if (isAi) {
            setAiGeneratedFields({
              ...aiGeneratedFields,
              is_ai_thumbnail: true,
              ai_thumbnail_prompt: prompt,
              generated_at: new Date().toISOString(),
            });
          }
        }}
        currentThumbnailUrl={thumbnailUrl}
        categorySlug={categories.find((c) => c.id === categoryId)?.slug || ''}
        articleHeadline={title}
        locale={locale}
      />

      <VersionHistoryModal
        isOpen={versionModalOpen}
        onClose={() => setVersionModalOpen(false)}
        articleId={currentArticleId}
        currentVersion={initialArticle?.version || 1}
        articleStatus={currentStatus}
        role={role}
        versions={versions}
        onRestoreSuccess={handleVersionRestored}
        locale={locale}
      />

      <EditorialCorrectionModal
        isOpen={correctionModalOpen}
        onClose={() => setCorrectionModalOpen(false)}
        articleId={currentArticleId}
        articleTitle={title}
        role={role}
        versions={versions}
        locale={locale}
      />

      {/* Full Attachment Preview Modal */}
      {activePreviewMedia && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4">
          <div className="bg-gray-900 rounded-2xl max-w-4xl w-full border border-gray-800 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-3 border-b border-gray-800 flex items-center justify-between text-white bg-gray-950">
              <div className="flex items-center gap-2">
                <span className="text-base">
                  {activePreviewMedia.media?.media_type === 'image' ? '🖼️' : '🎥'}
                </span>
                <span className="text-sm font-bold truncate max-w-md">
                  {activePreviewMedia.media?.file_name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActivePreviewMedia(null)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
              >
                ✕
              </button>
            </div>

            <div className="p-4 flex-1 overflow-auto flex items-center justify-center bg-black min-h-[300px]">
              {activePreviewMedia.media?.media_type === 'image' ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activePreviewMedia.preview_url || activePreviewMedia.signed_url || ''}
                  alt={activePreviewMedia.media?.file_name || 'Preview'}
                  className="max-h-[75vh] max-w-full object-contain rounded-lg"
                />
              ) : (
                <video
                  src={activePreviewMedia.preview_url || activePreviewMedia.signed_url || ''}
                  controls
                  autoPlay
                  preload="metadata"
                  className="max-h-[75vh] max-w-full rounded-lg"
                />
              )}
            </div>

            <div className="px-5 py-3 border-t border-gray-800 bg-gray-950 flex items-center justify-between text-xs text-gray-400">
              <span>{activePreviewMedia.media?.file_type}</span>
              <div className="flex items-center gap-3">
                {activePreviewMedia.media?.media_type === 'image' && (
                  <button
                    type="button"
                    onClick={() => {
                      handleSetThumbnail(activePreviewMedia);
                      setActivePreviewMedia(null);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-black font-bold"
                  >
                    ⭐ {locale === 'kn' ? 'ಥಂಬ್‌ನೇಲ್ ಆಗಿ ಹೊಂದಿಸಿ' : 'Set as Thumbnail'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    handleInsertIntoBody(activePreviewMedia);
                    setActivePreviewMedia(null);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold"
                >
                  ✏️ {locale === 'kn' ? 'ಲೇಖನಕ್ಕೆ ಸೇರಿಸಿ' : 'Insert into Article Body'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
