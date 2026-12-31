/**
 * Thin Scheduler API Client delegating all booking validation, 5-min no-show grace sweeping,
 * maintenance controls, conflict recording, and audit log persistence to the Java JDK backend.
 */

import { LIBRARY_POLICY, getDemandLevel } from '../config/libraryPolicy';
import { apiRequest } from './apiClient';

export const BOOKING_STATUS = {
  RESERVED: 'RESERVED',
  IN_USE: 'IN_USE',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  NO_SHOW: 'NO_SHOW',
  RELEASED: 'RELEASED',
};

export const WORKSTATION_STATUS = {
  AVAILABLE: 'AVAILABLE',
  RESERVED: 'RESERVED',
  IN_USE: 'IN_USE',
  MAINTENANCE: 'MAINTENANCE',
};

export const AUDIT_ACTIONS = {
  BOOKING_CREATED: 'BOOKING_CREATED',
  CHECK_IN: 'CHECK_IN',
  BOOKING_CANCELLED: 'BOOKING_CANCELLED',
  NO_SHOW_AUTO_RELEASED: 'NO_SHOW_AUTO_RELEASED',
  FORCE_RELEASED: 'FORCE_RELEASED',
  SESSION_COMPLETED: 'SESSION_COMPLETED',
  MAINTENANCE_ON: 'MAINTENANCE_ON',
  MAINTENANCE_OFF: 'MAINTENANCE_OFF',
  CONFLICT_PREVENTED: 'CONFLICT_PREVENTED',
  DEMO_SIMULATED: 'DEMO_SIMULATED',
  DEMO_RESET: 'DEMO_RESET',
};

export const AUDIT_ACTION_LABELS = {
  [AUDIT_ACTIONS.BOOKING_CREATED]: 'Booking Created',
  [AUDIT_ACTIONS.CHECK_IN]: 'Checked In',
  [AUDIT_ACTIONS.BOOKING_CANCELLED]: 'Cancelled',
  [AUDIT_ACTIONS.NO_SHOW_AUTO_RELEASED]: 'No-Show Auto-Released',
  [AUDIT_ACTIONS.FORCE_RELEASED]: 'Force Released',
  [AUDIT_ACTIONS.SESSION_COMPLETED]: 'Session Completed',
  [AUDIT_ACTIONS.MAINTENANCE_ON]: 'Maintenance Enabled',
  [AUDIT_ACTIONS.MAINTENANCE_OFF]: 'Maintenance Cleared',
  [AUDIT_ACTIONS.CONFLICT_PREVENTED]: 'Conflict Prevented',
  [AUDIT_ACTIONS.DEMO_SIMULATED]: 'Clock Simulated',
  [AUDIT_ACTIONS.DEMO_RESET]: 'Demo Reset',
};

export function createEmptySchedulerState() {
  return {
    workstations: Array.from({ length: LIBRARY_POLICY.inventory.totalWorkstations }, (_, i) => {
      const id = `PC-${String(i + 1).padStart(2, '0')}`;
      return {
        id,
        name: `Digital Library ${id}`,
        zone: i < 9 ? 'Row A (PC-01 – PC-09)' : i < 18 ? 'Row B (PC-10 – PC-18)' : 'Row C (PC-19 – PC-26)',
        room: LIBRARY_POLICY.roomZone,
        category: LIBRARY_POLICY.inventory.defaultCategory,
        specs: LIBRARY_POLICY.hardware.specsFull,
        specsCompact: LIBRARY_POLICY.hardware.specsCompact,
        hasUps: false,
        maintenance: false,
        maintenanceReason: '',
        status: WORKSTATION_STATUS.AVAILABLE,
      };
    }),
    bookings: [],
    auditLogs: [],
    clockOffsetMs: 0,
    conflictCount: 0,
  };
}

export function isActiveBooking(booking) {
  return (
    booking?.status === BOOKING_STATUS.RESERVED ||
    booking?.status === BOOKING_STATUS.IN_USE
  );
}

export function getEffectiveNow(state) {
  return Date.now() + (Number(state?.clockOffsetMs) || 0);
}

/**
 * Resolves display card state from the Java-returned workstation and bookings lists.
 */
export function getWorkstationCurrentState(workstation, bookings, effectiveNow) {
  if (workstation.maintenance || workstation.status === WORKSTATION_STATUS.MAINTENANCE) {
    return {
      status: WORKSTATION_STATUS.MAINTENANCE,
      booking: null,
      upcomingBooking: null,
    };
  }

  const wsActive = (bookings || [])
    .filter((b) => b.workstationId === workstation.id && isActiveBooking(b))
    .sort((a, b) => a.startAt - b.startAt);

  const current = wsActive.find(
    (b) =>
      b.status === BOOKING_STATUS.IN_USE ||
      (b.status === BOOKING_STATUS.RESERVED && effectiveNow >= b.createdAt),
  );

  if (current) {
    return {
      status:
        current.status === BOOKING_STATUS.IN_USE
          ? WORKSTATION_STATUS.IN_USE
          : WORKSTATION_STATUS.RESERVED,
      booking: current,
      upcomingBooking: null,
    };
  }

  return {
    status: WORKSTATION_STATUS.AVAILABLE,
    booking: null,
    upcomingBooking: wsActive[0] || null,
  };
}

/**
 * Computes compact UI header summary strip metrics from the current Java snapshot.
 */
