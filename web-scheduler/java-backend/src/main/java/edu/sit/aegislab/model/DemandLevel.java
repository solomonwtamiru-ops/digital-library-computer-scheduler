package edu.sit.aegislab.model;

/**
 * Dynamic congestion tier computed live from student activity (Policy Q5).
 */
public enum DemandLevel {
    LOW("LOW", "Low"),
    MODERATE("MODERATE", "Moderate"),
    HIGH("HIGH", "High"),
    PEAK("PEAK", "Peak Congestion");

    private final String id;
    private final String label;

    DemandLevel(String id, String label) {
        this.id = id;
        this.label = label;
    }

    public String getId() {
        return id;
    }

    public String getLabel() {
        return label;
    }
}
