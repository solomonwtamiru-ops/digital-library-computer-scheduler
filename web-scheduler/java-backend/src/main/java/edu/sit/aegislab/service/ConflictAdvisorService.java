package edu.sit.aegislab.service;

import edu.sit.aegislab.model.Booking;
import edu.sit.aegislab.model.BookingStatus;
import edu.sit.aegislab.model.DemandLevel;
import edu.sit.aegislab.model.Workstation;
import edu.sit.aegislab.model.WorkstationStatus;
import edu.sit.aegislab.policy.LibraryPolicy;
import edu.sit.aegislab.repository.FileDataStore;
import edu.sit.aegislab.util.TimeFormatUtil;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Smart Booking & Conflict Advisor Engine in pure Java.
 * Uses recursion to locate contiguous future slots and Comparators to rank PCs.
 */
public class ConflictAdvisorService {

    private final FileDataStore store;
    private final SchedulerService schedulerService;

    public ConflictAdvisorService(FileDataStore store, SchedulerService schedulerService) {
        this.store = store;
        this.schedulerService = schedulerService;
    }

    /**
     * Recursively scans forward across the 21 operating hours (9:00 AM - 6:00 AM) to find
     * the earliest conflict-free contiguous block of `durationHours` on `pcId`.
     *
     * @param pcId target workstation ID
     * @param dateKey YYYY-MM-DD operating day key
     * @param candidateIdx 0-based index into OPERATING_HOURS_ORDER (0..20)
     * @param durationHours requested duration in hours (1..4)
     * @param bookings list of all bookings
     * @param effectiveNow current effective epoch ms
     * @return matching operating slot index [0..20], or -1 if none exists on this date
     */
    public int findNextContiguousSlot(
        String pcId,
        String dateKey,
        int candidateIdx,
        int durationHours,
        List<Booking> bookings,
        long effectiveNow
    ) {
        if (candidateIdx < 0 || candidateIdx + durationHours > TimeFormatUtil.OPERATING_HOURS_ORDER.length) {
            return -1;
        }
        LocalDate baseDate = TimeFormatUtil.parseDateKey(dateKey, effectiveNow);
        if (isRangeFree(pcId, baseDate, candidateIdx, durationHours, bookings, effectiveNow)) {
            return candidateIdx;
        }
        return findNextContiguousSlot(pcId, dateKey, candidateIdx + 1, durationHours, bookings, effectiveNow);
    }

    private boolean isRangeFree(
        String pcId,
        LocalDate baseDate,
        int startIdx,
        int durationHours,
        List<Booking> bookings,
        long effectiveNow
    ) {
        if (startIdx < 0 || startIdx + durationHours > TimeFormatUtil.OPERATING_HOURS_ORDER.length) {
            return false;
        }
        int startHour = TimeFormatUtil.OPERATING_HOURS_ORDER[startIdx];
        int endHour = TimeFormatUtil.OPERATING_HOURS_ORDER[startIdx + durationHours - 1];
        long startMs = TimeFormatUtil.resolveSlotStartEpochMs(baseDate, startHour);
        long endMs = TimeFormatUtil.resolveSlotStartEpochMs(baseDate, endHour) + 3_600_000L;

        if (startMs + 3_600_000L <= effectiveNow) {
            return false;
        }

        for (Booking b : bookings) {
            if (b.getPcId().equalsIgnoreCase(pcId)
                && b.isActive()
                && SchedulerService.intervalsOverlap(startMs, endMs, b.getStartAtEpochMs(), b.getEndAtEpochMs())) {
                return false;
            }
        }
        return true;
    }

    private int extractPcNumber(String pcId) {
        try {
            return Integer.parseInt(pcId.replaceAll("\\D+", ""));
        } catch (NumberFormatException ex) {
            return 99;
        }
    }

