package edu.sit.aegislab.model;

import edu.sit.aegislab.policy.LibraryPolicy;
import java.util.Arrays;
import java.util.List;

/**
 * Concrete Faculty user permitted to reserve, check in, and cancel own bookings.
 */
public class Faculty extends User {

    public Faculty(String id, String fullName, String password, String createdAt) {
        super(id, fullName, password, UserRole.FACULTY, createdAt);
    }

    @Override
    public List<String> getPermissions() {
        return Arrays.asList("VIEW_WORKSTATIONS", "CREATE_BOOKING", "CHECK_IN_OWN", "CANCEL_OWN", "VIEW_INSIGHTS");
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
        return LibraryPolicy.MAX_SESSION_MINUTES;
    }
}
