'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  listAdminCategories,
  saveCategoryAction,
  toggleCategoryActiveAction,
} from '@/lib/cms/categories';
import type { Category } from '@vartha/shared';

export default function CategoriesAdminPage() {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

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
  }, []);

  async function loadCategories() {
    setLoading(true);
    try {
      const data = await listAdminCategories();
      setCategories(data);
    } catch (err: any) {
      alert(`Error loading categories: ${err.message}`);
    } finally {
      setLoading(false);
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
      alert(`Save error: ${err.message}`);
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
      alert(`Status toggle error: ${err.message}`);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div>
          <h2 className="text-2xl font-black text-gray-900 tracking-tight">
            ಸುದ್ದಿ ವರ್ಗಗಳ ನಿರ್ವಹಣೆ (Categories)
          </h2>
          <p className="text-xs text-gray-500">
            ಕೊಡಗು ಪ್ರಾದೇಶಿಕ ವಿಭಾಗಗಳು, ರಾಜ್ಯ ಮತ್ತು ರಾಷ್ಟ್ರೀಯ ಸುದ್ದಿ ವರ್ಗಗಳು
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-bold rounded-xl transition-colors flex items-center gap-2 shadow-xs"
        >
          <span>+ ಹೊಸ ವರ್ಗ ಸೇರಿಸಿ</span>
        </button>
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs text-gray-400">Loading categories...</div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-xs">
          <table className="w-full text-left text-xs text-gray-600">
            <thead className="bg-gray-50 border-b border-gray-200 text-gray-700 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3 px-4">ಕ್ರಮ ಸಂಖ್ಯೆ (Order)</th>
                <th className="py-3 px-4">ಕನ್ನಡ ಹೆಸರು (Kannada Name)</th>
                <th className="py-3 px-4">English Name</th>
                <th className="py-3 px-4">Slug</th>
                <th className="py-3 px-4">ಸ್ಥಿತಿ (Status)</th>
                <th className="py-3 px-4 text-right">ಕ್ರಮಗಳು (Actions)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {categories.map((cat) => (
                <tr key={cat.id} className="hover:bg-gray-50 transition-colors">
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
                      <span>{cat.is_active ? 'ಸಕ್ರಿಯ' : 'ನಿಷ್ಕ್ರಿಯ'}</span>
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => openEdit(cat)}
                        className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-md font-semibold text-[11px]"
                      >
                        ಸಂಪಾದಿಸಿ
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(cat)}
                        className={`px-2.5 py-1 rounded-md font-semibold text-[11px] ${
                          cat.is_active
                            ? 'text-red-600 hover:bg-red-50'
                            : 'text-emerald-600 hover:bg-emerald-50'
                        }`}
                      >
                        {cat.is_active ? 'ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಿ' : 'ಸಕ್ರಿಯಗೊಳಿಸಿ'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-100">
            <h4 className="text-base font-bold text-gray-900 mb-3">
              {editCat ? 'ವರ್ಗ ಸಂಪಾದನೆ' : 'ಹೊಸ ವರ್ಗ ಸೇರಿಸಿ'}
            </h4>
            <form onSubmit={handleSave} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  ಕನ್ನಡ ಹೆಸರು (Kannada Name) *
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
                  English Name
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
                  Slug (English URL)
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
                  ಕ್ರಮ ಸಂಖ್ಯೆ (Sort Order)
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
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold"
                >
                  {saving ? 'ಉಳಿಸಲಾಗುತ್ತಿದೆ...' : 'Save Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
