package edu.sit.aegislab.exception;

/**
 * Thrown when a user attempts an action outside their polymorphic role permissions.
 */
public class UnauthorizedActionException extends AegisLabException {

    public UnauthorizedActionException(String message) {
        super(message, 403, "UNAUTHORIZED_ACTION");
    }

    public UnauthorizedActionException(String message, String errorCode) {
        super(message, 401, errorCode);
    }
}
