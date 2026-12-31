package edu.sit.aegislab.model;

/**
 * Lifecycle state of a workstation reservation record.
 */
public enum BookingStatus {
    RESERVED,
    IN_USE,
    COMPLETED,
    CANCELLED,
    NO_SHOW,
    RELEASED
}
