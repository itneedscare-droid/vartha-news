'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  getStaffNotifications,
  markNotificationReadAction,
  markAllNotificationsReadAction,
} from '@/lib/cms/notifications';
import type { Notification } from '@vartha/shared';

export default function NotificationsAdminPage() {
  const router = useRouter();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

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
    } catch {}
  }

  async function handleMarkAllRead() {
    try {
      await markAllNotificationsReadAction();
      setNotifications(notifications.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
      router.refresh();
    } catch {}
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div>
          <h2 className="text-2xl font-black text-gray-900 tracking-tight">
            ಆಂತರಿಕ ಸುದ್ದಿಮನೆ ಸೂಚನೆಗಳು (Notifications)
          </h2>
          <p className="text-xs text-gray-500">
            {unreadCount > 0
              ? `${unreadCount} ಹೊಸ ಓದದ ಸೂಚನೆಗಳು`
              : 'ಎಲ್ಲಾ ಸೂಚನೆಗಳನ್ನು ಓದಲಾಗಿದೆ'}
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={handleMarkAllRead}
            className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-semibold transition-colors"
          >
            ಎಲ್ಲವನ್ನೂ ಓದಲಾಗಿದೆ ಎಂದು ಗುರುತಿಸಿ
          </button>
        )}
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
          <p className="text-xs text-gray-500">ಯಾವುದೇ ಹೊಸ ಸೂಚನೆಗಳಿಲ್ಲ.</p>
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
                    {n.title_kn || n.title_en}
                  </h4>
                </div>
                <p className="text-xs text-gray-600">
                  {n.body_kn || n.body_en}
                </p>
                <div className="text-[10px] text-gray-400 font-mono pt-1">
                  {new Date(n.created_at).toLocaleString()}
                </div>
              </div>

              {!n.is_read && (
                <button
                  type="button"
                  onClick={() => handleMarkRead(n.id)}
                  className="px-2.5 py-1 text-[11px] font-semibold text-primary-700 hover:bg-primary-100 rounded-md transition-colors whitespace-nowrap"
                >
                  ಓದಿದೆ
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
