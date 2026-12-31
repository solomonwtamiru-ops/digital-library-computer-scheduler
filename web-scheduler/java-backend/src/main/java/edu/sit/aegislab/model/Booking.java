package edu.sit.aegislab.model;

/**
 * Domain model representing a workstation booking reservation.
 * Implements Comparable ordered by grace expiration for PriorityQueue monitoring.
 */
public class Booking implements Comparable<Booking> {

    private String bookingId;
    private String pcId;
    private String userId;
    private String userName;
    private UserRole userRole;
    private String dateKey;
    private int startHour;
    private int durationHours;
    private long startAtEpochMs;
    private long endAtEpochMs;
    private BookingStatus status;
    private boolean rulesAcknowledged;
    private long createdAtEpochMs;
    private long graceExpiresAtEpochMs;
    private long checkedInAtEpochMs;
    private long endedAtEpochMs;

    public Booking(
        String bookingId,
        String pcId,
        String userId,
        String userName,
        UserRole userRole,
        String dateKey,
        int startHour,
        int durationHours,
        long startAtEpochMs,
        long endAtEpochMs,
        BookingStatus status,
        boolean rulesAcknowledged,
        long createdAtEpochMs,
        long graceExpiresAtEpochMs,
        long checkedInAtEpochMs,
        long endedAtEpochMs
    ) {
        this.bookingId = bookingId;
        this.pcId = pcId;
        this.userId = userId;
        this.userName = userName;
        this.userRole = userRole;
        this.dateKey = dateKey;
        this.startHour = startHour;
        this.durationHours = durationHours;
        this.startAtEpochMs = startAtEpochMs;
        this.endAtEpochMs = endAtEpochMs;
        this.status = status;
        this.rulesAcknowledged = rulesAcknowledged;
        this.createdAtEpochMs = createdAtEpochMs;
        this.graceExpiresAtEpochMs = graceExpiresAtEpochMs;
        this.checkedInAtEpochMs = checkedInAtEpochMs;
        this.endedAtEpochMs = endedAtEpochMs;
    }

    public boolean isActive() {
        return status == BookingStatus.RESERVED || status == BookingStatus.IN_USE;
    }

    public int getDurationMinutes() {
        return (int) Math.max(0, Math.round((endAtEpochMs - startAtEpochMs) / 60000.0));
    }

    @Override
    public int compareTo(Booking other) {
        return Long.compare(this.graceExpiresAtEpochMs, other.graceExpiresAtEpochMs);
    }

    public String getBookingId() {
        return bookingId;
    }

    public String getPcId() {
        return pcId;
    }

    public String getUserId() {
        return userId;
    }

    public String getUserName() {
        return userName;
    }

    public UserRole getUserRole() {
        return userRole;
    }

    public String getDateKey() {
        return dateKey;
    }

    public int getStartHour() {
        return startHour;
    }

    public int getDurationHours() {
        return durationHours;
    }

    public long getStartAtEpochMs() {
        return startAtEpochMs;
    }

    public long getEndAtEpochMs() {
        return endAtEpochMs;
    }

    public BookingStatus getStatus() {
        return status;
    }

    public void setStatus(BookingStatus status) {
        this.status = status;
    }

    public boolean isRulesAcknowledged() {
        return rulesAcknowledged;
    }

    public long getCreatedAtEpochMs() {
        return createdAtEpochMs;
    }

    public long getGraceExpiresAtEpochMs() {
        return graceExpiresAtEpochMs;
    }

    public long getCheckedInAtEpochMs() {
        return checkedInAtEpochMs;
    }

    public void setCheckedInAtEpochMs(long checkedInAtEpochMs) {
        this.checkedInAtEpochMs = checkedInAtEpochMs;
    }

    public long getEndedAtEpochMs() {
        return endedAtEpochMs;
    }

    public void setEndedAtEpochMs(long endedAtEpochMs) {
        this.endedAtEpochMs = endedAtEpochMs;
    }
}
