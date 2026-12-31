/**
 * Thin Session & Auth API Client backed by the Java JDK AuthService + sessionStorage.
 * All credential validation, user persistence, and role polymorphism run on the Java server.
 */

import { apiRequest } from '../services/apiClient';

const SESSION_STORAGE_KEY = 'sit_lab_scoped_session_v1';

export const USER_ROLES = {
  STUDENT: 'student',
  FACULTY: 'faculty',
  COORDINATOR: 'coordinator',
  GUEST: 'guest',
};

export const ROLE_SELECT_OPTIONS = [
  { value: USER_ROLES.STUDENT, label: 'Student' },
  { value: USER_ROLES.FACULTY, label: 'Faculty' },
  { value: USER_ROLES.COORDINATOR, label: 'Librarian' },
];

export const ROLE_LABELS = {
  [USER_ROLES.STUDENT]: 'Student',
  [USER_ROLES.FACULTY]: 'Faculty',
  [USER_ROLES.COORDINATOR]: 'Librarian',
  [USER_ROLES.GUEST]: 'Guest (Read-Only)',
};

/**
 * UI-only helper for auto-syncing the registration role dropdown with SIT prefixes.
 */
export function detectRoleFromId(rawId) {
  const normalized = String(rawId || '').trim().toUpperCase();
  if (normalized.startsWith('SIT-LB-')) return USER_ROLES.COORDINATOR;
  if (normalized.startsWith('SIT-FC-')) return USER_ROLES.FACULTY;
  if (normalized.startsWith('SIT-ST-')) return USER_ROLES.STUDENT;
  return USER_ROLES.STUDENT;
}

/**
 * Registers a new user account via Java POST /api/auth/register.
 */
export async function registerUser({ fullName, sitId, role, password }) {
  const res = await apiRequest('/auth/register', {
    method: 'POST',
    body: { fullName, sitId, role, password },
  });
  if (!res.ok) {
    return {
      ok: false,
      code: res.code || '',
      error: res.error || 'Registration failed.',
    };
  }
  return { ok: true, user: res.user };
}

/**
 * Signs in via Java POST /api/auth/login.
 */
export async function signInRegisteredUser({ sitId, password }) {
  const res = await apiRequest('/auth/login', {
    method: 'POST',
    body: { sitId, password },
  });
  if (!res.ok) {
    return {
      ok: false,
      code: res.code || '',
      error: res.error || 'Sign in failed.',
    };
  }
  return { ok: true, user: res.user };
}

function generateSessionNonce() {
  if (typeof window !== 'undefined' && window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }
  return `sit-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function createScopedSession({ studentId, fullName = '', role }) {
  const resolvedRole = ROLE_LABELS[role] ? role : detectRoleFromId(studentId);
  const normalizedId =
    resolvedRole === USER_ROLES.GUEST ? '' : String(studentId || '').trim().toUpperCase();
  const session = {
    token: generateSessionNonce(),
    id: normalizedId,
    studentId: normalizedId,
    fullName:
      resolvedRole === USER_ROLES.GUEST
        ? 'Guest'
        : String(fullName || '').trim() || ROLE_LABELS[resolvedRole],
    role: resolvedRole,
    roleLabel: ROLE_LABELS[resolvedRole],
    issuedAt: Date.now(),
  };

  try {
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage errors
  }

  return session;
}

export function readScopedSession() {
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.token !== 'string' || !ROLE_LABELS[parsed.role]) {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearScopedSession() {
  try {
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
