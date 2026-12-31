package edu.sit.aegislab.model;

/**
 * Role classification for AegisLab users.
 */
public enum UserRole {
    STUDENT("student", "Student"),
    FACULTY("faculty", "Faculty"),
    LIBRARIAN("coordinator", "Librarian"),
    GUEST("guest", "Guest (Read-Only)");

    private final String wireCode;
    private final String displayLabel;

    UserRole(String wireCode, String displayLabel) {
        this.wireCode = wireCode;
        this.displayLabel = displayLabel;
    }

    /**
     * @return wire string expected by the React frontend ("student", "faculty", "coordinator", "guest")
     */
    public String getWireCode() {
        return wireCode;
    }

    /**
     * @return human-readable role label
     */
    public String getDisplayLabel() {
        return displayLabel;
    }

    /**
     * Parses a role string from either wire code or enum name, defaulting to STUDENT.
     *
     * @param rawRole raw role value
     * @return matched UserRole
     */
    public static UserRole fromString(String rawRole) {
        if (rawRole == null) {
            return STUDENT;
        }
        String normalized = rawRole.trim().toLowerCase();
        if ("coordinator".equals(normalized) || "librarian".equals(normalized) || "admin".equals(normalized)) {
            return LIBRARIAN;
        }
        if ("faculty".equals(normalized)) {
            return FACULTY;
        }
        if ("guest".equals(normalized)) {
            return GUEST;
        }
        return STUDENT;
    }

    /**
     * Detects institutional role from SIT ID prefix when present; defaults to STUDENT.
     *
     * @param rawId user identifier
     * @return detected UserRole
     */
    public static UserRole detectFromId(String rawId) {
        if (rawId == null) {
            return STUDENT;
        }
        String upper = rawId.trim().toUpperCase();
        if (upper.startsWith("SIT-LB-")) {
            return LIBRARIAN;
        }
        if (upper.startsWith("SIT-FC-")) {
            return FACULTY;
        }
        if (upper.startsWith("SIT-ST-")) {
            return STUDENT;
        }
        return STUDENT;
    }
}
