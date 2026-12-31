package edu.sit.aegislab.repository;

import edu.sit.aegislab.model.AuditLogEntry;
import edu.sit.aegislab.model.Booking;
import edu.sit.aegislab.model.BookingStatus;
import edu.sit.aegislab.model.User;
import edu.sit.aegislab.model.UserRole;
import edu.sit.aegislab.model.Workstation;
import edu.sit.aegislab.model.WorkstationStatus;
import edu.sit.aegislab.policy.LibraryPolicy;
import edu.sit.aegislab.util.JsonUtil;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.PriorityQueue;
import java.util.Queue;
import java.util.UUID;

/**
 * File-backed persistence store implementing the generic Repository interface.
 * Uses HashMap for O(1) user lookup, ArrayList for workstations/bookings/logs,
 * PriorityQueue for pending 5-minute grace expirations, and NIO file I/O in data/.
 */
public class FileDataStore implements Repository<Booking> {

    private final Path dataDir;
    private final Path usersFile;
    private final Path workstationsFile;
    private final Path bookingsFile;
    private final Path auditLogsFile;
    private final Path metaFile;

    private final HashMap<String, User> userIndex = new HashMap<>();
    private final ArrayList<Workstation> workstations = new ArrayList<>();
    private final ArrayList<Booking> bookings = new ArrayList<>();
    private final ArrayList<AuditLogEntry> auditLogs = new ArrayList<>();
    private final PriorityQueue<Booking> graceQueue = new PriorityQueue<>();

    private long clockOffsetMs = 0L;
    private int conflictCount = 2;

    /**
     * Initializes the file-backed store and optionally seeds demo data if empty.
     *
     * @param baseDir directory for data JSON files (defaults to "data")
     * @param forceSeed true if launched with --seed to reset demo data
     */
    public FileDataStore(String baseDir, boolean forceSeed) {
        this.dataDir = Paths.get(baseDir == null || baseDir.isBlank() ? "data" : baseDir);
        this.usersFile = dataDir.resolve("users.json");
        this.workstationsFile = dataDir.resolve("workstations.json");
        this.bookingsFile = dataDir.resolve("bookings.json");
        this.auditLogsFile = dataDir.resolve("audit-logs.json");
        this.metaFile = dataDir.resolve("meta.json");
        initStorageDirectory();
        loadOrSeed(forceSeed);
    }

    private void initStorageDirectory() {
        try {
            Files.createDirectories(dataDir);
        } catch (IOException ex) {
            System.err.println("[AegisLab] Warning: could not create data directory: " + ex.getMessage());
        }
    }

    private synchronized void loadOrSeed(boolean forceSeed) {
        loadUsers();
        if (forceSeed || !Files.exists(workstationsFile) || !Files.exists(bookingsFile)) {
            seedDemoState();
            return;
        }
        loadWorkstations();
        loadBookings();
        loadAuditLogs();
        loadMeta();
        if (workstations.size() != LibraryPolicy.TOTAL_WORKSTATIONS) {
            seedDemoState();
        } else {
            rebuildGraceQueue();
        }
    }

