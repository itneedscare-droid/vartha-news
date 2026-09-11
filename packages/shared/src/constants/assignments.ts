export const ASSIGNMENT_STATUSES = {
  ASSIGNED: 'assigned',
  IN_PROGRESS: 'in_progress',
  SUBMITTED: 'submitted',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
} as const;

export type AssignmentStatusType = (typeof ASSIGNMENT_STATUSES)[keyof typeof ASSIGNMENT_STATUSES];

export const ASSIGNMENT_STATUS_LABELS: Record<AssignmentStatusType, { kn: string; en: string }> = {
  [ASSIGNMENT_STATUSES.ASSIGNED]: { kn: 'ನಿಯೋಜಿಸಲಾಗಿದೆ', en: 'Assigned' },
  [ASSIGNMENT_STATUSES.IN_PROGRESS]: { kn: 'ಪ್ರಗತಿಯಲ್ಲಿದೆ', en: 'In Progress' },
  [ASSIGNMENT_STATUSES.SUBMITTED]: { kn: 'ಸಲ್ಲಿಸಲಾಗಿದೆ', en: 'Submitted' },
  [ASSIGNMENT_STATUSES.COMPLETED]: { kn: 'ಪೂರ್ಣಗೊಂಡಿದೆ', en: 'Completed' },
  [ASSIGNMENT_STATUSES.CANCELLED]: { kn: 'ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ', en: 'Cancelled' },
};

export const ASSIGNMENT_PRIORITIES = {
  URGENT: 'urgent',
  HIGH: 'high',
  NORMAL: 'normal',
  LOW: 'low',
} as const;

export type AssignmentPriorityType = (typeof ASSIGNMENT_PRIORITIES)[keyof typeof ASSIGNMENT_PRIORITIES];

export const ASSIGNMENT_PRIORITY_LABELS: Record<AssignmentPriorityType, { kn: string; en: string }> = {
  [ASSIGNMENT_PRIORITIES.URGENT]: { kn: 'ತುರ್ತು', en: 'Urgent' },
  [ASSIGNMENT_PRIORITIES.HIGH]: { kn: 'ಹೆಚ್ಚಿನ ಆದ್ಯತೆ', en: 'High' },
  [ASSIGNMENT_PRIORITIES.NORMAL]: { kn: 'ಸಾಮಾನ್ಯ', en: 'Normal' },
  [ASSIGNMENT_PRIORITIES.LOW]: { kn: 'ಕಡಿಮೆ', en: 'Low' },
};

/** Valid status transitions for assignments */
export const ASSIGNMENT_TRANSITIONS: Record<AssignmentStatusType, AssignmentStatusType[]> = {
  [ASSIGNMENT_STATUSES.ASSIGNED]: [
    ASSIGNMENT_STATUSES.IN_PROGRESS,
    ASSIGNMENT_STATUSES.CANCELLED,
  ],
  [ASSIGNMENT_STATUSES.IN_PROGRESS]: [
    ASSIGNMENT_STATUSES.SUBMITTED,
    ASSIGNMENT_STATUSES.CANCELLED,
  ],
  [ASSIGNMENT_STATUSES.SUBMITTED]: [
    ASSIGNMENT_STATUSES.COMPLETED,
    ASSIGNMENT_STATUSES.IN_PROGRESS, // Send back for more work
    ASSIGNMENT_STATUSES.CANCELLED,
  ],
  [ASSIGNMENT_STATUSES.COMPLETED]: [],
  [ASSIGNMENT_STATUSES.CANCELLED]: [
    ASSIGNMENT_STATUSES.ASSIGNED, // Reopen
  ],
};
