'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  inviteStaffUserAction,
  createStaffUserDirectAction,
  updateUserRoleAction,
  toggleUserActiveAction,
  resetStaffPasswordAction,
  setStaffTemporaryPasswordAction,
  updateStaffProfileAction,
  deleteStaffUserAction,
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

  // Add User Modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addMode, setAddMode] = useState<'invite' | 'direct'>('direct');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [displayNameKn, setDisplayNameKn] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedRole, setSelectedRole] = useState<Role>(ROLES.REPORTER);
  const [tempPassword, setTempPassword] = useState('');
  const [submittingUser, setSubmittingUser] = useState(false);

  // Link/Result Announcement Modal
  const [resultModal, setResultModal] = useState<{
    title: string;
    message: string;
    link?: string;
    tempPasswordDetails?: {
      email?: string;
      username?: string;
      tempPassword: string;
    };
  } | null>(null);

  // Set Temporary Password Modal
  const [tempPasswordModalUser, setTempPasswordModalUser] = useState<Profile | null>(null);
  const [manualTempPassword, setManualTempPassword] = useState('');
  const [showManualTempPassword, setShowManualTempPassword] = useState(false);
  const [settingTempPassword, setSettingTempPassword] = useState(false);

  // View Details Modal
  const [viewingUser, setViewingUser] = useState<Profile | null>(null);

  // Edit Profile Modal
  const [editingUser, setEditingUser] = useState<Profile | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editDisplayNameKn, setEditDisplayNameKn] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Role change modal
  const [roleModalUser, setRoleModalUser] = useState<Profile | null>(null);
  const [newRole, setNewRole] = useState<Role>(ROLES.REPORTER);
  const [changingRole, setChangingRole] = useState(false);

  // Action Menu dropdown state
  const [activeDropdownId, setActiveDropdownId] = useState<string | null>(null);

  // Helper: Open Edit Modal
  function handleOpenEdit(user: Profile) {
    setEditingUser(user);
    setEditFullName(user.full_name || '');
    setEditUsername(user.username || '');
    setEditDisplayNameKn(user.display_name_kn || '');
    setEditPhone(user.phone || '');
    setActiveDropdownId(null);
  }

  // Helper: Open Set Temporary Password Modal
  function handleOpenSetTempPassword(user: Profile) {
    setTempPasswordModalUser(user);
    setManualTempPassword('');
    setShowManualTempPassword(false);
    setActiveDropdownId(null);
  }

  // Helper: Generate Secure Random Password
  function generateRandomPassword() {
    const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789!@#$%&*';
    let pwd = '';
    const array = new Uint8Array(12);
    crypto.getRandomValues(array);
    for (let i = 0; i < 12; i++) {
      pwd += chars[array[i] % chars.length];
    }
    setManualTempPassword(pwd);
  }

  // Handle Set Temporary Password for existing user
  async function handleSetTemporaryPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!tempPasswordModalUser) return;

    if (!manualTempPassword || manualTempPassword.length < 8) {
      alert(
        locale === 'kn'
          ? 'ತಾತ್ಕಾಲಿಕ ಪಾಸ್‌ವರ್ಡ್ ಕನಿಷ್ಠ 8 ಅಕ್ಷರಗಳಾಗಿರಬೇಕು'
          : 'Temporary password must be at least 8 characters'
      );
      return;
    }

    setSettingTempPassword(true);
    try {
      const res = await setStaffTemporaryPasswordAction(
        tempPasswordModalUser.id,
        manualTempPassword
      );

      if (!res.success) {
        if (res.code === 'MFA_REQUIRED') {
          alert(
            locale === 'kn'
              ? 'ದ್ವಿಮುಖ ದೃಢೀಕರಣ (MFA/AAL2) ಅಗತ್ಯವಿದೆ. ದಯವಿಟ್ಟು ಮೊದಲು MFA ಪರಿಶೀಲನೆ ಪೂರ್ಣಗೊಳಿಸಿ.'
              : 'Two-factor authentication (AAL2) is required. Please verify MFA first.'
          );
          router.push(`/${locale}/admin/mfa`);
          return;
        }
        alert(`Error: ${res.error || 'Failed to set temporary password'}`);
        return;
      }

      const assignedPassword = res.tempPassword || manualTempPassword;
      const targetUser = tempPasswordModalUser;
      setTempPasswordModalUser(null);
      setManualTempPassword('');

      setResultModal({
        title:
          locale === 'kn'
            ? 'ತಾತ್ಕಾಲಿಕ ಪಾಸ್‌ವರ್ಡ್ ನಿಗದಿಪಡಿಸಲಾಗಿದೆ'
            : 'Temporary Password Assigned',
        message:
          locale === 'kn'
            ? `${targetUser.full_name} ಅವರಿಗೆ ತಾತ್ಕಾಲಿಕ ಪಾಸ್‌ವರ್ಡ್ ಅನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಹೊಂದಿಸಲಾಗಿದೆ.\n\nಈ ಪಾಸ್‌ವರ್ಡ್ ಅನ್ನು ಖಾಸಗಿಯಾಗಿ ಅವರಿಗೆ ತಲುಪಿಸಿ. ಮೊದಲ ಲಾಗಿನ್‌ನಲ್ಲಿ ಅವರು ಕಡ್ಡಾಯವಾಗಿ ಹೊಸ ಪಾಸ್‌ವರ್ಡ್ ಹೊಂದಿಸಬೇಕು.`
            : `Temporary password has been set for ${targetUser.full_name}.\n\nPlease share this temporary password with them privately. They will be required to change it immediately upon their next login.`,
        tempPasswordDetails: {
          email: targetUser.email,
          username: targetUser.username || undefined,
          tempPassword: assignedPassword,
        },
      });

      router.refresh();
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    } finally {
      setSettingTempPassword(false);
    }
  }

  // Handle Add / Provision User
  async function handleAddUser(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !fullName.trim()) return;

    // Client-side strict validation
    const emailRegex =
      /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
    if (!emailRegex.test(email.trim()) || email.trim().includes(' ')) {
      alert(
        locale === 'kn'
          ? 'ಮಾನ್ಯವಾದ ಇಮೇಲ್ ವಿಳಾಸವನ್ನು ನಮೂದಿಸಿ (ಉದಾ: reporter@vartha.com)'
          : 'Please enter a valid email address (e.g. reporter@vartha.com)'
      );
      return;
    }

    if (username.trim()) {
      const usernameRegex = /^[a-z0-9_.-]{3,30}$/;
      if (!usernameRegex.test(username.trim().toLowerCase()) || username.trim().includes(' ')) {
        alert(
          locale === 'kn'
            ? 'ಬಳಕೆದಾರ ಹೆಸರು 3 ರಿಂದ 30 ಅಕ್ಷರಗಳನ್ನು ಹೊಂದಿರಬೇಕು ಮತ್ತು ಅಕ್ಷರಗಳು, ಸಂಖ್ಯೆಗಳು, _, ., - ಮಾತ್ರ ಹೊಂದಿರಬೇಕು (ಖಾಲಿ ಜಾಗ ಅನುಮತಿಸಲಾಗುವುದಿಲ್ಲ)'
            : 'Username must be between 3 and 30 characters and contain only letters, numbers, underscores, periods, and hyphens (no spaces allowed)'
        );
        return;
      }
    }

    setSubmittingUser(true);
    try {
      if (addMode === 'invite') {
        const res = await inviteStaffUserAction({
          email: email.trim(),
          fullName: fullName.trim(),
          role: selectedRole,
          username: username.trim() || undefined,
          displayNameKn: displayNameKn.trim() || undefined,
          phone: phone.trim() || undefined,
        });

        if (!res.success) {
          alert(`Error: ${res.error || 'Failed to invite staff member'}`);
          setSubmittingUser(false);
          return;
        }

        setAddModalOpen(false);
        resetForm();

        if (res.inviteLink) {
          setResultModal({
            title: locale === 'kn' ? 'ಆಹ್ವಾನ ಲಿಂಕ್ ಸಿದ್ಧವಾಗಿದೆ' : 'Invitation Link Ready',
            message:
              locale === 'kn'
                ? 'ಸಿಬ್ಬಂದಿ ಖಾತೆಯನ್ನು ರಚಿಸಲಾಗಿದೆ. ಈ ಕೆಳಗಿನ ಆಹ್ವಾನ ಲಿಂಕ್ ಅನ್ನು ನಕಲಿಸಿ ಸಿಬ್ಬಂದಿಯೊಂದಿಗೆ ಹಂಚಿಕೊಳ್ಳಬಹುದು:'
                : 'Staff account provisioned. You can copy and share the invitation link below:',
            link: res.inviteLink,
          });
        } else {
          alert(
            locale === 'kn'
              ? 'ಸಿಬ್ಬಂದಿ ಆಹ್ವಾನವನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಕಳುಹಿಸಲಾಗಿದೆ'
              : 'Staff invitation email sent successfully'
          );
        }
      } else {
        // Direct provisioning with temporary password
        if (!tempPassword || tempPassword.length < 8) {
          alert(
            locale === 'kn'
              ? 'ತಾತ್ಕಾಲಿಕ ಪಾಸ್‌ವರ್ಡ್ ಕನಿಷ್ಠ 8 ಅಕ್ಷರಗಳಾಗಿರಬೇಕು'
              : 'Temporary password must be at least 8 characters'
          );
          setSubmittingUser(false);
          return;
        }

        const res = await createStaffUserDirectAction({
          email: email.trim(),
          fullName: fullName.trim(),
          role: selectedRole,
          tempPassword: tempPassword.trim(),
          username: username.trim() || undefined,
          displayNameKn: displayNameKn.trim() || undefined,
          phone: phone.trim() || undefined,
        });

        if (!res.success) {
          alert(`Error: ${res.error || 'Failed to provision staff member'}`);
          setSubmittingUser(false);
          return;
        }

        const createdPassword = tempPassword;
        setAddModalOpen(false);
        resetForm();

        setResultModal({
          title: locale === 'kn' ? 'ಖಾತೆ ನೇರವಾಗಿ ಸೃಷ್ಟಿಯಾಗಿದೆ' : 'Account Directly Provisioned',
          message:
            locale === 'kn'
              ? `ಸಿಬ್ಬಂದಿ ಖಾತೆಯನ್ನು ತಾತ್ಕಾಲಿಕ ಪಾಸ್‌ವರ್ಡ್‌ನೊಂದಿಗೆ ರಚಿಸಲಾಗಿದೆ. ಮೊದಲ ಲಾಗಿನ್‌ನಲ್ಲಿ ಅವರು ಕಡ್ಡಾಯವಾಗಿ ಹೊಸ ಪಾಸ್‌ವರ್ಡ್ ಹೊಂದಿಸಬೇಕು.`
              : `Account provisioned with temporary credentials. User will be required to change password on first login.`,
          tempPasswordDetails: {
            email,
            username: username.trim() || undefined,
            tempPassword: createdPassword,
          },
        });
      }

      router.refresh();
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    } finally {
      setSubmittingUser(false);
    }
  }

  function resetForm() {
    setEmail('');
    setFullName('');
    setUsername('');
    setDisplayNameKn('');
    setPhone('');
    setTempPassword('');
    setSelectedRole(ROLES.REPORTER);
  }

  // Handle Edit Profile Save
  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser) return;

    setSavingProfile(true);
    try {
      await updateStaffProfileAction(editingUser.id, {
        fullName: editFullName.trim(),
        username: editUsername.trim() || undefined,
        displayNameKn: editDisplayNameKn.trim() || undefined,
        phone: editPhone.trim() || undefined,
      });

      alert(
        locale === 'kn'
          ? 'ಪ್ರೊಫೈಲ್ ವಿವರಗಳನ್ನು ಯಶಸ್ವಿಯಾಗಿ ನವೀಕರಿಸಲಾಗಿದೆ'
          : 'Profile details updated successfully'
      );
      setEditingUser(null);
      router.refresh();
    } catch (err: any) {
      alert(`Update error: ${err.message}`);
    } finally {
      setSavingProfile(false);
    }
  }

  // Handle Role Change
  async function handleConfirmRoleChange() {
    if (!roleModalUser) return;
    setChangingRole(true);
    try {
      await updateUserRoleAction(roleModalUser.id, newRole);
      alert(
        locale === 'kn'
          ? 'ಪಾತ್ರವನ್ನು ಯಶಸ್ವಿಯಾಗಿ ನವೀಕರಿಸಲಾಗಿದೆ'
          : 'Role updated successfully'
      );
      setRoleModalUser(null);
      router.refresh();
    } catch (err: any) {
      alert(`Role change error: ${err.message}`);
    } finally {
      setChangingRole(false);
    }
  }

  // Handle Password Reset Link Generation
  async function handleResetPassword(user: Profile) {
    setActiveDropdownId(null);
    const confirmMsg =
      locale === 'kn'
        ? `${user.full_name} ಅವರ ಇಮೇಲ್‌ಗೆ ಪಾಸ್‌ವರ್ಡ್ ಮರುಹೊಂದಿಸುವ ಸೂಚನೆಗಳನ್ನು ಕಳುಹಿಸಬೇಕೇ?`
        : `Send password reset instructions to ${user.full_name}'s email?`;

    if (!confirm(confirmMsg)) return;

    try {
      const res = await resetStaffPasswordAction(user.id);
      if (!res.success) {
        alert(`Reset error: ${res.error || 'Failed to request password reset'}`);
        return;
      }
      alert(
        locale === 'kn'
          ? `${user.full_name} ಅವರ ಇಮೇಲ್ ವಿಳಾಸಕ್ಕೆ ಪಾಸ್‌ವರ್ಡ್ ಮರುಹೊಂದಿಸುವ ಸೂಚನೆಗಳನ್ನು ವಿನಂತಿಸಲಾಗಿದೆ. ದಯವಿಟ್ಟು ಇಮೇಲ್ ಪರಿಶೀಲಿಸಲು ತಿಳಿಸಿ.`
          : `Password reset instructions have been requested from Supabase for ${user.full_name}. Please advise them to check their email.`
      );
    } catch (err: any) {
      alert(`Reset error: ${err.message}`);
    }
  }

  // Handle Toggle Active/Inactive
  async function handleToggleActive(user: Profile) {
    setActiveDropdownId(null);
    if (user.id === currentUserId && user.is_active) {
      alert(
        locale === 'kn'
          ? 'ನಿಮ್ಮ ಸ್ವಂತ ಖಾತೆಯನ್ನು ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ'
          : 'You cannot deactivate your own account'
      );
      return;
    }

    const actionText = user.is_active
      ? locale === 'kn'
        ? `${user.full_name} ಖಾತೆಯನ್ನು ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಲು ಬಯಸುವಿರಾ?`
        : `Deactivate ${user.full_name}'s staff account?`
      : locale === 'kn'
      ? `${user.full_name} ಖಾತೆಯನ್ನು ಸಕ್ರಿಯಗೊಳಿಸಲು ಬಯಸುವಿರಾ?`
      : `Activate ${user.full_name}'s staff account?`;

    if (!confirm(actionText)) return;

    try {
      await toggleUserActiveAction(user.id, !user.is_active);
      setUserList(
        userList.map((u) =>
          u.id === user.id ? { ...u, is_active: !u.is_active } : u
        )
      );
      router.refresh();
    } catch (err: any) {
      alert(`Status update error: ${err.message}`);
    }
  }

  // Handle Delete User
  async function handleDeleteUser(user: Profile) {
    setActiveDropdownId(null);
    if (user.id === currentUserId) {
      alert(
        locale === 'kn'
          ? 'ನಿಮ್ಮ ಸ್ವಂತ ಖಾತೆಯನ್ನು ಅಳಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ'
          : 'You cannot delete your own account'
      );
      return;
    }

    const warnText =
      locale === 'kn'
        ? `ಎಚ್ಚರಿಕೆ: ${user.full_name} ಖಾತೆಯನ್ನು ಶಾಶ್ವತವಾಗಿ ಅಳಿಸಲು ಬಯಸುವಿರಾ? ಅವರು ಯಾವುದೇ ಲೇಖನಗಳನ್ನು ಪ್ರಕಟಿಸಿದ್ದರೆ ಈ ಕ್ರಿಯೆಯನ್ನು ನಿರ್ಬಂಧಿಸಲಾಗುತ್ತದೆ.`
        : `Warning: Permanently delete account for ${user.full_name}? If they have authored articles or media, deletion will be blocked to protect archive integrity.`;

    if (!confirm(warnText)) return;

    try {
      await deleteStaffUserAction(user.id);
      setUserList(userList.filter((u) => u.id !== user.id));
      alert(
        locale === 'kn'
          ? 'ಖಾತೆಯನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಅಳಿಸಲಾಗಿದೆ'
          : 'Staff account deleted successfully'
      );
      router.refresh();
    } catch (err: any) {
      alert(`Deletion blocked: ${err.message}`);
    }
  }

  const filtered = userList.filter((u) => {
    const search = searchTerm.toLowerCase();
    const matchesSearch =
      u.full_name.toLowerCase().includes(search) ||
      u.email.toLowerCase().includes(search) ||
      (u.username && u.username.toLowerCase().includes(search)) ||
      (u.display_name_kn && u.display_name_kn.toLowerCase().includes(search));
    const matchesRole = roleFilter === 'all' || u.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  return (
    <div className="space-y-6">
      {/* Top action header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div>
          <h3 className="text-xl font-bold text-gray-900">
            {locale === 'kn'
              ? 'ಸಂಪಾದಕೀಯ ಸಿಬ್ಬಂದಿ ನಿರ್ವಹಣೆ'
              : 'Editorial Staff Management'}
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            {locale === 'kn'
              ? 'ಮುಖ್ಯ ಸಂಪಾದಕರ ಅಧಿಕಾರ: ಸಿಬ್ಬಂದಿ ಸೇರ್ಪಡೆ, ಪಾತ್ರ ನಿಗದಿ, ಪಾಸ್‌ವರ್ಡ್ ಮರುಹೊಂದಿಕೆ ಮತ್ತು ಸುರಕ್ಷಿತ ಪ್ರವೇಶ ನಿರ್ವಹಣೆ.'
              : 'Chief Editor Authority: Provision staff, manage hierarchical roles (L1-L3), reset credentials, and audit access.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            resetForm();
            setAddModalOpen(true);
          }}
          className="px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white text-xs font-bold rounded-xl transition-all flex items-center gap-2 shadow-xs cursor-pointer"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
          </svg>
          <span>
            {locale === 'kn' ? '+ ಹೊಸ ಸಿಬ್ಬಂದಿ ಸೇರಿಸಿ' : '+ Add Staff Member'}
          </span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={
              locale === 'kn'
                ? 'ಹೆಸರು, ಬಳಕೆದಾರ ಹೆಸರು, ಇಮೇಲ್ ಹುಡುಕಿ...'
                : 'Search staff by name, @username, or email...'
            }
            className="w-full pl-9 pr-4 py-2 text-xs border border-gray-300 rounded-lg focus:ring-primary-500 focus:outline-hidden"
          />
          <svg
            className="w-4 h-4 text-gray-400 absolute left-3 top-2.5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>

        <div className="flex items-center gap-2 text-xs w-full sm:w-auto">
          <span className="text-gray-500 font-medium">
            {locale === 'kn' ? 'ಶ್ರೇಣಿ:' : 'Role:'}
          </span>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="p-2 border border-gray-300 rounded-lg text-xs bg-white focus:outline-hidden"
          >
            <option value="all">
              {locale === 'kn' ? 'ಎಲ್ಲಾ ಶ್ರೇಣಿಗಳು' : 'All Roles'}
            </option>
            <option value="reporter">
              Level 1 — {ROLE_LABELS.reporter[locale === 'kn' ? 'kn' : 'en']}
            </option>
            <option value="editor">
              Level 2 — {ROLE_LABELS.editor[locale === 'kn' ? 'kn' : 'en']}
            </option>
            <option value="chief_editor">
              Level 3 — {ROLE_LABELS.chief_editor[locale === 'kn' ? 'kn' : 'en']}
            </option>
          </select>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-gray-600">
            <thead className="bg-gray-50 border-b border-gray-200 text-gray-700 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3 px-4">
                  {locale === 'kn' ? 'ಸಿಬ್ಬಂದಿ ವಿವರ' : 'Staff Member'}
                </th>
                <th className="py-3 px-4">
                  {locale === 'kn' ? 'ಕಾರ್ಯವ್ಯಾಪ್ತಿ / ಶ್ರೇಣಿ' : 'Role & Level'}
                </th>
                <th className="py-3 px-4">
                  {locale === 'kn' ? 'ಸ್ಥಿತಿ' : 'Status'}
                </th>
                <th className="py-3 px-4">
                  {locale === 'kn' ? 'ಸೇರ್ಪಡೆ ದಿನಾಂಕ' : 'Joined Date'}
                </th>
                <th className="py-3 px-4 text-right">
                  {locale === 'kn' ? 'ಕ್ರಮಗಳು' : 'Actions'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((u) => {
                const isSelf = u.id === currentUserId;
                const isDropdownOpen = activeDropdownId === u.id;

                return (
                  <tr key={u.id} className="hover:bg-gray-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-primary-100 text-primary-700 font-bold flex items-center justify-center text-xs shrink-0">
                          {u.avatar_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={u.avatar_url}
                              alt={u.full_name}
                              className="w-9 h-9 rounded-full object-cover"
                            />
                          ) : (
                            (u.display_name_kn || u.full_name || 'U').charAt(0)
                          )}
                        </div>
                        <div>
                          <div className="font-bold text-gray-900 text-sm flex items-center gap-1.5">
                            <span>{u.full_name}</span>
                            {u.display_name_kn && u.display_name_kn !== u.full_name && (
                              <span className="text-xs text-gray-500 font-normal">
                                ({u.display_name_kn})
                              </span>
                            )}
                            {isSelf && (
                              <span className="text-[10px] bg-primary-50 text-primary-700 font-semibold px-1.5 py-0.5 rounded">
                                {locale === 'kn' ? 'ನೀವು' : 'You'}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-gray-400 text-[11px]">
                            {u.username && (
                              <span className="text-primary-600 font-medium">
                                @{u.username}
                              </span>
                            )}
                            <span>{u.email}</span>
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="flex flex-col items-start gap-0.5">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            u.role === ROLES.CHIEF_EDITOR
                              ? 'bg-purple-100 text-purple-800'
                              : u.role === ROLES.EDITOR
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {u.role === ROLES.CHIEF_EDITOR
                            ? 'L3 — CHIEF EDITOR'
                            : u.role === ROLES.EDITOR
                            ? 'L2 — EDITOR'
                            : 'L1 — REPORTER'}
                        </span>
                        <span className="text-[11px] text-gray-500 font-medium">
                          {ROLE_LABELS[u.role as Role]?.[locale === 'kn' ? 'kn' : 'en']}
                        </span>
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          u.is_active
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-gray-100 text-gray-500 border border-gray-200'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            u.is_active ? 'bg-emerald-500' : 'bg-gray-400'
                          }`}
                        />
                        <span>
                          {u.is_active
                            ? locale === 'kn'
                              ? 'ಸಕ್ರಿಯ (Active)'
                              : 'Active'
                            : locale === 'kn'
                            ? 'ನಿಷ್ಕ್ರಿಯ (Inactive)'
                            : 'Inactive'}
                        </span>
                      </span>
                    </td>

                    <td className="py-3 px-4 text-gray-500">
                      {new Date(u.created_at).toLocaleDateString()}
                    </td>

                    <td className="py-3 px-4 text-right relative">
                      <div className="inline-block text-left">
                        <button
                          type="button"
                          onClick={() =>
                            setActiveDropdownId(isDropdownOpen ? null : u.id)
                          }
                          className="p-1.5 text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
                        >
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
                          </svg>
                        </button>

                        {isDropdownOpen && (
                          <div className="origin-top-right absolute right-4 mt-2 w-48 rounded-xl shadow-lg bg-white ring-1 ring-black/5 divide-y divide-gray-100 z-30 py-1 text-left text-xs">
                            <div className="py-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setViewingUser(u);
                                  setActiveDropdownId(null);
                                }}
                                className="w-full px-4 py-2 hover:bg-gray-50 flex items-center gap-2 text-gray-700"
                              >
                                <span>👁️</span>
                                <span>{locale === 'kn' ? 'ವಿವರ ವೀಕ್ಷಿಸಿ' : 'View Details'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleOpenEdit(u)}
                                className="w-full px-4 py-2 hover:bg-gray-50 flex items-center gap-2 text-gray-700"
                              >
                                <span>✏️</span>
                                <span>{locale === 'kn' ? 'ಪ್ರೊಫೈಲ್ ತಿದ್ದಿ' : 'Edit Profile'}</span>
                              </button>

                              {!isSelf && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRoleModalUser(u);
                                    setNewRole(u.role as Role);
                                    setActiveDropdownId(null);
                                  }}
                                  className="w-full px-4 py-2 hover:bg-gray-50 flex items-center gap-2 text-gray-700"
                                >
                                  <span>🛡️</span>
                                  <span>{locale === 'kn' ? 'ಪಾತ್ರ ಬದಲಿಸಿ' : 'Change Role'}</span>
                                </button>
                              )}
                            </div>

                            <div className="py-1">
                              {!isSelf && u.role !== ROLES.CHIEF_EDITOR && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenSetTempPassword(u)}
                                  className="w-full px-4 py-2 hover:bg-gray-50 flex items-center gap-2 text-indigo-700 font-medium cursor-pointer"
                                >
                                  <span>🔐</span>
                                  <span>
                                    {locale === 'kn' ? 'ತಾತ್ಕಾಲಿಕ ಪಾಸ್‌ವರ್ಡ್ ಹೊಂದಿಸಿ' : 'Set Temporary Password'}
                                  </span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleResetPassword(u)}
                                className="w-full px-4 py-2 hover:bg-gray-50 flex items-center gap-2 text-amber-700 font-medium"
                              >
                                <span>🔑</span>
                                <span>
                                  {locale === 'kn' ? 'ಪಾಸ್‌ವರ್ಡ್ ರಿಸೆಟ್ ಲಿಂಕ್' : 'Reset Password'}
                                </span>
                              </button>

                              {!isSelf && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleActive(u)}
                                  className={`w-full px-4 py-2 hover:bg-gray-50 flex items-center gap-2 font-medium ${
                                    u.is_active ? 'text-orange-700' : 'text-emerald-700'
                                  }`}
                                >
                                  <span>{u.is_active ? '⏸️' : '▶️'}</span>
                                  <span>
                                    {u.is_active
                                      ? locale === 'kn'
                                        ? 'ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಿ'
                                        : 'Deactivate'
                                      : locale === 'kn'
                                      ? 'ಸಕ್ರಿಯಗೊಳಿಸಿ'
                                      : 'Activate'}
                                  </span>
                                </button>
                              )}
                            </div>

                            {!isSelf && (
                              <div className="py-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteUser(u)}
                                  className="w-full px-4 py-2 hover:bg-red-50 flex items-center gap-2 text-red-600 font-medium"
                                >
                                  <span>🗑️</span>
                                  <span>{locale === 'kn' ? 'ಖಾತೆ ಅಳಿಸಿ' : 'Delete Account'}</span>
                                </button>
                              </div>
                            )}
                          </div>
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

      {/* Add Staff Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <div>
                <h4 className="text-base font-bold text-gray-900">
                  {locale === 'kn' ? 'ಹೊಸ ಸಂಪಾದಕೀಯ ಸಿಬ್ಬಂದಿ ಸೇರ್ಪಡೆ' : 'Add Staff Member'}
                </h4>
                <p className="text-xs text-gray-500">
                  {locale === 'kn'
                    ? 'ಆಹ್ವಾನ-ಮಾತ್ರ ನೋಂದಣಿ: ಮುಖ್ಯ ಸಂಪಾದಕರಿಂದ ಮಾತ್ರ ನೇಮಕಾತಿ'
                    : 'Invite-only policy: Accounts provisioned by Chief Editor'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-1"
              >
                ✕
              </button>
            </div>

            {/* Mode selection tabs */}
            <div className="flex border-b border-gray-200 mb-4 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setAddMode('invite')}
                className={`py-2 px-4 border-b-2 transition-colors cursor-pointer ${
                  addMode === 'invite'
                    ? 'border-primary-600 text-primary-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                {locale === 'kn' ? 'ಇಮೇಲ್ ಆಹ್ವಾನ (Email Invite)' : 'Email Invitation'}
              </button>
              <button
                type="button"
                onClick={() => setAddMode('direct')}
                className={`py-2 px-4 border-b-2 transition-colors cursor-pointer ${
                  addMode === 'direct'
                    ? 'border-primary-600 text-primary-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                {locale === 'kn'
                  ? 'ನೇರ ಪಾಸ್‌ವರ್ಡ್ ಸೃಷ್ಟಿ (Direct Provision)'
                  : 'Direct Provisioning'}
              </button>
            </div>

            <form onSubmit={handleAddUser} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    {locale === 'kn' ? 'ಇಮೇಲ್ ವಿಳಾಸ *' : 'Email Address *'}
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="reporter@vartha.news"
                    className="w-full p-2.5 border border-gray-300 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-primary-500"
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    {locale === 'kn' ? 'ಪೂರ್ಣ ಹೆಸರು *' : 'Full Name *'}
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="ಪೂರ್ಣ ಹೆಸರು (Full Name)"
                    className="w-full p-2.5 border border-gray-300 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-primary-500"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    {locale === 'kn' ? 'ಬಳಕೆದಾರ ಹೆಸರು (@username)' : 'Username (@handle)'}
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. kiran_kodagu"
                    className="w-full p-2.5 border border-gray-300 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-primary-500"
                  />
                  <span className="text-[10px] text-gray-400">
                    3-30 chars: a-z, 0-9, _, -
                  </span>
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    {locale === 'kn' ? 'ಕನ್ನಡ ಪ್ರದರ್ಶನ ಹೆಸರು' : 'Kannada Display Name'}
                  </label>
                  <input
                    type="text"
                    value={displayNameKn}
                    onChange={(e) => setDisplayNameKn(e.target.value)}
                    placeholder="ಉದಾ: ಕಿರಣ್ ಕೊಡಗು"
                    className="w-full p-2.5 border border-gray-300 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-primary-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    {locale === 'kn' ? 'ಕಾರ್ಯವ್ಯಾಪ್ತಿ / ಶ್ರೇಣಿ *' : 'Editorial Role *'}
                  </label>
                  <select
                    value={selectedRole}
                    onChange={(e) => setSelectedRole(e.target.value as Role)}
                    className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-lg focus:outline-hidden font-medium"
                  >
                    <option value={ROLES.REPORTER}>LEVEL 1 — REPORTER (ವರದಿಗಾರ)</option>
                    <option value={ROLES.EDITOR}>
                      LEVEL 2 — EDITOR (ಸಂಪಾದಕ - MFA ಕಡ್ಡಾಯ)
                    </option>
                    <option value={ROLES.CHIEF_EDITOR}>
                      LEVEL 3 — CHIEF EDITOR (ಮುಖ್ಯ ಸಂಪಾದಕ - MFA ಕಡ್ಡಾಯ)
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    {locale === 'kn' ? 'ದೂರವಾಣಿ ಸಂಖ್ಯೆ' : 'Phone (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 9876543210"
                    className="w-full p-2.5 border border-gray-300 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-primary-500"
                  />
                </div>
              </div>

              {addMode === 'direct' && (
                <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 space-y-2">
                  <label className="block font-bold text-amber-900">
                    {locale === 'kn'
                      ? 'ತಾತ್ಕಾಲಿಕ ಪಾಸ್‌ವರ್ಡ್ *'
                      : 'Temporary Password *'}
                  </label>
                  <input
                    type="text"
                    value={tempPassword}
                    onChange={(e) => setTempPassword(e.target.value)}
                    placeholder="Min. 8 characters"
                    className="w-full p-2.5 bg-white border border-amber-300 rounded-lg font-mono text-xs focus:outline-hidden"
                    required
                  />
                  <p className="text-[11px] text-amber-800">
                    {locale === 'kn'
                      ? 'ಸಿಬ್ಬಂದಿಯು ಮೊದಲ ಬಾರಿಗೆ ಲಾಗಿನ್ ಆದ ತಕ್ಷಣ ಪಾಸ್‌ವರ್ಡ್ ಬದಲಾಯಿಸುವುದು ಕಡ್ಡಾಯವಾಗಿರುತ್ತದೆ.'
                      : 'The staff member will be required to change this password on their initial login.'}
                  </p>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg font-semibold hover:bg-gray-50"
                >
                  {locale === 'kn' ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={submittingUser}
                  className="px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-lg font-bold transition-colors cursor-pointer"
                >
                  {submittingUser
                    ? locale === 'kn'
                      ? 'ಪ್ರಕ್ರಿಯೆಯಲ್ಲಿದೆ...'
                      : 'Processing...'
                    : addMode === 'invite'
                    ? locale === 'kn'
                      ? 'ಆಹ್ವಾನ ಕಳುಹಿಸಿ'
                      : 'Send Invitation'
                    : locale === 'kn'
                    ? 'ಖಾತೆ ಸೃಷ್ಟಿಸಿ'
                    : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Profile Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-100">
            <h4 className="text-base font-bold text-gray-900 mb-1">
              {locale === 'kn' ? 'ಪ್ರೊಫೈಲ್ ತಿದ್ದುಪಡಿ' : 'Edit Staff Profile'}
            </h4>
            <p className="text-xs text-gray-500 mb-4">{editingUser.email}</p>

            <form onSubmit={handleSaveProfile} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  {locale === 'kn' ? 'ಪೂರ್ಣ ಹೆಸರು *' : 'Full Name *'}
                </label>
                <input
                  type="text"
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full p-2.5 border border-gray-300 rounded-lg focus:outline-hidden"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  {locale === 'kn' ? 'ಬಳಕೆದಾರ ಹೆಸರು (@username)' : 'Username (@handle)'}
                </label>
                <input
                  type="text"
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  placeholder="e.g. kiran_kodagu"
                  className="w-full p-2.5 border border-gray-300 rounded-lg focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  {locale === 'kn' ? 'ಕನ್ನಡ ಪ್ರದರ್ಶನ ಹೆಸರು' : 'Kannada Display Name'}
                </label>
                <input
                  type="text"
                  value={editDisplayNameKn}
                  onChange={(e) => setEditDisplayNameKn(e.target.value)}
                  className="w-full p-2.5 border border-gray-300 rounded-lg focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  {locale === 'kn' ? 'ದೂರವಾಣಿ' : 'Phone'}
                </label>
                <input
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full p-2.5 border border-gray-300 rounded-lg focus:outline-hidden"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg font-semibold"
                >
                  {locale === 'kn' ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-lg font-bold transition-colors cursor-pointer"
                >
                  {savingProfile
                    ? locale === 'kn'
                      ? 'ಉಳಿಸಲಾಗುತ್ತಿದೆ...'
                      : 'Saving...'
                    : locale === 'kn'
                    ? 'ಬದಲಾವಣೆ ಉಳಿಸಿ'
                    : 'Save Changes'}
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
              {locale === 'kn'
                ? `${roleModalUser.full_name} (${roleModalUser.email}) ಅವರ ಪಾತ್ರವನ್ನು ಬದಲಾಯಿಸಲಾಗುತ್ತಿದೆ. ಈ ಕ್ರಿಯೆಯನ್ನು ಭದ್ರತಾ ಲಾಗ್‌ಗಳಲ್ಲಿ ದಾಖಲಿಸಲಾಗುತ್ತದೆ.`
                : `Changing role for ${roleModalUser.full_name} (${roleModalUser.email}). This administrative action is strictly audited in security logs.`}
            </p>

            <div className="space-y-3 mb-6 text-xs">
              <label className="block font-semibold text-gray-700">
                {locale === 'kn' ? 'ಹೊಸ ಪಾತ್ರವನ್ನು ಆಯ್ಕೆಮಾಡಿ:' : 'Select New Role:'}
              </label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as Role)}
                className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-lg font-medium focus:outline-hidden"
              >
                <option value={ROLES.REPORTER}>
                  LEVEL 1 — REPORTER (ವರದಿಗಾರ - MFA ರಹಿತ)
                </option>
                <option value={ROLES.EDITOR}>
                  LEVEL 2 — SENIOR REPORTER / EDITOR (ಸಂಪಾದಕ - MFA ಕಡ್ಡಾಯ)
                </option>
                <option value={ROLES.CHIEF_EDITOR}>
                  LEVEL 3 — CHIEF EDITOR (ಮುಖ್ಯ ಸಂಪಾದಕ - MFA ಕಡ್ಡಾಯ)
                </option>
              </select>

              {(newRole === ROLES.EDITOR || newRole === ROLES.CHIEF_EDITOR) && (
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-blue-900 text-[11px]">
                  ℹ️{' '}
                  {locale === 'kn'
                    ? 'ಗಮನಿಸಿ: Level 2 ಮತ್ತು Level 3 ಸಿಬ್ಬಂದಿಗಳಿಗೆ Google Authenticator ಮೂಲಕ ದ್ವಿಮುಖ ದೃಢೀಕರಣ (MFA) ಕಡ್ಡಾಯವಾಗಿರುತ್ತದೆ.'
                    : 'Note: Level 2 and Level 3 staff members are required to complete MFA setup upon login.'}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRoleModalUser(null)}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold"
              >
                {locale === 'kn' ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleConfirmRoleChange}
                disabled={changingRole}
                className="px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
              >
                {changingRole
                  ? locale === 'kn'
                    ? 'ನವೀಕರಿಸಲಾಗುತ್ತಿದೆ...'
                    : 'Updating...'
                  : locale === 'kn'
                  ? 'ಖಚಿತಪಡಿಸಿ'
                  : 'Confirm Role Change'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Set Temporary Password Modal */}
      {tempPasswordModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-100 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <div>
                <h4 className="text-base font-bold text-gray-900">
                  {locale === 'kn' ? 'ತಾತ್ಕಾಲಿಕ ಪಾಸ್‌ವರ್ಡ್ ನಿಗದಿಪಡಿಸಿ' : 'Set Temporary Password'}
                </h4>
                <p className="text-xs text-gray-500">
                  {tempPasswordModalUser.full_name} ({tempPasswordModalUser.email})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTempPasswordModalUser(null)}
                className="text-gray-400 hover:text-gray-600 p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="bg-indigo-50 border border-indigo-200 text-indigo-900 rounded-xl p-3 mb-4 space-y-1">
              <p className="font-semibold text-xs flex items-center gap-1.5">
                <span>ℹ️</span>
                <span>
                  {locale === 'kn'
                    ? 'ಕಡ್ಡಾಯ ಮೊದಲ ಲಾಗಿನ್ ರಿಸೆಟ್ ನಿಯಮ'
                    : 'Mandatory Reset on Login'}
                </span>
              </p>
              <p className="text-[11px] leading-relaxed text-indigo-800">
                {locale === 'kn'
                  ? 'ಈ ತಾತ್ಕಾಲಿಕ ಪಾಸ್‌ವರ್ಡ್ ಅನ್ನು ಸಿಬ್ಬಂದಿಗೆ ಖಾಸಗಿಯಾಗಿ ನೀಡಿ. ಅವರು ಮುಂದಿನ ಲಾಗಿನ್‌ನಲ್ಲಿ ತಕ್ಷಣ ಹೊಸ ಪಾಸ್‌ವರ್ಡ್ ಬದಲಾಯಿಸಬೇಕು. ಪಾಸ್‌ವರ್ಡ್ ಬದಲಾಯಿಸುವವರೆಗೆ ವೆಬ್ ಮತ್ತು ಮೊಬೈಲ್ ನ್ಯೂಸ್‌ರೂಮ್ ಕ್ರಿಯೆಗಳು ನಿರ್ಬಂಧಿಸಲ್ಪಡುತ್ತವೆ.'
                  : 'Assigning a temporary password will require the staff member to change it immediately upon their next login. Web newsroom actions and mobile reporter access will be restricted until they establish permanent credentials.'}
              </p>
            </div>

            <form onSubmit={handleSetTemporaryPassword} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-gray-700">
                    {locale === 'kn' ? 'ತಾತ್ಕಾಲಿಕ ಪಾಸ್‌ವರ್ಡ್ *' : 'Temporary Password *'}
                  </label>
                  <button
                    type="button"
                    onClick={generateRandomPassword}
                    className="text-primary-600 hover:text-primary-800 text-[11px] font-bold cursor-pointer"
                  >
                    🎲 {locale === 'kn' ? 'ಯಾದೃಚ್ಛಿಕವಾಗಿ ರಚಿಸಿ' : 'Generate Strong'}
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showManualTempPassword ? 'text' : 'password'}
                    value={manualTempPassword}
                    onChange={(e) => setManualTempPassword(e.target.value)}
                    placeholder={locale === 'kn' ? 'ಕನಿಷ್ಠ 8 ಅಕ್ಷರಗಳು' : 'Minimum 8 characters'}
                    className="w-full p-2.5 pr-10 border border-gray-300 rounded-lg font-mono text-xs focus:outline-hidden focus:ring-1 focus:ring-primary-500"
                    required
                    minLength={8}
                  />
                  <button
                    type="button"
                    onClick={() => setShowManualTempPassword(!showManualTempPassword)}
                    className="absolute right-2.5 top-2.5 text-gray-400 hover:text-gray-600 cursor-pointer"
                  >
                    {showManualTempPassword ? '👁️' : '🙈'}
                  </button>
                </div>
                <span className="text-[11px] text-gray-400 block mt-1">
                  {locale === 'kn'
                    ? 'ಕನಿಷ್ಠ 8 ಅಕ್ಷರಗಳು (ಅಕ್ಷರಗಳು, ಸಂಖ್ಯೆಗಳು, ಚಿಹ್ನೆಗಳು)'
                    : 'Minimum 8 characters (letters, numbers, symbols)'}
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setTempPasswordModalUser(null)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg font-semibold hover:bg-gray-50 cursor-pointer"
                >
                  {locale === 'kn' ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={settingTempPassword || !manualTempPassword || manualTempPassword.length < 8}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg font-bold transition-colors cursor-pointer"
                >
                  {settingTempPassword
                    ? locale === 'kn'
                      ? 'ನವೀಕರಿಸಲಾಗುತ್ತಿದೆ...'
                      : 'Setting...'
                    : locale === 'kn'
                    ? 'ತಾತ್ಕಾಲಿಕ ಪಾಸ್‌ವರ್ಡ್ ನಿಗದಿಪಡಿಸಿ'
                    : 'Set Temporary Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Details Modal */}
      {viewingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-100 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <h4 className="text-base font-bold text-gray-900">
                {locale === 'kn' ? 'ಸಿಬ್ಬಂದಿ ವಿವರಣೆ' : 'Staff Member Profile'}
              </h4>
              <button
                type="button"
                onClick={() => setViewingUser(null)}
                className="text-gray-400 hover:text-gray-600 p-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-4 p-3 bg-gray-50 rounded-xl">
                <div className="w-12 h-12 rounded-full bg-primary-100 text-primary-700 font-bold flex items-center justify-center text-base">
                  {(viewingUser.display_name_kn || viewingUser.full_name || 'U').charAt(0)}
                </div>
                <div>
                  <div className="text-sm font-bold text-gray-900">
                    {viewingUser.full_name}
                  </div>
                  <div className="text-gray-500">{viewingUser.email}</div>
                  {viewingUser.username && (
                    <div className="text-primary-600 font-semibold">
                      @{viewingUser.username}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <div>
                  <span className="text-gray-400 block text-[10px] uppercase font-bold">
                    {locale === 'kn' ? 'ಕಾರ್ಯವ್ಯಾಪ್ತಿ' : 'Role'}
                  </span>
                  <span className="font-semibold text-gray-800">
                    {ROLE_LABELS[viewingUser.role as Role]?.[locale === 'kn' ? 'kn' : 'en']}
                  </span>
                </div>

                <div>
                  <span className="text-gray-400 block text-[10px] uppercase font-bold">
                    {locale === 'kn' ? 'ಸ್ಥಿತಿ' : 'Status'}
                  </span>
                  <span
                    className={`font-semibold ${
                      viewingUser.is_active ? 'text-emerald-600' : 'text-gray-500'
                    }`}
                  >
                    {viewingUser.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>

                <div>
                  <span className="text-gray-400 block text-[10px] uppercase font-bold">
                    {locale === 'kn' ? 'ಕನ್ನಡ ಹೆಸರು' : 'Kannada Name'}
                  </span>
                  <span className="font-semibold text-gray-800">
                    {viewingUser.display_name_kn || '—'}
                  </span>
                </div>

                <div>
                  <span className="text-gray-400 block text-[10px] uppercase font-bold">
                    {locale === 'kn' ? 'ದೂರವಾಣಿ' : 'Phone'}
                  </span>
                  <span className="font-semibold text-gray-800">
                    {viewingUser.phone || '—'}
                  </span>
                </div>

                <div>
                  <span className="text-gray-400 block text-[10px] uppercase font-bold">
                    {locale === 'kn' ? 'ಸೇರ್ಪಡೆ ದಿನಾಂಕ' : 'Created At'}
                  </span>
                  <span className="font-semibold text-gray-800">
                    {new Date(viewingUser.created_at).toLocaleString()}
                  </span>
                </div>

                <div>
                  <span className="text-gray-400 block text-[10px] uppercase font-bold">
                    {locale === 'kn' ? 'ಕೊನೆಯ ಲಾಗಿನ್' : 'Last Login'}
                  </span>
                  <span className="font-semibold text-gray-800">
                    {viewingUser.last_login_at
                      ? new Date(viewingUser.last_login_at).toLocaleString()
                      : 'Never'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-4 border-t border-gray-100 mt-4">
              <button
                type="button"
                onClick={() => setViewingUser(null)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-lg font-semibold"
              >
                {locale === 'kn' ? 'ಮುಚ್ಚಿ' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Result / Shareable Link Modal */}
      {resultModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-100 text-xs">
            <h4 className="text-base font-bold text-gray-900 mb-2">
              {resultModal.title}
            </h4>
            <p className="text-gray-600 mb-4 whitespace-pre-line">
              {resultModal.message}
            </p>

            {resultModal.tempPasswordDetails && (
              <div className="space-y-3 mb-4 bg-amber-50/70 border border-amber-200 rounded-xl p-3.5">
                {resultModal.tempPasswordDetails.email && (
                  <div>
                    <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider block">
                      {locale === 'kn' ? 'ಇಮೇಲ್' : 'Email'}
                    </span>
                    <span className="font-mono text-gray-800 font-medium select-all">
                      {resultModal.tempPasswordDetails.email}
                    </span>
                  </div>
                )}
                {resultModal.tempPasswordDetails.username && (
                  <div>
                    <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider block">
                      {locale === 'kn' ? 'ಬಳಕೆದಾರ ಹೆಸರು' : 'Username'}
                    </span>
                    <span className="font-mono text-gray-800 font-medium select-all">
                      @{resultModal.tempPasswordDetails.username}
                    </span>
                  </div>
                )}
                <div>
                  <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider block">
                    {locale === 'kn' ? 'ತಾತ್ಕಾಲಿಕ ಪಾಸ್‌ವರ್ಡ್' : 'Temporary Password'}
                  </span>
                  <div className="flex items-center gap-2 mt-1">
                    <input
                      type="text"
                      readOnly
                      value={resultModal.tempPasswordDetails.tempPassword}
                      className="flex-1 p-2 bg-white border border-amber-300 rounded-lg text-xs font-mono font-bold text-gray-900 select-all focus:outline-hidden"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(
                          resultModal.tempPasswordDetails?.tempPassword || ''
                        );
                        alert(
                          locale === 'kn'
                            ? 'ತಾತ್ಕಾಲಿಕ ಪಾಸ್‌ವರ್ಡ್ ಅನ್ನು ಕ್ಲಿಪ್‌ಬೋರ್ಡ್‌ಗೆ ನಕಲಿಸಲಾಗಿದೆ!'
                            : 'Temporary password copied to clipboard!'
                        );
                      }}
                      className="px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold transition-colors cursor-pointer shrink-0"
                    >
                      📋 {locale === 'kn' ? 'ನಕಲಿಸಿ' : 'Copy'}
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-amber-800 font-medium">
                  ⚠️{' '}
                  {locale === 'kn'
                    ? 'ಗಮನಿಸಿ: ಈ ತಾತ್ಕಾಲಿಕ ಪಾಸ್‌ವರ್ಡ್ ಅನ್ನು ಮತ್ತೆ ತೋರಿಸಲಾಗುವುದಿಲ್ಲ ಮತ್ತು ಯಾವುದೇ ಇಮೇಲ್ ಕಳುಹಿಸಲಾಗಿಲ್ಲ. ದಯವಿಟ್ಟು ಇದನ್ನು ಸಿಬ್ಬಂದಿಯೊಂದಿಗೆ ಖಾಸಗಿಯಾಗಿ ಹಂಚಿಕೊಳ್ಳಿ.'
                    : 'Note: This temporary password will not be shown again and no email was sent. Please communicate it to the staff member privately.'}
                </p>
              </div>
            )}

            {resultModal.link && (
              <div className="space-y-2 mb-4">
                <input
                  type="text"
                  readOnly
                  value={resultModal.link}
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg text-xs font-mono select-all focus:outline-hidden"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(resultModal.link || '');
                    alert(
                      locale === 'kn'
                        ? 'ಲಿಂಕ್ ಅನ್ನು ಕ್ಲಿಪ್‌ಬೋರ್ಡ್‌ಗೆ ನಕಲಿಸಲಾಗಿದೆ!'
                        : 'Link copied to clipboard!'
                    );
                  }}
                  className="w-full py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-bold transition-colors cursor-pointer"
                >
                  📋 {locale === 'kn' ? 'ಲಿಂಕ್ ನಕಲಿಸಿ' : 'Copy Link'}
                </button>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setResultModal(null)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-lg font-semibold cursor-pointer"
              >
                {locale === 'kn' ? 'ಮುಚ್ಚಿ' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
