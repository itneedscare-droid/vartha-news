'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import {
  listAdminCategories,
  saveCategoryAction,
  toggleCategoryActiveAction,
  checkCategoryReferencesAction,
  bulkDeleteCategoriesAction,
  type CategoryReferenceCheckResult,
} from '@/lib/cms/categories';
import type { Category } from '@vartha/shared';

export default function CategoriesAdminPage() {
  const router = useRouter();
  const params = useParams();
  const locale = (params?.locale as string) || 'kn';
  const isKn = locale === 'kn';

  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  // Multi-select & bulk delete state
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [bulkDeleteModalOpen, setBulkDeleteModalOpen] = useState(false);
  const [checkingReferences, setCheckingReferences] = useState(false);
  const [referenceCheckResult, setReferenceCheckResult] = useState<CategoryReferenceCheckResult | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // Edit / Create modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editCat, setEditCat] = useState<Category | null>(null);
  const [nameKn, setNameKn] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [slug, setSlug] = useState('');
  const [sortOrder, setSortOrder] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadCategories();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadCategories() {
    setLoading(true);
    try {
      const data = await listAdminCategories();
      setCategories(data);
    } catch (err: any) {
      alert(isKn ? `ವರ್ಗಗಳನ್ನು ಲೋಡ್ ಮಾಡುವಾಗ ದೋಷ: ${err.message}` : `Error loading categories: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }

  function toggleSelectCategory(id: string) {
    setSelectedCategoryIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function toggleSelectAllCategories() {
    const allIds = categories.map((c) => c.id);
    const allSelected = allIds.length > 0 && allIds.every((id) => selectedCategoryIds.includes(id));
    if (allSelected) {
      setSelectedCategoryIds([]);
    } else {
      setSelectedCategoryIds(allIds);
    }
  }

  async function openBulkDeleteConfirm() {
    if (selectedCategoryIds.length === 0) return;
    setCheckingReferences(true);
    setBulkDeleteModalOpen(true);
    try {
      const res = await checkCategoryReferencesAction(selectedCategoryIds);
      setReferenceCheckResult(res);
    } catch (err: any) {
      alert(isKn ? `ಉಲ್ಲೇಖ ಪರಿಶೀಲನೆ ದೋಷ: ${err.message}` : `Reference check error: ${err.message}`);
      setBulkDeleteModalOpen(false);
    } finally {
      setCheckingReferences(false);
    }
  }

  async function handleConfirmBulkDelete() {
    if (selectedCategoryIds.length === 0) return;
    setBulkDeleting(true);
    try {
      const res = await bulkDeleteCategoriesAction(selectedCategoryIds, { forceArchiveReferenced: true });
      const msg = isKn
        ? `ವರ್ಗಗಳ ನಿರ್ವಹಣೆ ಪೂರ್ಣಗೊಂಡಿದೆ: ${res.deletedCount} ಶಾಶ್ವತವಾಗಿ ಅಳಿಸಲಾಗಿದೆ, ${res.archivedCount} ಸುರಕ್ಷಿತವಾಗಿ ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಲಾಗಿದೆ.`
        : `Categories processed: ${res.deletedCount} permanently deleted, ${res.archivedCount} safely deactivated.`;
      alert(msg);
      setSelectedCategoryIds([]);
      setBulkDeleteModalOpen(false);
      setReferenceCheckResult(null);
      await loadCategories();
      router.refresh();
    } catch (err: any) {
      alert(isKn ? `ಅಳಿಸುವಾಗ ದೋಷ: ${err.message}` : `Bulk delete error: ${err.message}`);
    } finally {
      setBulkDeleting(false);
    }
  }

  function openCreate() {
    setEditCat(null);
    setNameKn('');
    setNameEn('');
    setSlug('');
    setSortOrder(categories.length + 1);
    setModalOpen(true);
  }

  function openEdit(cat: Category) {
    setEditCat(cat);
    setNameKn(cat.name_kn);
    setNameEn(cat.name_en || '');
    setSlug(cat.slug);
    setSortOrder(cat.sort_order || 0);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!nameKn.trim()) return;

    setSaving(true);
    try {
      await saveCategoryAction({
        id: editCat?.id,
        name_kn: nameKn.trim(),
        name_en: nameEn.trim() || undefined,
        slug: slug.trim() || undefined,
        sort_order: sortOrder,
        is_active: editCat?.is_active ?? true,
      });

      setModalOpen(false);
      await loadCategories();
      router.refresh();
    } catch (err: any) {
      alert(isKn ? `ಉಳಿಸುವಾಗ ದೋಷ: ${err.message}` : `Save error: ${err.message}`);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(cat: Category) {
    try {
      await toggleCategoryActiveAction(cat.id, !cat.is_active);
      await loadCategories();
      router.refresh();
    } catch (err: any) {
      alert(isKn ? `ಸ್ಥಿತಿ ಬದಲಾವಣೆ ದೋಷ: ${err.message}` : `Status toggle error: ${err.message}`);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div>
          <h2 className="text-2xl font-black text-gray-900 tracking-tight">
            {isKn ? 'ಸುದ್ದಿ ವರ್ಗಗಳ ನಿರ್ವಹಣೆ (Categories)' : 'News Categories'}
          </h2>
          <p className="text-xs text-gray-500">
            {isKn
              ? 'ಕೊಡಗು ಪ್ರಾದೇಶಿಕ ವಿಭಾಗಗಳು, ರಾಜ್ಯ ಮತ್ತು ರಾಷ್ಟ್ರೀಯ ಸುದ್ದಿ ವರ್ಗಗಳು'
              : 'Manage regional, district, state, and national news sections'}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-bold rounded-xl transition-colors flex items-center gap-2 shadow-xs cursor-pointer"
        >
          <span>{isKn ? '+ ಹೊಸ ವರ್ಗ ಸೇರಿಸಿ' : '+ Add New Category'}</span>
        </button>
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs text-gray-400">
          {isKn ? 'ವರ್ಗಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ...' : 'Loading categories...'}
        </div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-xs">
          <table className="w-full text-left text-xs text-gray-600">
            <thead className="bg-gray-50 border-b border-gray-200 text-gray-700 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3 px-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={categories.length > 0 && categories.every((c) => selectedCategoryIds.includes(c.id))}
                    onChange={toggleSelectAllCategories}
                    className="h-3.5 w-3.5 rounded text-primary-600 focus:ring-primary-500 cursor-pointer"
                  />
                </th>
                <th className="py-3 px-4">{isKn ? 'ಕ್ರಮ ಸಂಖ್ಯೆ (Order)' : 'Sort Order'}</th>
                <th className="py-3 px-4">{isKn ? 'ಕನ್ನಡ ಹೆಸರು (Kannada Name)' : 'Kannada Name'}</th>
                <th className="py-3 px-4">{isKn ? 'English Name' : 'English Name'}</th>
                <th className="py-3 px-4">{isKn ? 'Slug' : 'Slug (URL)'}</th>
                <th className="py-3 px-4">{isKn ? 'ಸ್ಥಿತಿ (Status)' : 'Status'}</th>
                <th className="py-3 px-4 text-right">{isKn ? 'ಕ್ರಮಗಳು (Actions)' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {categories.map((cat) => {
                const isSelected = selectedCategoryIds.includes(cat.id);
                return (
                  <tr
                    key={cat.id}
                    className={`transition-colors ${
                      isSelected ? 'bg-primary-50/50 hover:bg-primary-50' : 'hover:bg-gray-50'
                    }`}
                  >
                    <td className="py-3 px-3 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectCategory(cat.id)}
                        className="h-3.5 w-3.5 rounded text-primary-600 focus:ring-primary-500 cursor-pointer"
                      />
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-gray-900">
                      {cat.sort_order}
                    </td>
                    <td className="py-3 px-4 font-bold text-gray-900 text-sm">
                      {cat.name_kn}
                    </td>
                    <td className="py-3 px-4 text-gray-700">{cat.name_en || '—'}</td>
                    <td className="py-3 px-4 font-mono text-gray-500">{cat.slug}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          cat.is_active
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-gray-100 text-gray-500'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${cat.is_active ? 'bg-emerald-500' : 'bg-gray-400'}`} />
                        <span>
                          {cat.is_active
                            ? isKn
                              ? 'ಸಕ್ರಿಯ'
                              : 'Active'
                            : isKn
                            ? 'ನಿಷ್ಕ್ರಿಯ'
                            : 'Inactive'}
                        </span>
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(cat)}
                          className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-md font-semibold text-[11px] cursor-pointer"
                        >
                          {isKn ? 'ಸಂಪಾದಿಸಿ' : 'Edit'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(cat)}
                          className={`px-2.5 py-1 rounded-md font-semibold text-[11px] cursor-pointer ${
                            cat.is_active
                              ? 'text-red-600 hover:bg-red-50'
                              : 'text-emerald-600 hover:bg-emerald-50'
                          }`}
                        >
                          {cat.is_active
                            ? isKn
                              ? 'ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಿ'
                              : 'Deactivate'
                            : isKn
                            ? 'ಸಕ್ರಿಯಗೊಳಿಸಿ'
                            : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-100">
            <h4 className="text-base font-bold text-gray-900 mb-3">
              {editCat
                ? isKn
                  ? 'ವರ್ಗ ಸಂಪಾದನೆ'
                  : 'Edit Category'
                : isKn
                ? 'ಹೊಸ ವರ್ಗ ಸೇರಿಸಿ'
                : 'Add New Category'}
            </h4>
            <form onSubmit={handleSave} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {isKn ? 'ಕನ್ನಡ ಹೆಸರು (Kannada Name) *' : 'Kannada Name *'}
                </label>
                <input
                  type="text"
                  value={nameKn}
                  onChange={(e) => setNameKn(e.target.value)}
                  placeholder="e.g. ಕೃಷಿ & ಕಾಫಿ"
                  className="w-full p-2.5 text-xs border border-gray-300 rounded-lg"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {isKn ? 'English Name' : 'English Name'}
                </label>
                <input
                  type="text"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  placeholder="e.g. Agriculture & Coffee"
                  className="w-full p-2.5 text-xs border border-gray-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {isKn ? 'Slug (English URL)' : 'Slug (URL)'}
                </label>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="agriculture-coffee"
                  className="w-full p-2.5 text-xs border border-gray-300 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {isKn ? 'ಕ್ರಮ ಸಂಖ್ಯೆ (Sort Order)' : 'Sort Order'}
                </label>
                <input
                  type="number"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(parseInt(e.target.value, 10) || 0)}
                  className="w-full p-2.5 text-xs border border-gray-300 rounded-lg font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold hover:bg-gray-50 cursor-pointer"
                >
                  {isKn ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  {saving
                    ? isKn
                      ? 'ಉಳಿಸಲಾಗುತ್ತಿದೆ...'
                      : 'Saving...'
                    : isKn
                    ? 'ವರ್ಗ ಉಳಿಸಿ'
                    : 'Save Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Floating Sticky Bulk Action Bar */}
      {selectedCategoryIds.length > 0 && (
        <div className="fixed bottom-6 inset-x-0 z-40 flex justify-center px-4 pointer-events-none">
          <div className="bg-gray-900 text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-4 border border-gray-800 pointer-events-auto">
            <span className="text-xs font-bold text-gray-200">
              {isKn
                ? `${selectedCategoryIds.length} ವರ್ಗಗಳು ಆಯ್ಕೆಯಾಗಿವೆ`
                : `${selectedCategoryIds.length} categories selected`}
            </span>
            <div className="h-4 w-px bg-gray-700" />
            <button
              type="button"
              onClick={() => setSelectedCategoryIds([])}
              className="text-xs text-gray-400 hover:text-white transition-colors cursor-pointer"
            >
              {isKn ? 'ಆಯ್ಕೆ ರದ್ದು' : 'Clear selection'}
            </button>
            <button
              type="button"
              onClick={openBulkDeleteConfirm}
              className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              <span>{isKn ? 'ಆಯ್ಕೆಮಾಡಿದ ವರ್ಗಗಳನ್ನು ನಿರ್ವಹಿಸಿ' : 'Manage Selected Categories'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Bulk Delete Reference-Check & Confirmation Modal */}
      {bulkDeleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-100 my-8 space-y-4">
            <h4 className="text-base font-bold text-gray-900">
              {isKn
                ? 'ಆಯ್ಕೆಮಾಡಿದ ಸುದ್ದಿ ವರ್ಗಗಳ ನಿರ್ವಹಣೆ / ಅಳಿಸುವಿಕೆ ಪರಿಶೀಲನೆ'
                : 'Manage / Delete Selected Categories'}
            </h4>

            {checkingReferences ? (
              <div className="py-8 text-center text-xs text-gray-500">
                <div className="animate-spin h-6 w-6 border-2 border-primary-600 border-t-transparent rounded-full mx-auto mb-2" />
                <span>
                  {isKn
                    ? 'ಸುದ್ದಿ ಲೇಖನಗಳ ಉಲ್ಲೇಖಗಳನ್ನು ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ...'
                    : 'Checking article references...'}
                </span>
              </div>
            ) : referenceCheckResult ? (
              <div className="space-y-3 text-xs">
                {referenceCheckResult.referencedCategories.length > 0 && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-2 text-amber-900">
                    <div className="font-bold flex items-center gap-1.5">
                      <span>⚠️</span>
                      <span>
                        {isKn
                          ? `${referenceCheckResult.referencedCategories.length} ವರ್ಗಗಳು ಪ್ರಕಟಿತ / ಕರಡು ಲೇಖನಗಳನ್ನು ಹೊಂದಿವೆ:`
                          : `${referenceCheckResult.referencedCategories.length} categories contain published or draft articles:`}
                      </span>
                    </div>
                    <p className="text-[11px] text-amber-800">
                      {isKn
                        ? 'ಐತಿಹಾಸಿಕ ಸುದ್ದಿ ಲಿಂಕ್‌ಗಳು, SEO ಮತ್ತು URL ಗಳು ಮುರಿಯದಂತೆ ಇವುಗಳನ್ನು ಶಾಶ್ವತವಾಗಿ ಅಳಿಸುವ ಬದಲು ಸುರಕ್ಷಿತವಾಗಿ ನಿಷ್ಕ್ರಿಯ (Archive) ಮಾಡಲಾಗುತ್ತದೆ.'
                        : 'To prevent broken article links, SEO, and URLs, these categories will be safely deactivated (archived) rather than permanently deleted.'}
                    </p>
                    <ul className="list-disc list-inside space-y-1 text-[11px] max-h-28 overflow-y-auto font-medium">
                      {referenceCheckResult.referencedCategories.map((rc) => (
                        <li key={rc.categoryId} className="truncate">
                          <strong>{rc.categoryNameKn || rc.categoryId}</strong>{' '}
                          ({rc.articleCount} {isKn ? 'ಲೇಖನಗಳು' : 'articles'})
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {referenceCheckResult.unreferencedCategoryIds.length > 0 && (
                  <div className="p-3 bg-gray-50 rounded-xl space-y-1 text-gray-700">
                    <p>
                      {isKn ? (
                        <>
                          <strong>{referenceCheckResult.unreferencedCategoryIds.length}</strong> ವರ್ಗಗಳು ಯಾವುದೇ ಲೇಖನಗಳನ್ನು ಹೊಂದಿಲ್ಲ ಮತ್ತು ಶಾಶ್ವತವಾಗಿ ಅಳಿಸಲ್ಪಡುತ್ತವೆ.
                        </>
                      ) : (
                        <>
                          <strong>{referenceCheckResult.unreferencedCategoryIds.length}</strong> categories have no articles and will be permanently deleted.
                        </>
                      )}
                    </p>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => {
                      setBulkDeleteModalOpen(false);
                      setReferenceCheckResult(null);
                    }}
                    className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold hover:bg-gray-50 cursor-pointer"
                  >
                    {isKn ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    disabled={bulkDeleting}
                    onClick={handleConfirmBulkDelete}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
                  >
                    {bulkDeleting
                      ? isKn
                        ? 'ಪ್ರಕ್ರಿಯೆಗೊಳಿಸಲಾಗುತ್ತಿದೆ...'
                        : 'Processing...'
                      : isKn
                      ? 'ದೃಢೀಕರಿಸಿ ಮತ್ತು ಮುಂದುವರಿಯಿರಿ'
                      : 'Confirm & Proceed'}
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
