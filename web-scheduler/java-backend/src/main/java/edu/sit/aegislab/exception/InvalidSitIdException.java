package edu.sit.aegislab.exception;

/**
 * Thrown when an ID or credential payload is missing, malformed, or unregistered.
 */
public class InvalidSitIdException extends AegisLabException {

    public InvalidSitIdException(String message) {
        super(message, 400, "INVALID_SIT_ID");
    }

    public InvalidSitIdException(String message, String errorCode) {
        super(message, 400, errorCode);
    }
}
