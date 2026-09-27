'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  createBulkAssignmentsAction,
  updateAssignmentAction,
  updateAssignmentStatusAction,
  deleteAssignmentAction,
} from '@/lib/cms/assignments';
import {
  ROLES,
  ASSIGNMENT_STATUSES,
  ASSIGNMENT_STATUS_LABELS,
  ASSIGNMENT_PRIORITY_LABELS,
  type Role,
  type Profile,
  type Assignment,
  type AssignmentStatus,
  type AssignmentPriority,
} from '@vartha/shared';

interface AssignmentsBoardProps {
  assignments: any[];
  staffUsers: Profile[];
  role: Role;
  userId: string;
  locale?: string;
}

export function AssignmentsBoard({
  assignments,
  staffUsers,
  role,
  userId,
  locale = 'kn',
}: AssignmentsBoardProps) {
  const router = useRouter();
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string>('all');

  // Create Form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>(
    staffUsers[0]?.id ? [staffUsers[0].id] : []
  );
  const [priority, setPriority] = useState<AssignmentPriority>('normal');
  const [deadline, setDeadline] = useState('');
  const [instructions, setInstructions] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Edit Modal state
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<any | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editAssignedTo, setEditAssignedTo] = useState('');
  const [editPriority, setEditPriority] = useState<AssignmentPriority>('normal');
  const [editDeadline, setEditDeadline] = useState('');
  const [editInstructions, setEditInstructions] = useState('');
  const [editStatus, setEditStatus] = useState<AssignmentStatus>('assigned');
  const [editSubmitting, setEditSubmitting] = useState(false);

  // Helper selectors for bulk assignment
  const reporters = staffUsers.filter((u) => u.role === ROLES.REPORTER);
  const editors = staffUsers.filter((u) => u.role === ROLES.EDITOR);

  function toggleAllReporters() {
    const reporterIds = reporters.map((u) => u.id);
    const allSelected = reporterIds.every((id) => selectedStaffIds.includes(id));
    if (allSelected) {
      setSelectedStaffIds((prev) => prev.filter((id) => !reporterIds.includes(id)));
    } else {
      setSelectedStaffIds((prev) => Array.from(new Set([...prev, ...reporterIds])));
    }
  }

  function toggleAllEditors() {
    const editorIds = editors.map((u) => u.id);
    const allSelected = editorIds.every((id) => selectedStaffIds.includes(id));
    if (allSelected) {
      setSelectedStaffIds((prev) => prev.filter((id) => !editorIds.includes(id)));
    } else {
      setSelectedStaffIds((prev) => Array.from(new Set([...prev, ...editorIds])));
    }
  }

  function toggleStaffUser(id: string) {
    if (selectedStaffIds.includes(id)) {
      setSelectedStaffIds((prev) => prev.filter((x) => x !== id));
    } else {
      setSelectedStaffIds((prev) => [...prev, id]);
    }
  }

  async function handleCreateAssignment(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || selectedStaffIds.length === 0) return;

    setSubmitting(true);
    try {
      const res = await createBulkAssignmentsAction({
        title: title.trim(),
        description: description.trim() || undefined,
        assigned_to_user_ids: selectedStaffIds,
        priority,
        deadline: deadline || undefined,
        instructions: instructions.trim() || undefined,
      });

      const msg =
        locale === 'kn'
          ? `ಸುದ್ದಿ ನಿಯೋಜನೆ ರಚಿಸಲಾಗಿದೆ: ${res.createdCount} ಯಶಸ್ವಿ, ${res.skippedCount} ನಕಲು ತಡೆಹಿಡಿಯಲಾಗಿದೆ.`
          : `Story assignments: ${res.createdCount} created, ${res.skippedCount} skipped (active duplicate).`;
      alert(msg);

      setCreateModalOpen(false);
      setTitle('');
      setDescription('');
      setInstructions('');
      setDeadline('');
      setSelectedStaffIds(staffUsers[0]?.id ? [staffUsers[0].id] : []);
      router.refresh();
    } catch (err: any) {
      alert(`Assignment creation error: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  }

  function openEditModal(item: any) {
    setEditingAssignment(item);
    setEditTitle(item.title || '');
    setEditDescription(item.description || '');
    setEditAssignedTo(item.assigned_to || '');
    setEditPriority(item.priority || 'normal');
    setEditDeadline(item.deadline ? new Date(item.deadline).toISOString().slice(0, 16) : '');
    setEditInstructions(item.instructions || '');
    setEditStatus(item.status || 'assigned');
    setEditModalOpen(true);
  }

  async function handleUpdateAssignment(e: React.FormEvent) {
    e.preventDefault();
    if (!editingAssignment || !editTitle.trim()) return;

    setEditSubmitting(true);
    try {
      await updateAssignmentAction(editingAssignment.id, {
        title: editTitle.trim(),
        description: editDescription.trim() || undefined,
        assigned_to: editAssignedTo || undefined,
        priority: editPriority,
        deadline: editDeadline || null,
        instructions: editInstructions.trim() || null,
        status: editStatus,
      });

      alert(locale === 'kn' ? 'ನಿಯೋಜನೆ ಯಶಸ್ವಿಯಾಗಿ ನವೀಕರಿಸಲಾಗಿದೆ' : 'Assignment successfully updated');
      setEditModalOpen(false);
      setEditingAssignment(null);
      router.refresh();
    } catch (err: any) {
      alert(`Update error: ${err.message}`);
    } finally {
      setEditSubmitting(false);
    }
  }

  async function handleDeleteAssignment(id: string) {
    const confirmMsg =
      locale === 'kn'
        ? 'ಈ ಸುದ್ದಿ ನಿಯೋಜನೆಯನ್ನು ಖಚಿತವಾಗಿ ಅಳಿಸಲು / ರದ್ದುಗೊಳಿಸಲು ಬಯಸುವಿರಾ?'
        : 'Are you sure you want to delete / cancel this assignment?';
    if (!confirm(confirmMsg)) return;

    try {
      await deleteAssignmentAction(id);
      alert(locale === 'kn' ? 'ನಿಯೋಜನೆ ಅಳಿಸಲಾಗಿದೆ' : 'Assignment deleted');
      router.refresh();
    } catch (err: any) {
      alert(`Delete error: ${err.message}`);
    }
  }

  async function handleUpdateStatus(id: string, newStatus: AssignmentStatus) {
    try {
      await updateAssignmentStatusAction(id, newStatus);
      router.refresh();
    } catch (err: any) {
      alert(`Update error: ${err.message}`);
    }
  }

  const filtered = filterStatus === 'all'
    ? assignments
    : assignments.filter((a) => a.status === filterStatus);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div>
          <h3 className="text-xl font-bold text-gray-900">
            {role === ROLES.REPORTER
              ? locale === 'kn' ? 'ನನ್ನ ಸುದ್ದಿ ನಿಯೋಜನೆಗಳು (My Assignments)' : 'My Story Assignments'
              : locale === 'kn' ? 'ಸುದ್ದಿ ನಿಯೋಜನೆಗಳ ನಿರ್ವಹಣೆ (Assignments)' : 'Reporter Story Assignments'}
          </h3>
          <p className="text-xs text-gray-500">
            {locale === 'kn'
              ? 'ವರದಿಗಾರರಿಗೆ ವಹಿಸಲಾದ ಸುದ್ದಿ ಕಾರ್ಯಗಳು ಮತ್ತು ಗಡುವುಗಳು'
              : 'Assigned reporting stories, priority beats, and deadlines'}
          </p>
        </div>

        {/* Level 2 & 3: Assign story action */}
        {role !== ROLES.REPORTER && (
          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-bold rounded-xl transition-colors flex items-center gap-2 shadow-xs"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
            </svg>
            <span>{locale === 'kn' ? 'ಹೊಸ ಸುದ್ದಿ ನಿಯೋಜನೆ' : 'Create Assignment'}</span>
          </button>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
        {['all', 'assigned', 'in_progress', 'submitted', 'completed'].map((st) => (
          <button
            key={st}
            onClick={() => setFilterStatus(st)}
            className={`px-3 py-1.5 rounded-lg font-semibold capitalize transition-colors ${
              filterStatus === st
                ? 'bg-gray-900 text-white'
                : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
            }`}
          >
            {st === 'all'
              ? locale === 'kn' ? 'ಎಲ್ಲವೂ' : 'All'
              : ASSIGNMENT_STATUS_LABELS[st as keyof typeof ASSIGNMENT_STATUS_LABELS]?.[locale === 'kn' ? 'kn' : 'en'] || st}
          </button>
        ))}
      </div>

      {/* Assignments List */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-gray-200">
          <p className="text-xs text-gray-500">
            {locale === 'kn' ? 'ಯಾವುದೇ ನಿಯೋಜನೆಗಳು ಲಭ್ಯವಿಲ್ಲ' : 'No assignments found.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => {
            const isAssignedToMe = item.assigned_to === userId;
            const priorityInfo = ASSIGNMENT_PRIORITY_LABELS[item.priority as keyof typeof ASSIGNMENT_PRIORITY_LABELS];

            return (
              <div
                key={item.id}
                className="bg-white rounded-2xl p-5 border border-gray-200 shadow-xs flex flex-col justify-between space-y-4 hover:border-gray-300 transition-all"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                        item.priority === 'urgent'
                          ? 'bg-red-100 text-red-800'
                          : item.priority === 'high'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {priorityInfo ? (locale === 'kn' ? priorityInfo.kn : priorityInfo.en) : item.priority}
                    </span>

                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                        item.status === 'completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : item.status === 'submitted'
                          ? 'bg-blue-100 text-blue-800'
                          : item.status === 'in_progress'
                          ? 'bg-purple-100 text-purple-800'
                          : 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {ASSIGNMENT_STATUS_LABELS[item.status as keyof typeof ASSIGNMENT_STATUS_LABELS]?.[locale === 'kn' ? 'kn' : 'en'] || item.status}
                    </span>
                  </div>

                  <h4 className="font-bold text-gray-900 text-base mb-1">
                    {item.title}
                  </h4>

                  {item.description && (
                    <p className="text-xs text-gray-600 line-clamp-2 mb-3">
                      {item.description}
                    </p>
                  )}

                  {item.instructions && (
                    <div className="p-2.5 bg-gray-50 rounded-lg text-xs text-gray-500 mb-3 italic">
                      📌 {item.instructions}
                    </div>
                  )}

                  <div className="space-y-1 text-[11px] text-gray-500 pt-2 border-t border-gray-100">
                    <div>
                      <strong>{locale === 'kn' ? 'ವರದಿಗಾರ:' : 'Assignee:'}</strong>{' '}
                      {item.assignee?.display_name_kn || item.assignee?.full_name || 'Unassigned'}
                    </div>
                    {item.deadline && (
                      <div className="text-red-700 font-semibold">
                        <strong>{locale === 'kn' ? 'ಗಡುವು:' : 'Deadline:'}</strong>{' '}
                        {new Date(item.deadline).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Workflow controls */}
                <div className="pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    {isAssignedToMe && item.status === 'assigned' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(item.id, 'in_progress')}
                        className="px-3 py-1.5 bg-primary-50 text-primary-700 hover:bg-primary-100 font-bold rounded-lg transition-colors"
                      >
                        {locale === 'kn' ? 'ಪ್ರಾರಂಭಿಸಿ (In Progress)' : 'Start Coverage'}
                      </button>
                    )}

                    {isAssignedToMe && item.status === 'in_progress' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(item.id, 'submitted')}
                        className="px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 font-bold rounded-lg transition-colors"
                      >
                        {locale === 'kn' ? 'ಸಲ್ಲಿಸಲಾಗಿದೆ ಎಂದು ಗುರುತಿಸಿ' : 'Mark as Submitted'}
                      </button>
                    )}

                    {role !== ROLES.REPORTER && item.status === 'submitted' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(item.id, 'completed')}
                        className="px-3 py-1.5 bg-emerald-600 text-white hover:bg-emerald-700 font-bold rounded-lg transition-colors"
                      >
                        {locale === 'kn' ? 'ಪೂರ್ಣಗೊಂಡಿದೆ' : 'Mark Completed'}
                      </button>
                    )}
                  </div>

                  {/* Level 2 & 3 Editorial Actions: Edit & Delete */}
                  {role !== ROLES.REPORTER && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="px-2.5 py-1 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-md font-semibold text-[11px] transition-colors"
                      >
                        {locale === 'kn' ? 'ಸಂಪಾದಿಸಿ' : 'Edit'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAssignment(item.id)}
                        className="px-2.5 py-1 text-red-600 hover:text-red-700 hover:bg-red-50 rounded-md font-semibold text-[11px] transition-colors"
                      >
                        {locale === 'kn' ? 'ಅಳಿಸಿ' : 'Delete'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Assignment Modal */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-100 my-8">
            <h4 className="text-base font-bold text-gray-900 mb-3">
              {locale === 'kn' ? 'ಸಿಬ್ಬಂದಿಗೆ ಹೊಸ ಸುದ್ದಿ ನಿಯೋಜಿಸಿ' : 'Assign Story to Staff'}
            </h4>
            <form onSubmit={handleCreateAssignment} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {locale === 'kn' ? 'ಸುದ್ದಿಯ ವಿಷಯ / ಶೀರ್ಷಿಕೆ *' : 'Story Topic / Title *'}
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. ಮಡಿಕೇರಿ ತಾಲ್ಲೂಕು ಕಚೇರಿಯಲ್ಲಿ ಸಾರ್ವಜನಿಕ ಕುಂದುಕೊರತೆ ಸಭೆ"
                  className="w-full p-2.5 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:outline-none"
                  required
                />
              </div>

              {/* Group & Bulk Staff Selection */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-gray-700">
                    {locale === 'kn' ? 'ಸಿಬ್ಬಂದಿ ಆಯ್ಕೆ (ವರದಿಗಾರರು / ಸಂಪಾದಕರು) *' : 'Select Assignees (Reporters / Editors) *'}
                  </label>
                  <span className="text-[11px] font-bold text-primary-700">
                    {selectedStaffIds.length} {locale === 'kn' ? 'ಸಿಬ್ಬಂದಿ ಆಯ್ಕೆಯಾಗಿದ್ದಾರೆ' : 'selected'}
                  </span>
                </div>

                {/* Quick group selection shortcuts */}
                <div className="flex items-center gap-2 mb-2">
                  <button
                    type="button"
                    onClick={toggleAllReporters}
                    className="px-2.5 py-1 text-[11px] font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-md transition-colors"
                  >
                    👥 {locale === 'kn' ? 'ಎಲ್ಲಾ ವರದಿಗಾರರು' : 'All Reporters'} ({reporters.length})
                  </button>
                  <button
                    type="button"
                    onClick={toggleAllEditors}
                    className="px-2.5 py-1 text-[11px] font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-md transition-colors"
                  >
                    ✍️ {locale === 'kn' ? 'ಎಲ್ಲಾ ಸಂಪಾದಕರು' : 'All Editors'} ({editors.length})
                  </button>
                </div>

                {/* Staff list with checkboxes */}
                <div className="max-h-40 overflow-y-auto border border-gray-200 rounded-lg divide-y divide-gray-100 bg-gray-50 p-2 space-y-1">
                  {staffUsers.map((u) => {
                    const isChecked = selectedStaffIds.includes(u.id);
                    return (
                      <label
                        key={u.id}
                        className={`flex items-center justify-between p-2 rounded cursor-pointer transition-colors text-xs ${
                          isChecked ? 'bg-primary-50 text-primary-950 font-semibold' : 'hover:bg-white text-gray-700'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleStaffUser(u.id)}
                            className="rounded text-primary-600 focus:ring-primary-500 h-3.5 w-3.5"
                          />
                          <span>{u.display_name_kn || u.full_name}</span>
                        </div>
                        <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-white border border-gray-200 text-gray-600">
                          {u.role}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    {locale === 'kn' ? 'ಆದ್ಯತೆ' : 'Priority'}
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as any)}
                    className="w-full p-2.5 text-xs bg-gray-50 border border-gray-300 rounded-lg"
                  >
                    <option value="urgent">Urgent</option>
                    <option value="high">High</option>
                    <option value="normal">Normal</option>
                    <option value="low">Low</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    {locale === 'kn' ? 'ಗಡುವು (Deadline)' : 'Deadline'}
                  </label>
                  <input
                    type="datetime-local"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full p-2.5 text-xs border border-gray-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {locale === 'kn' ? 'ವಿಶೇಷ ಸೂಚನೆಗಳು (Editorial Instructions)' : 'Instructions'}
                </label>
                <textarea
                  rows={3}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="ಫೋಟೋ ತೆಗೆಯುವುದು, ಸ್ಥಳೀಯ ಅಧಿಕಾರಿಗಳ ಹೇಳಿಕೆ ಪಡೆಯುವುದು..."
                  className="w-full p-2.5 text-xs border border-gray-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !title.trim() || selectedStaffIds.length === 0}
                  className="px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors"
                >
                  {submitting ? 'Assigning...' : `Assign to ${selectedStaffIds.length} Staff`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Assignment Modal */}
      {editModalOpen && editingAssignment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-100 my-8">
            <h4 className="text-base font-bold text-gray-900 mb-3">
              {locale === 'kn' ? 'ಸುದ್ದಿ ನಿಯೋಜನೆ ತಿದ್ದುಪಡಿ / ಮರುಹಂಚಿಕೆ' : 'Edit / Reassign Story Assignment'}
            </h4>
            <form onSubmit={handleUpdateAssignment} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {locale === 'kn' ? 'ಸುದ್ದಿಯ ವಿಷಯ / ಶೀರ್ಷಿಕೆ *' : 'Story Topic / Title *'}
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full p-2.5 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {locale === 'kn' ? 'ನಿಯೋಜಿತ ಸಿಬ್ಬಂದಿ (Reassign Assignee)' : 'Assignee'}
                </label>
                <select
                  value={editAssignedTo}
                  onChange={(e) => setEditAssignedTo(e.target.value)}
                  className="w-full p-2.5 text-xs bg-gray-50 border border-gray-300 rounded-lg"
                >
                  {staffUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.display_name_kn || u.full_name} ({u.role})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    {locale === 'kn' ? 'ಆದ್ಯತೆ' : 'Priority'}
                  </label>
                  <select
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value as any)}
                    className="w-full p-2.5 text-xs bg-gray-50 border border-gray-300 rounded-lg"
                  >
                    <option value="urgent">Urgent</option>
                    <option value="high">High</option>
                    <option value="normal">Normal</option>
                    <option value="low">Low</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    {locale === 'kn' ? 'ಸ್ಥಿತಿ (Status)' : 'Status'}
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as any)}
                    className="w-full p-2.5 text-xs bg-gray-50 border border-gray-300 rounded-lg capitalize"
                  >
                    <option value="assigned">Assigned</option>
                    <option value="in_progress">In Progress</option>
                    <option value="submitted">Submitted</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {locale === 'kn' ? 'ಗಡುವು (Deadline)' : 'Deadline'}
                </label>
                <input
                  type="datetime-local"
                  value={editDeadline}
                  onChange={(e) => setEditDeadline(e.target.value)}
                  className="w-full p-2.5 text-xs border border-gray-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {locale === 'kn' ? 'ವಿವರಣೆ / ವಿವರ' : 'Description'}
                </label>
                <textarea
                  rows={2}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full p-2.5 text-xs border border-gray-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {locale === 'kn' ? 'ವಿಶೇಷ ಸೂಚನೆಗಳು (Editorial Instructions)' : 'Instructions'}
                </label>
                <textarea
                  rows={3}
                  value={editInstructions}
                  onChange={(e) => setEditInstructions(e.target.value)}
                  className="w-full p-2.5 text-xs border border-gray-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => {
                    setEditModalOpen(false);
                    setEditingAssignment(null);
                  }}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSubmitting || !editTitle.trim()}
                  className="px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors"
                >
                  {editSubmitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
