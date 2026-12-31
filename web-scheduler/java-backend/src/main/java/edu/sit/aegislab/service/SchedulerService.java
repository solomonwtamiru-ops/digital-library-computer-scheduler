package edu.sit.aegislab.service;

import edu.sit.aegislab.exception.BookingConflictException;
import edu.sit.aegislab.exception.DurationLimitExceededException;
import edu.sit.aegislab.exception.InvalidSitIdException;
import edu.sit.aegislab.exception.UnauthorizedActionException;
import edu.sit.aegislab.exception.WorkstationMaintenanceException;
import edu.sit.aegislab.model.Booking;
import edu.sit.aegislab.model.BookingStatus;
import edu.sit.aegislab.model.User;
import edu.sit.aegislab.model.Workstation;
import edu.sit.aegislab.model.WorkstationStatus;
import edu.sit.aegislab.policy.LibraryPolicy;
import edu.sit.aegislab.repository.FileDataStore;
import edu.sit.aegislab.util.TimeFormatUtil;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Queue;
import java.util.UUID;

/**
 * Core scheduling engine enforcing SIT Digital Library rules:
 * cross-midnight hours (9 AM - 6 AM), 4-hour max cap, double-booking prevention,
 * 1 active booking per user, 5-minute no-show grace Queue sweep, and librarian RBAC controls.
 */
public class SchedulerService {

    private final FileDataStore store;
    private final AuthService authService;

    public SchedulerService(FileDataStore store, AuthService authService) {
        this.store = store;
        this.authService = authService;
    }

    /**
     * Strict interval overlap rule: startA < endB && endA > startB.
     */
    public static boolean intervalsOverlap(long startA, long endA, long startB, long endB) {
        return startA < endB && endA > startB;
    }

    /**
     * Sweeps PriorityQueue of RESERVED bookings past the 5-minute grace window and completes finished IN_USE sessions.
     *
     * @return list of released workstation IDs / event descriptions for UI toast notification
     */
    public synchronized List<String> releaseExpiredNoShows() {
        long effectiveNow = store.getEffectiveNow();
        List<String> releasedEvents = new ArrayList<>();
        boolean changed = false;

        // Drain expired entries from PriorityQueue<Booking> in O(log n) order
        Queue<Booking> graceQueue = store.getGraceQueue();
        while (!graceQueue.isEmpty() && graceQueue.peek().getGraceExpiresAtEpochMs() <= effectiveNow) {
            Booking expired = graceQueue.poll();
            if (expired.getStatus() == BookingStatus.RESERVED) {
                expired.setStatus(BookingStatus.NO_SHOW);
                expired.setEndedAtEpochMs(effectiveNow);
                store.addAuditLog(
                    "NO_SHOW_AUTO_RELEASED",
                    expired.getPcId(),
                    expired.getUserId(),
                    "SYSTEM",
                    "No-Show Auto-Released: 5-minute grace window expired for " + expired.getBookingId()
                        + " (" + expired.getUserId() + ").",
                    effectiveNow
                );
                releasedEvents.add(expired.getPcId() + " auto-released after 5-min no-show grace period.");
                changed = true;
            }
        }

        // Complete IN_USE sessions that have reached endAtEpochMs
        for (Booking b : store.getBookingsInternal()) {
            if (b.getStatus() == BookingStatus.IN_USE && effectiveNow >= b.getEndAtEpochMs()) {
                b.setStatus(BookingStatus.COMPLETED);
                b.setEndedAtEpochMs(effectiveNow);
                store.addAuditLog(
                    "SESSION_COMPLETED",
                    b.getPcId(),
                    b.getUserId(),
                    "SYSTEM",
                    "Session " + b.getBookingId() + " completed after " + b.getDurationMinutes() + "m.",
                    effectiveNow
                );
                releasedEvents.add(b.getPcId() + " session completed.");
                changed = true;
            }
        }

        recomputeWorkstationStatuses();
        if (changed) {
            store.persistScheduleAndLogs();
        }
        return releasedEvents;
    }