export function computeLiveMetrics(workstations, bookings, effectiveNow) {
  let available = 0;
  let reserved = 0;
  let inUse = 0;
  let maintenance = 0;

  for (const ws of workstations) {
    const info = getWorkstationCurrentState(ws, bookings, effectiveNow);
    if (info.status === WORKSTATION_STATUS.MAINTENANCE) maintenance += 1;
    else if (info.status === WORKSTATION_STATUS.IN_USE) inUse += 1;
    else if (info.status === WORKSTATION_STATUS.RESERVED) reserved += 1;
    else available += 1;
  }

  const total = workstations.length;
  const operational = Math.max(0, total - maintenance);
  const activeCount = inUse + reserved;
  const occupancyPct = operational > 0 ? Math.round((activeCount / operational) * 100) : 0;
  const demandLevel = getDemandLevel(occupancyPct);
  const noShowCount = bookings.filter((b) => b.status === BOOKING_STATUS.NO_SHOW).length;

  return {
    total,
    operational,
    available,
    reserved,
    inUse,
    maintenance,
    activeCount,
    occupancyPct,
    demandLevel,
    noShowCount,
    totalBookingsCount: bookings.length,
  };
}

function extractSnapshot(res) {
  if (!res || !Array.isArray(res.workstations)) return null;
  return {
    workstations: res.workstations,
    bookings: res.bookings || [],
    auditLogs: res.auditLogs || [],
    clockOffsetMs: Number(res.clockOffsetMs) || 0,
    conflictCount: Number(res.conflictCount) || 0,
  };
}

/**
 * Fetches live 26-PC state and sweeps any expired 5-min no-shows on the Java server.
 */
export async function fetchSchedulerState() {
  const res = await apiRequest('/workstations');
  const snapshot = extractSnapshot(res);
  return {
    ok: Boolean(res.ok),
    state: snapshot,
    releasedEvents: res.releasedEvents || [],
    error: res.error || '',
  };
}

export async function createBooking(payload) {
  const res = await apiRequest('/bookings', {
    method: 'POST',
    body: {
      userId: payload.userId,
      userName: payload.userName,
      userRole: payload.userRole,
      pcId: payload.workstationId,
      dateKey: payload.dateKey || '',
      startHour: payload.startHour ?? -1,
      durationHours: payload.durationHours ?? 1,
      startAtMs: payload.startAtMs || 0,
      endAtMs: payload.endAtMs || 0,
      rulesAcknowledged: Boolean(payload.rulesAcknowledged),
    },
  });
  return {
    ok: Boolean(res.ok),
    state: extractSnapshot(res),
    booking: res.booking || null,
    error: res.error || '',
  };
}

export async function checkInBooking({ bookingId, actorId, actorRole }) {
  const res = await apiRequest('/bookings/checkin', {
    method: 'POST',
    body: { bookingId, actorId, actorRole },
  });
  return {
    ok: Boolean(res.ok),
    state: extractSnapshot(res),
    booking: res.booking || null,
    error: res.error || '',
  };
}

export async function cancelBooking({ bookingId, actorId, actorRole }) {
  const res = await apiRequest('/bookings/cancel', {
    method: 'POST',
    body: { bookingId, actorId, actorRole },
  });
  return {
    ok: Boolean(res.ok),
    state: extractSnapshot(res),
    error: res.error || '',
  };
}

export async function forceReleaseBooking({ bookingId, actorId, actorRole, asNoShow }) {
  const res = await apiRequest('/bookings/force-release', {
    method: 'POST',
    body: { bookingId, actorId, actorRole, asNoShow: Boolean(asNoShow) },
  });
  return {
    ok: Boolean(res.ok),
    state: extractSnapshot(res),
    workstationId: res.workstationId || '',
    error: res.error || '',
  };
}

export async function toggleMaintenanceMode({ workstationId, reason, actorId, actorRole }) {
  const res = await apiRequest('/workstations/maintenance', {
    method: 'POST',
    body: { pcId: workstationId, reason, actorId, actorRole },
  });
  return {
    ok: Boolean(res.ok),
    state: extractSnapshot(res),
    enabled: Boolean(res.enabled),
    error: res.error || '',
  };
}

export async function simulateClockAdvance(deltaMinutes = 5, actorId = 'LIBRARIAN') {
  const res = await apiRequest('/demo/advance-grace', {
    method: 'POST',
    body: { deltaMinutes, actorId },
  });
  return {
    ok: Boolean(res.ok),
    state: extractSnapshot(res),
    releasedEvents: res.releasedEvents || [],
    error: res.error || '',
  };
}

export async function resetSchedulerDemoData() {
  const res = await apiRequest('/demo/reset', {
    method: 'POST',
    body: {},
  });
  return {
    ok: Boolean(res.ok),
    state: extractSnapshot(res),
    error: res.error || '',
  };
}

export async function recordConflictAttempt(workstationId, userId, details) {
  const res = await apiRequest('/advisor/resolve', {
    method: 'POST',
    body: { pcId: workstationId, userId, details },
  });
  return {
    ok: Boolean(res.ok),
    state: extractSnapshot(res),
  };
}

/**
 * Formats an audit log table view to CSV for Librarian table download.
 */
export function buildAuditLogCsv(auditLogs) {
  const escapeCsv = (val) => {
    const s = String(val ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ['Timestamp', 'Action', 'Workstation', 'User ID', 'Actor', 'Details']
    .map(escapeCsv)
    .join(',');
  const rows = (auditLogs || []).map((log) =>
    [
      new Date(log.timestamp).toISOString(),
      AUDIT_ACTION_LABELS[log.action] || log.action,
      log.workstationId,
      log.userId,
      log.actorId,
      log.detail,
    ]
      .map(escapeCsv)
      .join(','),
  );
  return [header, ...rows].join('\n');
}
