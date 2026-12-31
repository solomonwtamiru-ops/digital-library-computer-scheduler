package edu.sit.aegislab.model;

import edu.sit.aegislab.policy.LibraryPolicy;
import java.util.Arrays;
import java.util.List;

/**
 * Concrete Librarian / Supervisor user with full operational control over all 26 workstations.
 */
public class Librarian extends User {

    public Librarian(String id, String fullName, String password, String createdAt) {
        super(id, fullName, password, UserRole.LIBRARIAN, createdAt);
    }

    @Override
    public List<String> getPermissions() {
        return Arrays.asList(
            "VIEW_WORKSTATIONS",
            "CREATE_BOOKING",
            "CHECK_IN_ANY",
            "CANCEL_ANY",
            "FORCE_RELEASE",
            "MANAGE_MAINTENANCE",
            "EXPORT_ANALYTICS_CSV",
            "RUN_DEMO_SIMULATION"
        );
    }

    @Override
    public boolean canForceRelease() {
        return true;
    }

    @Override
    public boolean canManageMaintenance() {
        return true;
    }

    @Override
    public int getMaxAllowedMinutes() {
        return LibraryPolicy.MAX_SESSION_MINUTES;
    }

    @Override
    public boolean canActOnBooking(String bookingOwnerId) {
        return true;
    }
}
