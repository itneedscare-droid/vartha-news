'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { getAdminSiteSettings, updateSiteSettingAction } from '@/lib/cms/settings';
import { LOGO_DIMENSIONS } from '@vartha/shared';
import { LogoUploadSection } from '@/components/admin/settings/LogoUploadSection';

export default function SettingsAdminPage() {
  const params = useParams();
  const locale = (params?.locale as string) || 'kn';
  const isKn = locale === 'kn';

  const [settings, setSettings] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Form fields
  const [logoUrl, setLogoUrl] = useState('');
  const [logoMobileUrl, setLogoMobileUrl] = useState('');
  const [siteNameKn, setSiteNameKn] = useState('');
  const [siteNameEn, setSiteNameEn] = useState('');
  const [taglineKn, setTaglineKn] = useState('');
  const [taglineEn, setTaglineEn] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#1a365d');
  const [copyrightKn, setCopyrightKn] = useState('');
  const [copyrightEn, setCopyrightEn] = useState('');
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    loadSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadSettings() {
    setLoading(true);
    try {
      const data = await getAdminSiteSettings();
      setSettings(data);
      setLogoUrl(typeof data.logo_url === 'string' ? data.logo_url : '');
      setLogoMobileUrl(typeof data.logo_mobile_url === 'string' ? data.logo_mobile_url : '');
      setSiteNameKn(data.site_name_kn !== undefined ? String(data.site_name_kn) : 'ವಾರ್ತಾ');
      setSiteNameEn(data.site_name_en !== undefined ? String(data.site_name_en) : 'Vartha');
      setTaglineKn(data.site_tagline_kn !== undefined ? String(data.site_tagline_kn) : 'ಕೊಡಗಿನ ಧ್ವನಿ');
      setTaglineEn(data.site_tagline_en !== undefined ? String(data.site_tagline_en) : 'The Voice of Kodagu');
      setPrimaryColor(typeof data.primary_color === 'string' && data.primary_color ? data.primary_color : '#1a365d');
      setCopyrightKn(data.copyright_text_kn !== undefined ? String(data.copyright_text_kn) : '© 2026 ವಾರ್ತಾ');
      setCopyrightEn(data.copyright_text_en !== undefined ? String(data.copyright_text_en) : '© 2026 Vartha');
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: isKn ? `ಸೆಟ್ಟಿಂಗ್ಸ್ ಲೋಡ್ ದೋಷ: ${err.message}` : `Settings load error: ${err.message}`,
      });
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
        text: isKn
          ? 'ಅಮಾನ್ಯ ಬಣ್ಣದ ಕೋಡ್. ದಯವಿಟ್ಟು ಮಾನ್ಯವಾದ Hex ಕೋಡ್ ನಮೂದಿಸಿ (ಉದಾ: #1a365d)'
          : 'Invalid color code. Please enter a valid Hex code (e.g. #1a365d)',
      });
      return;
    }

    setSaving(true);
    try {
      await Promise.all([
        updateSiteSettingAction('logo_url', logoUrl.trim()),
        updateSiteSettingAction('logo_mobile_url', logoMobileUrl.trim()),
        updateSiteSettingAction('site_name_kn', siteNameKn.trim()),
        updateSiteSettingAction('site_name_en', siteNameEn.trim()),
        updateSiteSettingAction('site_tagline_kn', taglineKn.trim()),
        updateSiteSettingAction('site_tagline_en', taglineEn.trim()),
        updateSiteSettingAction('primary_color', primaryColor.trim()),
        updateSiteSettingAction('copyright_text_kn', copyrightKn.trim()),
        updateSiteSettingAction('copyright_text_en', copyrightEn.trim()),
      ]);
      setStatusMessage({
        type: 'success',
        text: isKn
          ? 'ಸಂಪಾದಕೀಯ ಬ್ರ್ಯಾಂಡಿಂಗ್ ಸೆಟ್ಟಿಂಗ್ಸ್ ಯಶಸ್ವಿಯಾಗಿ ಉಳಿಸಲಾಗಿದೆ ಮತ್ತು ಅನ್ವಯಿಸಲಾಗಿದೆ'
          : 'Editorial branding settings successfully saved and revalidated.',
      });
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: isKn ? `ಉಳಿಸುವಾಗ ದೋಷ: ${err.message}` : `Save error: ${err.message}`,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="pb-4 border-b border-gray-200">
        <h2 className="text-2xl font-black text-gray-900 tracking-tight">
          {isKn ? 'ಸಂಪಾದಕೀಯ & ಬ್ರ್ಯಾಂಡಿಂಗ್ ಸೆಟ್ಟಿಂಗ್ಸ್ (Settings)' : 'Editorial & Branding Settings'}
        </h2>
        <p className="text-xs text-gray-500">
          {isKn
            ? 'ಕೇಂದ್ರೀಕೃತ ಬ್ರ್ಯಾಂಡ್ ಸಂರಚನೆ (Centralized Branding Configuration)'
            : 'Centralized brand identity and masthead configuration'}
        </p>
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs text-gray-400">
          {isKn ? 'ಸೆಟ್ಟಿಂಗ್ಸ್ ಲೋಡ್ ಆಗುತ್ತಿದೆ...' : 'Loading settings...'}
        </div>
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

          {/* Masthead Branding Logos: Desktop and Mobile with Central Dimension Specs */}
          <div className="space-y-4">
            <LogoUploadSection
              label={isKn ? 'ಡೆಸ್ಕ್‌ಟಾಪ್ ಲೋಗೋ (Desktop Logo)' : 'Desktop Logo'}
              dimensionSpec={LOGO_DIMENSIONS.DESKTOP}
              value={logoUrl}
              onChange={setLogoUrl}
              locale={locale}
              testIdPrefix="desktop-logo"
            />

            <LogoUploadSection
              label={isKn ? 'ಮೊಬೈಲ್ ಲೋಗೋ (Mobile Logo)' : 'Mobile Logo'}
              dimensionSpec={LOGO_DIMENSIONS.MOBILE}
              value={logoMobileUrl}
              onChange={setLogoMobileUrl}
              locale={locale}
              testIdPrefix="mobile-logo"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                {isKn ? 'ಸಂಸ್ಥೆಯ ಹೆಸರು (ಕನ್ನಡ)' : 'Brand Name (Kannada)'}
              </label>
              <input
                type="text"
                value={siteNameKn}
                onChange={(e) => setSiteNameKn(e.target.value)}
                placeholder={isKn ? 'ಉದಾ: ವಾರ್ತಾ' : 'e.g. ವಾರ್ತಾ'}
                className="w-full p-2.5 text-sm border border-gray-300 rounded-xl"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                {isKn ? 'ಸಂಸ್ಥೆಯ ಹೆಸರು (English)' : 'Brand Name (English)'}
              </label>
              <input
                type="text"
                value={siteNameEn}
                onChange={(e) => setSiteNameEn(e.target.value)}
                placeholder="e.g. Vartha"
                className="w-full p-2.5 text-sm border border-gray-300 rounded-xl"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                {isKn ? 'ಧ್ಯೇಯವಾಕ್ಯ (ಕನ್ನಡ)' : 'Tagline (Kannada)'}
              </label>
              <input
                type="text"
                value={taglineKn}
                onChange={(e) => setTaglineKn(e.target.value)}
                placeholder={isKn ? 'ಉದಾ: ಕೊಡಗಿನ ಧ್ವನಿ' : 'e.g. ಕೊಡಗಿನ ಧ್ವನಿ'}
                className="w-full p-2.5 text-sm border border-gray-300 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                {isKn ? 'ಧ್ಯೇಯವಾಕ್ಯ (English)' : 'Tagline (English)'}
              </label>
              <input
                type="text"
                value={taglineEn}
                onChange={(e) => setTaglineEn(e.target.value)}
                placeholder="e.g. The Voice of Kodagu"
                className="w-full p-2.5 text-sm border border-gray-300 rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                {isKn ? 'ಪ್ರಾಥಮಿಕ ಬಣ್ಣ (Primary Theme Color)' : 'Primary Theme Color'}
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
                {isKn ? 'ಕೃತಿಸ್ವಾಮ್ಯ ಪಠ್ಯ (ಕನ್ನಡ)' : 'Copyright Notice (Kannada)'}
              </label>
              <input
                type="text"
                value={copyrightKn}
                onChange={(e) => setCopyrightKn(e.target.value)}
                placeholder={isKn ? 'ಉದಾ: © 2026 ವಾರ್ತಾ' : 'e.g. © 2026 ವಾರ್ತಾ'}
                className="w-full p-2.5 text-sm border border-gray-300 rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                {isKn ? 'ಕೃತಿಸ್ವಾಮ್ಯ ಪಠ್ಯ (English)' : 'Copyright Notice (English)'}
              </label>
              <input
                type="text"
                value={copyrightEn}
                onChange={(e) => setCopyrightEn(e.target.value)}
                placeholder="e.g. © 2026 Vartha"
                className="w-full p-2.5 text-sm border border-gray-300 rounded-xl"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-gray-100 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 bg-primary hover:opacity-90 text-white font-bold text-xs rounded-xl transition-opacity shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {saving
                ? isKn
                  ? 'ಉಳಿಸಲಾಗುತ್ತಿದೆ...'
                  : 'Saving...'
                : isKn
                ? 'ಸೆಟ್ಟಿಂಗ್ಸ್ ಉಳಿಸಿ'
                : 'Save Settings'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