    /**
     * Synchronizes each Workstation's live status (AVAILABLE, RESERVED, IN_USE, MAINTENANCE).
     */
    public synchronized void recomputeWorkstationStatuses() {
        long effectiveNow = store.getEffectiveNow();
        for (Workstation ws : store.getWorkstations()) {
            if (ws.isMaintenance()) {
                continue;
            }
            WorkstationStatus nextStatus = WorkstationStatus.AVAILABLE;
            for (Booking b : store.getBookingsInternal()) {
                if (!b.getPcId().equalsIgnoreCase(ws.getId()) || !b.isActive()) {
                    continue;
                }
                if (b.getStatus() == BookingStatus.IN_USE) {
                    nextStatus = WorkstationStatus.IN_USE;
                    break;
                }
                if (b.getStatus() == BookingStatus.RESERVED && effectiveNow >= b.getCreatedAtEpochMs()) {
                    nextStatus = WorkstationStatus.RESERVED;
                }
            }
            ws.setStatus(nextStatus);
        }
    }

    /**
     * Creates a new workstation reservation enforcing every Digital Library rule.
     */
    public synchronized Booking createBooking(
        String rawUserId,
        String userName,
        String rawRole,
        String pcId,
        String dateKey,
        int startHour,
        int durationHours,
        long explicitStartMs,
        long explicitEndMs,
        boolean rulesAcknowledged
    ) throws InvalidSitIdException, DurationLimitExceededException,
             WorkstationMaintenanceException, BookingConflictException, UnauthorizedActionException {

        releaseExpiredNoShows();
        long effectiveNow = store.getEffectiveNow();
        String normalizedUserId = rawUserId == null ? "" : rawUserId.trim().toUpperCase();

        if (normalizedUserId.isEmpty()) {
            throw new InvalidSitIdException("Please enter a valid non-empty user ID to reserve a PC.");
        }

        User actor = authService.resolveActor(normalizedUserId, rawRole);
        if (actor.getMaxAllowedMinutes() <= 0) {
            throw new UnauthorizedActionException("Guest accounts are read-only. Sign in to reserve a workstation.");
        }

        Optional<Workstation> wsOpt = store.findWorkstationById(pcId);
        if (wsOpt.isEmpty()) {
            throw new InvalidSitIdException("Workstation " + pcId + " was not found.");
        }
        Workstation ws = wsOpt.get();

        if (ws.isMaintenance()) {
            throw new WorkstationMaintenanceException(
                ws.getId() + " is currently under maintenance (" + ws.getMaintenanceReason() + "). Choose another PC."
            );
        }

        long startAt;
        long endAt;
        int resolvedDurHours;
        int resolvedStartHour;
        String resolvedDateKey;

        if (explicitStartMs > 0L && explicitEndMs > 0L) {
            startAt = explicitStartMs;
            endAt = explicitEndMs;
            int durMinutes = (int) Math.round((endAt - startAt) / 60000.0);
            if (durMinutes < 15) {
                throw new DurationLimitExceededException("Session duration must be at least 15 minutes.");
            }
            if (durMinutes > LibraryPolicy.MAX_SESSION_MINUTES) {
                throw new DurationLimitExceededException(
                    "Hard cap exceeded: maximum session duration is " + LibraryPolicy.MAX_SESSION_MINUTES + " minutes (4 hours)."
                );
            }
            if (endAt <= effectiveNow || startAt < effectiveNow - 3_600_000L) {
                throw new DurationLimitExceededException("That time slot has already passed. Please choose an upcoming slot.");
            }
            LocalDate ld = Instant.ofEpochMilli(startAt).atZone(ZoneId.systemDefault()).toLocalDate();
            resolvedStartHour = Instant.ofEpochMilli(startAt).atZone(ZoneId.systemDefault()).getHour();
            resolvedDateKey = (dateKey != null && !dateKey.isBlank()) ? dateKey : ld.toString();
            resolvedDurHours = Math.max(1, (int) Math.ceil(durMinutes / 60.0));
        } else {
            if (durationHours < 1 || durationHours > LibraryPolicy.MAX_SESSION_HOURS) {
                throw new DurationLimitExceededException(
                    "Hard cap exceeded: session duration must be between 1 and " + LibraryPolicy.MAX_SESSION_HOURS + " hours."
                );
            }
            if (!LibraryPolicy.isOperatingHour(startHour)) {
                throw new DurationLimitExceededException(
                    "Start hour must fall inside Digital Library operating hours (9:00 AM – 06:00 AM)."
                );
            }
            int normStart = LibraryPolicy.normalizeHour(startHour);
            if (normStart + durationHours > 24 + LibraryPolicy.OPERATING_END_HOUR) {
                throw new DurationLimitExceededException(
                    "Session would extend past the 06:00 AM closing boundary."
                );
            }
            LocalDate baseDate = TimeFormatUtil.parseDateKey(dateKey, effectiveNow);
            resolvedDateKey = baseDate.toString();
            resolvedStartHour = startHour;
            resolvedDurHours = durationHours;
            startAt = TimeFormatUtil.resolveSlotStartEpochMs(baseDate, startHour);
            endAt = startAt + durationHours * 3_600_000L;
            if (endAt <= effectiveNow) {
                throw new DurationLimitExceededException("That time slot has already passed. Please choose an upcoming slot.");
            }
        }

        if (!rulesAcknowledged) {
            throw new InvalidSitIdException(
                "You must acknowledge the mandatory Digital Library Q6 rules and No-UPS notice before confirming.",
                "RULES_REQUIRED"
            );
        }

        // Check workstation overlap
        for (Booking existing : store.getBookingsInternal()) {
            if (existing.getPcId().equalsIgnoreCase(ws.getId())
                && existing.isActive()
                && intervalsOverlap(startAt, endAt, existing.getStartAtEpochMs(), existing.getEndAtEpochMs())) {
                store.incrementConflictCount();
                store.addAuditLog(
                    "CONFLICT_PREVENTED",
                    ws.getId(),
                    normalizedUserId,
                    normalizedUserId,
                    "Blocked double-booking on " + ws.getId() + " (" + TimeFormatUtil.formatDualTimeRange(startAt, endAt) + ").",
                    effectiveNow
                );
                store.persistScheduleAndLogs();
                throw new BookingConflictException(
                    "Double-booking blocked: " + ws.getId() + " is already "
                        + (existing.getStatus() == BookingStatus.IN_USE ? "In Use" : "Reserved")
                        + " from " + TimeFormatUtil.formatTime12h(existing.getStartAtEpochMs())
                        + " to " + TimeFormatUtil.formatTime12h(existing.getEndAtEpochMs()) + "."
                );
            }
        }

        // Check 1 active booking per user rule
        for (Booking existing : store.getBookingsInternal()) {
            if (existing.getUserId().equalsIgnoreCase(normalizedUserId)
                && existing.isActive()
                && intervalsOverlap(startAt, endAt, existing.getStartAtEpochMs(), existing.getEndAtEpochMs())) {
                store.incrementConflictCount();
                store.addAuditLog(
                    "CONFLICT_PREVENTED",
                    ws.getId(),
                    normalizedUserId,
                    normalizedUserId,
                    "Blocked concurrent user booking (" + existing.getPcId() + " already active).",
                    effectiveNow
                );
                store.persistScheduleAndLogs();
                throw new BookingConflictException(
                    "Single active session rule: you already have an active reservation on "
                        + existing.getPcId() + " (" + TimeFormatUtil.formatTime12h(existing.getStartAtEpochMs())
                        + " – " + TimeFormatUtil.formatTime12h(existing.getEndAtEpochMs())
                        + "). Cancel it before booking another PC."
                );
            }
        }

        long graceStart = Math.max(startAt, effectiveNow);
        long graceExpiresAt = graceStart + LibraryPolicy.GRACE_PERIOD_MS;
        String bookingId = "BK-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();

        Booking created = new Booking(
            bookingId,
            ws.getId(),
            normalizedUserId,
            (userName != null && !userName.isBlank()) ? userName : actor.getFullName(),
            actor.getRole(),
            resolvedDateKey,
            resolvedStartHour,
            resolvedDurHours,
            startAt,
            endAt,
            BookingStatus.RESERVED,
            true,
            effectiveNow,
            graceExpiresAt,
            0L,
            0L
        );

        store.save(created);
        store.addAuditLog(
            "BOOKING_CREATED",
            ws.getId(),
            normalizedUserId,
            normalizedUserId,
            "Reserved " + TimeFormatUtil.formatDualTimeRange(startAt, endAt)
                + ". Rules acknowledged; 5-min check-in timer started.",
            effectiveNow
        );
        recomputeWorkstationStatuses();
        store.persistScheduleAndLogs();
        return created;
    }

