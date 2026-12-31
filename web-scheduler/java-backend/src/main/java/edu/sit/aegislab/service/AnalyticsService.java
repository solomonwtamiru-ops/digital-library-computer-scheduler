package edu.sit.aegislab.service;

import edu.sit.aegislab.model.AuditLogEntry;
import edu.sit.aegislab.model.Booking;
import edu.sit.aegislab.model.BookingStatus;
import edu.sit.aegislab.model.DemandLevel;
import edu.sit.aegislab.model.Workstation;
import edu.sit.aegislab.model.WorkstationStatus;
import edu.sit.aegislab.policy.LibraryPolicy;
import edu.sit.aegislab.repository.FileDataStore;
import edu.sit.aegislab.util.TimeFormatUtil;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Real-Time Library Analytics & CSV Reporting Engine in pure Java.
 * Implements Comparator rankings, binary search across PC-01–PC-26, and RFC-4180 CSV export.
 */
public class AnalyticsService {

    private final FileDataStore store;
    private final SchedulerService schedulerService;

    public AnalyticsService(FileDataStore store, SchedulerService schedulerService) {
        this.store = store;
        this.schedulerService = schedulerService;
    }

    /**
     * Binary search over the sorted list of PC-01 through PC-26 workstations.
     *
     * @param sortedWorkstations workstation list sorted by ID
     * @param targetId PC ID (e.g. "PC-14")
     * @return index if found, else -1
     */
    public int binarySearchWorkstation(List<Workstation> sortedWorkstations, String targetId) {
        if (sortedWorkstations == null || targetId == null) {
            return -1;
        }
        String key = targetId.trim().toUpperCase();
        int low = 0;
        int high = sortedWorkstations.size() - 1;
        while (low <= high) {
            int mid = (low + high) >>> 1;
            int cmp = sortedWorkstations.get(mid).getId().compareToIgnoreCase(key);
            if (cmp < 0) {
                low = mid + 1;
            } else if (cmp > 0) {
                high = mid - 1;
            } else {
                return mid;
            }
        }
        return -1;
    }

