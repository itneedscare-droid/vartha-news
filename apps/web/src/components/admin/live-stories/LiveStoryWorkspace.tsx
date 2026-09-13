'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  transitionLiveStoryStatusAction,
  deleteLiveStoryAction,
} from '@/lib/cms/live-stories';
import { LiveUpdateComposer } from './LiveUpdateComposer';
import { LiveUpdateStream } from './LiveUpdateStream';
import type { LiveStory, LiveStoryUpdateEntry, Role, LiveStoryStatus } from '@vartha/shared';
import { ROLES, PERMISSIONS } from '@vartha/shared';

interface LiveStoryWorkspaceProps {
  initialStory: LiveStory;
  initialUpdates: LiveStoryUpdateEntry[];
  role: Role;
  permissions: string[];
  locale?: string;
}

function formatWesternDateTime(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '—';
  const pad = (n: number) => n.toString().padStart(2, '0');
  const day = pad(d.getDate());
  const month = pad(d.getMonth() + 1);
  const year = d.getFullYear();
  let hours = d.getHours();
  const minutes = pad(d.getMinutes());
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12;
  return `${day}/${month}/${year}, ${pad(hours)}:${minutes} ${ampm}`;
}

// Strict Step 1 State Machine
const ALLOWED_TRANSITIONS: Record<
  string,
  Array<{ status: string; labelKn: string; labelEn: string; variant: 'primary' | 'warning' | 'danger' | 'default' }>
> = {
  draft: [
    { status: 'scheduled', labelKn: 'ನಿಗದಿಪಡಿಸಿ (Schedule)', labelEn: 'Schedule', variant: 'default' },
    { status: 'live', labelKn: '🔴 ಲೈವ್ ಪ್ರಾರಂಭಿಸಿ (Start Live)', labelEn: 'Go Live', variant: 'primary' },
  ],
  scheduled: [
    { status: 'live', labelKn: '🔴 ಲೈವ್ ಪ್ರಾರಂಭಿಸಿ (Start Live)', labelEn: 'Go Live', variant: 'primary' },
    { status: 'draft', labelKn: 'ಕರಡಿಗೆ ಹಿಂತಿರುಗಿಸಿ (Back to Draft)', labelEn: 'Return to Draft', variant: 'default' },
  ],
  live: [
    { status: 'closed', labelKn: 'ಲೈವ್ ಮುಕ್ತಾಯಗೊಳಿಸಿ (Close Live)', labelEn: 'Close Live Event', variant: 'warning' },
  ],
  closed: [
    { status: 'live', labelKn: '🔴 ಪುನರಾರಂಭಿಸಿ (Reopen Live)', labelEn: 'Reopen Live', variant: 'primary' },
    { status: 'archived', labelKn: 'ಸಂಗ್ರಹಿಸಿ (Archive)', labelEn: 'Archive', variant: 'default' },
  ],
  archived: [],
  deleted: [],
};

const STATUS_BADGE_CONFIG: Record<
  string,
  { labelKn: string; labelEn: string; bg: string; text: string; dot?: boolean }
> = {
  live: {
    labelKn: '🔴 ಲೈವ್',
    labelEn: 'LIVE',
    bg: 'bg-red-50 border-red-200 text-red-700',
    text: 'text-red-700',
    dot: true,
  },
  draft: {
    labelKn: 'ಕರಡು',
    labelEn: 'Draft',
    bg: 'bg-gray-100 border-gray-200 text-gray-700',
    text: 'text-gray-700',
  },
  scheduled: {
    labelKn: 'ನಿಗದಿತ',
    labelEn: 'Scheduled',
    bg: 'bg-blue-50 border-blue-200 text-blue-700',
    text: 'text-blue-700',
  },
  closed: {
    labelKn: 'ಮುಕ್ತಾಯ',
    labelEn: 'Closed',
    bg: 'bg-amber-50 border-amber-200 text-amber-700',
    text: 'text-amber-700',
  },
  archived: {
    labelKn: 'ಸಂಗ್ರಹಿತ',
    labelEn: 'Archived',
    bg: 'bg-slate-100 border-slate-200 text-slate-700',
    text: 'text-slate-700',
  },
};

