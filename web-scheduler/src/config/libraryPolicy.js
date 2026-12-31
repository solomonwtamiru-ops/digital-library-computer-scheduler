/**
 * Single Source of Truth for AegisLab: Digital Library Computer Scheduling System (CS 2010)
 * Shaggar Institute of Technology (SIT)
 * Officially Signed & Stamped Policy Baseline Date: 12/18/2026
 */

export const LIBRARY_POLICY = {
  systemName: 'AegisLab: Digital Library Computer Scheduling System',
  systemShortName: 'AegisLab',
  courseCode: 'CS 2010',
  courseFullName: 'Object-Oriented Programming (CS 2010)',
  institutionName: 'Shaggar Institute of Technology',
  institutionShort: 'SIT',
  institutionMotto: 'Excellence in Science and Technology',
  roomZone: 'Digital Library',

  officialLibraryTitles: {
    EN: 'SIT Library',
    OM: 'Mana Kitaabaa SIT',
    AM: 'የኤስ አይ ቲ ቤተ መጻሕፍት',
  },

  missionStatement:
    'Designed to prevent workstation double-bookings, ease peak-hour congestion, manage no-shows fairly, and prioritize equitable student access to both general-purpose computers and specialized engineering/simulation workstations.',

  branding: {
    primaryTeal: '#0D4853',
    accentOrange: '#FE5823',
    baselineVersion: 'November 2025 Guidelines',
  },

  // Q1 — Section B: Workstation Inventory & Technical Specs
  inventory: {
    totalWorkstations: 26,
    idPrefix: 'PC-',
    firstId: 'PC-01',
    lastId: 'PC-26',
    defaultCategory: 'Desktop Computer',
    defaultCategoryKey: 'GENERAL',
  },

  // Extensible category registry for future General vs. Specialized Engineering/Simulation PCs
  workstationCategories: {
    GENERAL: {
      key: 'GENERAL',
      label: 'Desktop Computer',
      description: 'General-purpose Digital Library desktop workstation',
    },
    SPECIALIZED: {
      key: 'SPECIALIZED',
      label: 'Specialized Engineering / Simulation',
      description: 'Reserved for future specialized engineering and simulation expansion',
    },
  },

  hardware: {
    os: 'Windows 11',
    ram: '8GB RAM',
    specsFull: 'Windows 11 / 8GB RAM',
    specsCompact: 'Win 11 · 8GB RAM',
    hasUps: false,
    upsLabel: 'No',
    upsNotice: 'No UPS Backup — Save your work frequently.',
    upsShortBadge: 'No UPS',
  },

  // Q2 — Daily Operating Hours (Weekdays & Weekends, cross-midnight)
  operatingHours: {
    openTime: '09:00', // 9:00 AM
    closeTime: '06:00', // 6:00 AM next calendar day (cross-midnight)
    openHour: 9,
    closeHour: 6,
    openMinutesFromMidnight: 9 * 60, // 540
    closeMinutesNextDay: (24 + 6) * 60, // 1800
    totalOperatingMinutes: 21 * 60, // 1260 minutes (21 hours)
    crossesMidnight: true,
    display: '9:00 AM – 06:00 AM',
    scheduleScope: 'Daily (Weekdays & Weekends)',
    closedWindowDisplay: '06:00 AM – 09:00 AM',
  },

  // Q3 & Q4 — Session Duration & No-Show Grace Period
  sessionLimits: {
    minDurationMinutes: 15,
    maxDurationMinutes: 240, // 4 hours hard cap
    maxDurationLabel: '4 hours (240 minutes)',
    gracePeriodMinutes: 5,
    gracePeriodMs: 5 * 60 * 1000,
    startTimePastBufferMs: 2 * 60 * 1000, // Allow 2 min so pre-filled "now" doesn't fail while reading rules
    quickDurationPresets: [
      { minutes: 30, label: '30 min' },
      { minutes: 60, label: '1 hr' },
      { minutes: 120, label: '2 hrs' },
      { minutes: 180, label: '3 hrs' },
      { minutes: 240, label: '4 hrs max' },
    ],
  },

  // Q5 — Dynamic Peak Congestion Windows
  peakDemandPolicy: {
    mode: 'DYNAMIC',
    stakeholderNote: 'Based on student activity',
    summary:
      'Peak congestion windows are calculated dynamically from live workstation occupancy rather than fixed static rush-hour schedules.',
    levels: [
      { id: 'LOW', label: 'Low', minPct: 0, maxPct: 24 },
      { id: 'MODERATE', label: 'Moderate', minPct: 25, maxPct: 54 },
      { id: 'HIGH', label: 'High', minPct: 55, maxPct: 79 },
      { id: 'PEAK', label: 'Peak Congestion', minPct: 80, maxPct: 100 },
    ],
  },

  // Q6 — Mandatory Operational Rules
  mandatoryRules: [
    {
      id: 'rule-quiet',
      number: 1,
      emphasized: true,
      title: 'Maintain a quiet environment',
      detail:
        'Emphasized twice on the approved Digital Library form — keep voices low, silence devices, and use headphones for audio.',
    },
    {
      id: 'rule-software',
      number: 2,
      emphasized: false,
      title: 'Do not install unauthorized software',
      detail: 'Only approved Digital Library software may be used on SIT workstations.',
    },
  ],

  // Section A & Official Sign-Off
  governance: {
    reviewedBy: 'Yoseph Wakgari',
    reviewedStatus: 'Officially Signed',
    approvedBy: 'Amelework Wube',
    approvedByRole: 'Library Supervisor',
    approvedStatus: 'Officially Signed & Stamped',
    policyBaselineDate: '12/18/2026',
  },

  // CS 2010 Project Team
  projectTeam: [
    { name: 'Solomon Wondimu', id: 'SIT-ST-2029-00141' },
    { name: 'Fedesa Tamirat', id: 'SIT-ST-2029-00146' },
    { name: 'Fraol Girma', id: 'SIT-ST-2029-00050' },
    { name: 'Yosef Mekonnen', id: 'SIT-ST-2029-00172' },
    { name: 'Sultan Muhammad', id: 'SIT-ST-2029-00095' },
  ],
};

/**
 * Generates zone label for a workstation number between 1 and totalWorkstations (26).
 */
export function getWorkstationZone(num) {
  if (num <= 9) return 'Row A (PC-01 – PC-09)';
  if (num <= 18) return 'Row B (PC-10 – PC-18)';
  return 'Row C (PC-19 – PC-26)';
}

export const WORKSTATION_ZONES = [
  'Row A (PC-01 – PC-09)',
  'Row B (PC-10 – PC-18)',
  'Row C (PC-19 – PC-26)',
];

/**
 * Builds the canonical list of 26 workstation IDs (PC-01 through PC-26).
 */
export function getWorkstationIds() {
  return Array.from({ length: LIBRARY_POLICY.inventory.totalWorkstations }, (_, i) =>
    `${LIBRARY_POLICY.inventory.idPrefix}${String(i + 1).padStart(2, '0')}`,
  );
}

/**
 * Resolves the live dynamic demand level from an occupancy percentage (0–100).
 */
export function getDemandLevel(occupancyPct) {
  const clamped = Math.max(0, Math.min(100, Math.round(occupancyPct)));
  const match = LIBRARY_POLICY.peakDemandPolicy.levels.find(
    (lvl) => clamped >= lvl.minPct && clamped <= lvl.maxPct,
  );
  return match || LIBRARY_POLICY.peakDemandPolicy.levels[0];
}
