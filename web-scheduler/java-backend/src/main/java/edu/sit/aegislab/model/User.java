package edu.sit.aegislab.model;

import java.util.List;

/**
 * Abstract base class representing any user interacting with AegisLab.
 * Demonstrates abstraction, encapsulation, inheritance, and polymorphic dispatch.
 */
public abstract class User {

    private String id;
    private String fullName;
    private String password;
    private UserRole role;
    private String createdAt;

    /**
     * Constructs a base User entity.
     *
     * @param id normalized institutional ID
     * @param fullName display full name
     * @param password account password
     * @param role assigned UserRole
     * @param createdAt ISO-8601 creation timestamp
     */
    protected User(String id, String fullName, String password, UserRole role, String createdAt) {
        this.id = id;
        this.fullName = fullName;
        this.password = password;
        this.role = role;
        this.createdAt = createdAt;
    }

    /**
     * @return list of permission capabilities granted to this concrete user subtype
     */
    public abstract List<String> getPermissions();

    /**
     * @return true if this role may force-release occupied or no-show workstations
     */
    public abstract boolean canForceRelease();

    /**
     * @return true if this role may toggle workstation maintenance state
     */
    public abstract boolean canManageMaintenance();

    /**
     * @return maximum session minutes permitted for this role
     */
    public abstract int getMaxAllowedMinutes();

    /**
     * Polymorphic authorization check for checking in or cancelling a booking.
     *
     * @param bookingOwnerId owner ID of the target booking
     * @return true if permitted
     */
    public boolean canActOnBooking(String bookingOwnerId) {
        if (this.id == null || bookingOwnerId == null) {
            return false;
        }
        return this.id.equalsIgnoreCase(bookingOwnerId.trim());
    }

    /**
     * Factory helper constructing the appropriate polymorphic User subclass.
     *
     * @param id normalized user ID
     * @param fullName full name
     * @param password raw password
     * @param role target UserRole
     * @param createdAt creation timestamp
     * @return concrete Student, Faculty, Librarian, or Guest instance
     */
    public static User createByRole(String id, String fullName, String password, UserRole role, String createdAt) {
        if (role == UserRole.LIBRARIAN) {
            return new Librarian(id, fullName, password, createdAt);
        }
        if (role == UserRole.FACULTY) {
            return new Faculty(id, fullName, password, createdAt);
        }
        if (role == UserRole.GUEST) {
            return new Guest(id, fullName, createdAt);
        }
        return new Student(id, fullName, password, createdAt);
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getFullName() {
        return fullName;
    }

    public void setFullName(String fullName) {
        this.fullName = fullName;
    }

    public String getPassword() {
        return password;
    }

    public void setPassword(String password) {
        this.password = password;
    }

    public UserRole getRole() {
        return role;
    }

    public void setRole(UserRole role) {
        this.role = role;
    }

    public String getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(String createdAt) {
        this.createdAt = createdAt;
    }
}
