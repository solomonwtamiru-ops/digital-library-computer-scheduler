/**
 * Thin Advisor & Analytics API Client calling the Java JDK server endpoints:
 * - POST /api/advisor/analyze
 * - GET  /api/advisor/recommendations
 * - GET  /api/analytics
 * - GET  /api/analytics/csv
 */

import { buildDateStripDays } from '../utils/ethiopianDateTime';
import { JAVA_API_BASE, apiRequest } from './apiClient';

export const OPERATING_HOURS_ORDER = [
  9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5,
];

/**
 * Delegates conflict analysis & 1-click resolution ranking to Java ConflictAdvisorService.
 */
export async function analyzeBookingRequest({
  pcId,
  dateKey,
  startHour,
  durationHours = 1,
  userId = '',
}) {
  const res = await apiRequest('/advisor/analyze', {
    method: 'POST',
    body: { pcId, dateKey, startHour, durationHours, userId },
  });
  if (!res.ok) {
    return {
      status: 'WARNING',
      conflicts: [],
      recommendations: [],
      summaryText: res.error || 'Java backend unavailable.',
    };
  }
  return res;
}

/**
 * Fetches smart PC/quiet-hour recommendations from Java ConflictAdvisorService.
 */
export async function getSmartSlotRecommendations({
  dateKey,
  startHour = null,
  durationHours = 2,
}) {
  const params = new URLSearchParams();
  if (dateKey) params.set('dateKey', dateKey);
  if (startHour !== null && startHour !== undefined) params.set('startHour', String(startHour));
  params.set('durationHours', String(durationHours));

  const res = await apiRequest(`/advisor/recommendations?${params.toString()}`);
  if (!res.ok) {
    return null;
  }
  return res;
}

/**
 * Fetches live KPI metrics, 21-hour demand curve, and 26-PC utilization from Java AnalyticsService.
 */
export async function fetchLibraryAnalytics({ dateKey = '' } = {}) {
  const params = new URLSearchParams();
  if (dateKey) params.set('dateKey', dateKey);
  const res = await apiRequest(`/analytics?${params.toString()}`);
  if (!res.ok) {
    return null;
  }
  return res;
}

/**
 * Returns direct Java CSV export URL for Librarian report downloads.
 */
export function getAnalyticsCsvDownloadUrl(dateKey = '') {
  const params = new URLSearchParams();
  if (dateKey) params.set('dateKey', dateKey);
  return `${JAVA_API_BASE}/analytics/csv?${params.toString()}`;
}

export { buildDateStripDays };