export function LiveStoryWorkspace({
  initialStory,
  initialUpdates,
  role,
  permissions,
  locale = 'kn',
}: LiveStoryWorkspaceProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const isKn = locale !== 'en';
  const prefix = locale === 'en' ? '/en/admin' : '/admin';

  const [story, setStory] = useState<LiveStory>(initialStory);
  const [updates, setUpdates] = useState<LiveStoryUpdateEntry[]>(initialUpdates);
  const [transitioning, setTransitioning] = useState(false);
  const [transitionError, setTransitionError] = useState<string | null>(null);

  // RBAC checks
  const isChiefEditor = role === ROLES.CHIEF_EDITOR;
  const isEditor = role === ROLES.EDITOR;

  const canPublishStory =
    isChiefEditor || permissions.includes(PERMISSIONS.LIVE_STORY_PUBLISH);
  const canDeleteStory =
    isChiefEditor || permissions.includes(PERMISSIONS.LIVE_STORY_DELETE);
  const canPublishUpdates =
    isChiefEditor ||
    isEditor ||
    permissions.includes(PERMISSIONS.LIVE_STORY_UPDATE_PUBLISH);
  const canRetractUpdates =
    isChiefEditor || permissions.includes(PERMISSIONS.LIVE_STORY_RETRACT);
  const canEditUpdates =
    isChiefEditor ||
    isEditor ||
    permissions.includes(PERMISSIONS.LIVE_STORY_UPDATE_EDIT);

  const availableTransitions = ALLOWED_TRANSITIONS[story.status] || [];
  const statusConf = STATUS_BADGE_CONFIG[story.status] || STATUS_BADGE_CONFIG.draft;
  const categoryName = (story as any).category
    ? isKn
      ? (story as any).category.name_kn
      : (story as any).category.name_en || (story as any).category.name_kn
    : '—';

  async function handleStatusTransition(targetStatus: string) {
    if (!canPublishStory && targetStatus === 'live') {
      setTransitionError(
        isKn
          ? 'ಲೈವ್ ಸ್ಟೋರಿ ಪ್ರಕಟಿಸಲು ಮುಖ್ಯ ಸಂಪಾದಕ ಅನುಮೋದನೆ ಅಗತ್ಯವಿದೆ'
          : 'Chief Editor permission required to publish/start live story'
      );
      return;
    }

    setTransitionError(null);
    setTransitioning(true);

    try {
      const res = await transitionLiveStoryStatusAction(story.id, targetStatus);
      if (!res.success) {
        setTransitionError(res.error || (isKn ? 'ಸ್ಥಿತಿ ಬದಲಾವಣೆ ವಿಫಲವಾಗಿದೆ' : 'Status transition failed'));
      } else {
        setStory((prev) => ({ ...prev, status: targetStatus as LiveStoryStatus }));
        startTransition(() => {
          router.refresh();
        });
      }
    } catch (err: any) {
      setTransitionError(err?.message || (isKn ? 'ದೋಷ ಸಂಭವಿಸಿದೆ' : 'An error occurred'));
    } finally {
      setTransitioning(false);
    }
  }

  async function handleDeleteStory() {
    if (!canDeleteStory) return;

    const confirmed = window.confirm(
      isKn
        ? 'ಈ ಲೈವ್ ಸ್ಟೋರಿಯನ್ನು ಅಳಿಸಲು ನೀವು ಖಚಿತವಾಗಿದ್ದೀರಾ? ಇದು ಸಾರ್ವಜನಿಕವಾಗಿ ಮತ್ತು ಸಂಪಾದಕೀಯವಾಗಿ ರದ್ದಾಗುತ್ತದೆ.'
        : 'Are you sure you want to delete this live story? It will be soft-deleted and removed from public view.'
    );

    if (!confirmed) return;

    try {
      const res = await deleteLiveStoryAction(story.id);
      if (res.success) {
        router.push(`${prefix}/live-stories`);
      } else {
        setTransitionError(res.error || (isKn ? 'ಅಳಿಸಲು ವಿಫಲವಾಗಿದೆ' : 'Failed to delete live story'));
      }
    } catch (err: any) {
      setTransitionError(err?.message || (isKn ? 'ದೋಷ ಸಂಭವಿಸಿದೆ' : 'An error occurred'));
    }
  }

  const publicUrl = `/live/${story.slug}`;

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <nav className="flex items-center gap-2 text-gray-500" aria-label="Breadcrumb">
          <Link href={`${prefix}/live-stories`} className="hover:text-gray-900 font-semibold transition-colors">
            {isKn ? 'ಲೈವ್ ಸ್ಟೋರೀಸ್' : 'Live Stories'}
          </Link>
          <span>/</span>
          <span className="text-gray-800 font-bold truncate max-w-xs">{story.title_kn}</span>
        </nav>

        <div className="flex items-center gap-2">
          {story.status !== 'draft' && story.status !== 'deleted' && (
            <Link
              href={publicUrl}
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-100 font-medium transition-colors"
            >
              <svg className="w-3.5 h-3.5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
              </svg>
              <span>{isKn ? 'ಸಾರ್ವಜನಿಕ ಪುಟ ವೀಕ್ಷಿಸಿ' : 'View Public Page'}</span>
            </Link>
          )}

          {canDeleteStory && story.status !== 'deleted' && (
            <button
              type="button"
              onClick={handleDeleteStory}
              className="px-3 py-1.5 text-red-600 hover:bg-red-50 rounded-lg font-semibold transition-colors"
            >
              {isKn ? 'ಸ್ಟೋರಿ ಅಳಿಸಿ' : 'Delete Story'}
            </button>
          )}
        </div>
      </div>

      {/* Story Header Card */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${statusConf.bg}`}
              >
                {statusConf.dot && (
                  <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse" />
                )}
                <span>{isKn ? statusConf.labelKn : statusConf.labelEn}</span>
              </span>

              <span className="px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-700 text-xs font-medium">
                {categoryName}
              </span>

              {story.is_featured && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                  ★ {isKn ? 'ಮುಖ್ಯ ಸ್ಟೋರಿ' : 'Featured'}
                </span>
              )}
            </div>

            <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 font-serif-kn leading-tight">
              {story.title_kn}
            </h1>

            {story.title_en && (
              <p className="text-sm text-gray-600 font-normal">{story.title_en}</p>
            )}

            <p className="text-xs text-gray-600 leading-relaxed font-serif-kn">
              {story.description_kn}
            </p>

            <div className="flex flex-wrap items-center gap-4 text-xs text-gray-400 font-mono pt-1">
              <span>{isKn ? 'ರಚಿಸಲಾಗಿದೆ: ' : 'Created: '}{formatWesternDateTime(story.created_at)}</span>
              {story.published_at && (
                <span>{isKn ? 'ಪ್ರಕಟಗೊಂಡಿದೆ: ' : 'Published: '}{formatWesternDateTime(story.published_at)}</span>
              )}
              <span>
                {isKn ? 'ಒಟ್ಟು ಅಪ್ಡೇಟ್‌ಗಳು: ' : 'Total updates: '}
                <strong className="text-gray-700">{updates.length}</strong>
              </span>
            </div>
          </div>

          {/* Status Transition Controls */}
          {availableTransitions.length > 0 && (
            <div className="shrink-0 flex flex-col gap-2 p-3 bg-gray-50 rounded-lg border border-gray-200/80">
              <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                {isKn ? 'ಸ್ಥಿತಿ ನಿಯಂತ್ರಣ (State Machine)' : 'Status Controls'}
              </span>

              {transitionError && (
                <div className="p-2 rounded bg-red-50 text-red-700 text-[11px] max-w-xs">
                  {transitionError}
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                {availableTransitions.map((t) => {
                  const isGoLive = t.status === 'live';
                  const disabled = transitioning || (isGoLive && !canPublishStory);

                  let btnStyle = 'bg-white hover:bg-gray-100 text-gray-700 border-gray-300';
                  if (t.variant === 'primary') {
                    btnStyle = 'bg-red-600 hover:bg-red-700 text-white border-transparent shadow-xs';
                  } else if (t.variant === 'warning') {
                    btnStyle = 'bg-amber-600 hover:bg-amber-700 text-white border-transparent shadow-xs';
                  }

                  return (
                    <button
                      key={t.status}
                      type="button"
                      onClick={() => handleStatusTransition(t.status)}
                      disabled={disabled}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors flex items-center justify-between gap-2 disabled:opacity-50 ${btnStyle}`}
                      title={
                        isGoLive && !canPublishStory
                          ? isKn
                            ? 'ಮುಖ್ಯ ಸಂಪಾದಕರಿಗೆ ಮಾತ್ರ ಲೈವ್ ಪ್ರಾರಂಭಿಸುವ ಅನುಮತಿ ಇದೆ'
                            : 'Only Chief Editor can publish live stories'
                          : undefined
                      }
                    >
                      <span>{isKn ? t.labelKn : t.labelEn}</span>
                      <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                      </svg>
                    </button>
                  );
                })}
              </div>

              {!canPublishStory && story.status === 'draft' && (
                <p className="text-[10px] text-gray-400 max-w-[200px]">
                  {isKn
                    ? '* ಲೈವ್ ಪ್ರಾರಂಭಿಸಲು ಮುಖ್ಯ ಸಂಪಾದಕರ ಅನುಮೋದನೆ ಅಗತ್ಯವಿದೆ'
                    : '* Chief Editor permission required to start live'}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Two-Column Responsive Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (7 cols on lg): Timeline Stream */}
        <div className="lg:col-span-7">
          <LiveUpdateStream
            updates={updates}
            role={role}
            canPublishUpdates={canPublishUpdates}
            canRetractUpdates={canRetractUpdates}
            canEditUpdates={canEditUpdates}
            onRefresh={() => {
              startTransition(() => {
                router.refresh();
              });
            }}
            locale={locale}
          />
        </div>

        {/* Right Column (5 cols on lg): Update Composer */}
        <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-4">
          <LiveUpdateComposer
            storyId={story.id}
            role={role}
            canPublishUpdates={canPublishUpdates}
            onSuccess={() => {
              startTransition(() => {
                router.refresh();
              });
            }}
            locale={locale}
          />
        </div>
      </div>
    </div>
  );
}
