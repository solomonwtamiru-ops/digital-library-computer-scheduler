/**
 * Cross-midnight operating-hour & timestamp utilities for AegisLab (9:00 AM – 06:00 AM).
 * Handles overnight booking windows seamlessly so late-night slots never fail validation.
 */

import { LIBRARY_POLICY } from '../config/libraryPolicy';

const { openHour, closeHour, openMinutesFromMidnight, closeMinutesNextDay } =
  LIBRARY_POLICY.operatingHours;

/**
 * Returns true if two intervals [startA, endA) and [startB, endB) overlap.
 * Back-to-back bookings (endA === startB) return false and are allowed.
 */
export function intervalsOverlap(startA, endA, startB, endB) {
  return startA < endB && endA > startB;
}

/**
 * Parses an "HH:MM" 24-hour clock string to minutes since midnight (0..1439).
 * Returns NaN for malformed input.
 */
export function parseTimeHHMM(timeStr) {
  if (typeof timeStr !== 'string' || !/^\d{2}:\d{2}$/.test(timeStr.trim())) {
    return NaN;
  }
  const [hStr, mStr] = timeStr.trim().split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return NaN;
  }
  return h * 60 + m;
}

/**
 * Normalizes an HH:MM string onto the operating-day timeline:
 * - 09:00 .. 23:59 -> 540 .. 1439
 * - 00:00 .. 06:00 -> 1440 .. 1800
 * - 06:01 .. 08:59 -> outside operating hours (returns raw minutes 361..539)
 */
export function normalizeToOperatingMinutes(timeStr) {
  const mins = parseTimeHHMM(timeStr);
  if (Number.isNaN(mins)) return NaN;
  if (mins <= closeHour * 60) {
    return mins + 24 * 60;
  }
  return mins;
}

/**
 * Returns true if a given epoch timestamp falls within an open operating window
 * (09:00 AM <= local time < 06:00 AM next day).
 */
export function isWithinOperatingHours(epochMs) {
  if (!Number.isFinite(epochMs)) return false;
  const d = new Date(epochMs);
  const mins = d.getHours() * 60 + d.getMinutes();
  // Open from 09:00 (540) through 23:59 (1439), and 00:00 (0) through 05:59 (359)
  return mins >= openMinutesFromMidnight || mins < closeHour * 60;
}

/**
 * Computes the operating day start/end bounds (in epoch ms) containing `referenceMs`.
 * If `referenceMs` is inside the closed gap (06:00–08:59), returns the upcoming day's bounds.
 */
export function getOperatingWindowBounds(referenceMs) {
  const ref = new Date(referenceMs);
  const mins = ref.getHours() * 60 + ref.getMinutes();

  const windowStart = new Date(ref);
  windowStart.setSeconds(0, 0);

  if (mins < closeHour * 60) {
    // Late night (00:00–05:59): operating day began yesterday at 09:00 AM
    windowStart.setDate(windowStart.getDate() - 1);
    windowStart.setHours(openHour, 0, 0, 0);
  } else {
    // Daytime/evening (09:00–23:59) or closed morning (06:00–08:59): starts today at 09:00 AM
    windowStart.setHours(openHour, 0, 0, 0);
  }

  const windowEnd = new Date(windowStart);
  windowEnd.setDate(windowEnd.getDate() + 1);
  windowEnd.setHours(closeHour, 0, 0, 0);

  return {
    windowStartMs: windowStart.getTime(),
    windowEndMs: windowEnd.getTime(),
  };
}

/**
 * Resolves a user-entered "HH:MM" time into an epoch timestamp on the active operating day.
 * Automatically places 00:00–06:00 times on the next calendar morning relative to the 09:00 AM open.
 */
export function resolveOperatingTimeToEpoch(timeStr, referenceMs) {
  const mins = parseTimeHHMM(timeStr);
  if (Number.isNaN(mins)) return NaN;

  const { windowStartMs } = getOperatingWindowBounds(referenceMs);
  const startDate = new Date(windowStartMs);
  const target = new Date(startDate);
  target.setSeconds(0, 0);

  if (mins < openMinutesFromMidnight && mins <= closeHour * 60) {
    // After midnight (00:00–06:00): belongs to next calendar day of this operating window
    target.setDate(target.getDate() + 1);
  }

  const h = Math.floor(mins / 60);
  const m = mins % 60;
  target.setHours(h, m, 0, 0);

  return target.getTime();
}

/**
 * Checks whether a normalized start/end interval fits inside 09:00 AM – 06:00 AM.
 */
export function isIntervalWithinOperatingHours(startTimeStr, durationMinutes) {
  const normStart = normalizeToOperatingMinutes(startTimeStr);
  if (Number.isNaN(normStart) || !Number.isFinite(durationMinutes) || durationMinutes <= 0) {
    return { valid: false, reason: 'Enter a valid start time and duration.' };
  }

  if (normStart < openMinutesFromMidnight || normStart >= closeMinutesNextDay) {
    return {
      valid: false,
      reason: `Start time must be within operating hours (${LIBRARY_POLICY.operatingHours.display}).`,
    };
  }

  const normEnd = normStart + durationMinutes;
  if (normEnd > closeMinutesNextDay) {
    return {
      valid: false,
      reason: `Session would end past the ${LIBRARY_POLICY.operatingHours.closeTime} AM closing time.`,
    };
  }

  return { valid: true, reason: '' };
}

/**
 * Formats epoch ms to local "HH:MM" for `<input type="time">`.
 */
export function epochToTimeInputValue(epochMs) {
  const d = new Date(epochMs);
  const h = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

/**
 * Formats epoch ms to readable 12-hour clock time (e.g., "10:15 AM" or "12:30 AM").
 */
export function formatTime12h(epochMs) {
  if (!Number.isFinite(epochMs)) return '—';
  const d = new Date(epochMs);
  return d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

/**
 * Formats epoch ms to short clock time with seconds (e.g., "10:15:42 AM").
 */
export function formatClockWithSeconds(epochMs) {
  if (!Number.isFinite(epochMs)) return '—';
  const d = new Date(epochMs);
  return d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

/**
 * Formats epoch ms to concise date + time for Audit Logs.
 */
export function formatAuditTimestamp(epochMs) {
  if (!Number.isFinite(epochMs)) return '—';
  const d = new Date(epochMs);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

/**
 * Formats a remaining duration in milliseconds as "MM:SS" (for grace countdowns).
 */
export function formatCountdownMMSS(remainingMs) {
  const safeMs = Math.max(0, remainingMs);
  const totalSeconds = Math.ceil(safeMs / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Formats a remaining duration in milliseconds compactly (e.g., "1h 24m" or "14m 20s").
 */
export function formatRemainingDuration(remainingMs) {
  const safeMs = Math.max(0, remainingMs);
  const totalSeconds = Math.ceil(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

/**
 * Returns a human-readable duration label (e.g., "1h 30m", "45m", "4h").
 */
export function formatDurationLabel(durationMinutes) {
  const mins = Number(durationMinutes);
  if (!Number.isFinite(mins) || mins <= 0) return '—';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}
