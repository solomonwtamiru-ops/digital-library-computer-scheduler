package edu.sit.aegislab.model;

import edu.sit.aegislab.policy.LibraryPolicy;

/**
 * Domain model representing a single Digital Library desktop computer (PC-01 through PC-26).
 */
public class Workstation {

    private String id;
    private String name;
    private String zone;
    private String room;
    private String category;
    private String specs;
    private boolean upsBackup;
    private WorkstationStatus status;
    private String maintenanceReason;

    public Workstation(
        String id,
        String name,
        String zone,
        WorkstationStatus status,
        String maintenanceReason
    ) {
        this.id = id;
        this.name = name;
        this.zone = zone;
        this.room = LibraryPolicy.ROOM_NAME;
        this.category = LibraryPolicy.WORKSTATION_CATEGORY;
        this.specs = LibraryPolicy.WORKSTATION_SPECS;
        this.upsBackup = LibraryPolicy.HAS_UPS;
        this.status = status;
        this.maintenanceReason = maintenanceReason == null ? "" : maintenanceReason;
    }

    public boolean isMaintenance() {
        return status == WorkstationStatus.MAINTENANCE;
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getZone() {
        return zone;
    }

    public void setZone(String zone) {
        this.zone = zone;
    }

    public String getRoom() {
        return room;
    }

    public String getCategory() {
        return category;
    }

    public String getSpecs() {
        return specs;
    }

    public boolean isUpsBackup() {
        return upsBackup;
    }

    public WorkstationStatus getStatus() {
        return status;
    }

    public void setStatus(WorkstationStatus status) {
        this.status = status;
    }

    public String getMaintenanceReason() {
        return maintenanceReason;
    }

    public void setMaintenanceReason(String maintenanceReason) {
        this.maintenanceReason = maintenanceReason == null ? "" : maintenanceReason;
    }
}