    /**
     * Transitions a RESERVED booking to IN_USE within the 5-minute grace window.
     */
    public synchronized Booking checkInBooking(String bookingId, String actorId, String actorRoleStr)
        throws InvalidSitIdException, UnauthorizedActionException, BookingConflictException {
        releaseExpiredNoShows();
        long effectiveNow = store.getEffectiveNow();
        Booking target = store.findById(bookingId)
            .orElseThrow(() -> new InvalidSitIdException("Reservation " + bookingId + " not found."));

        if (target.getStatus() != BookingStatus.RESERVED) {
            throw new BookingConflictException("Only Reserved bookings can be checked in.");
        }

        User actor = authService.resolveActor(actorId, actorRoleStr);
        if (!actor.canActOnBooking(target.getUserId())) {
            throw new UnauthorizedActionException("You do not have permission to check in this reservation.");
        }

        if (effectiveNow >= target.getGraceExpiresAtEpochMs()) {
            releaseExpiredNoShows();
            throw new BookingConflictException("The 5-minute check-in grace window has expired. Workstation auto-released.");
        }

        target.setStatus(BookingStatus.IN_USE);
        target.setCheckedInAtEpochMs(effectiveNow);
        store.save(target);

        boolean librarianAssist = actor.canForceRelease() && !target.getUserId().equalsIgnoreCase(actor.getId());
        store.addAuditLog(
            "CHECK_IN",
            target.getPcId(),
            target.getUserId(),
            actor.getId(),
            librarianAssist
                ? "Checked in by librarian (" + actor.getId() + ") for " + target.getUserId() + "."
                : "Checked in to " + target.getPcId() + " within 5-minute grace window.",
            effectiveNow
        );
        recomputeWorkstationStatuses();
        store.persistScheduleAndLogs();
        return target;
    }

