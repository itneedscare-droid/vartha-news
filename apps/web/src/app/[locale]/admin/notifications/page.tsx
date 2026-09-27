'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import {
  getStaffNotifications,
  markNotificationReadAction,
  markAllNotificationsReadAction,
  clearNotificationAction,
  clearReadNotificationsAction,
} from '@/lib/cms/notifications';
import type { Notification } from '@vartha/shared';

export default function NotificationsAdminPage() {
  const router = useRouter();
  const params = useParams();
  const locale = params?.locale === 'en' ? 'en' : 'kn';

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    loadNotifications();
  }, []);

  async function loadNotifications() {
    setLoading(true);
    try {
      const data = await getStaffNotifications(50);
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch (err: any) {
      alert(`Error loading notifications: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleMarkRead(id: string) {
    try {
      await markNotificationReadAction(id);
      setNotifications(
        notifications.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
      setUnreadCount(Math.max(0, unreadCount - 1));
      router.refresh();
    } catch (err: any) {
      alert(err.message);
    }
  }

  async function handleMarkAllRead() {
    try {
      await markAllNotificationsReadAction();
      setNotifications(notifications.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
      router.refresh();
    } catch (err: any) {
      alert(err.message);
    }
  }

  async function handleClearSingle(id: string) {
    const confirmMsg =
      locale === 'en'
        ? 'Delete this read notification?'
        : 'ಈ ಓದಿದ ಸೂಚನೆಯನ್ನು ಖಚಿತವಾಗಿ ಅಳಿಸಬೇಕೇ?';
    if (!window.confirm(confirmMsg)) return;

    try {
      await clearNotificationAction(id);
      setNotifications(notifications.filter((n) => n.id !== id));
      router.refresh();
    } catch (err: any) {
      alert(err.message);
    }
  }

  async function handleClearAllRead() {
    const confirmMsg =
      locale === 'en'
        ? 'Are you sure you want to delete all read notifications? Unread notifications will remain intact.'
        : 'ಖಚಿತಪಡಿಸಿ: ಎಲ್ಲಾ ಓದಿದ ಸೂಚನೆಗಳನ್ನು ಅಳಿಸಬೇಕೇ? (ಓದದ ಸೂಚನೆಗಳನ್ನು ಉಳಿಸಲಾಗುತ್ತದೆ)';
    if (!window.confirm(confirmMsg)) return;

    setClearing(true);
    try {
      await clearReadNotificationsAction();
      setNotifications(notifications.filter((n) => !n.is_read));
      router.refresh();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setClearing(false);
    }
  }

  const hasReadNotifications = notifications.some((n) => n.is_read);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div>
          <h2 className="text-2xl font-black text-gray-900 tracking-tight">
            {locale === 'en' ? 'Newsroom Notifications' : 'ಆಂತರಿಕ ಸುದ್ದಿಮನೆ ಸೂಚನೆಗಳು'}
          </h2>
          <p className="text-xs text-gray-500">
            {unreadCount > 0
              ? locale === 'en'
                ? `${unreadCount} unread notification${unreadCount > 1 ? 's' : ''}`
                : `${unreadCount} ಹೊಸ ಓದದ ಸೂಚನೆಗಳು`
              : locale === 'en'
                ? 'All notifications caught up'
                : 'ಎಲ್ಲಾ ಸೂಚನೆಗಳನ್ನು ಓದಲಾಗಿದೆ'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-semibold transition-colors"
            >
              {locale === 'en' ? 'Mark all as read' : 'ಎಲ್ಲವನ್ನೂ ಓದಲಾಗಿದೆ ಎಂದು ಗುರುತಿಸಿ'}
            </button>
          )}

          {hasReadNotifications && (
            <button
              type="button"
              disabled={clearing}
              onClick={handleClearAllRead}
              className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              <span>
                {clearing
                  ? locale === 'en' ? 'Clearing...' : 'ಅಳಿಸಲಾಗುತ್ತಿದೆ...'
                  : locale === 'en' ? 'Clear Read Notifications' : 'ಓದಿದ ಸೂಚನೆಗಳನ್ನು ಅಳಿಸಿ'}
              </span>
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs text-gray-400">Loading notifications...</div>
      ) : notifications.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-gray-200">
          <div className="w-12 h-12 bg-primary-50 text-primary-600 rounded-full flex items-center justify-center mx-auto mb-3">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
          </div>
          <p className="text-xs text-gray-500">
            {locale === 'en' ? 'No notifications found.' : 'ಯಾವುದೇ ಹೊಸ ಸೂಚನೆಗಳಿಲ್ಲ.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`p-4 rounded-2xl border transition-all flex items-start justify-between gap-4 ${
                n.is_read
                  ? 'bg-white border-gray-200 text-gray-700'
                  : 'bg-primary-50/40 border-primary-200 text-gray-900 shadow-xs'
              }`}
            >
              <div className="space-y-1 flex-1">
                <div className="flex items-center gap-2">
                  {!n.is_read && (
                    <span className="w-2 h-2 rounded-full bg-primary-600 flex-shrink-0" />
                  )}
                  <h4 className="font-bold text-sm">
                    {locale === 'en' ? n.title_en || n.title_kn : n.title_kn || n.title_en}
                  </h4>
                </div>
                <p className="text-xs text-gray-600">
                  {locale === 'en' ? n.body_en || n.body_kn : n.body_kn || n.body_en}
                </p>
                <div className="text-[10px] text-gray-400 font-mono pt-1">
                  {new Date(n.created_at).toLocaleString(locale === 'kn' ? 'kn-IN' : 'en-US')}
                </div>
              </div>

              <div className="flex items-center gap-2 self-start">
                {!n.is_read ? (
                  <button
                    type="button"
                    onClick={() => handleMarkRead(n.id)}
                    className="px-2.5 py-1 text-[11px] font-semibold text-primary-700 hover:bg-primary-100 rounded-md transition-colors whitespace-nowrap"
                  >
                    {locale === 'en' ? 'Mark Read' : 'ಓದಿದೆ'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleClearSingle(n.id)}
                    title={locale === 'en' ? 'Delete read notification' : 'ಓದಿದ ಸೂಚನೆ ಅಳಿಸಿ'}
                    className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
