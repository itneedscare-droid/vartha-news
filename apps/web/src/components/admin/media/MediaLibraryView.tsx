'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  uploadMediaItem,
  updateMediaMetadataAction,
  deleteMediaItemAction,
  bulkDeleteMediaAction,
  checkMediaReferencesAction,
  type MediaReferenceCheckResult,
} from '@/lib/cms/media';
import type { Media, Role } from '@vartha/shared';

interface MediaLibraryViewProps {
  initialMedia: Media[];
  total: number;
  role: Role;
  userId: string;
  locale?: string;
}

export function isAdMedia(m: Media): boolean {
  const credit = (m.credit || '').toLowerCase();
  const captionEn = (m.caption_en || '').toLowerCase();
  const captionKn = m.caption_kn || '';
  const publicUrl = m.storage_path_public || '';
  const origPath = m.storage_path_original || '';
  return (
    credit === 'advertisement' ||
    captionEn.includes('advertisement') ||
    captionKn.includes('ಜಾಹೀರಾತು') ||
    publicUrl.includes('/ads/') ||
    origPath.startsWith('banners/')
  );
}

export function MediaLibraryView({
  initialMedia,
  total,
  role,
  userId,
  locale = 'kn',
}: MediaLibraryViewProps) {
  const router = useRouter();
  const [mediaList, setMediaList] = useState<Media[]>(initialMedia);
  const [selectedItem, setSelectedItem] = useState<Media | null>(null);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [filterType, setFilterType] = useState<'ALL' | 'REAL' | 'AI' | 'ADS'>('ALL');
  const [uploadIsAd, setUploadIsAd] = useState(false);

  // Multi-select and bulk deletion state
  const [selectedMediaIds, setSelectedMediaIds] = useState<string[]>([]);
  const [bulkDeleteModalOpen, setBulkDeleteModalOpen] = useState(false);
  const [checkingReferences, setCheckingReferences] = useState(false);
  const [referenceCheckResult, setReferenceCheckResult] = useState<MediaReferenceCheckResult | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // Upload state
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [captionKn, setCaptionKn] = useState('');
  const [captionEn, setCaptionEn] = useState('');
  const [altTextKn, setAltTextKn] = useState('');
  const [credit, setCredit] = useState('');
  const [uploading, setUploading] = useState(false);

  // Edit metadata state
  const [editItem, setEditItem] = useState<Media | null>(null);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!uploadFile) return;

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', uploadFile);
      formData.append('caption_kn', captionKn || (uploadIsAd ? 'ಜಾಹೀರಾತು ಕಲಾಕೃತಿ' : ''));
      formData.append('caption_en', captionEn || (uploadIsAd ? 'Advertisement Creative' : ''));
      formData.append('alt_text_kn', altTextKn || (uploadIsAd ? 'Advertisement' : ''));
      formData.append('credit', credit || (uploadIsAd ? 'Advertisement' : ''));

      const created = await uploadMediaItem(formData);
      if (created) {
        alert(locale === 'kn' ? 'ಮೀಡಿಯಾ ಯಶಸ್ವಿಯಾಗಿ ಅಪ್‌ಲೋಡ್ ಆಗಿದೆ' : 'Media successfully uploaded');
        setUploadModalOpen(false);
        setUploadFile(null);
        setCaptionKn('');
        setCaptionEn('');
        setAltTextKn('');
        setCredit('');
        setUploadIsAd(false);
        router.refresh();
      }
    } catch (err: any) {
      alert(`Upload error: ${err.message}`);
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm(locale === 'kn' ? 'ಈ ಚಿತ್ರವನ್ನು ಅಳಿಸಲು ನೀವು ಖಚಿತವಾಗಿದ್ದೀರಾ?' : 'Delete this media item?')) return;
    try {
      await deleteMediaItemAction(id);
      setMediaList(mediaList.filter((m) => m.id !== id));
      setSelectedItem(null);
      router.refresh();
    } catch (err: any) {
      alert(`Delete error: ${err.message}`);
    }
  }

  async function handleSaveMetadata(e: React.FormEvent) {
    e.preventDefault();
    if (!editItem) return;

    try {
      await updateMediaMetadataAction(editItem.id, {
        caption_kn: editItem.caption_kn || undefined,
        caption_en: editItem.caption_en || undefined,
        alt_text_kn: editItem.alt_text_kn || undefined,
        credit: editItem.credit || undefined,
      });
      alert(locale === 'kn' ? 'ವಿವರಗಳನ್ನು ನವೀಕರಿಸಲಾಗಿದೆ' : 'Metadata updated');
      setEditItem(null);
      router.refresh();
    } catch (err: any) {
      alert(`Update error: ${err.message}`);
    }
  }

  function toggleSelectMedia(id: string) {
    setSelectedMediaIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function selectAllVisible(visibleIds: string[]) {
    const allSelected = visibleIds.every((id) => selectedMediaIds.includes(id));
    if (allSelected) {
      setSelectedMediaIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedMediaIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  }

  function clearSelection() {
    setSelectedMediaIds([]);
  }

  async function openBulkDeleteConfirm() {
    if (selectedMediaIds.length === 0) return;
    setCheckingReferences(true);
    setBulkDeleteModalOpen(true);
    try {
      const result = await checkMediaReferencesAction(selectedMediaIds);
      setReferenceCheckResult(result);
    } catch (err: any) {
      alert(`Reference check error: ${err.message}`);
      setBulkDeleteModalOpen(false);
    } finally {
      setCheckingReferences(false);
    }
  }

  async function handleConfirmBulkDelete() {
    if (!referenceCheckResult || referenceCheckResult.deletableIds.length === 0) return;
    setBulkDeleting(true);
    try {
      const res = await bulkDeleteMediaAction(referenceCheckResult.deletableIds);
      const msg =
        locale === 'kn'
          ? `${res.deletedCount} ಮೀಡಿಯಾ ಕಡತಗಳನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಅಳಿಸಲಾಗಿದೆ.`
          : `Successfully deleted ${res.deletedCount} media asset(s).`;
      alert(msg);
      setMediaList((prev) => prev.filter((m) => !res.deletedIds.includes(m.id)));
      setSelectedMediaIds([]);
      setBulkDeleteModalOpen(false);
      setReferenceCheckResult(null);
      router.refresh();
    } catch (err: any) {
      alert(`Bulk delete error: ${err.message}`);
    } finally {
      setBulkDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top action bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div>
          <h3 className="text-xl font-bold text-gray-900">
            {locale === 'kn' ? 'ಮೀಡಿಯಾ ಲೈಬ್ರರಿ (Media Assets)' : 'Newsroom Media Library'}
          </h3>
          <p className="text-xs text-gray-500">
            {locale === 'kn'
              ? `ಒಟ್ಟು ಸಕ್ರಿಯ ಸಂಪನ್ಮೂಲಗಳು: ${total}`
              : `Total verified editorial assets: ${total}`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setUploadModalOpen(true)}
          className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-bold rounded-xl transition-colors flex items-center gap-2 shadow-xs"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
          </svg>
          <span>{locale === 'kn' ? 'ಹೊಸ ಮೀಡಿಯಾ ಅಪ್‌ಲೋಡ್' : 'Upload Media'}</span>
        </button>
      </div>

      {/* Media Type / Source Filter Tabs & Bulk Selection Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterType('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              filterType === 'ALL'
                ? 'bg-gray-900 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            {locale === 'kn' ? 'ಎಲ್ಲಾ ಮೀಡಿಯಾ' : 'All Media'} ({mediaList.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterType('REAL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              filterType === 'REAL'
                ? 'bg-gray-900 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            📷 {locale === 'kn' ? 'ನೈಜ ಛಾಯಾಚಿತ್ರಗಳು' : 'Real Photography'} (
            {mediaList.filter((m) => !(m as any).is_ai_generated && !isAdMedia(m)).length})
          </button>
          <button
            type="button"
            onClick={() => setFilterType('AI')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              filterType === 'AI'
                ? 'bg-purple-700 text-white'
                : 'bg-purple-50 text-purple-700 hover:bg-purple-100'
            }`}
          >
            ✨ {locale === 'kn' ? 'AI ಕ್ರಿಯೇಟಿವ್' : 'AI Generated / Creative'} (
            {mediaList.filter((m) => (m as any).is_ai_generated).length})
          </button>
          <button
            type="button"
            data-testid="media-tab-ads"
            onClick={() => setFilterType('ADS')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              filterType === 'ADS'
                ? 'bg-blue-700 text-white'
                : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
            }`}
          >
            📢 {locale === 'kn' ? 'ಜಾಹೀರಾತು ಮೀಡಿಯಾ' : 'Advertisement Media'} (
            {mediaList.filter(isAdMedia).length})
          </button>
        </div>

        {/* Quick select controls */}
        {(() => {
          const visibleList = mediaList.filter((m) => {
            if (filterType === 'REAL') return !(m as any).is_ai_generated && !isAdMedia(m);
            if (filterType === 'AI') return (m as any).is_ai_generated;
            if (filterType === 'ADS') return isAdMedia(m);
            return true;
          });
          const visibleIds = visibleList.map((m) => m.id);
          const allVisibleSelected =
            visibleIds.length > 0 && visibleIds.every((id) => selectedMediaIds.includes(id));

          return (
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => selectAllVisible(visibleIds)}
                className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-md font-semibold text-[11px] transition-colors"
              >
                {allVisibleSelected
                  ? locale === 'kn' ? 'ಎಲ್ಲವನ್ನೂ ಅನ್‌ಸೆಲೆಕ್ಟ್ ಮಾಡಿ' : 'Deselect All Visible'
                  : locale === 'kn' ? 'ಎಲ್ಲವನ್ನೂ ಆಯ್ಕೆಮಾಡಿ' : 'Select All Visible'}
              </button>
              {selectedMediaIds.length > 0 && (
                <button
                  type="button"
                  onClick={clearSelection}
                  className="px-2.5 py-1 text-gray-500 hover:text-gray-800 text-[11px] font-semibold"
                >
                  {locale === 'kn' ? 'ಆಯ್ಕೆ ರದ್ದು' : 'Clear Selection'} ({selectedMediaIds.length})
                </button>
              )}
            </div>
          );
        })()}
      </div>

      {/* Media Grid */}
      {(() => {
        const filteredList = mediaList.filter((m) => {
          if (filterType === 'REAL') return !(m as any).is_ai_generated && !isAdMedia(m);
          if (filterType === 'AI') return (m as any).is_ai_generated;
          if (filterType === 'ADS') return isAdMedia(m);
          return true;
        });

        if (filteredList.length === 0) {
          return (
            <div className="bg-white rounded-2xl p-12 text-center border border-gray-200">
              <p className="text-xs text-gray-500">
                {locale === 'kn'
                  ? 'ಆಯ್ಕೆಮಾಡಿದ ಫಿಲ್ಟರ್‌ನಲ್ಲಿ ಯಾವುದೇ ಕಡತಗಳಿಲ್ಲ.'
                  : 'No media items match the selected filter.'}
              </p>
            </div>
          );
        }

        return (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {filteredList.map((item) => {
              const isSelected = selectedMediaIds.includes(item.id);
              return (
                <div
                  key={item.id}
                  onClick={() => setSelectedItem(item)}
                  className={`bg-white rounded-xl border overflow-hidden group cursor-pointer hover:shadow-md transition-all relative flex flex-col ${
                    isSelected ? 'border-primary-500 ring-2 ring-primary-500/40' : 'border-gray-200'
                  }`}
                >
                  {/* Select Checkbox */}
                  <div
                    className="absolute top-1.5 left-1.5 z-20"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelectMedia(item.id)}
                      className="h-4 w-4 rounded text-primary-600 focus:ring-primary-500 cursor-pointer shadow-xs bg-white/90 border-gray-300"
                    />
                  </div>

                  <div className="aspect-video bg-gray-100 relative overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.storage_path_public || item.thumbnail_path || ''}
                      alt={item.alt_text_kn || item.file_name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                    <span className="absolute top-1.5 left-7 bg-black/60 text-white text-[9px] px-1.5 py-0.5 rounded font-bold uppercase">
                      {item.media_type}
                    </span>
                    {isAdMedia(item) ? (
                      <span className="absolute top-1.5 right-1.5 bg-blue-600/90 text-white text-[9px] px-1.5 py-0.5 rounded font-bold uppercase shadow-xs">
                        AD
                      </span>
                    ) : (item as any).is_ai_generated ? (
                      <span className="absolute top-1.5 right-1.5 bg-purple-600/90 text-white text-[9px] px-1.5 py-0.5 rounded font-bold uppercase shadow-xs">
                        AI
                      </span>
                    ) : null}
                  </div>
                  <div className="p-2.5 flex-1 flex flex-col justify-between">
                    <div className="text-xs font-bold text-gray-800 truncate" title={item.file_name}>
                      {item.caption_kn || item.file_name}
                    </div>
                    <div className="text-[10px] text-gray-400 mt-1 flex items-center justify-between">
                      <span className="truncate max-w-[90px]">{item.credit || 'Vartha'}</span>
                      {item.width && item.height ? (
                        <span className="font-mono text-[9px] bg-gray-100 px-1 py-0.5 rounded text-gray-600 font-bold">
                          {item.width}×{item.height}
                        </span>
                      ) : (
                        <span>{new Date(item.created_at).toLocaleDateString()}</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        );
      })()}

      {/* Media Detail & Action Drawer/Modal */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-gray-100">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-gray-100">
              <h4 className="text-base font-bold text-gray-900 truncate max-w-xs">
                {selectedItem.caption_kn || selectedItem.file_name}
              </h4>
              <button
                onClick={() => setSelectedItem(null)}
                className="p-1 text-gray-400 hover:text-gray-700 rounded"
              >
                ✕
              </button>
            </div>

            <div className="aspect-video rounded-xl overflow-hidden bg-gray-100 mb-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={selectedItem.storage_path_public || selectedItem.thumbnail_path || ''}
                alt="Selected"
                className="w-full h-full object-contain"
              />
            </div>

            <div className="space-y-2 text-xs text-gray-600 mb-6 bg-gray-50 p-3.5 rounded-xl">
              <div><strong>ಕಡತ ಹೆಸರು / File:</strong> {selectedItem.file_name}</div>
              <div><strong>ಕೃಪೆ / Credit:</strong> {selectedItem.credit || '—'}</div>
              <div><strong>ಶೀರ್ಷಿಕೆ / Caption (KN):</strong> {selectedItem.caption_kn || '—'}</div>
              <div><strong>Alt Text:</strong> {selectedItem.alt_text_kn || '—'}</div>
              <div className="truncate"><strong>Public URL:</strong> {selectedItem.storage_path_public}</div>
              {(selectedItem as any).is_ai_generated && (
                <div className="mt-2 p-2 bg-purple-50 border border-purple-200 rounded-lg text-purple-900">
                  <span className="font-bold">✨ AI Generated Asset:</span> {(selectedItem as any).ai_prompt || 'Generated via AI Creative Studio'}
                </div>
              )}
            </div>


            <div className="flex justify-between items-center pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => handleDelete(selectedItem.id)}
                className="px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-lg transition-colors"
              >
                {locale === 'kn' ? 'ಅಳಿಸಿ' : 'Delete Asset'}
              </button>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditItem(selectedItem);
                    setSelectedItem(null);
                  }}
                  className="px-3.5 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-lg"
                >
                  {locale === 'kn' ? 'ವಿವರ ಸಂಪಾದಿಸಿ' : 'Edit Metadata'}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedItem(null)}
                  className="px-4 py-1.5 bg-primary-600 text-white text-xs font-bold rounded-lg"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Upload Modal */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-100">
            <h4 className="text-base font-bold text-gray-900 mb-3">
              {locale === 'kn' ? 'ಹೊಸ ಮೀಡಿಯಾ ಅಪ್‌ಲೋಡ್' : 'Upload Media Asset'}
            </h4>
            <form onSubmit={handleUpload} className="space-y-4">
              <div>
                <input
                  type="file"
                  accept="image/*,video/*,audio/*,.pdf"
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-primary-50 file:text-primary-700 hover:file:bg-primary-100"
                  required
                />
              </div>

              <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-2">
                <label className="block text-xs font-bold text-gray-700 uppercase">
                  {locale === 'kn' ? 'ಮಾಧ್ಯಮ ವರ್ಗೀಕರಣ (Asset Type)' : 'Asset Classification'}
                </label>
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-1.5 text-xs text-gray-700 cursor-pointer">
                    <input
                      type="radio"
                      name="uploadType"
                      checked={!uploadIsAd}
                      onChange={() => setUploadIsAd(false)}
                      className="text-primary-600 focus:ring-primary-500 cursor-pointer"
                    />
                    <span>{locale === 'kn' ? 'ಸುದ್ದಿ / ಸಂಪಾದಕೀಯ ಚಿತ್ರ (Editorial)' : 'Editorial Photo / Media'}</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-xs text-gray-700 cursor-pointer">
                    <input
                      type="radio"
                      name="uploadType"
                      data-testid="upload-type-ad"
                      checked={uploadIsAd}
                      onChange={() => {
                        setUploadIsAd(true);
                        if (!credit) setCredit('Advertisement');
                        if (!captionKn) setCaptionKn('ಜಾಹೀರಾತು ಕಲಾಕೃತಿ');
                      }}
                      className="text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <span>{locale === 'kn' ? 'ಜಾಹೀರಾತು ಬ್ಯಾನರ್ (Advertisement)' : 'Advertisement Creative'}</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {locale === 'kn' ? 'ಚಿತ್ರದ ಶೀರ್ಷಿಕೆ (Caption KN)' : 'Caption (Kannada)'}
                </label>
                <input
                  type="text"
                  value={captionKn}
                  onChange={(e) => setCaptionKn(e.target.value)}
                  placeholder="ಚಿತ್ರದ ವಿವರಣೆ..."
                  className="w-full p-2.5 text-xs border border-gray-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {locale === 'kn' ? 'ಚಿತ್ರ ಕೃಪೆ (Photographer / Source Credit)' : 'Photo Credit'}
                </label>
                <input
                  type="text"
                  value={credit}
                  onChange={(e) => setCredit(e.target.value)}
                  placeholder="e.g. ವಾರ್ತಾ / ವಿಶೇಷ ವರದಿಗಾರ"
                  className="w-full p-2.5 text-xs border border-gray-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Alt Text (for accessibility)
                </label>
                <input
                  type="text"
                  value={altTextKn}
                  onChange={(e) => setAltTextKn(e.target.value)}
                  placeholder="ದೃಷ್ಟಿಹೀನರಿಗೆ ಚಿತ್ರದ ವಿವರ..."
                  className="w-full p-2.5 text-xs border border-gray-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setUploadModalOpen(false)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!uploadFile || uploading}
                  className="px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors"
                >
                  {uploading ? 'Uploading...' : 'Upload Asset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Metadata Modal */}
      {editItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-100">
            <h4 className="text-base font-bold text-gray-900 mb-3">
              {locale === 'kn' ? 'ಮೀಡಿಯಾ ವಿವರಣೆ ಸಂಪಾದನೆ' : 'Edit Media Metadata'}
            </h4>
            <form onSubmit={handleSaveMetadata} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Caption (KN)
                </label>
                <input
                  type="text"
                  value={editItem.caption_kn || ''}
                  onChange={(e) => setEditItem({ ...editItem, caption_kn: e.target.value })}
                  className="w-full p-2.5 text-xs border border-gray-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Photo Credit
                </label>
                <input
                  type="text"
                  value={editItem.credit || ''}
                  onChange={(e) => setEditItem({ ...editItem, credit: e.target.value })}
                  className="w-full p-2.5 text-xs border border-gray-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Alt Text
                </label>
                <input
                  type="text"
                  value={editItem.alt_text_kn || ''}
                  onChange={(e) => setEditItem({ ...editItem, alt_text_kn: e.target.value })}
                  className="w-full p-2.5 text-xs border border-gray-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setEditItem(null)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-xs font-bold"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Floating Sticky Bulk Action Bar */}
      {selectedMediaIds.length > 0 && (
        <div className="fixed bottom-6 inset-x-0 z-40 flex justify-center px-4 pointer-events-none">
          <div className="bg-gray-900 text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-4 border border-gray-800 pointer-events-auto">
            <span className="text-xs font-bold text-gray-200">
              {selectedMediaIds.length} {locale === 'kn' ? 'ಮಾಧ್ಯಮಗಳು ಆಯ್ಕೆಯಾಗಿವೆ' : 'assets selected'}
            </span>
            <div className="h-4 w-px bg-gray-700" />
            <button
              type="button"
              onClick={clearSelection}
              className="text-xs text-gray-400 hover:text-white transition-colors"
            >
              {locale === 'kn' ? 'ಆಯ್ಕೆ ರದ್ದು' : 'Clear'}
            </button>
            <button
              type="button"
              onClick={openBulkDeleteConfirm}
              className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5 shadow-xs"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              <span>{locale === 'kn' ? 'ಆಯ್ಕೆಮಾಡಿದವುಗಳನ್ನು ಅಳಿಸಿ' : 'Delete Selected'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Bulk Delete Reference-Check & Confirmation Modal */}
      {bulkDeleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-100 my-8 space-y-4">
            <h4 className="text-base font-bold text-gray-900">
              {locale === 'kn' ? 'ಆಯ್ಕೆಮಾಡಿದ ಮೀಡಿಯಾ ಅಳಿಸುವಿಕೆ ಪರಿಶೀಲನೆ' : 'Bulk Media Deletion Check'}
            </h4>

            {checkingReferences ? (
              <div className="py-8 text-center text-xs text-gray-500">
                <div className="animate-spin h-6 w-6 border-2 border-primary-600 border-t-transparent rounded-full mx-auto mb-2" />
                <span>
                  {locale === 'kn'
                    ? 'ಪ್ರಕಟಿತ ಲೇಖನಗಳು ಮತ್ತು ಜಾಹೀರಾತುಗಳ ಉಲ್ಲೇಖಗಳನ್ನು ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ...'
                    : 'Verifying story and advertisement references...'}
                </span>
              </div>
            ) : referenceCheckResult ? (
              <div className="space-y-3 text-xs">
                {/* Protected items warning */}
                {Object.keys(referenceCheckResult.protectedMap).length > 0 && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-2 text-amber-900">
                    <div className="font-bold flex items-center gap-1.5">
                      <span>⚠️</span>
                      <span>
                        {locale === 'kn'
                          ? `${Object.keys(referenceCheckResult.protectedMap).length} ಕಡತಗಳು ಪ್ರಕಟಿತ ಲೇಖನ ಅಥವಾ ಸಕ್ರಿಯ ಜಾಹೀರಾತುಗಳಲ್ಲಿ ಬಳಕೆಯಲ್ಲಿದ್ದು, ಅಳಿಸಲಾಗುವುದಿಲ್ಲ:`
                          : `${Object.keys(referenceCheckResult.protectedMap).length} asset(s) are protected by published stories or active ads and will be skipped:`}
                      </span>
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-[11px] max-h-28 overflow-y-auto">
                      {Object.values(referenceCheckResult.protectedMap).map((p: any) => (
                        <li key={p.mediaId} className="truncate">
                          <strong>{p.fileName}</strong> — {locale === 'kn' ? p.reasonKn : p.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Deletable count info */}
                <div className="p-3 bg-gray-50 rounded-xl space-y-1 text-gray-700">
                  <p>
                    <strong>{referenceCheckResult.deletableIds.length}</strong>{' '}
                    {locale === 'kn'
                      ? 'ಮೀಡಿಯಾ ಕಡತಗಳು ಸುರಕ್ಷಿತವಾಗಿ ಅಳಿಸಲು ಲಭ್ಯವಿವೆ (ಸ್ಟೋರೇಜ್ ಮತ್ತು ಡೇಟಾಬೇಸ್‌ನಿಂದ ಶಾಶ್ವತವಾಗಿ ತೆಗೆದುಹಾಕಲಾಗುತ್ತದೆ).'
                      : 'asset(s) can be safely deleted (will be removed from storage and database).'}
                  </p>
                  {referenceCheckResult.deletableIds.length === 0 && (
                    <p className="text-red-600 font-semibold mt-1">
                      {locale === 'kn'
                        ? 'ಆಯ್ಕೆಮಾಡಿದ ಎಲ್ಲಾ ಕಡತಗಳು ಸಂರಕ್ಷಿತವಾಗಿವೆ. ಅಳಿಸಲು ಯಾವುದೇ ಕಡತಗಳು ಲಭ್ಯವಿಲ್ಲ.'
                        : 'All selected assets are protected. No assets can be deleted.'}
                    </p>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => {
                      setBulkDeleteModalOpen(false);
                      setReferenceCheckResult(null);
                    }}
                    className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold hover:bg-gray-50"
                  >
                    {locale === 'kn' ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    disabled={bulkDeleting || referenceCheckResult.deletableIds.length === 0}
                    onClick={handleConfirmBulkDelete}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors"
                  >
                    {bulkDeleting
                      ? locale === 'kn' ? 'ಅಳಿಸಲಾಗುತ್ತಿದೆ...' : 'Deleting...'
                      : locale === 'kn'
                      ? `${referenceCheckResult.deletableIds.length} ಕಡತಗಳನ್ನು ಅಳಿಸಿ`
                      : `Delete ${referenceCheckResult.deletableIds.length} Asset(s)`}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
