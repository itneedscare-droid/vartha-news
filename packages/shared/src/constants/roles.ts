export const ROLES = {
  REPORTER: 'reporter',
  EDITOR: 'editor',
  CHIEF_EDITOR: 'chief_editor',
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

export const ROLE_LABELS: Record<Role, { kn: string; en: string }> = {
  [ROLES.REPORTER]: { kn: 'ವರದಿಗಾರ', en: 'Reporter' },
  [ROLES.EDITOR]: { kn: 'ಸಂಪಾದಕ', en: 'Editor' },
  [ROLES.CHIEF_EDITOR]: { kn: 'ಮುಖ್ಯ ಸಂಪಾದಕ', en: 'Chief Editor' },
};

export const ROLE_HIERARCHY: Record<Role, number> = {
  [ROLES.REPORTER]: 1,
  [ROLES.EDITOR]: 2,
  [ROLES.CHIEF_EDITOR]: 3,
};