    /**
     * Cancels an active booking owned by the caller or by a Librarian.
     */
    public synchronized Booking cancelBooking(String bookingId, String actorId, String actorRoleStr)
        throws InvalidSitIdException, UnauthorizedActionException, BookingConflictException {
        long effectiveNow = store.getEffectiveNow();
        Booking target = store.findById(bookingId)
            .orElseThrow(() -> new InvalidSitIdException("Reservation " + bookingId + " not found."));

        if (!target.isActive()) {
            throw new BookingConflictException("Active reservation not found.");
        }

        User actor = authService.resolveActor(actorId, actorRoleStr);
        if (!actor.canActOnBooking(target.getUserId())) {
            throw new UnauthorizedActionException("You can only cancel your own reservation.");
        }

        target.setStatus(BookingStatus.CANCELLED);
        target.setEndedAtEpochMs(effectiveNow);
        store.save(target);
        store.addAuditLog(
            "BOOKING_CANCELLED",
            target.getPcId(),
            target.getUserId(),
            actor.getId(),
            "Booking " + target.getBookingId() + " cancelled; " + target.getPcId() + " returned to Available.",
            effectiveNow
        );
        recomputeWorkstationStatuses();
        store.persistScheduleAndLogs();
        return target;
    }

    /**
     * Librarian-only: force-releases an active workstation or marks a no-show release.
     */
    public synchronized Booking forceRelease(String bookingId, String actorId, String actorRoleStr, boolean asNoShow)
        throws InvalidSitIdException, UnauthorizedActionException, BookingConflictException {
        User actor = authService.resolveActor(actorId, actorRoleStr);
        if (!actor.canForceRelease()) {
            throw new UnauthorizedActionException("Librarian privileges required to force-release workstations.");
        }

        long effectiveNow = store.getEffectiveNow();
        Booking target = store.findById(bookingId)
            .orElseThrow(() -> new InvalidSitIdException("Active booking not found."));
        if (!target.isActive()) {
            throw new BookingConflictException("Booking " + bookingId + " is not currently active.");
        }

        target.setStatus(asNoShow ? BookingStatus.NO_SHOW : BookingStatus.RELEASED);
        target.setEndedAtEpochMs(effectiveNow);
        store.save(target);
        store.addAuditLog(
            asNoShow ? "NO_SHOW_AUTO_RELEASED" : "FORCE_RELEASED",
            target.getPcId(),
            target.getUserId(),
            actor.getId(),
            asNoShow
                ? "No-show released manually by librarian (" + actor.getId() + ")."
                : "Force-released by librarian (" + actor.getId() + ").",
            effectiveNow
        );
        recomputeWorkstationStatuses();
        store.persistScheduleAndLogs();
        return target;
    }

