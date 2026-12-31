package edu.sit.aegislab.model;

import java.util.Arrays;
import java.util.List;

/**
 * Concrete Guest user restricted to read-only workstation availability and lab rules.
 */
public class Guest extends User {

    public Guest(String id, String fullName, String createdAt) {
        super(id == null ? "" : id, fullName == null ? "Guest" : fullName, "", UserRole.GUEST, createdAt);
    }

    @Override
    public List<String> getPermissions() {
        return Arrays.asList("VIEW_WORKSTATIONS", "VIEW_RULES", "VIEW_INSIGHTS");
    }

    @Override
    public boolean canForceRelease() {
        return false;
    }

    @Override
    public boolean canManageMaintenance() {
        return false;
    }

    @Override
    public int getMaxAllowedMinutes() {
        return 0;
    }

    @Override
    public boolean canActOnBooking(String bookingOwnerId) {
        return false;
    }
}
