package edu.sit.aegislab.exception;

/**
 * Thrown when a reservation overlaps an existing workstation booking or user session.
 */
public class BookingConflictException extends AegisLabException {

    public BookingConflictException(String message) {
        super(message, 409, "BOOKING_CONFLICT");
    }

    public BookingConflictException(String message, String errorCode) {
        super(message, 409, errorCode);
    }
}
