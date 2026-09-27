'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  type AdItem,
  type AdSummaryMetrics,
  type AdPlacementItem,
  type CreateAdInput,
  createAdAction,
  updateAdAction,
  toggleAdActiveAction,
  deleteAdAction,
  restoreAdAction,
  permanentDeleteAdAction,
  uploadAdBannerAction,
  getAdByIdAction,
} from '@/lib/cms/ads';
import { validateDestinationUrl } from '@/lib/ads/validation';

interface AdsDashboardProps {
  initialAds: AdItem[];
  initialSummary: AdSummaryMetrics;
  placements: AdPlacementItem[];
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canActivate: boolean;
  canDeactivate: boolean;
  canViewAnalytics: boolean;
  locale?: string;
}

export function AdsDashboard({
  initialAds,
  initialSummary,
  placements,
  canCreate,
  canEdit,
  canDelete,
  canActivate,
  canDeactivate,
  canViewAnalytics,
  locale = 'kn',
}: AdsDashboardProps) {
  const router = useRouter();
  const [ads, setAds] = useState<AdItem[]>(initialAds);
  const [summary, setSummary] = useState<AdSummaryMetrics>(initialSummary);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [placementFilter, setPlacementFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modals
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingAd, setEditingAd] = useState<AdItem | null>(null);
  const [previewAd, setPreviewAd] = useState<AdItem | null>(null);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [auditAd, setAuditAd] = useState<{ ad: AdItem; auditHistory: any[] } | null>(null);
  const [loadingAudit, setLoadingAudit] = useState(false);

  // Form state
  const [formTitle, setFormTitle] = useState('');
  const [formAdvertiser, setFormAdvertiser] = useState('');
  const [formContact, setFormContact] = useState('');
  const [formPlacement, setFormPlacement] = useState(placements[0]?.code || 'header_banner');
  const [formSizeCode, setFormSizeCode] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [formImageMobileUrl, setFormImageMobileUrl] = useState('');
  const [formDestinationUrl, setFormDestinationUrl] = useState('');
  const [formAltText, setFormAltText] = useState('');
  const [formIsActive, setFormIsActive] = useState(true);
  const [formPriority, setFormPriority] = useState<number>(0);
  const [formStartDate, setFormStartDate] = useState('');
  const [formEndDate, setFormEndDate] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [uploadingDesktop, setUploadingDesktop] = useState(false);
  const [uploadingMobile, setUploadingMobile] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Helper translations
  const t = {
    title: locale === 'kn' ? 'ಜಾಹೀರಾತು ನಿರ್ವಹಣೆ' : 'Advertisement Management',
    subtitle:
      locale === 'kn'
        ? 'ವೆಬ್‌ಸೈಟ್ ಬ್ಯಾನರ್ ಜಾಹೀರಾತುಗಳು, ವೇಳಾಪಟ್ಟಿ, ಸ್ಥಳ ನಿಯೋಜನೆ ಮತ್ತು ಅಂಕಿಅಂಶಗಳ ನಿರ್ವಹಣೆ'
        : 'Manage banner advertisements, scheduling, placement slots, and real-time performance metrics',
    createBtn: locale === 'kn' ? 'ಹೊಸ ಜಾಹೀರಾತು ಸೇರಿಸಿ' : 'Add New Advertisement',
    totalAds: locale === 'kn' ? 'ಒಟ್ಟು ಜಾಹೀರಾತುಗಳು' : 'Total Ads',
    activeAds: locale === 'kn' ? 'ಸಕ್ರಿಯ' : 'Active',
    scheduledAds: locale === 'kn' ? 'ನಿಗದಿತ' : 'Scheduled',
    expiredAds: locale === 'kn' ? 'ಮುಕ್ತಾಯ' : 'Expired',
    deletedAds: locale === 'kn' ? 'ಅಳಿಸಲಾದ' : 'Deleted',
    impressions: locale === 'kn' ? 'ಇಂಪ್ರೆಶನ್‌ಗಳು' : 'Impressions',
    clicks: locale === 'kn' ? 'ಕ್ಲಿಕ್‌ಗಳು' : 'Clicks',
    ctr: locale === 'kn' ? 'ಒಟ್ಟಾರೆ CTR' : 'Overall CTR',
    searchPlaceholder:
      locale === 'kn' ? 'ಶೀರ್ಷಿಕೆ ಅಥವಾ ಜಾಹೀರಾತುದಾರರನ್ನು ಹುಡುಕಿ...' : 'Search title or advertiser...',
    allStatuses: locale === 'kn' ? 'ಎಲ್ಲಾ ಸ್ಥಿತಿಗಳು' : 'All Statuses',
    allPlacements: locale === 'kn' ? 'ಎಲ್ಲಾ ಸ್ಥಳಗಳು' : 'All Placements',
    tableAd: locale === 'kn' ? 'ಜಾಹೀರಾತು' : 'Advertisement',
    tablePlacement: locale === 'kn' ? 'ಸ್ಥಳ' : 'Placement',
    tableSchedule: locale === 'kn' ? 'ಅವಧಿ / ವೇಳಾಪಟ್ಟಿ' : 'Schedule',
    tableStatus: locale === 'kn' ? 'ಸ್ಥಿತಿ' : 'Status',
    tableStats: locale === 'kn' ? 'ಕಾರ್ಯಕ್ಷಮತೆ' : 'Performance',
    tablePriority: locale === 'kn' ? 'ಆದ್ಯತೆ' : 'Priority',
    tableActions: locale === 'kn' ? 'ಕ್ರಮಗಳು' : 'Actions',
    statusActive: locale === 'kn' ? 'ಸಕ್ರಿಯ' : 'Active',
    statusInactive: locale === 'kn' ? 'ನಿಷ್ಕ್ರಿಯ' : 'Inactive',
    statusScheduled: locale === 'kn' ? 'ನಿಗದಿತ' : 'Scheduled',
    statusExpired: locale === 'kn' ? 'ಮುಕ್ತಾಯ' : 'Expired',
    statusDeleted: locale === 'kn' ? 'ಅಳಿಸಲಾಗಿದೆ' : 'Deleted',
    preview: locale === 'kn' ? 'ಪೂರ್ವವೀಕ್ಷಣೆ' : 'Preview',
    edit: locale === 'kn' ? 'ತಿದ್ದುಪಡಿ' : 'Edit',
    delete: locale === 'kn' ? 'ಅಳಿಸು' : 'Delete',
    restore: locale === 'kn' ? 'ಮರುಸ್ಥಾಪಿಸು' : 'Restore',
    permanentDelete: locale === 'kn' ? 'ಶಾಶ್ವತವಾಗಿ ಅಳಿಸು' : 'Permanent Delete',
    activate: locale === 'kn' ? 'ಸಕ್ರಿಯಗೊಳಿಸು' : 'Activate',
    deactivate: locale === 'kn' ? 'ನಿಷ್ಕ್ರಿಯಗೊಳಿಸು' : 'Deactivate',
    audit: locale === 'kn' ? 'ದಾಖಲೆ / ಇತಿಹಾಸ' : 'Audit History',
    noAds: locale === 'kn' ? 'ಯಾವುದೇ ಜಾಹೀರಾತುಗಳು ಕಂಡುಬಂದಿಲ್ಲ' : 'No advertisements found',
    always: locale === 'kn' ? 'ಯಾವಾಗಲೂ ಸಕ್ರಿಯ' : 'Always Active',
    save: locale === 'kn' ? 'ಉಳಿಸಿ' : 'Save',
    cancel: locale === 'kn' ? 'ರದ್ದುಗೊಳಿಸಿ' : 'Cancel',
  };

  function openCreateModal() {
    setEditingAd(null);
    setFormTitle('');
    setFormAdvertiser('');
    setFormContact('');
    setFormPlacement(placements[0]?.code || 'header_banner');
    setFormSizeCode('');
    setFormImageUrl('');
    setFormImageMobileUrl('');
    setFormDestinationUrl('');
    setFormAltText('');
    setFormIsActive(true);
    setFormPriority(0);
    setFormStartDate('');
    setFormEndDate('');
    setFormNotes('');
    setFormError(null);
    setIsFormOpen(true);
  }

  function openEditModal(ad: AdItem) {
    setEditingAd(ad);
    setFormTitle(ad.title);
    setFormAdvertiser(ad.advertiser_name || '');
    setFormContact(ad.advertiser_contact || '');
    setFormPlacement(ad.placement);
    setFormSizeCode(ad.size_code || '');
    setFormImageUrl(ad.image_url);
    setFormImageMobileUrl(ad.image_mobile_url || '');
    setFormDestinationUrl(ad.destination_url || '');
    setFormAltText(ad.alt_text || '');
    setFormIsActive(ad.is_active);
    setFormPriority(ad.priority || 0);
    setFormStartDate(ad.start_date ? ad.start_date.substring(0, 16) : '');
    setFormEndDate(ad.end_date ? ad.end_date.substring(0, 16) : '');
    setFormNotes(ad.internal_notes || '');
    setFormError(null);
    setIsFormOpen(true);
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>, isMobile = false) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (isMobile) {
      setUploadingMobile(true);
    } else {
      setUploadingDesktop(true);
    }
    setFormError(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await uploadAdBannerAction(formData);
      if (res.success && res.url) {
        if (isMobile) {
          setFormImageMobileUrl(res.url);
        } else {
          setFormImageUrl(res.url);
        }
      }
    } catch (err: any) {
      setFormError(err.message || 'Image upload failed');
    } finally {
      if (isMobile) {
        setUploadingMobile(false);
      } else {
        setUploadingDesktop(false);
      }
    }
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    // Validate destination URL
    const urlValidation = validateDestinationUrl(formDestinationUrl);
    if (!urlValidation.valid) {
      setFormError(urlValidation.error || 'Invalid destination URL');
      return;
    }

    setFormSubmitting(true);

    try {
      const payload: CreateAdInput = {
        title: formTitle.trim(),
        advertiser_name: formAdvertiser.trim(),
        advertiser_contact: formContact.trim() || null,
        placement: formPlacement,
        size_code: formSizeCode.trim() || null,
        image_url: formImageUrl.trim(),
        image_mobile_url: formImageMobileUrl.trim() || null,
        destination_url: formDestinationUrl.trim(),
        alt_text: formAltText.trim() || null,
        is_active: formIsActive,
        priority: Number(formPriority) || 0,
        start_date: formStartDate ? new Date(formStartDate).toISOString() : null,
        end_date: formEndDate ? new Date(formEndDate).toISOString() : null,
        internal_notes: formNotes.trim() || null,
      };

      if (editingAd) {
        const updated = await updateAdAction({ id: editingAd.id, ...payload });
        setAds((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      } else {
        const created = await createAdAction(payload);
        setAds((prev) => [created, ...prev]);
        setSummary((prev) => ({ ...prev, totalAds: prev.totalAds + 1 }));
      }

      setIsFormOpen(false);
      router.refresh();
    } catch (err: any) {
      setFormError(err.message || 'Operation failed');
    } finally {
      setFormSubmitting(false);
    }
  }

  async function handleToggleActive(ad: AdItem) {
    const nextState = !ad.is_active;
    const confirmMsg = nextState
      ? locale === 'kn' ? 'ಜಾಹೀರಾತನ್ನು ಸಕ್ರಿಯಗೊಳಿಸಲು ಬಯಸುವಿರಾ?' : 'Activate this advertisement?'
      : locale === 'kn' ? 'ಜಾಹೀರಾತನ್ನು ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಲು ಬಯಸುವಿರಾ?' : 'Deactivate this advertisement?';

    if (!confirm(confirmMsg)) return;

    try {
      await toggleAdActiveAction(ad.id, nextState);
      setAds((prev) =>
        prev.map((a) => (a.id === ad.id ? { ...a, is_active: nextState } : a))
      );
      setSummary((prev) => ({
        ...prev,
        activeAds: nextState ? prev.activeAds + 1 : Math.max(0, prev.activeAds - 1),
        inactiveAds: nextState ? Math.max(0, prev.inactiveAds - 1) : prev.inactiveAds + 1,
      }));
      router.refresh();
    } catch (err: any) {
      alert(`Error toggling status: ${err.message}`);
    }
  }

  async function handleSoftDelete(ad: AdItem) {
    const confirmMsg =
      locale === 'kn'
        ? `"${ad.title}" ಜಾಹೀರಾತನ್ನು ಅಳಿಸಲು ನೀವು ಖಚಿತವಾಗಿ ಬಯಸುವಿರಾ? (ಇದನ್ನು ನಂತರ ಮರುಸ್ಥಾಪಿಸಬಹುದು)`
        : `Are you sure you want to soft delete "${ad.title}"? (Can be restored later)`;

    if (!confirm(confirmMsg)) return;

    try {
      await deleteAdAction(ad.id);
      setAds((prev) =>
        prev.map((a) =>
          a.id === ad.id
            ? { ...a, deleted_at: new Date().toISOString(), is_active: false }
            : a
        )
      );
      setSummary((prev) => ({
        ...prev,
        totalAds: Math.max(0, prev.totalAds - 1),
        deletedAds: prev.deletedAds + 1,
      }));
      router.refresh();
    } catch (err: any) {
      alert(`Error deleting ad: ${err.message}`);
    }
  }

  async function handleRestore(ad: AdItem) {
    const confirmMsg =
      locale === 'kn'
        ? `"${ad.title}" ಜಾಹೀರಾತನ್ನು ಮರುಸ್ಥಾಪಿಸಲು ನೀವು ಖಚಿತವಾಗಿ ಬಯಸುವಿರಾ?`
        : `Are you sure you want to restore "${ad.title}"?`;

    if (!confirm(confirmMsg)) return;

    try {
      await restoreAdAction(ad.id);
      setAds((prev) =>
        prev.map((a) => (a.id === ad.id ? { ...a, deleted_at: null } : a))
      );
      setSummary((prev) => ({
        ...prev,
        totalAds: prev.totalAds + 1,
        deletedAds: Math.max(0, prev.deletedAds - 1),
      }));
      router.refresh();
    } catch (err: any) {
      alert(`Error restoring ad: ${err.message}`);
    }
  }

  async function handlePermanentDelete(ad: AdItem) {
    const confirmMsg =
      locale === 'kn'
        ? `ಎಚ್ಚರಿಕೆ! "${ad.title}" ಜಾಹೀರಾತನ್ನು ಶಾಶ್ವತವಾಗಿ ಅಳಿಸಲು ಬಯಸುವಿರಾ? ಈ ಕ್ರಮವನ್ನು ಹಿಂಪಡೆಯಲು ಸಾಧ್ಯವಿಲ್ಲ!`
        : `CRITICAL: Permanently delete "${ad.title}"? This cannot be undone!`;

    if (!confirm(confirmMsg)) return;

    try {
      await permanentDeleteAdAction(ad.id);
      setAds((prev) => prev.filter((a) => a.id !== ad.id));
      setSummary((prev) => ({
        ...prev,
        deletedAds: Math.max(0, prev.deletedAds - 1),
      }));
      router.refresh();
    } catch (err: any) {
      alert(`Error permanently deleting ad: ${err.message}`);
    }
  }

  async function openAuditHistory(ad: AdItem) {
    setLoadingAudit(true);
    setAuditAd({ ad, auditHistory: [] });
    try {
      const data = await getAdByIdAction(ad.id);
      setAuditAd(data);
    } catch (err: any) {
      alert(`Error fetching audit history: ${err.message}`);
    } finally {
      setLoadingAudit(false);
    }
  }

  // Filtered ads
  const now = new Date().getTime();
  const filteredAds = ads.filter((ad) => {
    // Search filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = ad.title.toLowerCase().includes(q);
      const matchAdv = (ad.advertiser_name || '').toLowerCase().includes(q);
      if (!matchTitle && !matchAdv) return false;
    }

    // Placement filter
    if (placementFilter !== 'all' && ad.placement !== placementFilter) {
      return false;
    }

    // Status filter
    if (statusFilter === 'deleted') {
      return ad.deleted_at !== null;
    }

    // By default, hide deleted unless explicitly selected
    if (ad.deleted_at !== null) return false;

    const start = ad.start_date ? new Date(ad.start_date).getTime() : null;
    const end = ad.end_date ? new Date(ad.end_date).getTime() : null;

    if (statusFilter === 'active') {
      return ad.is_active && (!start || start <= now) && (!end || end >= now);
    }
    if (statusFilter === 'inactive') {
      return !ad.is_active;
    }
    if (statusFilter === 'scheduled') {
      return Boolean(start && start > now);
    }
    if (statusFilter === 'expired') {
      return Boolean(end && end < now);
    }

    return true;
  });

  function getAdStatus(ad: AdItem) {
    if (ad.deleted_at) {
      return {
        label: t.statusDeleted,
        badgeClass: 'bg-red-500/10 text-red-500 border border-red-500/30',
      };
    }
    const start = ad.start_date ? new Date(ad.start_date).getTime() : null;
    const end = ad.end_date ? new Date(ad.end_date).getTime() : null;

    if (start && start > now) {
      return {
        label: t.statusScheduled,
        badgeClass: 'bg-blue-500/10 text-blue-500 border border-blue-500/30',
      };
    }
    if (end && end < now) {
      return {
        label: t.statusExpired,
        badgeClass: 'bg-amber-500/10 text-amber-500 border border-amber-500/30',
      };
    }
    if (ad.is_active) {
      return {
        label: t.statusActive,
        badgeClass: 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/30',
      };
    }
    return {
      label: t.statusInactive,
      badgeClass: 'bg-gray-500/10 text-gray-500 border border-gray-500/30',
    };
  }

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
            <span className="p-2 rounded-lg bg-primary-50 text-primary-600">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z"
                />
              </svg>
            </span>
            {t.title}
          </h1>
          <p className="text-sm text-gray-500 mt-1">{t.subtitle}</p>
        </div>

        {canCreate && (
          <button
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold rounded-lg shadow-sm transition-all focus:outline-hidden"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
            </svg>
            <span>{t.createBtn}</span>
          </button>
        )}
      </div>

      {/* Summary Metrics Cards (Always Western 0-9 Numerals) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
          <div className="text-xs font-medium text-gray-500">{t.totalAds}</div>
          <div className="text-2xl font-bold text-gray-900 mt-1">{summary.totalAds}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
          <div className="text-xs font-medium text-emerald-600">{t.activeAds}</div>
          <div className="text-2xl font-bold text-emerald-600 mt-1">{summary.activeAds}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
          <div className="text-xs font-medium text-blue-600">{t.scheduledAds}</div>
          <div className="text-2xl font-bold text-blue-600 mt-1">{summary.scheduledAds}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
          <div className="text-xs font-medium text-amber-600">{t.expiredAds}</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">{summary.expiredAds}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
          <div className="text-xs font-medium text-indigo-600">{t.impressions}</div>
          <div className="text-2xl font-bold text-indigo-600 mt-1">
            {summary.totalImpressions.toLocaleString('en-US')}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
          <div className="text-xs font-medium text-purple-600">{t.clicks}</div>
          <div className="text-2xl font-bold text-purple-600 mt-1">
            {summary.totalClicks.toLocaleString('en-US')}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
          <div className="text-xs font-medium text-gray-700">{t.ctr}</div>
          <div className="text-2xl font-bold text-gray-900 mt-1">
            {summary.overallCtr.toFixed(2)}%
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="relative w-full md:w-80">
          <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-hidden"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto">
          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-hidden"
          >
            <option value="all">{t.allStatuses}</option>
            <option value="active">{t.statusActive}</option>
            <option value="inactive">{t.statusInactive}</option>
            <option value="scheduled">{t.statusScheduled}</option>
            <option value="expired">{t.statusExpired}</option>
            <option value="deleted">{t.statusDeleted}</option>
          </select>

          {/* Placement Filter */}
          <select
            value={placementFilter}
            onChange={(e) => setPlacementFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-hidden"
          >
            <option value="all">{t.allPlacements}</option>
            {placements.map((p) => (
              <option key={p.code} value={p.code}>
                {locale === 'kn' ? p.label_kn || p.code : p.label_en || p.code} ({p.width}x{p.height})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Advertisements Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
        {filteredAds.length === 0 ? (
          <div className="p-12 text-center text-gray-500">
            <svg
              className="w-12 h-12 mx-auto text-gray-400 mb-3"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.5"
                d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
              />
            </svg>
            <p className="text-base font-medium">{t.noAds}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
              <thead className="bg-gray-50 text-gray-600 font-semibold uppercase text-[11px] tracking-wider">
                <tr>
                  <th className="px-4 py-3">{t.tableAd}</th>
                  <th className="px-4 py-3">{t.tablePlacement}</th>
                  <th className="px-4 py-3">{t.tableSchedule}</th>
                  <th className="px-4 py-3">{t.tableStatus}</th>
                  <th className="px-4 py-3">{t.tableStats}</th>
                  <th className="px-4 py-3 text-center">{t.tablePriority}</th>
                  <th className="px-4 py-3 text-right">{t.tableActions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 text-gray-800 font-medium">
                {filteredAds.map((ad) => {
                  const statusInfo = getAdStatus(ad);
                  const isDeleted = ad.deleted_at !== null;

                  return (
                    <tr key={ad.id} className="hover:bg-gray-50/80 transition-colors">
                      {/* Banner + Title */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div
                            onClick={() => setPreviewAd(ad)}
                            className="w-16 h-10 rounded-md border border-gray-200 bg-gray-100 overflow-hidden cursor-pointer shrink-0 flex items-center justify-center hover:opacity-80 transition-opacity"
                            title={t.preview}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={ad.image_url}
                              alt={ad.alt_text || ad.title}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-gray-900 truncate max-w-xs">
                              {ad.title}
                            </div>
                            <div className="text-xs text-gray-500 truncate max-w-xs">
                              {ad.advertiser_name || '—'}{' '}
                              {ad.advertiser_contact ? `(${ad.advertiser_contact})` : ''}
                            </div>
                            {ad.destination_url ? (
                              <a
                                href={ad.destination_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[11px] text-primary-600 hover:underline truncate max-w-xs flex items-center gap-1 mt-0.5"
                              >
                                <span className="truncate">{ad.destination_url}</span>
                                <svg
                                  className="w-3 h-3 shrink-0"
                                  fill="none"
                                  stroke="currentColor"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth="2"
                                    d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                                  />
                                </svg>
                              </a>
                            ) : (
                              <span className="text-[11px] text-gray-400 italic block mt-0.5">
                                {locale === 'kn' ? 'ಲಿಂಕ್ ಇಲ್ಲ (ಐಚ್ಛಿಕ)' : 'No URL (Optional)'}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Placement */}
                      <td className="px-4 py-3">
                        <span className="inline-block px-2.5 py-1 rounded-md text-xs font-medium bg-gray-100 text-gray-800 border border-gray-200">
                          {ad.placement}
                        </span>
                        {ad.size_code && (
                          <div className="text-[11px] text-gray-400 mt-1 font-mono">
                            {ad.size_code}
                          </div>
                        )}
                      </td>

                      {/* Schedule */}
                      <td className="px-4 py-3 text-xs text-gray-600">
                        {ad.start_date || ad.end_date ? (
                          <div className="space-y-0.5">
                            <div>
                              <span className="text-gray-400">ಪ್ರಾರಂಭ:</span>{' '}
                              {ad.start_date
                                ? new Date(ad.start_date).toLocaleDateString('en-GB')
                                : '—'}
                            </div>
                            <div>
                              <span className="text-gray-400">ಅಂತ್ಯ:</span>{' '}
                              {ad.end_date
                                ? new Date(ad.end_date).toLocaleDateString('en-GB')
                                : '—'}
                            </div>
                          </div>
                        ) : (
                          <span className="text-gray-500 font-medium">{t.always}</span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusInfo.badgeClass}`}
                        >
                          {statusInfo.label}
                        </span>
                      </td>

                      {/* Performance Stats */}
                      <td className="px-4 py-3 text-xs">
                        <div className="flex flex-col gap-0.5">
                          <div>
                            <span className="text-gray-400">ಇಂಪ್ರೆಶನ್:</span>{' '}
                            <span className="font-semibold text-gray-800">
                              {ad.impressions_count.toLocaleString('en-US')}
                            </span>
                          </div>
                          <div>
                            <span className="text-gray-400">ಕ್ಲಿಕ್ಸ್:</span>{' '}
                            <span className="font-semibold text-gray-800">
                              {ad.clicks_count.toLocaleString('en-US')}
                            </span>
                          </div>
                          <div>
                            <span className="text-gray-400">CTR:</span>{' '}
                            <span className="font-bold text-primary-600">
                              {ad.ctr.toFixed(2)}%
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Priority */}
                      <td className="px-4 py-3 text-center">
                        <span className="inline-block px-2 py-0.5 rounded-md bg-gray-100 font-mono text-xs font-bold text-gray-700">
                          {ad.priority}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {/* Preview Button */}
                          <button
                            onClick={() => setPreviewAd(ad)}
                            title={t.preview}
                            className="p-1.5 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-100"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth="2"
                                d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                              />
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth="2"
                                d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                              />
                            </svg>
                          </button>

                          {/* Audit & Analytics Button */}
                          {canViewAnalytics && (
                            <button
                              onClick={() => openAuditHistory(ad)}
                              title={t.audit}
                              className="p-1.5 rounded-lg text-indigo-500 hover:text-indigo-700 hover:bg-indigo-50"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth="2"
                                  d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                                />
                              </svg>
                            </button>
                          )}

                          {!isDeleted ? (
                            <>
                              {/* Toggle Active Button */}
                              {((ad.is_active && canDeactivate) || (!ad.is_active && canActivate)) && (
                                <button
                                  onClick={() => handleToggleActive(ad)}
                                  title={ad.is_active ? t.deactivate : t.activate}
                                  className={`p-1.5 rounded-lg ${
                                    ad.is_active
                                      ? 'text-emerald-600 hover:bg-emerald-50'
                                      : 'text-gray-400 hover:bg-gray-100'
                                  }`}
                                >
                                  <svg
                                    className="w-4 h-4"
                                    fill="none"
                                    stroke="currentColor"
                                    viewBox="0 0 24 24"
                                  >
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth="2"
                                      d={
                                        ad.is_active
                                          ? 'M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z'
                                          : 'M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z M21 12a9 9 0 11-18 0 9 9 0 0118 0z'
                                      }
                                    />
                                  </svg>
                                </button>
                              )}

                              {/* Edit Button */}
                              {canEdit && (
                                <button
                                  onClick={() => openEditModal(ad)}
                                  title={t.edit}
                                  className="p-1.5 rounded-lg text-blue-600 hover:text-blue-800 hover:bg-blue-50"
                                >
                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth="2"
                                      d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                                    />
                                  </svg>
                                </button>
                              )}

                              {/* Soft Delete Button */}
                              {canDelete && (
                                <button
                                  onClick={() => handleSoftDelete(ad)}
                                  title={t.delete}
                                  className="p-1.5 rounded-lg text-red-500 hover:text-red-700 hover:bg-red-50"
                                >
                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth="2"
                                      d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                    />
                                  </svg>
                                </button>
                              )}
                            </>
                          ) : (
                            <>
                              {/* Restore Button */}
                              {(canEdit || canDelete) && (
                                <button
                                  onClick={() => handleRestore(ad)}
                                  title={t.restore}
                                  className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50"
                                >
                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth="2"
                                      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                                    />
                                  </svg>
                                </button>
                              )}

                              {/* Permanent Delete Button */}
                              {canDelete && (
                                <button
                                  onClick={() => handlePermanentDelete(ad)}
                                  title={t.permanentDelete}
                                  className="p-1.5 rounded-lg text-red-600 hover:bg-red-100 font-bold"
                                >
                                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                                    <path
                                      fillRule="evenodd"
                                      d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z"
                                      clipRule="evenodd"
                                    />
                                  </svg>
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* CREATE / EDIT MODAL */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-gray-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4">
              <h2 className="text-lg font-bold text-gray-900">
                {editingAd
                  ? locale === 'kn' ? 'ಜಾಹೀರಾತು ತಿದ್ದುಪಡಿ' : 'Edit Advertisement'
                  : locale === 'kn' ? 'ಹೊಸ ಜಾಹೀರಾತು ರಚಿಸಿ' : 'Create Advertisement'}
              </h2>
              <button
                onClick={() => setIsFormOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {formError && (
              <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
                <svg className="w-5 h-5 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path
                    fillRule="evenodd"
                    d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                    clipRule="evenodd"
                  />
                </svg>
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="space-y-4 text-sm">
              {/* Title & Advertiser */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    {locale === 'kn' ? 'ಶೀರ್ಷಿಕೆ / ಹೆಸರು *' : 'Ad Title *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="e.g. Diwal Festival Offer 2026"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-hidden"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    {locale === 'kn' ? 'ಜಾಹೀರಾತುದಾರರ ಹೆಸರು *' : 'Advertiser Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={formAdvertiser}
                    onChange={(e) => setFormAdvertiser(e.target.value)}
                    placeholder="e.g. Kodagu Coffee Traders"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-hidden"
                  />
                </div>
              </div>

              {/* Contact & Placement */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    {locale === 'kn' ? 'ಸಂಪರ್ಕ ವಿವರ (ಐಚ್ಛಿಕ)' : 'Contact (Phone / Email)'}
                  </label>
                  <input
                    type="text"
                    value={formContact}
                    onChange={(e) => setFormContact(e.target.value)}
                    placeholder="contact@client.com / +91 9876543210"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-hidden"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    {locale === 'kn' ? 'ಸ್ಥಳ ನಿಯೋಜನೆ (Placement) *' : 'Placement Slot *'}
                  </label>
                  <select
                    value={formPlacement}
                    onChange={(e) => {
                      setFormPlacement(e.target.value);
                      const found = placements.find((p) => p.code === e.target.value);
                      if (found && found.width && found.height) {
                        setFormSizeCode(`${found.width}x${found.height}`);
                      }
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-hidden bg-white"
                  >
                    {placements.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.code} — {locale === 'kn' ? p.label_kn : p.label_en} ({p.width}x{p.height})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Destination URL */}
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  {locale === 'kn' ? 'ಗಮ್ಯಸ್ಥಾನ ಲಿಂಕ್ (ಐಚ್ಛಿಕ)' : 'Destination URL (Optional)'}
                </label>
                <div className="relative">
                  <input
                    type="url"
                    value={formDestinationUrl}
                    onChange={(e) => setFormDestinationUrl(e.target.value)}
                    placeholder="https://advertiser-website.com/campaign (optional)"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-hidden"
                  />
                </div>
                <p className="text-xs text-gray-400 mt-1">
                  {locale === 'kn'
                    ? 'ಐಚ್ಛಿಕ. ಜಾಹೀರಾತಿಗೆ ವೆಬ್‌ಸೈಟ್ ಲಿಂಕ್ ಇಲ್ಲದಿದ್ದರೆ ಖಾಲಿ ಬಿಡಬಹುದು. ಲಿಂಕ್ ನೀಡಿದರೆ ಕೇವಲ ಸುರಕ್ಷಿತ http:// ಅಥವಾ https:// ಲಿಂಕ್‌ಗಳು ಮಾತ್ರ ಮಾನ್ಯ.'
                    : 'Optional. Leave blank if the advertisement has no website link. If provided, must begin with http:// or https://.'}
                </p>
              </div>

              {/* Desktop Banner Image */}
              {(() => {
                const placementObj = placements.find((p) => p.code === formPlacement) || placements[0];
                const dWidth = placementObj?.width || 728;
                const dHeight = placementObj?.height || 90;

                return (
                  <div className="border border-gray-200 rounded-xl p-3 bg-gray-50/50 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <label className="block font-semibold text-gray-700 text-xs">
                        {locale === 'kn' ? 'ಡೆಸ್ಕ್‌ಟಾಪ್ ಬ್ಯಾನರ್ ಚಿತ್ರ *' : 'Desktop Banner Image *'}
                      </label>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-medium">
                        {locale === 'kn' ? 'ಶಿಫಾರಸು ಗಾತ್ರ:' : 'Recommended size:'} {dWidth} × {dHeight} px
                      </span>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2 items-center">
                      <input
                        type="text"
                        required
                        value={formImageUrl}
                        onChange={(e) => setFormImageUrl(e.target.value)}
                        placeholder="https://... image URL or upload"
                        className="flex-1 px-3 py-2 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-primary-500 outline-hidden text-xs"
                      />
                      <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-lg text-xs font-semibold shadow-2xs shrink-0">
                        <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                            d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                          />
                        </svg>
                        <span>{uploadingDesktop ? (locale === 'kn' ? 'ಅಪ್‌ಲೋಡ್ ಆಗುತ್ತಿದೆ...' : 'Uploading...') : (formImageUrl ? (locale === 'kn' ? 'ಬದಲಾಯಿಸಿ' : 'Replace') : (locale === 'kn' ? 'ಚಿತ್ರ ಅಪ್‌ಲೋಡ್' : 'Upload Image'))}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif"
                          className="hidden"
                          onChange={(e) => handleFileUpload(e, false)}
                        />
                      </label>
                    </div>
                    {formImageUrl && (
                      <div className="p-2.5 bg-white rounded-lg border border-gray-200 flex flex-wrap items-center justify-between gap-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={formImageUrl}
                          alt="Banner Preview"
                          className="max-h-20 object-contain rounded border border-gray-100"
                        />
                        <button
                          type="button"
                          onClick={() => setFormImageUrl('')}
                          className="text-xs text-red-600 hover:text-red-800 font-semibold px-2 py-1 rounded hover:bg-red-50"
                        >
                          {locale === 'kn' ? 'ತೆಗೆದುಹಾಕಿ' : 'Remove Image'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Mobile Banner Image (Optional) */}
              <div className="border border-gray-200 rounded-xl p-3 bg-gray-50/50 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <label className="block font-semibold text-gray-700 text-xs">
                    {locale === 'kn' ? 'ಮೊಬೈಲ್ ಬ್ಯಾನರ್ ಚಿತ್ರ (ಐಚ್ಛಿಕ)' : 'Mobile Banner Image (Optional)'}
                  </label>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
                    {locale === 'kn' ? 'ಶಿಫಾರಸು ಗಾತ್ರ: 320 × 100 px' : 'Recommended size: 320 × 100 px'}
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2 items-center">
                  <input
                    type="text"
                    value={formImageMobileUrl}
                    onChange={(e) => setFormImageMobileUrl(e.target.value)}
                    placeholder="https://... mobile image URL or upload"
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-primary-500 outline-hidden text-xs"
                  />
                  <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-lg text-xs font-semibold shadow-2xs shrink-0">
                    <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                      />
                    </svg>
                    <span>{uploadingMobile ? (locale === 'kn' ? 'ಅಪ್‌ಲೋಡ್ ಆಗುತ್ತಿದೆ...' : 'Uploading...') : (formImageMobileUrl ? (locale === 'kn' ? 'ಬದಲಾಯಿಸಿ' : 'Replace') : (locale === 'kn' ? 'ಮೊಬೈಲ್ ಅಪ್‌ಲೋಡ್' : 'Upload Mobile'))}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e, true)}
                    />
                  </label>
                </div>
                {formImageMobileUrl && (
                  <div className="p-2.5 bg-white rounded-lg border border-gray-200 flex flex-wrap items-center justify-between gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={formImageMobileUrl}
                      alt="Mobile Preview"
                      className="max-h-20 object-contain rounded border border-gray-100"
                    />
                    <button
                      type="button"
                      onClick={() => setFormImageMobileUrl('')}
                      className="text-xs text-red-600 hover:text-red-800 font-semibold px-2 py-1 rounded hover:bg-red-50"
                    >
                      {locale === 'kn' ? 'ತೆಗೆದುಹಾಕಿ' : 'Remove Mobile'}
                    </button>
                  </div>
                )}
              </div>

              {/* Alt Text & Priority */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    {locale === 'kn' ? 'ಆಲ್ಟ್ ಟೆಕ್ಸ್ಟ್ (Alt Text)' : 'Alt Text'}
                  </label>
                  <input
                    type="text"
                    value={formAltText}
                    onChange={(e) => setFormAltText(e.target.value)}
                    placeholder="Ad banner description for accessibility"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-hidden"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    {locale === 'kn' ? 'ಆದ್ಯತೆ (Priority: 0, 1, 2...)' : 'Priority (Higher runs first)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formPriority}
                    onChange={(e) => setFormPriority(parseInt(e.target.value) || 0)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-hidden"
                  />
                </div>
              </div>

              {/* Start Date & End Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    {locale === 'kn' ? 'ಪ್ರಾರಂಭ ದಿನಾಂಕ / ಸಮಯ' : 'Start Date / Time'}
                  </label>
                  <input
                    type="datetime-local"
                    value={formStartDate}
                    onChange={(e) => setFormStartDate(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-hidden"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    {locale === 'kn' ? 'ಮುಕ್ತಾಯ ದಿನಾಂಕ / ಸಮಯ' : 'End Date / Time'}
                  </label>
                  <input
                    type="datetime-local"
                    value={formEndDate}
                    onChange={(e) => setFormEndDate(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-hidden"
                  />
                </div>
              </div>

              {/* Is Active Toggle */}
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="formIsActive"
                  checked={formIsActive}
                  onChange={(e) => setFormIsActive(e.target.checked)}
                  className="w-4 h-4 text-primary-600 rounded border-gray-300 focus:ring-primary-500"
                />
                <label htmlFor="formIsActive" className="font-semibold text-gray-700 cursor-pointer">
                  {locale === 'kn' ? 'ತಕ್ಷಣ ಸಕ್ರಿಯಗೊಳಿಸು (Is Active)' : 'Active (Eligible to serve)'}
                </label>
              </div>

              {/* Internal Notes */}
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  {locale === 'kn' ? 'ಆಂತರಿಕ ಟಿಪ್ಪಣಿಗಳು' : 'Internal Notes'}
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Billing reference, campaign details, etc."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-hidden"
                />
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 font-medium"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="px-5 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-semibold shadow-xs disabled:opacity-50"
                >
                  {formSubmitting ? 'Saving...' : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* BANNER PREVIEW MODAL */}
      {previewAd && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-6 shadow-2xl border border-gray-200">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4">
              <div>
                <h2 className="text-lg font-bold text-gray-900">{t.preview}: {previewAd.title}</h2>
                <p className="text-xs text-gray-500">
                  {previewAd.placement} • {previewAd.advertiser_name || 'Advertiser'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex rounded-lg border border-gray-300 p-0.5 bg-gray-50">
                  <button
                    onClick={() => setPreviewViewport('desktop')}
                    className={`px-3 py-1 rounded text-xs font-semibold ${
                      previewViewport === 'desktop'
                        ? 'bg-white text-gray-900 shadow-2xs'
                        : 'text-gray-500 hover:text-gray-900'
                    }`}
                  >
                    Desktop
                  </button>
                  <button
                    onClick={() => setPreviewViewport('mobile')}
                    className={`px-3 py-1 rounded text-xs font-semibold ${
                      previewViewport === 'mobile'
                        ? 'bg-white text-gray-900 shadow-2xs'
                        : 'text-gray-500 hover:text-gray-900'
                    }`}
                  >
                    Mobile
                  </button>
                </div>
                <button
                  onClick={() => setPreviewAd(null)}
                  className="text-gray-400 hover:text-gray-600 p-1 rounded-lg"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Viewport Simulation Box */}
            <div className="flex justify-center p-6 bg-gray-100 rounded-xl border border-gray-200 min-h-[220px] overflow-auto">
              <div
                style={{
                  width: previewViewport === 'desktop' ? '100%' : '360px',
                  maxWidth: previewViewport === 'desktop' ? '768px' : '360px',
                }}
                className="bg-white p-3 rounded-lg shadow-sm border border-gray-200 transition-all duration-200"
              >
                <div className="text-[10px] uppercase font-bold text-gray-400 tracking-wider mb-2 flex items-center justify-between">
                  <span>Ad Slot: {previewAd.placement}</span>
                  <span className="text-primary-600">{previewViewport}</span>
                </div>
                {previewAd.destination_url ? (
                  <a
                    href={previewAd.destination_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded overflow-hidden border border-gray-100 hover:opacity-95"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={
                        previewViewport === 'mobile' && previewAd.image_mobile_url
                          ? previewAd.image_mobile_url
                          : previewAd.image_url
                      }
                      alt={previewAd.alt_text || previewAd.title}
                      className="w-full h-auto object-cover"
                    />
                  </a>
                ) : (
                  <div className="block rounded overflow-hidden border border-gray-100">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={
                        previewViewport === 'mobile' && previewAd.image_mobile_url
                          ? previewAd.image_mobile_url
                          : previewAd.image_url
                      }
                      alt={previewAd.alt_text || previewAd.title}
                      className="w-full h-auto object-cover"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between text-xs text-gray-500 pt-3 border-t border-gray-200">
              <div>
                {locale === 'kn' ? 'ಗಮ್ಯಸ್ಥಾನ:' : 'Destination:'}{' '}
                <span className="font-mono text-gray-800">
                  {previewAd.destination_url || (locale === 'kn' ? 'ಯಾವುದೂ ಇಲ್ಲ (ಐಚ್ಛಿಕ)' : 'None (Optional)')}
                </span>
              </div>
              <button
                onClick={() => setPreviewAd(null)}
                className="px-4 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-800 font-semibold rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AUDIT & ANALYTICS MODAL */}
      {auditAd && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-2xl border border-gray-200">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3 mb-4">
              <div>
                <h2 className="text-lg font-bold text-gray-900">
                  {t.audit}: {auditAd.ad.title}
                </h2>
                <p className="text-xs text-gray-500">
                  {auditAd.ad.advertiser_name || 'Advertiser'} • ID: {auditAd.ad.id}
                </p>
              </div>
              <button
                onClick={() => setAuditAd(null)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Performance KPIs */}
            <div className="grid grid-cols-3 gap-3 mb-5">
              <div className="p-3 bg-indigo-50 rounded-xl border border-indigo-100">
                <div className="text-xs text-indigo-700 font-medium">{t.impressions}</div>
                <div className="text-xl font-bold text-indigo-950 mt-0.5">
                  {auditAd.ad.impressions_count.toLocaleString('en-US')}
                </div>
              </div>
              <div className="p-3 bg-purple-50 rounded-xl border border-purple-100">
                <div className="text-xs text-purple-700 font-medium">{t.clicks}</div>
                <div className="text-xl font-bold text-purple-950 mt-0.5">
                  {auditAd.ad.clicks_count.toLocaleString('en-US')}
                </div>
              </div>
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-100">
                <div className="text-xs text-emerald-700 font-medium">{t.ctr}</div>
                <div className="text-xl font-bold text-emerald-950 mt-0.5">
                  {auditAd.ad.ctr.toFixed(2)}%
                </div>
              </div>
            </div>

            {/* Audit Log Timeline */}
            <h3 className="font-semibold text-gray-900 text-sm mb-2">
              {locale === 'kn' ? 'ಜೀವನಚಕ್ರ ಇತಿಹಾಸ (Lifecycle Events)' : 'Audit Trail'}
            </h3>

            {loadingAudit ? (
              <div className="p-6 text-center text-gray-400 text-sm">Loading audit logs...</div>
            ) : auditAd.auditHistory.length === 0 ? (
              <div className="p-6 text-center text-gray-400 text-sm bg-gray-50 rounded-xl border border-gray-200">
                No audit log records recorded yet.
              </div>
            ) : (
              <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                {auditAd.auditHistory.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-lg border border-gray-200 bg-gray-50 text-xs flex items-center justify-between"
                  >
                    <div>
                      <span className="font-bold font-mono text-gray-800 uppercase px-2 py-0.5 bg-white rounded border border-gray-200 mr-2">
                        {item.event_type}
                      </span>
                      <span className="text-gray-500">
                        {item.actor_id ? `by staff ${item.actor_id.substring(0, 8)}...` : 'system/trigger'}
                      </span>
                    </div>
                    <div className="text-gray-400 font-mono">
                      {new Date(item.created_at).toLocaleString('en-GB')}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-5 flex justify-end pt-3 border-t border-gray-200">
              <button
                onClick={() => setAuditAd(null)}
                className="px-4 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-800 font-semibold rounded-lg text-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
