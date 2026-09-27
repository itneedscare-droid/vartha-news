'use server';

import { createClient } from '@/lib/supabase/server';
import { requireStaffUser } from './auth';
import type { Notification } from '@vartha/shared';

/**
 * Gets internal newsroom notifications for current staff user.
 */
export async function getStaffNotifications(limit: number = 30) {
  const staff = await requireStaffUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', staff.user.id)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`Failed to fetch notifications: ${error.message}`);
  }

  const unreadCount = ((data || []) as any[]).filter((n) => !n.is_read).length;

  return {
    notifications: (data || []) as unknown as Notification[],
    unreadCount,
  };
}

/**
 * Marks a notification as read.
 */
export async function markNotificationReadAction(id: string) {
  const staff = await requireStaffUser();
  const supabase = await createClient();

  const { error } = await (supabase
    .from('notifications') as any)
    .update({ is_read: true })
    .eq('id', id)
    .eq('user_id', staff.user.id);

  if (error) {
    throw new Error(`Failed to update notification: ${error.message}`);
  }

  return { success: true };
}

/**
 * Marks all notifications as read for current staff user.
 */
export async function markAllNotificationsReadAction() {
  const staff = await requireStaffUser();
  const supabase = await createClient();

  const { error } = await (supabase
    .from('notifications') as any)
    .update({ is_read: true })
    .eq('user_id', staff.user.id)
    .eq('is_read', false);

  if (error) {
    throw new Error(`Failed to mark all read: ${error.message}`);
  }

  return { success: true };
}

/**
 * Deletes a single read notification for the current staff user.
 * Unread notifications cannot be cleared to prevent accidental loss of unacknowledged alerts.
 */
export async function clearNotificationAction(id: string) {
  const staff = await requireStaffUser();
  const supabase = await createClient();

  const { error } = await (supabase
    .from('notifications') as any)
    .delete()
    .eq('id', id)
    .eq('user_id', staff.user.id)
    .eq('is_read', true);

  if (error) {
    throw new Error(`Failed to clear notification: ${error.message}`);
  }

  return { success: true };
}

/**
 * Bulk deletes all read notifications for current staff user while strictly preserving unread notifications.
 */
export async function clearReadNotificationsAction() {
  const staff = await requireStaffUser();
  const supabase = await createClient();

  const { error } = await (supabase
    .from('notifications') as any)
    .delete()
    .eq('user_id', staff.user.id)
    .eq('is_read', true);

  if (error) {
    throw new Error(`Failed to clear read notifications: ${error.message}`);
  }

  return { success: true };
}

