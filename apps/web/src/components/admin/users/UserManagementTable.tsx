'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  inviteStaffUserAction,
  updateUserRoleAction,
  toggleUserActiveAction,
} from '@/lib/cms/users';
import {
  ROLES,
  ROLE_LABELS,
  type Role,
  type Profile,
} from '@vartha/shared';

interface UserManagementTableProps {
  users: Profile[];
  currentUserId: string;
  locale?: string;
}

export function UserManagementTable({
  users,
  currentUserId,
  locale = 'kn',
}: UserManagementTableProps) {
  const router = useRouter();
  const [userList, setUserList] = useState<Profile[]>(users);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [inviteModalOpen, setInviteModalOpen] = useState(false);

  // Invite state
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [selectedRole, setSelectedRole] = useState<Role>(ROLES.REPORTER);
  const [phone, setPhone] = useState('');
  const [inviting, setInviting] = useState(false);

  // Role change modal
  const [roleModalUser, setRoleModalUser] = useState<Profile | null>(null);
  const [newRole, setNewRole] = useState<Role>(ROLES.REPORTER);
  const [changingRole, setChangingRole] = useState(false);

  async function handleInviteUser(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !fullName.trim()) return;

    setInviting(true);
    try {
      await inviteStaffUserAction({
        email: email.trim(),
        fullName: fullName.trim(),
        role: selectedRole,
        phone: phone.trim() || undefined,
      });

      alert(locale === 'kn' ? 'ಸಿಬ್ಬಂದಿ ಆಹ್ವಾನವನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಕಳುಹಿಸಲಾಗಿದೆ' : 'Staff invitation sent');
      setInviteModalOpen(false);
      setEmail('');
      setFullName('');
      setPhone('');
      router.refresh();
    } catch (err: any) {
      alert(`Invitation error: ${err.message}`);
    } finally {
      setInviting(false);
    }
  }

  async function handleConfirmRoleChange() {
    if (!roleModalUser) return;
    setChangingRole(true);
    try {
      await updateUserRoleAction(roleModalUser.id, newRole);
      alert(locale === 'kn' ? 'ಪಾತ್ರವನ್ನು ಯಶಸ್ವಿಯಾಗಿ ನವೀಕರಿಸಲಾಗಿದೆ' : 'Role updated successfully');
      setRoleModalUser(null);
      router.refresh();
    } catch (err: any) {
      alert(`Role change error: ${err.message}`);
    } finally {
      setChangingRole(false);
    }
  }

  async function handleToggleActive(user: Profile) {
    if (user.id === currentUserId && user.is_active) {
      alert(locale === 'kn' ? 'ನಿಮ್ಮ ಸ್ವಂತ ಖಾತೆಯನ್ನು ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ' : 'You cannot deactivate your own account');
      return;
    }

    const actionText = user.is_active
      ? locale === 'kn' ? 'ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಲು ಬಯಸುವಿರಾ?' : 'Deactivate this staff account?'
      : locale === 'kn' ? 'ಸಕ್ರಿಯಗೊಳಿಸಲು ಬಯಸುವಿರಾ?' : 'Activate this staff account?';

    if (!confirm(actionText)) return;

    try {
      await toggleUserActiveAction(user.id, !user.is_active);
      setUserList(
        userList.map((u) => (u.id === user.id ? { ...u, is_active: !u.is_active } : u))
      );
      router.refresh();
    } catch (err: any) {
      alert(`Status update error: ${err.message}`);
    }
  }

  const filtered = userList.filter((u) => {
    const matchesSearch =
      u.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.email.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRole = roleFilter === 'all' || u.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  return (
    <div className="space-y-6">
      {/* Top action header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div>
          <h3 className="text-xl font-bold text-gray-900">
            {locale === 'kn' ? 'ವರದಿಗಾರರು & ಸಂಪಾದಕೀಯ ಸಿಬ್ಬಂದಿ ನಿರ್ವಹಣೆ' : 'Editorial Staff Management'}
          </h3>
          <p className="text-xs text-gray-500">
            {locale === 'kn'
              ? 'ಆಹ್ವಾನ-ಮಾತ್ರ ನೋಂದಣಿ ನೀತಿ: ಹೊಸ ಖಾತೆಗಳನ್ನು ಮುಖ್ಯ ಸಂಪಾದಕರು ಮಾತ್ರ ರಚಿಸಬಹುದು.'
              : 'Invite-Only Staff Policy: New staff accounts can only be provisioned by Chief Editor.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setInviteModalOpen(true)}
          className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-bold rounded-xl transition-colors flex items-center gap-2 shadow-xs"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
          </svg>
          <span>{locale === 'kn' ? 'ಹೊಸ ಸಿಬ್ಬಂದಿ ಆಹ್ವಾನಿಸಿ' : 'Invite Staff Member'}</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={locale === 'kn' ? 'ಹೆಸರು ಅಥವಾ ಇಮೇಲ್ ಹುಡುಕಿ...' : 'Search staff by name or email...'}
            className="w-full pl-9 pr-4 py-2 text-xs border border-gray-300 rounded-lg focus:ring-primary-500"
          />
          <svg className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>

        <div className="flex items-center gap-2 text-xs w-full sm:w-auto">
          <span className="text-gray-500 font-medium">{locale === 'kn' ? 'ಪಾತ್ರ:' : 'Role:'}</span>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="p-2 border border-gray-300 rounded-lg text-xs bg-white"
          >
            <option value="all">{locale === 'kn' ? 'ಎಲ್ಲಾ ಪಾತ್ರಗಳು' : 'All Roles'}</option>
            <option value="reporter">{ROLE_LABELS.reporter[locale === 'kn' ? 'kn' : 'en']}</option>
            <option value="editor">{ROLE_LABELS.editor[locale === 'kn' ? 'kn' : 'en']}</option>
            <option value="chief_editor">{ROLE_LABELS.chief_editor[locale === 'kn' ? 'kn' : 'en']}</option>
          </select>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-gray-600">
            <thead className="bg-gray-50 border-b border-gray-200 text-gray-700 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3 px-4">ಸಿಬ್ಬಂದಿ ವಿವರ (Staff Member)</th>
                <th className="py-3 px-4">ಕಾರ್ಯವ್ಯಾಪ್ತಿ (Role)</th>
                <th className="py-3 px-4">ಸ್ಥಿತಿ (Status)</th>
                <th className="py-3 px-4">ಸೇರ್ಪಡೆ (Joined)</th>
                <th className="py-3 px-4 text-right">ಕ್ರಮಗಳು (Actions)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((u) => {
                const isSelf = u.id === currentUserId;
                return (
                  <tr key={u.id} className="hover:bg-gray-50 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary-100 text-primary-700 font-bold flex items-center justify-center text-xs">
                          {(u.display_name_kn || u.full_name || 'U').charAt(0)}
                        </div>
                        <div>
                          <div className="font-bold text-gray-900 text-sm">
                            {u.display_name_kn || u.full_name}
                            {isSelf && (
                              <span className="ml-2 text-[10px] bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded">
                                You
                              </span>
                            )}
                          </div>
                          <div className="text-gray-400 text-[11px]">{u.email}</div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider ${
                          u.role === ROLES.CHIEF_EDITOR
                            ? 'bg-accent-100 text-accent-800'
                            : u.role === ROLES.EDITOR
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {ROLE_LABELS[u.role as Role]?.[locale === 'kn' ? 'kn' : 'en'] || u.role}
                      </span>
                    </td>

                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          u.is_active
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-gray-100 text-gray-500'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${u.is_active ? 'bg-emerald-500' : 'bg-gray-400'}`} />
                        <span>{u.is_active ? (locale === 'kn' ? 'ಸಕ್ರಿಯ' : 'Active') : (locale === 'kn' ? 'ನಿಷ್ಕ್ರಿಯ' : 'Inactive')}</span>
                      </span>
                    </td>

                    <td className="py-3 px-4 text-gray-500">
                      {new Date(u.created_at).toLocaleDateString()}
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {/* Change role button */}
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => {
                              setRoleModalUser(u);
                              setNewRole(u.role as Role);
                            }}
                            className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-md font-semibold text-[11px] transition-colors"
                          >
                            {locale === 'kn' ? 'ಪಾತ್ರ ಬದಲಿಸಿ' : 'Change Role'}
                          </button>
                        )}

                        {/* Toggle active button */}
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => handleToggleActive(u)}
                            className={`px-2.5 py-1 rounded-md font-semibold text-[11px] transition-colors ${
                              u.is_active
                                ? 'bg-red-50 hover:bg-red-100 text-red-700'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {u.is_active
                              ? locale === 'kn' ? 'ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಿ' : 'Deactivate'
                              : locale === 'kn' ? 'ಸಕ್ರಿಯಗೊಳಿಸಿ' : 'Activate'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Invite Modal */}
      {inviteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-100">
            <h4 className="text-base font-bold text-gray-900 mb-1">
              {locale === 'kn' ? 'ಹೊಸ ಸಂಪಾದಕೀಯ ಸಿಬ್ಬಂದಿ ಆಹ್ವಾನಿಸಿ' : 'Invite Staff Member'}
            </h4>
            <p className="text-xs text-gray-500 mb-4">
              {locale === 'kn'
                ? 'ಆಹ್ವಾನಿತರಿಗೆ ಇಮೇಲ್ ಕಳುಹಿಸಲಾಗುತ್ತದೆ. ಅವರು ನಿಗದಿಪಡಿಸಿದ ಪಾತ್ರವನ್ನು ಮಾತ್ರ ಪಡೆಯುತ್ತಾರೆ.'
                : 'Account will be provisioned directly with the specified editorial tier.'}
            </p>

            <form onSubmit={handleInviteUser} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="reporter@vartha.news"
                  className="w-full p-2.5 text-xs border border-gray-300 rounded-lg"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="ಪೂರ್ಣ ಹೆಸರು (Full Name)"
                  className="w-full p-2.5 text-xs border border-gray-300 rounded-lg"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Editorial Role *
                </label>
                <select
                  value={selectedRole}
                  onChange={(e) => setSelectedRole(e.target.value as Role)}
                  className="w-full p-2.5 text-xs bg-gray-50 border border-gray-300 rounded-lg"
                >
                  <option value={ROLES.REPORTER}>LEVEL 1 — REPORTER (ವರದಿಗಾರ)</option>
                  <option value={ROLES.EDITOR}>LEVEL 2 — SENIOR REPORTER / EDITOR (ಸಂಪಾದಕ)</option>
                  <option value={ROLES.CHIEF_EDITOR}>LEVEL 3 — CHIEF EDITOR / ADMIN (ಮುಖ್ಯ ಸಂಪಾದಕ)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Phone (Optional)
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 9876543210"
                  className="w-full p-2.5 text-xs border border-gray-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setInviteModalOpen(false)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={inviting}
                  className="px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors"
                >
                  {inviting ? 'Inviting...' : 'Send Invitation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Role Change Modal */}
      {roleModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-100">
            <h4 className="text-base font-bold text-gray-900 mb-2">
              {locale === 'kn' ? 'ಸಿಬ್ಬಂದಿ ಪಾತ್ರ ಬದಲಾವಣೆ' : 'Update Editorial Role'}
            </h4>
            <p className="text-xs text-gray-600 mb-4">
              Changing role for <strong>{roleModalUser.full_name}</strong> ({roleModalUser.email}).
              This action is strictly audited in the security logs.
            </p>

            <div className="space-y-3 mb-6">
              <label className="block text-xs font-semibold text-gray-700">
                Select New Role:
              </label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as Role)}
                className="w-full p-2.5 text-xs bg-gray-50 border border-gray-300 rounded-lg"
              >
                <option value={ROLES.REPORTER}>LEVEL 1 — REPORTER (ವರದಿಗಾರ)</option>
                <option value={ROLES.EDITOR}>LEVEL 2 — SENIOR REPORTER / EDITOR (ಸಂಪಾದಕ)</option>
                <option value={ROLES.CHIEF_EDITOR}>LEVEL 3 — CHIEF EDITOR (ಮುಖ್ಯ ಸಂಪಾದಕ)</option>
              </select>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRoleModalUser(null)}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRoleChange}
                disabled={changingRole}
                className="px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors"
              >
                {changingRole ? 'Updating...' : 'Confirm Role Change'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
