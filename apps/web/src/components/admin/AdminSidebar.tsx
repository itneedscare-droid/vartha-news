'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ROLES, PERMISSIONS, type Role, type Permission } from '@vartha/shared';

interface AdminSidebarProps {
  role: Role;
  permissions: string[];
  pendingApprovalCount?: number;
  locale: string;
}

interface NavItem {
  labelKn: string;
  labelEn: string;
  href: string;
  icon: (props: { className?: string }) => React.ReactNode;
  badge?: number;
  roles?: Role[];
  permission?: Permission;
}

export function AdminSidebar({
  role,
  permissions,
  pendingApprovalCount = 0,
  locale,
}: AdminSidebarProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const prefix = locale === 'en' ? '/en/admin' : '/admin';

  const navItems: NavItem[] = [
    {
      labelKn: 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್',
      labelEn: 'Dashboard',
      href: `${prefix}/dashboard`,
      icon: (p) => (
        <svg {...p} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
        </svg>
      ),
    },
    {
      labelKn: 'ಹೊಸ ಸುದ್ದಿ ರಚಿಸಿ',
      labelEn: 'Create News',
      href: `${prefix}/articles/new`,
      icon: (p) => (
        <svg {...p} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
        </svg>
      ),
    },
    {
      labelKn: role === ROLES.REPORTER ? 'ನನ್ನ ಲೇಖನಗಳು' : 'ಎಲ್ಲಾ ಲೇಖನಗಳು',
      labelEn: role === ROLES.REPORTER ? 'My Articles' : 'All Articles',
      href: `${prefix}/articles`,
      icon: (p) => (
        <svg {...p} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z" />
        </svg>
      ),
    },
    // Approval Queue: Level 3 Chief Editor & Level 2 Editors
    ...(role === ROLES.CHIEF_EDITOR || role === ROLES.EDITOR
      ? [
          {
            labelKn: 'ಅನುಮೋದನೆ ಸಾಲು',
            labelEn: 'Approval Queue',
            href: `${prefix}/approval-queue`,
            badge: pendingApprovalCount,
            icon: (p: { className?: string }) => (
              <svg {...p} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            ),
          },
        ]
      : []),
    {
      labelKn: role === ROLES.REPORTER ? 'ನನ್ನ ನಿಯೋಜನೆಗಳು' : 'ಸುದ್ದಿ ನಿಯೋಜನೆಗಳು',
      labelEn: role === ROLES.REPORTER ? 'My Assignments' : 'Assignments',
      href: `${prefix}/assignments`,
      icon: (p) => (
        <svg {...p} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
        </svg>
      ),
    },
    {
      labelKn: 'ಮೀಡಿಯಾ ಲೈಬ್ರರಿ',
      labelEn: 'Media Library',
      href: `${prefix}/media`,
      icon: (p) => (
        <svg {...p} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      ),
    },
    {
      labelKn: 'ಲೈವ್ ಸ್ಟೋರೀಸ್',
      labelEn: 'Live Stories',
      href: `${prefix}/live-stories`,
      icon: (p) => (
        <svg {...p} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
      ),
    },
    {
      labelKn: 'ಸೋಶಿಯಲ್ ಮೀಡಿಯಾ',
      labelEn: 'Social Media',
      href: `${prefix}/social`,
      icon: (p) => (
        <svg {...p} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
        </svg>
      ),
    },
    // Level 3 Administrative sections
    ...(role === ROLES.CHIEF_EDITOR
      ? [
          {
            labelKn: 'ವರ್ಗಗಳು',
            labelEn: 'Categories',
            href: `${prefix}/categories`,
            icon: (p: { className?: string }) => (
              <svg {...p} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
              </svg>
            ),
          },
          {
            labelKn: 'ವರದಿಗಾರರು / ಬಳಕೆದಾರರು',
            labelEn: 'Staff Users',
            href: `${prefix}/users`,
            icon: (p: { className?: string }) => (
              <svg {...p} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
              </svg>
            ),
          },
        ]
      : []),
    // Advertisement Management (Chief Editor or users with ad permissions)
    ...(role === ROLES.CHIEF_EDITOR || permissions.some((p) => p.startsWith('ad.'))
      ? [
          {
            labelKn: 'ಜಾಹೀರಾತುಗಳು',
            labelEn: 'Advertisements',
            href: `${prefix}/ads`,
            icon: (p: { className?: string }) => (
              <svg {...p} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
              </svg>
            ),
          },
        ]
      : []),
    // YouTube Live Management (Chief Editor or users with live.manage)
    ...(role === ROLES.CHIEF_EDITOR || permissions.includes(PERMISSIONS.LIVE_MANAGE) || permissions.includes('live.manage')
      ? [
          {
            labelKn: 'ಯೂಟ್ಯೂಬ್ ಲೈವ್',
            labelEn: 'YouTube Live',
            href: `${prefix}/live`,
            icon: (p: { className?: string }) => (
              <svg {...p} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
            ),
          },
        ]
      : []),
    // Polls Management (Chief Editor or users with poll permissions)
    ...(role === ROLES.CHIEF_EDITOR || permissions.includes(PERMISSIONS.POLL_VIEW) || permissions.includes(PERMISSIONS.POLL_MANAGE) || permissions.some((p) => p.startsWith('poll.'))
      ? [
          {
            labelKn: 'ಸಮೀಕ್ಷೆಗಳು',
            labelEn: 'Polls',
            href: `${prefix}/polls`,
            icon: (p: { className?: string }) => (
              <svg {...p} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            ),
          },
        ]
      : []),
    // Citizen Tips Triage (Chief Editor or users with tip permissions)
    ...(role === ROLES.CHIEF_EDITOR || permissions.includes(PERMISSIONS.TIP_READ) || permissions.includes(PERMISSIONS.TIP_MANAGE) || permissions.some((p) => p.startsWith('tip.'))
      ? [
          {
            labelKn: 'ಸುದ್ದಿ ಸುಳಿವುಗಳು',
            labelEn: 'Citizen Tips',
            href: `${prefix}/tips`,
            icon: (p: { className?: string }) => (
              <svg {...p} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
              </svg>
            ),
          },
        ]
      : []),
    ...(role === ROLES.CHIEF_EDITOR
      ? [
          {
            labelKn: 'ಆಡಿಟ್ ದಾಖಲೆಗಳು',
            labelEn: 'Audit Logs',
            href: `${prefix}/audit-logs`,
            icon: (p: { className?: string }) => (
              <svg {...p} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            ),
          },
          {
            labelKn: 'ಸೆಟ್ಟಿಂಗ್ಸ್',
            labelEn: 'Settings',
            href: `${prefix}/settings`,
            icon: (p: { className?: string }) => (
              <svg {...p} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            ),
          },
        ]
      : []),
    {
      labelKn: 'ಸೂಚನೆಗಳು',
      labelEn: 'Notifications',
      href: `${prefix}/notifications`,
      icon: (p) => (
        <svg {...p} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
      ),
    },
  ];

  return (
    <>
      {/* Mobile hamburger button */}
      <div className="lg:hidden fixed bottom-4 right-4 z-50">
        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className="p-3.5 bg-primary-600 text-white rounded-full shadow-lg focus:outline-hidden"
          aria-label="Toggle menu"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d={mobileOpen ? 'M6 18L18 6M6 6l12 12' : 'M4 6h16M4 12h16M4 18h16'} />
          </svg>
        </button>
      </div>

      {/* Sidebar container */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-gray-900 text-gray-200 transform transition-transform duration-200 ease-in-out lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        } flex flex-col border-r border-gray-800`}
      >
        {/* Brand Header */}
        <div className="h-16 px-6 flex items-center justify-between border-b border-gray-800 bg-gray-950">
          <Link href={prefix + '/dashboard'} className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-primary-600 text-white font-black flex items-center justify-center text-base shadow-sm">
              ವಾ
            </span>
            <div>
              <div className="font-bold text-white text-base leading-tight">ವಾರ್ತಾ Newsroom</div>
              <div className="text-[10px] text-gray-400 font-medium">Digital Editorial CMS</div>
            </div>
          </Link>
        </div>

        {/* User Role Tag */}
        <div className="px-4 py-3 bg-gray-850 border-b border-gray-800 flex items-center justify-between text-xs">
          <span className="text-gray-400 font-medium">ಕಾರ್ಯವ್ಯಾಪ್ತಿ / Tier:</span>
          <span
            className={`px-2 py-0.5 rounded font-bold uppercase tracking-wider text-[11px] ${
              role === ROLES.CHIEF_EDITOR
                ? 'bg-accent-500/20 text-accent-400 border border-accent-500/30'
                : role === ROLES.EDITOR
                ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
            }`}
          >
            {role === ROLES.CHIEF_EDITOR
              ? 'Chief Editor'
              : role === ROLES.EDITOR
              ? 'Editor'
              : 'Reporter'}
          </span>
        </div>

        {/* Navigation list */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto scrollbar-none text-sm font-medium">
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center justify-between px-3 py-2.5 rounded-lg transition-colors ${
                  isActive
                    ? 'bg-primary-600 text-white shadow-xs font-semibold'
                    : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-3">
                  <item.icon className="w-5 h-5 opacity-80" />
                  <span>{locale === 'kn' ? item.labelKn : item.labelEn}</span>
                </div>
                {Boolean(item.badge && item.badge > 0) && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-accent-500 text-white">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Public Website Quick Link */}
        <div className="p-3 border-t border-gray-800 bg-gray-950">
          <Link
            href={locale === 'en' ? '/en' : '/'}
            target="_blank"
            className="flex items-center justify-center gap-2 w-full py-2 px-3 text-xs font-medium text-gray-400 hover:text-white hover:bg-gray-850 rounded-md transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
            <span>{locale === 'kn' ? 'ಸಾರ್ವಜನಿಕ ವೆಬ್‌ಸೈಟ್‌ಗೆ ಹೋಗಿ' : 'View Public Website'}</span>
          </Link>
        </div>
      </aside>

      {/* Backdrop for mobile */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}
    </>
  );
}