    /**
     * Computes live KPIs, 21-hour demand distribution, 26-PC breakdown, and utilization rankings.
     */
    public synchronized Map<String, Object> computeAnalytics(String dateKey) {
        schedulerService.releaseExpiredNoShows();
        long effectiveNow = store.getEffectiveNow();
        LocalDate baseDate = TimeFormatUtil.parseDateKey(dateKey, effectiveNow);

        int availableCount = 0;
        int reservedCount = 0;
        int inUseCount = 0;
        int maintenanceCount = 0;

        for (Workstation ws : store.getWorkstations()) {
            WorkstationStatus st = ws.getStatus();
            if (st == WorkstationStatus.MAINTENANCE) {
                maintenanceCount++;
            } else if (st == WorkstationStatus.IN_USE) {
                inUseCount++;
            } else if (st == WorkstationStatus.RESERVED) {
                reservedCount++;
            } else {
                availableCount++;
            }
        }

        int totalWorkstations = store.getWorkstations().size();
        int activeSessions = inUseCount + reservedCount;
        int occupancyPct = totalWorkstations > 0 ? (int) Math.round((activeSessions * 100.0) / totalWorkstations) : 0;
        DemandLevel demandLevel = LibraryPolicy.getDemandLevel(occupancyPct);

        long dayStartMs = TimeFormatUtil.resolveSlotStartEpochMs(baseDate, 9);
        long dayEndMs = TimeFormatUtil.resolveSlotStartEpochMs(baseDate, 5) + 3_600_000L;

        List<Booking> dayBookings = new ArrayList<>();
        int checkedInCount = 0;
        int noShowCount = 0;
        int totalMinutes = 0;
        int validDurCount = 0;

        for (Booking b : store.getBookingsInternal()) {
            if (b.getStatus() != BookingStatus.CANCELLED
                && SchedulerService.intervalsOverlap(dayStartMs, dayEndMs, b.getStartAtEpochMs(), b.getEndAtEpochMs())) {
                dayBookings.add(b);
            }
            if (b.getStatus() == BookingStatus.IN_USE || b.getStatus() == BookingStatus.COMPLETED || b.getCheckedInAtEpochMs() > 0L) {
                checkedInCount++;
            }
            if (b.getStatus() == BookingStatus.NO_SHOW) {
                noShowCount++;
            }
            if (b.getStatus() != BookingStatus.CANCELLED && b.getDurationMinutes() > 0) {
                totalMinutes += b.getDurationMinutes();
                validDurCount++;
            }
        }

        int complianceDenom = checkedInCount + noShowCount;
        int checkInCompliancePct = complianceDenom > 0 ? (int) Math.round((checkedInCount * 100.0) / complianceDenom) : 100;
        int avgSessionMinutes = validDurCount > 0 ? (int) Math.round(totalMinutes / (double) validDurCount) : 0;

        int auditConflictEvents = 0;
        int forceReleaseCount = 0;
        for (AuditLogEntry log : store.getAuditLogs()) {
            if ("CONFLICT_PREVENTED".equals(log.getAction())) {
                auditConflictEvents++;
            } else if ("FORCE_RELEASED".equals(log.getAction())) {
                forceReleaseCount++;
            }
        }
        int preventedConflictsCount = Math.max(store.getConflictCount(), auditConflictEvents);

        // 21-hour demand curve
        int operational = Math.max(1, totalWorkstations - maintenanceCount);
        List<Map<String, Object>> rawHours = new ArrayList<>();
        int maxHourCount = 0;

        for (int idx = 0; idx < TimeFormatUtil.OPERATING_HOURS_ORDER.length; idx++) {
            int hour24 = TimeFormatUtil.OPERATING_HOURS_ORDER[idx];
            long sMs = TimeFormatUtil.resolveSlotStartEpochMs(baseDate, hour24);
            long eMs = sMs + 3_600_000L;
            int activeCount = 0;
            for (Booking b : dayBookings) {
                if (SchedulerService.intervalsOverlap(sMs, eMs, b.getStartAtEpochMs(), b.getEndAtEpochMs())) {
                    activeCount++;
                }
            }
            if (activeCount > maxHourCount) {
                maxHourCount = activeCount;
            }
            int utilPct = Math.min(100, (int) Math.round((activeCount * 100.0) / operational));
            int h12 = hour24 % 12;
            if (h12 == 0) {
                h12 = 12;
            }
            String shortIntl = h12 + (hour24 < 12 ? "A" : "P");

            Map<String, Object> pt = new LinkedHashMap<>();
            pt.put("index", idx);
            pt.put("hour24", hour24);
            pt.put("shortIntl", shortIntl);
            pt.put("intlLabel", TimeFormatUtil.formatInternationalHour(hour24));
            pt.put("ethLabel", TimeFormatUtil.formatEthiopianTime(hour24));
            pt.put("activeCount", activeCount);
            pt.put("utilizationPct", utilPct);
            rawHours.add(pt);
        }

        for (Map<String, Object> pt : rawHours) {
            int count = ((Number) pt.get("activeCount")).intValue();
            pt.put("isPeak", maxHourCount > 0 && count == maxHourCount);
        }

        List<Map<String, Object>> statusBreakdown = new ArrayList<>();
        statusBreakdown.add(makeStatusSlice("AVAILABLE", "Available", availableCount, totalWorkstations, "#34d399"));
        statusBreakdown.add(makeStatusSlice("IN_USE", "In Use", inUseCount, totalWorkstations, "#38bdf8"));
        statusBreakdown.add(makeStatusSlice("RESERVED", "Reserved (Grace)", reservedCount, totalWorkstations, "#fbbf24"));
        statusBreakdown.add(makeStatusSlice("MAINTENANCE", "Maintenance", maintenanceCount, totalWorkstations, "#64748b"));

        // Per-workstation utilization
        List<Map<String, Object>> workstationUtilization = new ArrayList<>();
        for (Workstation ws : store.getWorkstations()) {
            int count = 0;
            int bookedMin = 0;
            for (Booking b : store.getBookingsInternal()) {
                if (b.getPcId().equalsIgnoreCase(ws.getId())
                    && b.getStatus() != BookingStatus.CANCELLED
                    && b.getStatus() != BookingStatus.NO_SHOW) {
                    count++;
                    bookedMin += b.getDurationMinutes();
                }
            }
            double bookedHrs = Math.round((bookedMin / 60.0) * 10.0) / 10.0;
            int utilPct = ws.isMaintenance()
                ? 0
                : Math.min(100, (int) Math.round((bookedMin * 100.0) / LibraryPolicy.TOTAL_OPERATING_MINUTES));

            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", ws.getId());
            row.put("zone", ws.getZone());
            row.put("currentStatus", ws.getStatus().name());
            row.put("maintenance", ws.isMaintenance());
            row.put("bookingCount", count);
            row.put("bookedMinutes", bookedMin);
            row.put("bookedHours", bookedHrs);
            row.put("utilizationPct", utilPct);
            workstationUtilization.add(row);
        }

        List<Map<String, Object>> topBusy = new ArrayList<>();
        for (Map<String, Object> row : workstationUtilization) {
            if (((Number) row.get("bookedMinutes")).intValue() > 0) {
                topBusy.add(row);
            }
        }
        topBusy.sort(Comparator.comparingInt((Map<String, Object> r) -> ((Number) r.get("bookedMinutes")).intValue()).reversed());
        if (topBusy.size() > 5) {
            topBusy = new ArrayList<>(topBusy.subList(0, 5));
        }

        List<Map<String, Object>> underused = new ArrayList<>();
        for (Map<String, Object> row : workstationUtilization) {
            if (!Boolean.TRUE.equals(row.get("maintenance"))) {
                underused.add(row);
            }
        }
        underused.sort(Comparator.comparingInt((Map<String, Object> r) -> ((Number) r.get("bookedMinutes")).intValue()));
        if (underused.size() > 5) {
            underused = new ArrayList<>(underused.subList(0, 5));
        }

        Map<String, Object> kpi = new LinkedHashMap<>();
        kpi.put("occupancyPct", occupancyPct);
        kpi.put("demandLabel", demandLevel.getLabel());
        kpi.put("demandId", demandLevel.getId());
        kpi.put("activeSessions", activeSessions);
        kpi.put("availableCount", availableCount);
        kpi.put("reservedCount", reservedCount);
        kpi.put("inUseCount", inUseCount);
        kpi.put("maintenanceCount", maintenanceCount);
        kpi.put("totalBookingsToday", dayBookings.size());
        kpi.put("checkedInCount", checkedInCount);
        kpi.put("noShowCount", noShowCount);
        kpi.put("checkInCompliancePct", checkInCompliancePct);
        kpi.put("avgSessionMinutes", avgSessionMinutes);
        kpi.put("avgSessionLabel", formatDurationLabel(avgSessionMinutes));
        kpi.put("preventedConflictsCount", preventedConflictsCount);
        kpi.put("forceReleaseCount", forceReleaseCount);

        String dateStr = baseDate.format(DateTimeFormatter.ofPattern("MMM d, yyyy", Locale.US))
            + " (" + TimeFormatUtil.formatEthiopianDate(baseDate) + ")";

        Map<String, Object> analytics = new LinkedHashMap<>();
        analytics.put("dateKey", baseDate.toString());
        analytics.put("dateLabel", dateStr);
        analytics.put("totalWorkstations", totalWorkstations);
        analytics.put("kpi", kpi);
        analytics.put("hourlyDemandCurve", rawHours);
        analytics.put("maxHourCount", maxHourCount);
        analytics.put("statusBreakdown", statusBreakdown);
        analytics.put("workstationUtilization", workstationUtilization);
        analytics.put("topBusy", topBusy);
        analytics.put("underused", underused);
        return analytics;
    }

