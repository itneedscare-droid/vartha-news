'use client';

import React, { useState, useEffect } from 'react';
import { getAdminSiteSettings, updateSiteSettingAction } from '@/lib/cms/settings';

export default function SettingsAdminPage() {
  const [settings, setSettings] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Form fields
  const [logoUrl, setLogoUrl] = useState('');
  const [siteNameKn, setSiteNameKn] = useState('');
  const [siteNameEn, setSiteNameEn] = useState('');
  const [taglineKn, setTaglineKn] = useState('');
  const [taglineEn, setTaglineEn] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#1a365d');
  const [copyrightKn, setCopyrightKn] = useState('');
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    loadSettings();
  }, []);

  async function loadSettings() {
    setLoading(true);
    try {
      const data = await getAdminSiteSettings();
      setSettings(data);
      setLogoUrl(String(data.logo_url || ''));
      setSiteNameKn(String(data.site_name_kn || 'ವಾರ್ತಾ'));
      setSiteNameEn(String(data.site_name_en || 'Vartha'));
      setTaglineKn(String(data.site_tagline_kn || 'ಕೊಡಗಿನ ಧ್ವನಿ'));
      setTaglineEn(String(data.site_tagline_en || 'The Voice of Kodagu'));
      setPrimaryColor(String(data.primary_color || '#1a365d'));
      setCopyrightKn(String(data.copyright_text_kn || '© 2026 ವಾರ್ತಾ'));
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: `Settings load error: ${err.message}` });
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setStatusMessage(null);

    // Validate primary color hex format
    if (!/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(primaryColor.trim())) {
      setStatusMessage({
        type: 'error',
        text: 'ಅಮಾನ್ಯ ಬಣ್ಣದ ಕೋಡ್. ದಯವಿಟ್ಟು ಮಾನ್ಯವಾದ Hex ಕೋಡ್ ನಮೂದಿಸಿ (ಉದಾ: #1a365d)',
      });
      return;
    }

    setSaving(true);
    try {
      await Promise.all([
        updateSiteSettingAction('logo_url', logoUrl.trim()),
        updateSiteSettingAction('site_name_kn', siteNameKn.trim()),
        updateSiteSettingAction('site_name_en', siteNameEn.trim()),
        updateSiteSettingAction('site_tagline_kn', taglineKn.trim()),
        updateSiteSettingAction('site_tagline_en', taglineEn.trim()),
        updateSiteSettingAction('primary_color', primaryColor.trim()),
        updateSiteSettingAction('copyright_text_kn', copyrightKn.trim()),
      ]);
      setStatusMessage({
        type: 'success',
        text: 'ಸಂಪಾದಕೀಯ ಬ್ರ್ಯಾಂಡಿಂಗ್ ಸೆಟ್ಟಿಂಗ್ಸ್ ಯಶಸ್ವಿಯಾಗಿ ಉಳಿಸಲಾಗಿದೆ ಮತ್ತು ಅನ್ವಯಿಸಲಾಗಿದೆ (Settings Saved & Revalidated)',
      });
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: `Save error: ${err.message}` });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="pb-4 border-b border-gray-200">
        <h2 className="text-2xl font-black text-gray-900 tracking-tight">
          ಸಂಪಾದಕೀಯ & ಬ್ರ್ಯಾಂಡಿಂಗ್ ಸೆಟ್ಟಿಂಗ್ಸ್ (Settings)
        </h2>
        <p className="text-xs text-gray-500">
          ಕೇಂದ್ರೀಕೃತ ಬ್ರ್ಯಾಂಡ್ ಸಂರಚನೆ (Centralized Branding Configuration)
        </p>
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs text-gray-400">Loading settings...</div>
      ) : (
        <form onSubmit={handleSaveSettings} className="bg-white p-6 sm:p-8 rounded-2xl border border-gray-200 shadow-xs space-y-5">
          {statusMessage && (
            <div
              className={`p-4 rounded-xl text-xs font-semibold border ${
                statusMessage.type === 'success'
                  ? 'bg-green-50 text-green-800 border-green-200'
                  : 'bg-red-50 text-red-800 border-red-200'
              }`}
            >
              {statusMessage.text}
            </div>
          )}

          {/* Logo URL and Preview */}
          <div className="p-4 bg-gray-50 rounded-xl border border-gray-200">
            <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
              ವೆಬ್‌ಸೈಟ್ ಲೋಗೋ URL (Website Logo URL)
            </label>
            <div className="flex flex-col sm:flex-row items-center gap-4 mt-2">
              <input
                type="url"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="https://... (PNG/SVG/WebP logo image URL)"
                className="w-full p-2.5 text-sm border border-gray-300 rounded-xl font-mono text-xs"
              />
              <div className="h-12 w-32 shrink-0 bg-white border border-gray-300 rounded-lg flex items-center justify-center p-1 overflow-hidden">
                {logoUrl.trim() ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoUrl.trim()}
                    alt="Logo Preview"
                    className="max-h-full max-w-full object-contain"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                ) : (
                  <span className="text-[10px] text-gray-400 font-bold uppercase">No Logo</span>
                )}
              </div>
            </div>
            <p className="text-[11px] text-gray-400 mt-1">
              ಲೋಗೋ URL ಹೊಂದಿಸಿದ್ದರೆ ಹೆಡರ್‌ನಲ್ಲಿ ಚಿತ್ರ ಪ್ರದರ್ಶಿತವಾಗುತ್ತದೆ. ಇಲ್ಲದಿದ್ದರೆ ಪಠ್ಯ ಶೀರ್ಷಿಕೆ ಗೋಚರಿಸುತ್ತದೆ.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                ಸಂಸ್ಥೆಯ ಹೆಸರು (Kannada Name)
              </label>
              <input
                type="text"
                value={siteNameKn}
                onChange={(e) => setSiteNameKn(e.target.value)}
                className="w-full p-2.5 text-sm border border-gray-300 rounded-xl"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                English Brand Name
              </label>
              <input
                type="text"
                value={siteNameEn}
                onChange={(e) => setSiteNameEn(e.target.value)}
                className="w-full p-2.5 text-sm border border-gray-300 rounded-xl"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                ಧ್ಯೇಯವಾಕ್ಯ (Tagline Kannada)
              </label>
              <input
                type="text"
                value={taglineKn}
                onChange={(e) => setTaglineKn(e.target.value)}
                className="w-full p-2.5 text-sm border border-gray-300 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                English Tagline
              </label>
              <input
                type="text"
                value={taglineEn}
                onChange={(e) => setTaglineEn(e.target.value)}
                className="w-full p-2.5 text-sm border border-gray-300 rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                ಪ್ರಾಥಮಿಕ ಬಣ್ಣ (Primary Theme Color)
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="w-10 h-10 rounded-lg cursor-pointer border border-gray-300"
                />
                <input
                  type="text"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="w-32 p-2 border border-gray-300 rounded-lg font-mono text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                ಕೃತಿಸ್ವಾಮ್ಯ ಪಠ್ಯ (Copyright Notice)
              </label>
              <input
                type="text"
                value={copyrightKn}
                onChange={(e) => setCopyrightKn(e.target.value)}
                className="w-full p-2.5 text-sm border border-gray-300 rounded-xl"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-gray-100 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 bg-primary-600 hover:bg-primary-700 text-white font-bold text-xs rounded-xl transition-colors shadow-xs disabled:opacity-50"
            >
              {saving ? 'ಉಳಿಸಲಾಗುತ್ತಿದೆ...' : 'Save Settings'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
