package edu.sit.aegislab.model;

/**
 * Immutable audit trail record capturing every booking, check-in, release,
 * maintenance toggle, conflict prevention, and simulation event.
 */
public class AuditLogEntry {

    private final String id;
    private final long timestamp;
    private final String action;
    private final String pcId;
    private final String userId;
    private final String actorId;
    private final String details;

    public AuditLogEntry(
        String id,
        long timestamp,
        String action,
        String pcId,
        String userId,
        String actorId,
        String details
    ) {
        this.id = id;
        this.timestamp = timestamp;
        this.action = action;
        this.pcId = pcId;
        this.userId = userId;
        this.actorId = actorId;
        this.details = details;
    }

    public String getId() {
        return id;
    }

    public long getTimestamp() {
        return timestamp;
    }

    public String getAction() {
        return action;
    }

    public String getPcId() {
        return pcId;
    }

    public String getUserId() {
        return userId;
    }

    public String getActorId() {
        return actorId;
    }

    public String getDetails() {
        return details;
    }
}