    /**
     * Resets workstations, bookings, audit logs, and counters to the clean 26-PC baseline.
     */
    public synchronized void seedDemoState() {
        long now = System.currentTimeMillis();
        long min = 60_000L;
        LocalDate today = Instant.ofEpochMilli(now).atZone(ZoneId.systemDefault()).toLocalDate();
        String todayKey = today.toString();

        workstations.clear();
        for (int i = 1; i <= LibraryPolicy.TOTAL_WORKSTATIONS; i++) {
            String pcId = LibraryPolicy.formatPcId(i);
            boolean maint = (i == 8 || i == 19);
            String reason = i == 8
                ? "Scheduled Windows 11 cumulative update"
                : i == 19
                    ? "Keyboard & mouse replacement"
                    : "";
            workstations.add(new Workstation(
                pcId,
                "Digital Library PC " + String.format("%02d", i),
                LibraryPolicy.getZoneForPcNumber(i),
                maint ? WorkstationStatus.MAINTENANCE : WorkstationStatus.AVAILABLE,
                reason
            ));
        }

        bookings.clear();
        // 6 In Use sessions
        bookings.add(makeSeedBooking("BK-2001", "PC-02", "SIT-ST-2029-00141", "Solomon Wondimu", UserRole.STUDENT,
            todayKey, 2, now - 40 * min, now + 80 * min, BookingStatus.IN_USE, now - 42 * min, now - 37 * min, now - 39 * min, 0L));
        bookings.add(makeSeedBooking("BK-2002", "PC-05", "SIT-ST-2029-00146", "Fedesa Tamirat", UserRole.STUDENT,
            todayKey, 3, now - 25 * min, now + 155 * min, BookingStatus.IN_USE, now - 27 * min, now - 22 * min, now - 24 * min, 0L));
        bookings.add(makeSeedBooking("BK-2003", "PC-10", "SIT-FC-2026-00104", "Faculty User", UserRole.FACULTY,
            todayKey, 1, now - 15 * min, now + 45 * min, BookingStatus.IN_USE, now - 16 * min, now - 11 * min, now - 14 * min, 0L));
        bookings.add(makeSeedBooking("BK-2004", "PC-14", "SIT-ST-2029-00050", "Fraol Girma", UserRole.STUDENT,
            todayKey, 2, now - 55 * min, now + 65 * min, BookingStatus.IN_USE, now - 56 * min, now - 51 * min, now - 54 * min, 0L));
        bookings.add(makeSeedBooking("BK-2005", "PC-21", "SIT-ST-2029-00172", "Yosef Mekonnen", UserRole.STUDENT,
            todayKey, 2, now - 10 * min, now + 110 * min, BookingStatus.IN_USE, now - 11 * min, now - 6 * min, now - 9 * min, 0L));
        bookings.add(makeSeedBooking("BK-2006", "PC-24", "SIT-ST-2029-00095", "Sultan Muhammad", UserRole.STUDENT,
            todayKey, 4, now - 70 * min, now + 170 * min, BookingStatus.IN_USE, now - 71 * min, now - 66 * min, now - 69 * min, 0L));

        // 3 Reserved sessions inside 5-min grace countdown
        bookings.add(makeSeedBooking("BK-2007", "PC-03", "SIT-ST-2029-00218", "Demo Student", UserRole.STUDENT,
            todayKey, 1, now - min, now + 59 * min, BookingStatus.RESERVED, now - min, now + 4 * min, 0L, 0L));
        bookings.add(makeSeedBooking("BK-2008", "PC-12", "SIT-ST-2029-00304", "Demo Student", UserRole.STUDENT,
            todayKey, 2, now - 2 * min, now + 118 * min, BookingStatus.RESERVED, now - 2 * min, now + 3 * min, 0L, 0L));
        bookings.add(makeSeedBooking("BK-2009", "PC-22", "SIT-ST-2029-00411", "Demo Student", UserRole.STUDENT,
            todayKey, 1, now, now + 60 * min, BookingStatus.RESERVED, now, now + LibraryPolicy.GRACE_PERIOD_MS, 0L, 0L));

        // 1 prior No-Show auto-release history
        bookings.add(makeSeedBooking("BK-1998", "PC-07", "SIT-ST-2029-00509", "Demo Student", UserRole.STUDENT,
            todayKey, 1, now - 95 * min, now - 35 * min, BookingStatus.NO_SHOW, now - 95 * min, now - 90 * min, 0L, now - 90 * min));

        auditLogs.clear();
        auditLogs.add(new AuditLogEntry("LOG-006", now - min, "BOOKING_CREATED", "PC-03", "SIT-ST-2029-00218", "SIT-ST-2029-00218",
            "Reserved for 1 hr (5-min check-in grace started)."));
        auditLogs.add(new AuditLogEntry("LOG-005", now - 9 * min, "CHECK_IN", "PC-21", "SIT-ST-2029-00172", "SIT-ST-2029-00172",
            "Checked in within 5-minute grace period (2 hrs)."));
        auditLogs.add(new AuditLogEntry("LOG-004", now - 24 * min, "CHECK_IN", "PC-05", "SIT-ST-2029-00146", "SIT-ST-2029-00146",
            "Checked in within 5-minute grace period (3 hrs)."));
        auditLogs.add(new AuditLogEntry("LOG-003", now - 65 * min, "MAINTENANCE_ON", "PC-19", "SIT-LB-2025-00001", "SIT-LB-2025-00001",
            "Reason: Keyboard & mouse replacement."));
        auditLogs.add(new AuditLogEntry("LOG-002", now - 80 * min, "MAINTENANCE_ON", "PC-08", "SIT-LB-2025-00001", "SIT-LB-2025-00001",
            "Reason: Scheduled Windows 11 cumulative update."));
        auditLogs.add(new AuditLogEntry("LOG-001", now - 90 * min, "NO_SHOW_AUTO_RELEASED", "PC-07", "SIT-ST-2029-00509", "SYSTEM",
            "5-minute grace window expired without check-in; workstation returned to Available."));

        clockOffsetMs = 0L;
        conflictCount = 2;
        rebuildGraceQueue();
        persistAll();
    }

