'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  type YouTubeLiveConfig,
  type LiveAuditLogEntry,
  saveLiveConfigAction,
  activateLiveAction,
  deactivateLiveAction,
  getLiveAuditHistoryAction,
} from '@/lib/cms/live';
import { validateAndCanonicalizeYouTubeInput } from '@/lib/live/validation';

interface LiveDashboardProps {
  initialConfig: YouTubeLiveConfig | null;
  initialAuditLogs?: LiveAuditLogEntry[];
  locale?: string;
  canManage: boolean;
}

export function LiveDashboard({
  initialConfig,
  initialAuditLogs = [],
  locale = 'kn',
  canManage,
}: LiveDashboardProps) {
  const router = useRouter();
  const [config, setConfig] = useState<YouTubeLiveConfig | null>(initialConfig);
  const [auditLogs, setAuditLogs] = useState<LiveAuditLogEntry[]>(initialAuditLogs);

  // Form states
  const [inputUrl, setInputUrl] = useState(
    config?.youtube_url || config?.youtube_video_id || ''
  );
  const [titleKn, setTitleKn] = useState(config?.title_kn || '');
  const [titleEn, setTitleEn] = useState(config?.title_en || '');

  // UI modal and preview states
  const [showActivateModal, setShowActivateModal] = useState(false);
  const [showDeactivateModal, setShowDeactivateModal] = useState(false);
  const [showEmbedPlayer, setShowEmbedPlayer] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const [isPending, startTransition] = useTransition();

  // Determine current display state
  const isLive = Boolean(config?.is_active && config?.youtube_video_id);
  const isReady = Boolean(!config?.is_active && config?.youtube_video_id);
  const isOffline = !config?.youtube_video_id;

  // Format timestamps strictly using Western numerals 0-9
  const formatWesternTimestamp = (isoDate?: string | null): string => {
    if (!isoDate) return '—';
    try {
      const d = new Date(isoDate);
      if (isNaN(d.getTime())) return '—';
      const year = d.getUTCFullYear();
      const month = String(d.getUTCMonth() + 1).padStart(2, '0');
      const day = String(d.getUTCDate()).padStart(2, '0');
      const hours = String(d.getUTCHours()).padStart(2, '0');
      const minutes = String(d.getUTCMinutes()).padStart(2, '0');
      const seconds = String(d.getUTCSeconds()).padStart(2, '0');
      return `${year}-${month}-${day} ${hours}:${minutes}:${seconds} UTC`;
    } catch {
      return '—';
    }
  };

  // Client validation feedback
  const clientValidation = React.useMemo(() => {
    if (!inputUrl.trim()) return null;
    return validateAndCanonicalizeYouTubeInput(inputUrl);
  }, [inputUrl]);

  // Refresh audit logs
  const refreshAuditLogs = async () => {
    try {
      const logs = await getLiveAuditHistoryAction();
      setAuditLogs(logs);
    } catch {
      // Non-fatal
    }
  };

  // Save configuration (CRITICAL: MUST NOT activate stream)
  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!canManage) {
      setFeedback({
        type: 'error',
        message: 'ಅನಧಿಕೃತ: ಲೈವ್ ನಿರ್ವಹಣೆಗೆ ಅನುಮತಿಯಿಲ್ಲ / Unauthorized',
      });
      return;
    }

    if (!inputUrl.trim()) {
      setFeedback({
        type: 'error',
        message: 'ದಯವಿಟ್ಟು ಯೂಟ್ಯೂಬ್ ಲೈವ್ URL ಅಥವಾ ವೀಡಿಯೊ ಐಡಿ ನಮೂದಿಸಿ / Please enter a YouTube URL or Video ID',
      });
      return;
    }

    const val = validateAndCanonicalizeYouTubeInput(inputUrl);
    if (!val.valid || !val.videoId || !val.canonicalUrl) {
      setFeedback({
        type: 'error',
        message: val.error || 'ಅಮಾನ್ಯ ಯೂಟ್ಯೂಬ್ URL ಅಥವಾ ಐಡಿ / Invalid YouTube URL or ID',
      });
      return;
    }

    startTransition(async () => {
      try {
        const res = await saveLiveConfigAction({
          youtubeInput: inputUrl,
          title_kn: titleKn,
          title_en: titleEn,
        });

        if (!res.success || !res.data) {
          setFeedback({
            type: 'error',
            message: res.error || 'ಕಾನ್ಫಿಗರೇಶನ್ ಉಳಿಸಲು ವಿಫಲವಾಗಿದೆ / Failed to save configuration',
          });
          return;
        }

        setConfig(res.data);
        setInputUrl(res.data.youtube_url || res.data.youtube_video_id || '');
        setTitleKn(res.data.title_kn || '');
        setTitleEn(res.data.title_en || '');

        const statusNote = res.data.is_active
          ? 'ಪ್ರಸಾರ ಚಾಲ್ತಿಯಲ್ಲಿದೆ (ACTIVE)'
          : 'ಲೈವ್ ಪ್ರಸಾರ ನಿಷ್ಕ್ರಿಯವಾಗಿದೆ (OFFLINE)';

        setFeedback({
          type: 'success',
          message: `ಕಾನ್ಫಿಗರೇಶನ್ ಯಶಸ್ವಿಯಾಗಿ ಉಳಿಸಲಾಗಿದೆ. ${statusNote} / Configuration saved successfully. Note: Stream remains ${res.data.is_active ? 'ACTIVE' : 'OFFLINE'}.`,
        });

        await refreshAuditLogs();
        router.refresh();
      } catch (err: any) {
        setFeedback({
          type: 'error',
          message: err.message || 'ದೋಷ ಸಂಭವಿಸಿದೆ / An error occurred',
        });
      }
    });
  };

  // Activate live stream
  const handleActivateConfirm = () => {
    setFeedback(null);
    setShowActivateModal(false);

    if (!canManage) {
      setFeedback({
        type: 'error',
        message: 'ಅನಧಿಕೃತ: ಲೈವ್ ಸಕ್ರಿಯಗೊಳಿಸಲು ಅನುಮತಿಯಿಲ್ಲ / Unauthorized',
      });
      return;
    }

    startTransition(async () => {
      try {
        const res = await activateLiveAction();
        if (!res.success || !res.data) {
          setFeedback({
            type: 'error',
            message: res.error || 'ಲೈವ್ ಸಕ್ರಿಯಗೊಳಿಸಲು ವಿಫಲವಾಗಿದೆ / Failed to activate live stream',
          });
          return;
        }

        setConfig(res.data);
        setFeedback({
          type: 'success',
          message: '🔴 ಯೂಟ್ಯೂಬ್ ಲೈವ್ ಯಶಸ್ವಿಯಾಗಿ ಸಕ್ರಿಯಗೊಂಡಿದೆ! ಸಾರ್ವಜನಿಕ ಸೈಟ್‌ನಲ್ಲಿ ನೇರ ಪ್ರಸಾರ ಬ್ಯಾನರ್ ಗೋಚರಿಸುತ್ತದೆ. / YouTube Live is now LIVE NOW on the public website.',
        });

        await refreshAuditLogs();
        router.refresh();
      } catch (err: any) {
        setFeedback({
          type: 'error',
          message: err.message || 'ದೋಷ ಸಂಭವಿಸಿದೆ / An error occurred',
        });
      }
    });
  };

  // Deactivate live stream
  const handleDeactivateConfirm = () => {
    setFeedback(null);
    setShowDeactivateModal(false);

    if (!canManage) {
      setFeedback({
        type: 'error',
        message: 'ಅನಧಿಕೃತ: ಲೈವ್ ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಲು ಅನುಮತಿಯಿಲ್ಲ / Unauthorized',
      });
      return;
    }

    startTransition(async () => {
      try {
        const res = await deactivateLiveAction();
        if (!res.success || !res.data) {
          setFeedback({
            type: 'error',
            message: res.error || 'ಲೈವ್ ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಲು ವಿಫಲವಾಗಿದೆ / Failed to deactivate live stream',
          });
          return;
        }

        setConfig(res.data);
        setFeedback({
          type: 'info',
          message: '⚫ ಯೂಟ್ಯೂಬ್ ಲೈವ್ ನಿಷ್ಕ್ರಿಯಗೊಂಡಿದೆ. ಸಾರ್ವಜನಿಕ ಸೈಟ್‌ನಿಂದ ಲೈವ್ ಬ್ಯಾನರ್ ತೆಗೆದುಹಾಕಲಾಗಿದೆ. / YouTube Live deactivated.',
        });

        await refreshAuditLogs();
        router.refresh();
      } catch (err: any) {
        setFeedback({
          type: 'error',
          message: err.message || 'ದೋಷ ಸಂಭವಿಸಿದೆ / An error occurred',
        });
      }
    });
  };

  const previewVideoId = clientValidation?.valid
    ? clientValidation.videoId
    : config?.youtube_video_id;

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="border-b border-gray-200 pb-5 sm:flex sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900 flex items-center gap-3">
            <span className="p-2 bg-red-100 text-red-600 rounded-lg">
              <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
              </svg>
            </span>
            <span>ಯೂಟ್ಯೂಬ್ ಲೈವ್</span>
            <span className="text-sm text-gray-500 font-normal hidden sm:inline">
              (YouTube Live Manager)
            </span>
          </h1>
          <p className="mt-2 text-sm text-gray-600">
            ಮುಖ್ಯ ಸಂಪಾದಕರ ಅಧಿಕೃತ ಲೈವ್ ಸ್ಟ್ರೀಮ್ ನಿಯಂತ್ರಣ ಫಲಕ (Level 3 Chief Editor)
          </p>
        </div>

        {/* Global Action Toolbar */}
        <div className="mt-4 sm:mt-0 flex flex-wrap items-center gap-3">
          {isLive ? (
            <button
              type="button"
              onClick={() => setShowDeactivateModal(true)}
              disabled={isPending || !canManage}
              className="inline-flex items-center justify-center px-4 py-2.5 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50 transition-colors"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-gray-400 mr-2"></span>
              Deactivate Live (ಲೈವ್ ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಿ)
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowActivateModal(true)}
              disabled={isPending || !canManage || !config?.youtube_video_id}
              className="inline-flex items-center justify-center px-5 py-2.5 border border-transparent shadow-sm text-sm font-semibold rounded-md text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50 transition-colors shadow-red-200"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-white animate-ping mr-2"></span>
              🔴 Activate Live (ಲೈವ್ ಸಕ್ರಿಯಗೊಳಿಸಿ)
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-lg border text-sm flex items-start justify-between ${
            feedback.type === 'success'
              ? 'bg-green-50 border-green-200 text-green-800'
              : feedback.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-blue-50 border-blue-200 text-blue-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' && <span>✅</span>}
            {feedback.type === 'error' && <span>⚠️</span>}
            {feedback.type === 'info' && <span>ℹ️</span>}
            <span className="font-medium">{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-gray-400 hover:text-gray-600 font-bold ml-4"
          >
            ✕
          </button>
        </div>
      )}

      {/* Prominent Current-State Card */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                ಪ್ರಸ್ತುತ ಸ್ಥಿತಿ / Current State
              </span>
              <div className="mt-2 flex items-center gap-3">
                {isLive && (
                  <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-base font-bold bg-red-100 text-red-800 border border-red-300 animate-pulse">
                    <span className="w-3 h-3 rounded-full bg-red-600"></span>
                    🔴 LIVE NOW (ನೇರ ಪ್ರಸಾರ ಚಾಲ್ತಿಯಲ್ಲಿದೆ)
                  </span>
                )}
                {isReady && (
                  <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-base font-bold bg-amber-100 text-amber-900 border border-amber-300">
                    <span className="w-3 h-3 rounded-full bg-amber-500"></span>
                    🟡 READY TO GO LIVE (ಲೈವ್‌ಗೆ ಸಿದ್ಧವಾಗಿದೆ)
                  </span>
                )}
                {isOffline && (
                  <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-base font-bold bg-gray-100 text-gray-700 border border-gray-300">
                    <span className="w-3 h-3 rounded-full bg-gray-500"></span>
                    ⚫ LIVE OFFLINE (ಲೈವ್ ಆಫ್‌ಲೈನ್)
                  </span>
                )}
              </div>
              <p className="mt-3 text-sm text-gray-600">
                {isLive &&
                  'ಸಾರ್ವಜನಿಕ ವೆಬ್‌ಸೈಟ್‌ನಲ್ಲಿ ಲೈವ್ ಬ್ಯಾನರ್ ಪ್ರದರ್ಶಿತವಾಗುತ್ತಿದೆ. ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್ ಮೇಲೆ ನೇರ ಪ್ರಸಾರ ವೀಕ್ಷಿಸಲು ಲಭ್ಯವಿದೆ.'}
                {isReady &&
                  'ವೀಡಿಯೊ ಐಡಿ ಕಾನ್ಫಿಗರ್ ಮಾಡಲಾಗಿದೆ, ಆದರೆ ಸಾರ್ವಜನಿಕ ಪ್ರಸಾರ ನಿಷ್ಕ್ರಿಯವಾಗಿದೆ. ಪ್ರಸಾರ ಆರಂಭಿಸಲು "ಲೈವ್ ಸಕ್ರಿಯಗೊಳಿಸಿ" ಕ್ಲಿಕ್ ಮಾಡಿ.'}
                {isOffline &&
                  'ಯಾವುದೇ ಯೂಟ್ಯೂಬ್ ಲೈವ್ ಸ್ಟ್ರೀಮ್ ಹೊಂದಿಸಲಾಗಿಲ್ಲ. ಕೆಳಗಿನ ಫಾರ್ಮ್‌ನಲ್ಲಿ ವೀಡಿಯೊ ಲಿಂಕ್ ನಮೂದಿಸಿ ಉಳಿಸಿ.'}
              </p>
            </div>

            {/* Quick State Actions */}
            <div className="flex flex-col sm:items-end gap-2">
              {isLive ? (
                <button
                  type="button"
                  onClick={() => setShowDeactivateModal(true)}
                  disabled={isPending || !canManage}
                  className="w-full sm:w-auto px-4 py-2 bg-gray-800 hover:bg-black text-white text-sm font-medium rounded-lg transition-colors shadow-sm"
                >
                  Deactivate Live (ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಿ)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowActivateModal(true)}
                  disabled={isPending || !canManage || !config?.youtube_video_id}
                  className="w-full sm:w-auto px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white text-sm font-bold rounded-lg transition-colors shadow-sm disabled:opacity-50"
                >
                  🔴 Go Live Now (ನೇರ ಪ್ರಸಾರ ಆರಂಭಿಸಿ)
                </button>
              )}
              <span className="text-xs text-gray-500">
                {config?.is_active
                  ? 'ಸಾರ್ವಜನಿಕ ಸೈಟ್‌ನಲ್ಲಿ ಗೋಚರಿಸುತ್ತದೆ'
                  : 'ಸಾರ್ವಜನಿಕ ಸೈಟ್‌ನಲ್ಲಿ ಗೋಚರಿಸುತ್ತಿಲ್ಲ'}
              </span>
            </div>
          </div>

          {/* Current Config Meta Grid */}
          <div className="mt-6 pt-6 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
            <div className="bg-gray-50 p-3.5 rounded-lg">
              <span className="text-xs text-gray-500 font-medium block">
                ವೀಡಿಯೊ ಐಡಿ (Video ID)
              </span>
              <span className="font-mono font-bold text-gray-900 mt-1 block break-all">
                {config?.youtube_video_id || '—'}
              </span>
            </div>

            <div className="bg-gray-50 p-3.5 rounded-lg">
              <span className="text-xs text-gray-500 font-medium block">
                ಕನ್ನಡ ಶೀರ್ಷಿಕೆ (Title KN)
              </span>
              <span className="font-medium text-gray-900 mt-1 block truncate">
                {config?.title_kn || '—'}
              </span>
            </div>

            <div className="bg-gray-50 p-3.5 rounded-lg">
              <span className="text-xs text-gray-500 font-medium block">
                ಕೊನೆಯ ಅಪ್‌ಡೇಟ್ (Last Updated)
              </span>
              <span className="font-mono text-gray-800 mt-1 block text-xs">
                {formatWesternTimestamp(config?.updated_at)}
              </span>
            </div>

            <div className="bg-gray-50 p-3.5 rounded-lg">
              <span className="text-xs text-gray-500 font-medium block">
                ನವೀಕರಿಸಿದವರು (Updated By)
              </span>
              <span className="font-medium text-gray-900 mt-1 block truncate">
                {config?.updated_by_name || config?.updated_by_email || '—'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid: Form + Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Edit Form */}
        <div className="lg:col-span-7 bg-white rounded-xl shadow-sm border border-gray-200 p-6 sm:p-8">
          <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2 border-b border-gray-100 pb-3">
            <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
            ಕಾನ್ಫಿಗರೇಶನ್ ಸಂಪಾದಿಸಿ (Edit Configuration)
          </h2>

          <form onSubmit={handleSave} className="mt-6 space-y-6">
            {/* YouTube URL / Video ID */}
            <div>
              <label
                htmlFor="youtubeInput"
                className="block text-sm font-semibold text-gray-800"
              >
                ಯೂಟ್ಯೂಬ್ ಲೈವ್ URL ಅಥವಾ ವೀಡಿಯೊ ಐಡಿ <span className="text-red-500">*</span>
              </label>
              <div className="mt-1.5 relative rounded-md shadow-sm">
                <input
                  type="text"
                  id="youtubeInput"
                  value={inputUrl}
                  onChange={(e) => setInputUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... ಅಥವಾ 11 ಅಕ್ಷರಗಳ ಐಡಿ"
                  disabled={isPending || !canManage}
                  className="block w-full rounded-md border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500 sm:text-sm p-3 border font-mono text-sm"
                />
              </div>

              {/* Validation helper status */}
              {clientValidation && (
                <div className="mt-2 text-xs">
                  {clientValidation.valid ? (
                    <span className="text-green-600 flex items-center gap-1">
                      ✓ ಮಾನ್ಯ ಯೂಟ್ಯೂಬ್ ವೀಡಿಯೊ ಐಡಿ: <strong>{clientValidation.videoId}</strong>
                    </span>
                  ) : (
                    <span className="text-red-600 flex items-center gap-1">
                      ✕ {clientValidation.error}
                    </span>
                  )}
                </div>
              )}

              <p className="mt-2 text-xs text-gray-500 leading-relaxed">
                ಬೆಂಬಲಿತ ಮಾದರಿಗಳು: <code>youtube.com/watch?v=...</code>, <code>youtu.be/...</code>,{' '}
                <code>youtube.com/live/...</code>, <code>youtube.com/embed/...</code>, ಅಥವಾ 11 ಅಕ್ಷರಗಳ ನೇರ ವೀಡಿಯೊ ಐಡಿ.
              </p>
            </div>

            {/* Kannada Title */}
            <div>
              <label
                htmlFor="titleKn"
                className="block text-sm font-semibold text-gray-800"
              >
                ಲೈವ್ ಸ್ಟ್ರೀಮ್ ಶೀರ್ಷಿಕೆ (ಕನ್ನಡ)
              </label>
              <div className="mt-1.5">
                <input
                  type="text"
                  id="titleKn"
                  value={titleKn}
                  onChange={(e) => setTitleKn(e.target.value)}
                  placeholder="ಉದಾ: ವಾರ್ತಾ ಲೈವ್: ಕೊಡಗು ಜಿಲ್ಲಾ ವರದಿ"
                  disabled={isPending || !canManage}
                  className="block w-full rounded-md border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500 sm:text-sm p-3 border"
                />
              </div>
              <p className="mt-1.5 text-xs text-gray-500">
                ಸಾರ್ವಜನಿಕ ವೆಬ್‌ಸೈಟ್‌ನ ಲೈವ್ ಬ್ಯಾನರ್‌ನಲ್ಲಿ ಈ ಶೀರ್ಷಿಕೆ ಪ್ರದರ್ಶಿತವಾಗುತ್ತದೆ.
              </p>
            </div>

            {/* English Title */}
            <div>
              <label
                htmlFor="titleEn"
                className="block text-sm font-semibold text-gray-800"
              >
                Stream Title (English)
              </label>
              <div className="mt-1.5">
                <input
                  type="text"
                  id="titleEn"
                  value={titleEn}
                  onChange={(e) => setTitleEn(e.target.value)}
                  placeholder="e.g. Vartha Live: Special Kodagu News Report"
                  disabled={isPending || !canManage}
                  className="block w-full rounded-md border-gray-300 shadow-sm focus:border-red-500 focus:ring-red-500 sm:text-sm p-3 border"
                />
              </div>
            </div>

            {/* Save Button with Mandatory Invariant Notice */}
            <div className="pt-4 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <button
                type="submit"
                disabled={isPending || !canManage}
                className="inline-flex justify-center items-center px-6 py-3 border border-transparent text-sm font-bold rounded-lg text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 transition-colors shadow-sm"
              >
                {isPending ? 'ಉಳಿಸಲಾಗುತ್ತಿದೆ...' : 'ಕಾನ್ಫಿಗರೇಶನ್ ಉಳಿಸಿ (Save Configuration)'}
              </button>

              <div className="text-xs text-amber-800 bg-amber-50 p-2.5 rounded border border-amber-200 max-w-sm">
                ⚠️ <strong>ಗಮನಿಸಿ:</strong> ಕಾನ್ಫಿಗರೇಶನ್ ಉಳಿಸುವುದರಿಂದ ಲೈವ್ ಸ್ಟ್ರೀಮ್ ಸಕ್ರಿಯಗೊಳ್ಳುವುದಿಲ್ಲ.
                ಸಾರ್ವಜನಿಕ ಪ್ರಸಾರಕ್ಕೆ <strong>ಲೈವ್ ಸಕ್ರಿಯಗೊಳಿಸಿ</strong> ಬಟನ್ ಬಳಸಿ.
              </div>
            </div>
          </form>
        </div>

        {/* Right Column: Safe Preview Card */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 sm:p-8">
            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2 border-b border-gray-100 pb-3">
              <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
              ಸುರಕ್ಷಿತ ಪೂರ್ವವೀಕ್ಷಣೆ (Safe Preview)
            </h2>

            {previewVideoId ? (
              <div className="mt-5 space-y-4">
                {/* Safe Thumbnail Display */}
                <div className="relative rounded-lg overflow-hidden border border-gray-200 bg-black aspect-video">
                  {showEmbedPlayer ? (
                    <iframe
                      src={`https://www.youtube-nocookie.com/embed/${previewVideoId}?autoplay=0`}
                      title="YouTube Live Stream Safe Preview"
                      className="w-full h-full border-0"
                      sandbox="allow-scripts allow-same-origin allow-presentation"
                      allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  ) : (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`https://img.youtube.com/vi/${previewVideoId}/hqdefault.jpg`}
                        alt="YouTube Live Thumbnail Preview"
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = 'none';
                        }}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-end p-4">
                        <div className="text-white">
                          <span className="px-2 py-0.5 text-xs font-bold rounded bg-red-600 uppercase">
                            {isLive ? 'LIVE' : 'PREVIEW'}
                          </span>
                          <p className="font-semibold text-sm mt-1 line-clamp-2">
                            {titleKn || titleEn || `YouTube Video: ${previewVideoId}`}
                          </p>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Preview Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowEmbedPlayer(!showEmbedPlayer)}
                    className="text-xs font-medium text-blue-600 hover:text-blue-800 underline"
                  >
                    {showEmbedPlayer ? 'ಥಂಬ್‌ನೇಲ್ ಪೂರ್ವವೀಕ್ಷಣೆಗೆ ಹಿಂತಿರುಗಿ' : 'ಎಂಬೆಡ್ ಪ್ಲೇಯರ್ ವೀಕ್ಷಿಸಿ'}
                  </button>

                  <a
                    href={`https://www.youtube.com/watch?v=${previewVideoId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-800 transition-colors"
                  >
                    <span>ಯೂಟ್ಯೂಬ್‌ನಲ್ಲಿ ವೀಕ್ಷಿಸಿ</span>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                    </svg>
                  </a>
                </div>
              </div>
            ) : (
              <div className="mt-5 p-8 text-center border-2 border-dashed border-gray-200 rounded-lg text-gray-400">
                <svg className="w-12 h-12 mx-auto text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
                <p className="mt-2 text-sm text-gray-500">
                  ಯಾವುದೇ ವೀಡಿಯೊ ಕಾನ್ಫಿಗರ್ ಮಾಡಲಾಗಿಲ್ಲ
                </p>
                <p className="text-xs text-gray-400 mt-1">
                  ಪೂರ್ವವೀಕ್ಷಣೆ ನೋಡಲು ಮಾನ್ಯವಾದ ಯೂಟ್ಯೂಬ್ ಲಿಂಕ್ ನಮೂದಿಸಿ.
                </p>
              </div>
            )}
          </div>

          {/* Public Integration Notice Box */}
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-5 text-sm text-blue-900">
            <h3 className="font-bold flex items-center gap-2">
              <span>🌐</span> ಸಾರ್ವಜನಿಕ ಲೇಔಟ್ ಕ್ರಮಾಗತಿ (Public Site Integration)
            </h3>
            <div className="mt-2 text-xs leading-relaxed space-y-1 text-blue-800 font-mono">
              <div>TOP INFO BAR</div>
              <div>↓</div>
              <div>Vartha Logo + Header Advertisement</div>
              <div>↓</div>
              <div>MAIN NAVIGATION</div>
              <div>↓</div>
              <div className="font-bold text-red-600">🔴 LIVE NOW (ಸಕ್ರಿಯಗೊಳಿಸಿದಾಗ ಮಾತ್ರ)</div>
              <div>↓</div>
              <div className="font-bold text-gray-900">🔴 ಬ್ರೇಕಿಂಗ್ ನ್ಯೂಸ್</div>
              <div>↓</div>
              <div>CONTENT</div>
            </div>
            <p className="mt-3 text-xs text-blue-700">
              ಲೈವ್ ಸಕ್ರಿಯಗೊಳಿಸಿದಾಗ ಸಾರ್ವಜನಿಕ ಸೈಟ್‌ನಲ್ಲಿ ಬ್ಯಾನರ್ ಸ್ವಯಂಚಾಲಿತವಾಗಿ ನೇರ ಪ್ರಸಾರವನ್ನು ಪ್ರದರ್ಶಿಸುತ್ತದೆ.
            </p>
          </div>
        </div>
      </div>

      {/* Audit History Activity Section */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-6 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              ಇತ್ತೀಚಿನ ಚಟುವಟಿಕೆಗಳು (Live Stream Audit History)
            </h2>
            <p className="text-xs text-gray-500 mt-1">
              ಅಧಿಕೃತ ಆಡಿಟ್ ಲಾಗ್‌ನಿಂದ ಇತ್ತೀಚಿನ ಬದಲಾವಣೆಗಳು (Immutable Audit Log)
            </p>
          </div>
          <button
            type="button"
            onClick={refreshAuditLogs}
            className="text-xs text-blue-600 hover:text-blue-800 font-medium"
          >
            ರಿಫ್ರೆಶ್ (Refresh)
          </button>
        </div>

        <div className="overflow-x-auto max-w-full">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50 text-xs font-semibold text-gray-600 uppercase tracking-wider">
              <tr>
                <th scope="col" className="px-6 py-3 text-left">ಈವೆಂಟ್ (Event)</th>
                <th scope="col" className="px-6 py-3 text-left">ಸಿಬ್ಬಂದಿ (Actor)</th>
                <th scope="col" className="px-6 py-3 text-left">ದಿನಾಂಕ / ಸಮಯ (Timestamp)</th>
                <th scope="col" className="px-6 py-3 text-left">ವಿವರ (Details)</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {auditLogs.length > 0 ? (
                auditLogs.map((log) => {
                  let badgeColor = 'bg-gray-100 text-gray-800';
                  if (log.event_type === 'LIVE_ACTIVATED') {
                    badgeColor = 'bg-red-100 text-red-800 border border-red-300 font-bold';
                  } else if (log.event_type === 'LIVE_DEACTIVATED') {
                    badgeColor = 'bg-gray-100 text-gray-800 border border-gray-300';
                  } else if (log.event_type === 'LIVE_UPDATED') {
                    badgeColor = 'bg-blue-100 text-blue-800 border border-blue-300';
                  } else if (log.event_type === 'LIVE_CREATED') {
                    badgeColor = 'bg-green-100 text-green-800 border border-green-300';
                  }

                  return (
                    <tr key={log.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs ${badgeColor}`}>
                          {log.event_type}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-gray-700">
                        {log.actor_name || log.actor_email || (log.actor_id ? `ID: ${log.actor_id.substring(0, 8)}...` : 'System')}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap font-mono text-xs text-gray-500">
                        {formatWesternTimestamp(log.created_at)}
                      </td>
                      <td className="px-6 py-4 text-xs text-gray-600 max-w-xs truncate">
                        {log.new_data?.youtube_video_id ? (
                          <span>Video: <strong>{log.new_data.youtube_video_id}</strong></span>
                        ) : log.event_type === 'LIVE_DEACTIVATED' ? (
                          <span className="text-gray-500">Stream deactivated</span>
                        ) : log.event_type === 'LIVE_ACTIVATED' ? (
                          <span className="text-red-600 font-semibold">Stream activated</span>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-gray-400 text-sm">
                    ಯಾವುದೇ ಆಡಿಟ್ ದಾಖಲೆಗಳು ಲಭ್ಯವಿಲ್ಲ (No audit history recorded yet)
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Confirmation Modal: Activate Live */}
      {showActivateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 text-center border border-gray-200 animate-in fade-in zoom-in duration-150">
            <div className="w-14 h-14 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14H9V8h2v8zm4 0h-2V8h2v8z" />
              </svg>
            </div>

            <h3 className="text-lg font-bold text-gray-900">
              ಯೂಟ್ಯೂಬ್ ಲೈವ್ ಅನ್ನು ಸಕ್ರಿಯಗೊಳಿಸಲು ಖಚಿತವೇ?
            </h3>
            <p className="text-xs text-gray-500 mt-1">
              Are you sure you want to activate YouTube Live?
            </p>

            <div className="mt-4 text-sm text-gray-600 bg-gray-50 p-3.5 rounded-lg border text-left">
              <p className="font-medium text-gray-900">ವೀಡಿಯೊ ಐಡಿ: <code className="text-red-600 font-bold">{config?.youtube_video_id || '—'}</code></p>
              <p className="mt-1 text-xs text-gray-500">
                ಸಕ್ರಿಯಗೊಳಿಸಿದ ತಕ್ಷಣ ಸಾರ್ವಜನಿಕ ವೆಬ್‌ಸೈಟ್‌ನ ಮುಖಪುಟ ಹಾಗೂ ಲೇಖನ ಪುಟಗಳಲ್ಲಿ <strong>🔴 LIVE NOW</strong> ಬ್ಯಾನರ್ ಪ್ರದರ್ಶಿತವಾಗುತ್ತದೆ.
              </p>
            </div>

            <div className="mt-6 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowActivateModal(false)}
                disabled={isPending}
                className="w-full sm:w-auto px-4 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 transition-colors"
              >
                ರದ್ದುಮಾಡಿ (Cancel)
              </button>
              <button
                type="button"
                onClick={handleActivateConfirm}
                disabled={isPending}
                className="w-full sm:w-auto px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-bold shadow-md transition-colors disabled:opacity-50"
              >
                {isPending ? 'ಸಕ್ರಿಯಗೊಳಿಸಲಾಗುತ್ತಿದೆ...' : 'ಹೌದು, ಸಕ್ರಿಯಗೊಳಿಸಿ (Yes, Activate)'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal: Deactivate Live */}
      {showDeactivateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 text-center border border-gray-200 animate-in fade-in zoom-in duration-150">
            <div className="w-14 h-14 bg-gray-100 text-gray-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
              </svg>
            </div>

            <h3 className="text-lg font-bold text-gray-900">
              ಯೂಟ್ಯೂಬ್ ಲೈವ್ ಅನ್ನು ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಲು ಖಚಿತವೇ?
            </h3>
            <p className="text-xs text-gray-500 mt-1">
              Are you sure you want to deactivate YouTube Live?
            </p>

            <div className="mt-4 text-sm text-gray-600 bg-gray-50 p-3.5 rounded-lg border text-left">
              <p className="text-xs text-gray-500">
                ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಿದ ತಕ್ಷಣ ಸಾರ್ವಜನಿಕ ವೆಬ್‌ಸೈಟ್‌ನಿಂದ ಲೈವ್ ಬ್ಯಾನರ್ ತೆಗೆದುಹಾಕಲಾಗುತ್ತದೆ. ಕಾನ್ಫಿಗರೇಶನ್ ಹಾಗೇ ಉಳಿಯುತ್ತದೆ.
              </p>
            </div>

            <div className="mt-6 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowDeactivateModal(false)}
                disabled={isPending}
                className="w-full sm:w-auto px-4 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 transition-colors"
              >
                ರದ್ದುಮಾಡಿ (Cancel)
              </button>
              <button
                type="button"
                onClick={handleDeactivateConfirm}
                disabled={isPending}
                className="w-full sm:w-auto px-5 py-2.5 bg-gray-900 hover:bg-black text-white rounded-lg text-sm font-bold shadow-md transition-colors disabled:opacity-50"
              >
                {isPending ? 'ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಲಾಗುತ್ತಿದೆ...' : 'ಹೌದು, ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಿ (Yes, Deactivate)'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
