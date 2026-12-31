package edu.sit.aegislab.policy;

import edu.sit.aegislab.model.DemandLevel;

/**
 * Single Source of Truth for AegisLab: Digital Library Computer Scheduling System (CS 2010).
 * Captures the officially signed and stamped SIT Digital Library baseline policy (12/18/2026).
 */
public final class LibraryPolicy {

    public static final String SYSTEM_NAME = "AegisLab: Digital Library Computer Scheduling System";
    public static final String SYSTEM_SHORT_NAME = "AegisLab";
    public static final String COURSE_CODE = "CS 2010";
    public static final String INSTITUTION_NAME = "Shaggar Institute of Technology";
    public static final String INSTITUTION_SHORT = "SIT";

    public static final String ROOM_NAME = "Digital Library";
    public static final int TOTAL_WORKSTATIONS = 26;
    public static final String WORKSTATION_CATEGORY = "Desktop Computer";
    public static final String WORKSTATION_SPECS = "Windows 11 / 8GB RAM";
    public static final boolean HAS_UPS = false;

    /** Daily operating window: 9:00 AM to 6:00 AM next calendar day (21 hours). */
    public static final int OPERATING_START_HOUR = 9;
    public static final int OPERATING_END_HOUR = 6;
    public static final int TOTAL_OPERATING_HOURS = 21;
    public static final int TOTAL_OPERATING_MINUTES = TOTAL_OPERATING_HOURS * 60;

    /** Session limits & grace policy. */
    public static final int MAX_SESSION_HOURS = 4;
    public static final int MAX_SESSION_MINUTES = 240;
    public static final int GRACE_PERIOD_MINUTES = 5;
    public static final long GRACE_PERIOD_MS = GRACE_PERIOD_MINUTES * 60L * 1000L;

    /** Mandatory Q6 operational rules. */
    public static final String[] RULES = {
        "Maintain a quiet environment.",
        "Do not install unauthorized software."
    };

    /** Governance & sign-off metadata. */
    public static final String REVIEWED_BY = "Yoseph Wakgari";
    public static final String APPROVED_BY = "Amelework Wube";
    public static final String APPROVED_BY_ROLE = "Library Supervisor";
    public static final String POLICY_BASELINE_DATE = "12/18/2026";

    private LibraryPolicy() {
        // Utility constants class
    }

    /**
     * Normalizes a 24-hour clock value onto the cross-midnight operating timeline
     * where 9:00 AM = 9, 11:00 PM = 23, 12:00 AM = 24, and 5:00 AM = 29.
     *
     * @param hour24 hour in [0..23]
     * @return normalized operating hour index
     */
    public static int normalizeHour(int hour24) {
        if (hour24 < OPERATING_END_HOUR) {
            return hour24 + 24;
        }
        return hour24;
    }

    /**
     * Checks whether a given 24-hour start hour falls inside 9:00 AM – 6:00 AM.
     *
     * @param hour24 hour in [0..23]
     * @return true if inside operating hours
     */
    public static boolean isOperatingHour(int hour24) {
        return (hour24 >= OPERATING_START_HOUR && hour24 <= 23)
            || (hour24 >= 0 && hour24 < OPERATING_END_HOUR);
    }

    /**
     * Computes the row bank zone label for PC-01 through PC-26.
     *
     * @param pcNumber 1-based workstation number (1..26)
     * @return formatted row bank name
     */
    public static String getZoneForPcNumber(int pcNumber) {
        if (pcNumber <= 9) {
            return "Row A (PC-01 – PC-09)";
        }
        if (pcNumber <= 18) {
            return "Row B (PC-10 – PC-18)";
        }
        return "Row C (PC-19 – PC-26)";
    }

    /**
     * Formats a workstation ID with zero padding (e.g., PC-01).
     *
     * @param pcNumber 1-based workstation number (1..26)
     * @return canonical ID string
     */
    public static String formatPcId(int pcNumber) {
        return String.format("PC-%02d", pcNumber);
    }

    /**
     * Dynamically classifies demand level from live occupancy percentage (Policy Q5).
     *
     * @param occupancyPct percentage from 0 to 100
     * @return matching DemandLevel enum
     */
    public static DemandLevel getDemandLevel(int occupancyPct) {
        int clamped = Math.max(0, Math.min(100, occupancyPct));
        if (clamped >= 80) {
            return DemandLevel.PEAK;
        }
        if (clamped >= 55) {
            return DemandLevel.HIGH;
        }
        if (clamped >= 25) {
            return DemandLevel.MODERATE;
        }
        return DemandLevel.LOW;
    }
}