    private Booking makeSeedBooking(
        String id, String pcId, String userId, String userName, UserRole role,
        String dateKey, int durationHours, long startAt, long endAt,
        BookingStatus status, long createdAt, long graceExpiresAt, long checkedInAt, long endedAt
    ) {
        int hour24 = Instant.ofEpochMilli(startAt).atZone(ZoneId.systemDefault()).getHour();
        return new Booking(id, pcId, userId, userName, role, dateKey, hour24, durationHours,
            startAt, endAt, status, true, createdAt, graceExpiresAt, checkedInAt, endedAt);
    }

    /**
     * Rebuilds the PriorityQueue of pending RESERVED grace expirations.
     */
    public synchronized void rebuildGraceQueue() {
        graceQueue.clear();
        for (Booking b : bookings) {
            if (b.getStatus() == BookingStatus.RESERVED) {
                graceQueue.offer(b);
            }
        }
    }

    public synchronized Queue<Booking> getGraceQueue() {
        return graceQueue;
    }

    // --- Repository<Booking> interface implementation ---

    @Override
    public synchronized Booking save(Booking item) {
        for (int i = 0; i < bookings.size(); i++) {
            if (bookings.get(i).getBookingId().equals(item.getBookingId())) {
                bookings.set(i, item);
                rebuildGraceQueue();
                saveBookings();
                return item;
            }
        }
        bookings.add(0, item);
        if (item.getStatus() == BookingStatus.RESERVED) {
            graceQueue.offer(item);
        }
        saveBookings();
        return item;
    }

    @Override
    public synchronized Optional<Booking> findById(String id) {
        if (id == null) {
            return Optional.empty();
        }
        for (Booking b : bookings) {
            if (b.getBookingId().equalsIgnoreCase(id.trim())) {
                return Optional.of(b);
            }
        }
        return Optional.empty();
    }

    @Override
    public synchronized List<Booking> findAll() {
        return new ArrayList<>(bookings);
    }

    @Override
    public synchronized boolean deleteById(String id) {
        boolean removed = bookings.removeIf(b -> b.getBookingId().equalsIgnoreCase(id));
        if (removed) {
            rebuildGraceQueue();
            saveBookings();
        }
        return removed;
    }

    // --- Direct collection accessors & persistence ---

    public synchronized Optional<User> findUserById(String rawId) {
        if (rawId == null) {
            return Optional.empty();
        }
        return Optional.ofNullable(userIndex.get(rawId.trim().toUpperCase()));
    }

    public synchronized User saveUser(User user) {
        userIndex.put(user.getId().trim().toUpperCase(), user);
        saveUsers();
        return user;
    }

    public synchronized List<Workstation> getWorkstations() {
        return workstations;
    }

    public synchronized Optional<Workstation> findWorkstationById(String pcId) {
        if (pcId == null) {
            return Optional.empty();
        }
        for (Workstation ws : workstations) {
            if (ws.getId().equalsIgnoreCase(pcId.trim())) {
                return Optional.of(ws);
            }
        }
        return Optional.empty();
    }

    public synchronized List<Booking> getBookingsInternal() {
        return bookings;
    }

    public synchronized List<AuditLogEntry> getAuditLogs() {
        return auditLogs;
    }

    public synchronized void addAuditLog(String action, String pcId, String userId, String actorId, String details, long timestamp) {
        String id = "LOG-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        auditLogs.add(0, new AuditLogEntry(id, timestamp, action, pcId, userId, actorId, details));
        if (auditLogs.size() > 250) {
            auditLogs.subList(250, auditLogs.size()).clear();
        }
    }

    public synchronized long getClockOffsetMs() {
        return clockOffsetMs;
    }

    public synchronized void setClockOffsetMs(long clockOffsetMs) {
        this.clockOffsetMs = clockOffsetMs;
    }

