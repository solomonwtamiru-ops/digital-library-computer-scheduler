package edu.sit.aegislab.exception;

/**
 * Base checked exception for all AegisLab domain and validation failures.
 */
public class AegisLabException extends Exception {

    private final int httpStatus;
    private final String errorCode;

    public AegisLabException(String message, int httpStatus, String errorCode) {
        super(message);
        this.httpStatus = httpStatus;
        this.errorCode = errorCode;
    }

    public int getHttpStatus() {
        return httpStatus;
    }

    public String getErrorCode() {
        return errorCode;
    }
}
