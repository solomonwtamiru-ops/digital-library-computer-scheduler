package edu.sit.aegislab.exception;

/**
 * Thrown when a requested session violates the 4-hour (240-minute) cap or operating hours.
 */
public class DurationLimitExceededException extends AegisLabException {

    public DurationLimitExceededException(String message) {
        super(message, 400, "DURATION_LIMIT_EXCEEDED");
    }
}