    /**
     * Builds an RFC-4180 CSV report containing governance metadata, KPIs, 26-PC stats, and 21-hr curve.
     */
    @SuppressWarnings("unchecked")
    public synchronized String generateCsvReport(String dateKey) {
        Map<String, Object> analytics = computeAnalytics(dateKey);
        Map<String, Object> kpi = (Map<String, Object>) analytics.get("kpi");
        List<Map<String, Object>> pcs = (List<Map<String, Object>>) analytics.get("workstationUtilization");
        List<Map<String, Object>> hours = (List<Map<String, Object>>) analytics.get("hourlyDemandCurve");

        StringBuilder sb = new StringBuilder();
        sb.append(csvEscape(LibraryPolicy.INSTITUTION_SHORT + " " + LibraryPolicy.ROOM_NAME
            + " · Approved by " + LibraryPolicy.APPROVED_BY + " (" + LibraryPolicy.APPROVED_BY_ROLE
            + ") · Baseline " + LibraryPolicy.POLICY_BASELINE_DATE)).append('\n');
        sb.append(csvEscape("Report Date: " + analytics.get("dateLabel"))).append('\n').append('\n');

        sb.append("KPI Summary,Value\n");
        sb.append(csvEscape("Live Occupancy Rate")).append(',')
          .append(csvEscape(kpi.get("occupancyPct") + "% (" + kpi.get("activeSessions") + "/" + analytics.get("totalWorkstations") + " PCs)")).append('\n');
        sb.append("Total Bookings Today,").append(kpi.get("totalBookingsToday")).append('\n');
        sb.append("Check-In Compliance Rate,").append(kpi.get("checkInCompliancePct")).append("%\n");
        sb.append("No-Show Auto-Releases,").append(kpi.get("noShowCount")).append('\n');
        sb.append("Average Session Duration,").append(csvEscape(String.valueOf(kpi.get("avgSessionLabel")))).append('\n');
        sb.append("Prevented Conflicts,").append(kpi.get("preventedConflictsCount")).append('\n');
        sb.append("Force Releases,").append(kpi.get("forceReleaseCount")).append('\n');
        sb.append("Maintenance Downtime PCs,").append(kpi.get("maintenanceCount")).append('\n').append('\n');

        sb.append("Workstation ID,Zone,Current Status,Bookings,Booked Hours,Utilization (%)\n");
        for (Map<String, Object> ws : pcs) {
            sb.append(csvEscape(String.valueOf(ws.get("id")))).append(',')
              .append(csvEscape(String.valueOf(ws.get("zone")))).append(',')
              .append(csvEscape(String.valueOf(ws.get("currentStatus")))).append(',')
              .append(ws.get("bookingCount")).append(',')
              .append(ws.get("bookedHours")).append(',')
              .append(ws.get("utilizationPct")).append("%\n");
        }

        sb.append("\nHour (Intl),Hour (Eth.),Active Bookings,Utilization (%),Live Peak?\n");
        for (Map<String, Object> h : hours) {
            sb.append(csvEscape(String.valueOf(h.get("intlLabel")))).append(',')
              .append(csvEscape(String.valueOf(h.get("ethLabel")))).append(',')
              .append(h.get("activeCount")).append(',')
              .append(h.get("utilizationPct")).append("%,")
              .append(Boolean.TRUE.equals(h.get("isPeak")) ? "Peak" : "Normal").append('\n');
        }
        return sb.toString();
    }

    private Map<String, Object> makeStatusSlice(String status, String label, int count, int total, String color) {
        int pct = total > 0 ? (int) Math.round((count * 100.0) / total) : 0;
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("status", status);
        m.put("label", label);
        m.put("count", count);
        m.put("pct", pct);
        m.put("color", color);
        return m;
    }

    private String formatDurationLabel(int minutes) {
        if (minutes <= 0) {
            return "—";
        }
        int h = minutes / 60;
        int m = minutes % 60;
        if (h == 0) {
            return m + "m";
        }
        if (m == 0) {
            return h + "h";
        }
        return h + "h " + m + "m";
    }

    private String csvEscape(String value) {
        String s = value == null ? "" : value;
        if (s.contains(",") || s.contains("\"") || s.contains("\n")) {
            return "\"" + s.replace("\"", "\"\"") + "\"";
        }
        return s;
    }
}