    public synchronized int getConflictCount() {
        return conflictCount;
    }

    public synchronized void incrementConflictCount() {
        this.conflictCount++;
    }

    public synchronized long getEffectiveNow() {
        return System.currentTimeMillis() + clockOffsetMs;
    }

    public synchronized void persistAll() {
        saveUsers();
        saveWorkstations();
        saveBookings();
        saveAuditLogs();
        saveMeta();
    }

    public synchronized void persistScheduleAndLogs() {
        saveWorkstations();
        saveBookings();
        saveAuditLogs();
        saveMeta();
    }

    // --- File I/O serialization ---

    private void loadUsers() {
        userIndex.clear();
        String raw = readFileString(usersFile);
        if (raw == null || raw.isBlank()) {
            return;
        }
        List<Object> list = JsonUtil.parseArray(raw);
        for (Object item : list) {
            if (!(item instanceof Map<?, ?>)) {
                continue;
            }
            @SuppressWarnings("unchecked")
            Map<String, Object> m = (Map<String, Object>) item;
            String id = JsonUtil.getString(m, "id", "").trim().toUpperCase();
            String fullName = JsonUtil.getString(m, "fullName", "");
            String password = JsonUtil.getString(m, "password", "");
            String roleStr = JsonUtil.getString(m, "role", "student");
            String createdAt = JsonUtil.getString(m, "createdAt", "");
            if (!id.isEmpty()) {
                UserRole role = UserRole.fromString(roleStr);
                userIndex.put(id, User.createByRole(id, fullName, password, role, createdAt));
            }
        }
    }