    /**
     * Evaluates a booking request and returns status, detailed International + Ethiopian
     * conflict descriptions, and up to 3 ranked 1-click actionable fixes.
     */
    public synchronized Map<String, Object> analyzeBookingRequest(
        String pcId,
        String dateKey,
        int startHour,
        int durationHours,
        String userId
    ) {
        schedulerService.releaseExpiredNoShows();
        long effectiveNow = store.getEffectiveNow();
        LocalDate baseDate = TimeFormatUtil.parseDateKey(dateKey, effectiveNow);
        String resolvedDateKey = baseDate.toString();
        String normalizedUserId = userId == null ? "" : userId.trim().toUpperCase();

        Workstation ws = store.findWorkstationById(pcId).orElse(null);
        int startIdx = TimeFormatUtil.getOperatingSlotIndex(startHour);
        int safeDur = Math.max(1, Math.min(LibraryPolicy.MAX_SESSION_HOURS, durationHours));

        List<Map<String, Object>> conflicts = new ArrayList<>();
        List<Map<String, Object>> recommendations = new ArrayList<>();

        if (durationHours < 1 || durationHours > LibraryPolicy.MAX_SESSION_HOURS) {
            conflicts.add(makeConflict(
                "EXCEEDS_4HR_CAP",
                "Exceeds 4-Hour Maximum Cap",
                "Session length (" + durationHours + " hrs) must be between 1 and 4 hours (240 minutes max)."
            ));
        }

        if (startIdx == -1) {
            conflicts.add(makeConflict(
                "OUTSIDE_HOURS",
                "Outside Operating Hours",
                "Selected hour (" + TimeFormatUtil.formatInternationalHour(startHour)
                    + ") falls outside Digital Library operating hours (9:00 AM – 06:00 AM)."
            ));
        } else if (startIdx + safeDur > TimeFormatUtil.OPERATING_HOURS_ORDER.length) {
            conflicts.add(makeConflict(
                "OUTSIDE_HOURS",
                "Exceeds 06:00 AM Closing Time",
                TimeFormatUtil.formatInternationalHour(startHour) + " ("
                    + TimeFormatUtil.formatEthiopianTime(startHour) + ") for " + safeDur
                    + " hr(s) runs past the 06:00 AM closing boundary."
            ));
        }

        int clampedStartIdx = startIdx == -1 ? 0 : startIdx;
        int clampedEndIdx = Math.min(TimeFormatUtil.OPERATING_HOURS_ORDER.length - 1, clampedStartIdx + safeDur - 1);
        long reqStartMs = TimeFormatUtil.resolveSlotStartEpochMs(baseDate, TimeFormatUtil.OPERATING_HOURS_ORDER[clampedStartIdx]);
        long reqEndMs = TimeFormatUtil.resolveSlotStartEpochMs(baseDate, TimeFormatUtil.OPERATING_HOURS_ORDER[clampedEndIdx]) + 3_600_000L;

        if (startIdx != -1 && reqStartMs + 3_600_000L <= effectiveNow) {
            conflicts.add(makeConflict(
                "PAST_SLOT",
                "Time Slot Already Passed",
                TimeFormatUtil.formatInternationalHour(startHour) + " ("
                    + TimeFormatUtil.formatEthiopianTime(startHour) + ") on "
                    + TimeFormatUtil.formatEthiopianDate(baseDate) + " has already ended."
            ));
        }

        if (ws != null && ws.isMaintenance()) {
            conflicts.add(makeConflict(
                "PC_MAINTENANCE",
                ws.getId() + " Under Maintenance",
                ws.getId() + " is offline (" + ws.getMaintenanceReason() + ")."
            ));
        }

        Booking collidingPcBooking = null;
        if (ws != null && startIdx != -1) {
            for (Booking b : store.getBookingsInternal()) {
                if (b.getPcId().equalsIgnoreCase(ws.getId())
                    && b.isActive()
                    && SchedulerService.intervalsOverlap(reqStartMs, reqEndMs, b.getStartAtEpochMs(), b.getEndAtEpochMs())) {
                    collidingPcBooking = b;
                    conflicts.add(makeConflict(
                        "PC_SLOT_OCCUPIED",
                        ws.getId() + " Slot Occupied",
                        ws.getId() + " is " + (b.getStatus() == BookingStatus.IN_USE ? "In Use" : "Reserved")
                            + " during " + TimeFormatUtil.formatDualTimeRange(b.getStartAtEpochMs(), b.getEndAtEpochMs()) + "."
                    ));
                    break;
                }
            }
        }

        Booking userActiveBooking = null;
        boolean hasUserCollision = false;
        if (!normalizedUserId.isEmpty()) {
            for (Booking b : store.getBookingsInternal()) {
                if (b.getUserId().equalsIgnoreCase(normalizedUserId) && b.isActive()) {
                    userActiveBooking = b;
                    if (startIdx == -1 || SchedulerService.intervalsOverlap(reqStartMs, reqEndMs, b.getStartAtEpochMs(), b.getEndAtEpochMs())) {
                        hasUserCollision = true;
                        conflicts.add(makeConflict(
                            "USER_DOUBLE_BOOKING",
                            "Active Session Rule (1 PC Per User)",
                            "You already hold an active booking on " + b.getPcId()
                                + " (" + TimeFormatUtil.formatDualTimeRange(b.getStartAtEpochMs(), b.getEndAtEpochMs())
                                + "). Cancel it before booking another slot."
                        ));
                    }
                    break;
                }
            }
        }

        // Rank alternatives using utilization + PC proximity Comparator
        Map<String, Integer> usageCounts = computeUsageMap();
        boolean requestedInFuture = startIdx != -1 && (reqStartMs + 3_600_000L) > effectiveNow;

        if (!hasUserCollision && !conflicts.isEmpty() && requestedInFuture) {
            int targetNum = extractPcNumber(pcId);
            List<Workstation> freeAlternatives = new ArrayList<>();
            for (Workstation cand : store.getWorkstations()) {
                if (!cand.getId().equalsIgnoreCase(pcId)
                    && !cand.isMaintenance()
                    && isRangeFree(cand.getId(), baseDate, startIdx, safeDur, store.getBookingsInternal(), effectiveNow)) {
                    freeAlternatives.add(cand);
                }
            }
            freeAlternatives.sort(
                Comparator.comparingInt((Workstation w) -> usageCounts.getOrDefault(w.getId(), 0))
                    .thenComparingInt(w -> Math.abs(extractPcNumber(w.getId()) - targetNum))
            );
            if (!freeAlternatives.isEmpty()) {
                Workstation alt = freeAlternatives.get(0);
                recommendations.add(makeRecommendation(
                    "rec-switch-pc",
                    "SWITCH_PC",
                    "Switch to " + alt.getId(),
                    "Switch to " + alt.getId() + " (Same Time)",
                    "Available " + TimeFormatUtil.formatDualTimeRange(reqStartMs, reqEndMs),
                    alt.getId(), resolvedDateKey, startHour, startIdx, startIdx + safeDur - 1, safeDur
                ));
            }
        }

        // Recursive next open window on the same PC
        if (!hasUserCollision && ws != null && !ws.isMaintenance()) {
            int nextStart = startIdx != -1 ? startIdx + 1 : 0;
            int foundIdx = findNextContiguousSlot(
                ws.getId(), resolvedDateKey, nextStart, safeDur, store.getBookingsInternal(), effectiveNow
            );
            if (foundIdx == -1 && nextStart > 0) {
                foundIdx = findNextContiguousSlot(
                    ws.getId(), resolvedDateKey, 0, safeDur, store.getBookingsInternal(), effectiveNow
                );
            }
            if (foundIdx != -1) {
                int fStartHr = TimeFormatUtil.OPERATING_HOURS_ORDER[foundIdx];
                int fEndHr = TimeFormatUtil.OPERATING_HOURS_ORDER[foundIdx + safeDur - 1];
                long nextStartMs = TimeFormatUtil.resolveSlotStartEpochMs(baseDate, fStartHr);
                long nextEndMs = TimeFormatUtil.resolveSlotStartEpochMs(baseDate, fEndHr) + 3_600_000L;
                recommendations.add(makeRecommendation(
                    "rec-move-window",
                    "MOVE_WINDOW",
                    "Move to " + TimeFormatUtil.formatInternationalHour(fStartHr),
                    "Next Open Window on " + ws.getId(),
                    TimeFormatUtil.formatDualTimeRange(nextStartMs, nextEndMs) + " (" + safeDur + " hr" + (safeDur > 1 ? "s" : "") + ")",
                    ws.getId(), resolvedDateKey, fStartHr, foundIdx, foundIdx + safeDur - 1, safeDur
                ));
            }
        }

        // Fit available gap (trim duration)
        if (!hasUserCollision && ws != null && !ws.isMaintenance() && startIdx != -1 && requestedInFuture && safeDur > 1) {
            int maxFit = 0;
            for (int len = 1; len < safeDur; len++) {
                if (isRangeFree(ws.getId(), baseDate, startIdx, len, store.getBookingsInternal(), effectiveNow)) {
                    maxFit = len;
                } else {
                    break;
                }
            }
            if (maxFit >= 1) {
                int trimEndHr = TimeFormatUtil.OPERATING_HOURS_ORDER[startIdx + maxFit - 1];
                long trimEndMs = TimeFormatUtil.resolveSlotStartEpochMs(baseDate, trimEndHr) + 3_600_000L;
                String note = collidingPcBooking != null
                    ? " before the " + TimeFormatUtil.formatTime12h(collidingPcBooking.getStartAtEpochMs()) + " booking"
                    : "";
                recommendations.add(makeRecommendation(
                    "rec-trim-duration",
                    "TRIM_DURATION",
                    "Trim to " + maxFit + " hr" + (maxFit > 1 ? "s" : ""),
                    "Fit Available Gap on " + ws.getId(),
                    "Adjust to " + maxFit + " hr" + (maxFit > 1 ? "s" : "") + " ("
                        + TimeFormatUtil.formatDualTimeRange(reqStartMs, trimEndMs) + ")" + note,
                    ws.getId(), resolvedDateKey, startHour, startIdx, startIdx + maxFit - 1, maxFit
                ));
            }
        }

        String status = "CLEAR";
        if (!conflicts.isEmpty()) {
            status = "CONFLICT";
        } else if (userActiveBooking != null) {
            status = "WARNING";
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("status", status);
        result.put("conflicts", conflicts);
        result.put("recommendations", recommendations.subList(0, Math.min(3, recommendations.size())));
        result.put("summaryText", "CLEAR".equals(status)
            ? "No conflicts detected · Ready to book"
            : (!conflicts.isEmpty() ? String.valueOf(conflicts.get(0).get("message")) : "Review active booking advisory"));
        return result;
    }

    /**
     * Scans PC-01–PC-26 across all 21 operating hours to compute smart recommendations.
     */
    public synchronized Map<String, Object> getSmartSlotRecommendations(
        String dateKey,
        Integer requestedStartHour,
        int durationHours
    ) {
        schedulerService.releaseExpiredNoShows();
        long effectiveNow = store.getEffectiveNow();
        LocalDate baseDate = TimeFormatUtil.parseDateKey(dateKey, effectiveNow);
        String resolvedDateKey = baseDate.toString();
        int dur = Math.max(1, Math.min(LibraryPolicy.MAX_SESSION_HOURS, durationHours));

        Map<String, Integer> usageCounts = computeUsageMap();
        List<Workstation> freeNow = new ArrayList<>();
        int activeNow = 0;
        int maintCount = 0;

        for (Workstation ws : store.getWorkstations()) {
            if (ws.isMaintenance()) {
                maintCount++;
            } else if (ws.getStatus() == WorkstationStatus.AVAILABLE) {
                freeNow.add(ws);
            } else {
                activeNow++;
            }
        }
        freeNow.sort(Comparator.comparingInt(w -> usageCounts.getOrDefault(w.getId(), 0)));

        int operational = Math.max(1, store.getWorkstations().size() - maintCount);
        int occupancyPct = (int) Math.round((activeNow * 100.0) / operational);
        DemandLevel demandLevel = LibraryPolicy.getDemandLevel(occupancyPct);

        List<Map<String, Object>> slots = new ArrayList<>();
        List<Map<String, Object>> upcoming = new ArrayList<>();

        for (int idx = 0; idx < TimeFormatUtil.OPERATING_HOURS_ORDER.length; idx++) {
            int hour24 = TimeFormatUtil.OPERATING_HOURS_ORDER[idx];
            long startMs = TimeFormatUtil.resolveSlotStartEpochMs(baseDate, hour24);
            long endMs = startMs + 3_600_000L;
            boolean passed = endMs <= effectiveNow;

            int bookedPcs = 0;
            for (Workstation ws : store.getWorkstations()) {
                if (ws.isMaintenance()) {
                    continue;
                }
                for (Booking b : store.getBookingsInternal()) {
                    if (b.getPcId().equalsIgnoreCase(ws.getId())
                        && b.isActive()
                        && SchedulerService.intervalsOverlap(startMs, endMs, b.getStartAtEpochMs(), b.getEndAtEpochMs())) {
                        bookedPcs++;
                        break;
                    }
                }
            }
            int availCount = Math.max(0, operational - bookedPcs);

            Map<String, Object> slotMap = new LinkedHashMap<>();
            slotMap.put("index", idx);
            slotMap.put("hour24", hour24);
            slotMap.put("startMs", startMs);
            slotMap.put("endMs", endMs);
            slotMap.put("intlLabel", TimeFormatUtil.formatInternationalHour(hour24));
            slotMap.put("ethLabel", TimeFormatUtil.formatEthiopianTime(hour24));
            slotMap.put("bookedCount", bookedPcs);
            slotMap.put("availableCount", availCount);
            slotMap.put("isPassed", passed);
            slots.add(slotMap);

            if (!passed && idx + dur <= TimeFormatUtil.OPERATING_HOURS_ORDER.length && availCount > 0) {
                upcoming.add(slotMap);
            }
        }

        List<Map<String, Object>> quietestHours = new ArrayList<>(upcoming);
        quietestHours.sort(
            Comparator.comparingInt((Map<String, Object> s) -> ((Number) s.get("bookedCount")).intValue())
                .thenComparingInt(s -> ((Number) s.get("index")).intValue())
        );
        if (quietestHours.size() > 4) {
            quietestHours = new ArrayList<>(quietestHours.subList(0, 4));
        }

        int selectedHour = requestedStartHour != null
            ? requestedStartHour
            : (!upcoming.isEmpty() ? ((Number) upcoming.get(0).get("hour24")).intValue() : 9);
        int selectedStartIdx = TimeFormatUtil.getOperatingSlotIndex(selectedHour);
        int selectedEndIdx = selectedStartIdx != -1 ? selectedStartIdx + dur - 1 : -1;

        List<Map<String, Object>> availablePcsForSelection = new ArrayList<>();
        if (selectedStartIdx != -1) {
            for (Workstation ws : store.getWorkstations()) {
                if (!ws.isMaintenance()
                    && isRangeFree(ws.getId(), baseDate, selectedStartIdx, dur, store.getBookingsInternal(), effectiveNow)) {
                    Map<String, Object> wsMap = new LinkedHashMap<>();
                    wsMap.put("id", ws.getId());
                    wsMap.put("zone", ws.getZone());
                    wsMap.put("specsCompact", "Win 11 · 8GB RAM");
                    wsMap.put("priorBookings", usageCounts.getOrDefault(ws.getId(), 0));
                    availablePcsForSelection.add(wsMap);
                }
            }
        }

        Map<String, Object> congestion = new LinkedHashMap<>();
        congestion.put("levelId", demandLevel.getId());
        congestion.put("label", demandLevel == DemandLevel.PEAK
            ? "Peak Congestion — Based on live student activity"
            : demandLevel.getLabel() + " Demand — Based on live student activity");
        congestion.put("occupancyPct", occupancyPct);
        congestion.put("availableCount", freeNow.size());
        congestion.put("totalCount", store.getWorkstations().size());

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("dateKey", resolvedDateKey);
        out.put("selectedHour", selectedHour);
        out.put("selectedStartIdx", selectedStartIdx);
        out.put("selectedEndIdx", selectedEndIdx);
        out.put("slots", slots);
        if (!freeNow.isEmpty()) {
            Workstation best = freeNow.get(0);
            Map<String, Object> bestMap = new LinkedHashMap<>();
            bestMap.put("id", best.getId());
            bestMap.put("zone", best.getZone());
            bestMap.put("specsCompact", "Win 11 · 8GB RAM");
            out.put("bestAvailableNow", bestMap);
        } else {
            out.put("bestAvailableNow", null);
        }
        out.put("quietestHours", quietestHours);
        out.put("availablePcsForSelection", availablePcsForSelection);
        out.put("congestionAdvisory", congestion);
        return out;
    }

    private Map<String, Integer> computeUsageMap() {
        Map<String, Integer> map = new HashMap<>();
        for (Booking b : store.getBookingsInternal()) {
            if (b.getStatus() != BookingStatus.CANCELLED) {
                map.put(b.getPcId(), map.getOrDefault(b.getPcId(), 0) + 1);
            }
        }
        return map;
    }

    private Map<String, Object> makeConflict(String code, String title, String message) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("code", code);
        m.put("title", title);
        m.put("message", message);
        return m;
    }

    private Map<String, Object> makeRecommendation(
        String id, String type, String buttonLabel, String title, String description,
        String pcId, String dateKey, int startHour, int startIdx, int endIdx, int durationHours
    ) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("pcId", pcId);
        payload.put("dateKey", dateKey);
        payload.put("startHour", startHour);
        payload.put("startIdx", startIdx);
        payload.put("endIdx", endIdx);
        payload.put("durationHours", durationHours);

        Map<String, Object> rec = new LinkedHashMap<>();
        rec.put("id", id);
        rec.put("type", type);
        rec.put("buttonLabel", buttonLabel);
        rec.put("title", title);
        rec.put("description", description);
        rec.put("payload", payload);
        return rec;
    }
}
