package edu.sit.aegislab.exception;

/**
 * Thrown when attempting to reserve a workstation currently under maintenance.
 */
public class WorkstationMaintenanceException extends AegisLabException {

    public WorkstationMaintenanceException(String message) {
        super(message, 409, "WORKSTATION_MAINTENANCE");
    }
}