    private void saveUsers() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (User u : userIndex.values()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", u.getId());
            m.put("fullName", u.getFullName());
            m.put("role", u.getRole().getWireCode());
            m.put("password", u.getPassword());
            m.put("createdAt", u.getCreatedAt());
            out.add(m);
        }
        writeFileString(usersFile, JsonUtil.toJson(out));
    }

    private void loadWorkstations() {
        workstations.clear();
        String raw = readFileString(workstationsFile);
        if (raw == null || raw.isBlank()) {
            return;
        }
        List<Object> list = JsonUtil.parseArray(raw);
        for (Object item : list) {
            if (!(item instanceof Map<?, ?>)) {
                continue;
            }
            @SuppressWarnings("unchecked")
            Map<String, Object> m = (Map<String, Object>) item;
            String id = JsonUtil.getString(m, "id", "");
            String name = JsonUtil.getString(m, "name", "");
            String zone = JsonUtil.getString(m, "zone", "");
            String statusStr = JsonUtil.getString(m, "status", "AVAILABLE");
            String reason = JsonUtil.getString(m, "maintenanceReason", "");
            WorkstationStatus status;
            try {
                status = WorkstationStatus.valueOf(statusStr);
            } catch (IllegalArgumentException ex) {
                status = WorkstationStatus.AVAILABLE;
            }
            workstations.add(new Workstation(id, name, zone, status, reason));
        }
    }

    private void saveWorkstations() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Workstation ws : workstations) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", ws.getId());
            m.put("name", ws.getName());
            m.put("zone", ws.getZone());
            m.put("status", ws.getStatus().name());
            m.put("maintenanceReason", ws.getMaintenanceReason());
            out.add(m);
        }
        writeFileString(workstationsFile, JsonUtil.toJson(out));
    }

    private void loadBookings() {
        bookings.clear();
        String raw = readFileString(bookingsFile);
        if (raw == null || raw.isBlank()) {
            return;
        }
        List<Object> list = JsonUtil.parseArray(raw);
        for (Object item : list) {
            if (!(item instanceof Map<?, ?>)) {
                continue;
            }
            @SuppressWarnings("unchecked")
            Map<String, Object> m = (Map<String, Object>) item;
            BookingStatus status;
            try {
                status = BookingStatus.valueOf(JsonUtil.getString(m, "status", "RESERVED"));
            } catch (IllegalArgumentException ex) {
                status = BookingStatus.RESERVED;
            }
            UserRole role = UserRole.fromString(JsonUtil.getString(m, "userRole", "student"));
            bookings.add(new Booking(
                JsonUtil.getString(m, "bookingId", ""),
                JsonUtil.getString(m, "pcId", ""),
                JsonUtil.getString(m, "userId", ""),
                JsonUtil.getString(m, "userName", ""),
                role,
                JsonUtil.getString(m, "dateKey", ""),
                JsonUtil.getInt(m, "startHour", 9),
                JsonUtil.getInt(m, "durationHours", 1),
                JsonUtil.getLong(m, "startAtEpochMs", 0L),
                JsonUtil.getLong(m, "endAtEpochMs", 0L),
                status,
                JsonUtil.getBoolean(m, "rulesAcknowledged", true),
                JsonUtil.getLong(m, "createdAtEpochMs", 0L),
                JsonUtil.getLong(m, "graceExpiresAtEpochMs", 0L),
                JsonUtil.getLong(m, "checkedInAtEpochMs", 0L),
                JsonUtil.getLong(m, "endedAtEpochMs", 0L)
            ));
        }
    }

    private void saveBookings() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Booking b : bookings) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("bookingId", b.getBookingId());
            m.put("pcId", b.getPcId());
            m.put("userId", b.getUserId());
            m.put("userName", b.getUserName());
            m.put("userRole", b.getUserRole().getWireCode());
            m.put("dateKey", b.getDateKey());
            m.put("startHour", b.getStartHour());
            m.put("durationHours", b.getDurationHours());
            m.put("startAtEpochMs", b.getStartAtEpochMs());
            m.put("endAtEpochMs", b.getEndAtEpochMs());
            m.put("status", b.getStatus().name());
            m.put("rulesAcknowledged", b.isRulesAcknowledged());
            m.put("createdAtEpochMs", b.getCreatedAtEpochMs());
            m.put("graceExpiresAtEpochMs", b.getGraceExpiresAtEpochMs());
            m.put("checkedInAtEpochMs", b.getCheckedInAtEpochMs());
            m.put("endedAtEpochMs", b.getEndedAtEpochMs());
            out.add(m);
        }
        writeFileString(bookingsFile, JsonUtil.toJson(out));
    }

    private void loadAuditLogs() {
        auditLogs.clear();
        String raw = readFileString(auditLogsFile);
        if (raw == null || raw.isBlank()) {
            return;
        }
        List<Object> list = JsonUtil.parseArray(raw);
        for (Object item : list) {
            if (!(item instanceof Map<?, ?>)) {
                continue;
            }
            @SuppressWarnings("unchecked")
            Map<String, Object> m = (Map<String, Object>) item;
            auditLogs.add(new AuditLogEntry(
                JsonUtil.getString(m, "id", ""),
                JsonUtil.getLong(m, "timestamp", 0L),
                JsonUtil.getString(m, "action", ""),
                JsonUtil.getString(m, "pcId", ""),
                JsonUtil.getString(m, "userId", ""),
                JsonUtil.getString(m, "actorId", ""),
                JsonUtil.getString(m, "details", "")
            ));
        }
    }

    private void saveAuditLogs() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (AuditLogEntry log : auditLogs) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", log.getId());
            m.put("timestamp", log.getTimestamp());
            m.put("action", log.getAction());
            m.put("pcId", log.getPcId());
            m.put("userId", log.getUserId());
            m.put("actorId", log.getActorId());
            m.put("details", log.getDetails());
            out.add(m);
        }
        writeFileString(auditLogsFile, JsonUtil.toJson(out));
    }

    private void loadMeta() {
        String raw = readFileString(metaFile);
        if (raw == null || raw.isBlank()) {
            return;
        }
        Map<String, Object> m = JsonUtil.parseObject(raw);
        this.clockOffsetMs = JsonUtil.getLong(m, "clockOffsetMs", 0L);
        this.conflictCount = JsonUtil.getInt(m, "conflictCount", 2);
    }

    private void saveMeta() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("clockOffsetMs", clockOffsetMs);
        m.put("conflictCount", conflictCount);
        writeFileString(metaFile, JsonUtil.toJson(m));
    }

    private String readFileString(Path path) {
        try {
            if (!Files.exists(path)) {
                return null;
            }
            return Files.readString(path, StandardCharsets.UTF_8);
        } catch (IOException ex) {
            System.err.println("[AegisLab] Error reading " + path + ": " + ex.getMessage());
            return null;
        }
    }

    private void writeFileString(Path path, String content) {
        try {
            Files.writeString(path, content, StandardCharsets.UTF_8);
        } catch (IOException ex) {
            System.err.println("[AegisLab] Error writing " + path + ": " + ex.getMessage());
        }
    }
}