    /**
     * Librarian-only: toggles maintenance state on a workstation, safely releasing active bookings if enabled.
     */
    public synchronized Workstation toggleMaintenance(String pcId, String reason, String actorId, String actorRoleStr)
        throws InvalidSitIdException, UnauthorizedActionException {
        User actor = authService.resolveActor(actorId, actorRoleStr);
        if (!actor.canManageMaintenance()) {
            throw new UnauthorizedActionException("Librarian privileges required to toggle maintenance mode.");
        }

        Workstation ws = store.findWorkstationById(pcId)
            .orElseThrow(() -> new InvalidSitIdException("Workstation " + pcId + " not found."));

        long effectiveNow = store.getEffectiveNow();
        boolean enabling = !ws.isMaintenance();
        String cleanReason = reason == null ? "" : reason.trim();

        if (enabling) {
            ws.setStatus(WorkstationStatus.MAINTENANCE);
            ws.setMaintenanceReason(cleanReason.isEmpty() ? "Scheduled maintenance" : cleanReason);
            for (Booking b : store.getBookingsInternal()) {
                if (b.getPcId().equalsIgnoreCase(ws.getId()) && b.isActive()) {
                    b.setStatus(BookingStatus.RELEASED);
                    b.setEndedAtEpochMs(effectiveNow);
                    store.addAuditLog(
                        "FORCE_RELEASED",
                        ws.getId(),
                        b.getUserId(),
                        actor.getId(),
                        "Auto-released active booking " + b.getBookingId() + " due to maintenance mode.",
                        effectiveNow
                    );
                }
            }
        } else {
            ws.setStatus(WorkstationStatus.AVAILABLE);
            ws.setMaintenanceReason("");
        }

        store.addAuditLog(
            enabling ? "MAINTENANCE_ON" : "MAINTENANCE_OFF",
            ws.getId(),
            actor.getId(),
            actor.getId(),
            enabling
                ? "Maintenance enabled. Reason: " + ws.getMaintenanceReason()
                : "Workstation restored to Available.",
            effectiveNow
        );
        store.rebuildGraceQueue();
        recomputeWorkstationStatuses();
        store.persistScheduleAndLogs();
        return ws;
    }

    /**
     * Advances the demo simulation clock (default +5 min) and sweeps expired grace windows.
     */
    public synchronized List<String> simulateAdvanceMinutes(int deltaMinutes, String actorId) {
        long nextOffset = store.getClockOffsetMs() + deltaMinutes * 60_000L;
        store.setClockOffsetMs(nextOffset);
        long effectiveNow = store.getEffectiveNow();
        store.addAuditLog(
            "DEMO_SIMULATED",
            "ALL",
            actorId == null ? "LIBRARIAN" : actorId,
            actorId == null ? "LIBRARIAN" : actorId,
            "Simulated clock advanced by +" + deltaMinutes + " min to test 5-minute grace auto-release.",
            effectiveNow
        );
        List<String> released = releaseExpiredNoShows();
        store.persistScheduleAndLogs();
        return released;
    }

    /**
     * Resets all demo workstations, bookings, and audit logs to the initial 26-PC baseline.
     */
    public synchronized void resetDemoData() {
        store.seedDemoState();
        store.addAuditLog(
            "DEMO_RESET",
            "ALL",
            "SYSTEM",
            "LIBRARIAN",
            "Reset all 26 workstations and demo bookings to baseline.",
            System.currentTimeMillis()
        );
        recomputeWorkstationStatuses();
        store.persistScheduleAndLogs();
    }

    /**
     * Records an advisor resolution conflict event in the audit log and conflict counter.
     */
    public synchronized void recordAdvisorResolution(String pcId, String userId, String details) {
        long effectiveNow = store.getEffectiveNow();
        store.incrementConflictCount();
        store.addAuditLog("CONFLICT_PREVENTED", pcId, userId, userId, details, effectiveNow);
        store.persistScheduleAndLogs();
    }
}
