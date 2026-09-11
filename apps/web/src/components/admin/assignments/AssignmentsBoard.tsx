'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createAssignmentAction, updateAssignmentStatusAction } from '@/lib/cms/assignments';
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

  // Form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assignedTo, setAssignedTo] = useState(staffUsers[0]?.id || '');
  const [priority, setPriority] = useState<AssignmentPriority>('normal');
  const [deadline, setDeadline] = useState('');
  const [instructions, setInstructions] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleCreateAssignment(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !assignedTo) return;

    setSubmitting(true);
    try {
      await createAssignmentAction({
        title: title.trim(),
        description: description.trim() || undefined,
        assigned_to: assignedTo,
        priority,
        deadline: deadline || undefined,
        instructions: instructions.trim() || undefined,
      });

      alert(locale === 'kn' ? 'ಸುದ್ದಿ ನಿಯೋಜನೆ ಯಶಸ್ವಿಯಾಗಿ ರಚಿಸಲಾಗಿದೆ' : 'Assignment created');
      setCreateModalOpen(false);
      setTitle('');
      setDescription('');
      setInstructions('');
      setDeadline('');
      router.refresh();
    } catch (err: any) {
      alert(`Assignment creation error: ${err.message}`);
    } finally {
      setSubmitting(false);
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

                {/* Reporter workflow controls */}
                <div className="pt-3 border-t border-gray-100 flex items-center justify-between text-xs">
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
              </div>
            );
          })}
        </div>
      )}

      {/* Create Assignment Modal */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-100">
            <h4 className="text-base font-bold text-gray-900 mb-3">
              {locale === 'kn' ? 'ವರದಿಗಾರರಿಗೆ ಹೊಸ ಸುದ್ದಿ ನಿಯೋಜಿಸಿ' : 'Assign Story to Reporter'}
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
                  className="w-full p-2.5 text-xs border border-gray-300 rounded-lg"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {locale === 'kn' ? 'ವರದಿಗಾರರನ್ನು ಆಯ್ಕೆಮಾಡಿ *' : 'Select Reporter *'}
                </label>
                <select
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  className="w-full p-2.5 text-xs bg-gray-50 border border-gray-300 rounded-lg"
                  required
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
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !title.trim()}
                  className="px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors"
                >
                  {submitting ? 'Assigning...' : 'Assign Story'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
