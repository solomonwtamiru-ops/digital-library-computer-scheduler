package edu.sit.aegislab.server;

import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import edu.sit.aegislab.exception.AegisLabException;
import edu.sit.aegislab.model.AuditLogEntry;
import edu.sit.aegislab.model.Booking;
import edu.sit.aegislab.model.User;
import edu.sit.aegislab.model.Workstation;
import edu.sit.aegislab.policy.LibraryPolicy;
import edu.sit.aegislab.repository.FileDataStore;
import edu.sit.aegislab.service.AnalyticsService;
import edu.sit.aegislab.service.AuthService;
import edu.sit.aegislab.service.ConflictAdvisorService;
import edu.sit.aegislab.service.SchedulerService;
import edu.sit.aegislab.util.JsonUtil;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Executors;

/**
 * Zero-dependency HTTP REST API server powered by JDK com.sun.net.httpserver.HttpServer.
 * Listens on http://localhost:8080 and exposes all AegisLab authentication, scheduling,
 * conflict advisor, demo simulation, audit log, and analytics endpoints.
 */
public class AegisLabServer {

    public static final int DEFAULT_PORT = 8080;

    private final FileDataStore store;
    private final AuthService authService;
    private final SchedulerService schedulerService;
    private final ConflictAdvisorService advisorService;
    private final AnalyticsService analyticsService;
    private final HttpServer httpServer;

    /**
     * Constructs and binds the AegisLab REST API server.
     *
     * @param port TCP listening port (8080 by default)
     * @param dataDir directory for persistent JSON files
     * @param forceSeed true if --seed CLI flag was supplied
     * @throws IOException if the socket cannot bind
     */
    public AegisLabServer(int port, String dataDir, boolean forceSeed) throws IOException {
        this.store = new FileDataStore(dataDir, forceSeed);
        this.authService = new AuthService(store);
        this.schedulerService = new SchedulerService(store, authService);
        this.advisorService = new ConflictAdvisorService(store, schedulerService);
        this.analyticsService = new AnalyticsService(store, schedulerService);

        this.schedulerService.releaseExpiredNoShows();
        this.httpServer = HttpServer.create(new InetSocketAddress(port), 0);
        this.httpServer.setExecutor(Executors.newFixedThreadPool(8));
        registerRoutes();
    }

    /**
     * Entrypoint supporting `--seed` (reset/seed demo data) and `--port=XXXX`.
     *
     * @param args CLI arguments
     */
    public static void main(String[] args) {
        boolean forceSeed = false;
        int port = DEFAULT_PORT;
        String dataDir = "java-backend/data";

        for (String arg : args) {
            if ("--seed".equalsIgnoreCase(arg)) {
                forceSeed = true;
            } else if (arg.startsWith("--port=")) {
                try {
                    port = Integer.parseInt(arg.substring("--port=".length()).trim());
                } catch (NumberFormatException ignored) {
                    port = DEFAULT_PORT;
                }
            } else if (arg.startsWith("--data-dir=")) {
                dataDir = arg.substring("--data-dir=".length()).trim();
            }
        }

        try {
            AegisLabServer server = new AegisLabServer(port, dataDir, forceSeed);
            server.start();
            System.out.println("============================================================");
            System.out.println("  " + LibraryPolicy.SYSTEM_NAME + " (" + LibraryPolicy.COURSE_CODE + ")");
            System.out.println("  Java JDK HttpServer running at: http://localhost:" + port);
            System.out.println("  Workstations: " + LibraryPolicy.TOTAL_WORKSTATIONS + " PCs (PC-01 – PC-26)");
            System.out.println("  Operating Hours: 9:00 AM – 06:00 AM | Cap: 4 hrs | Grace: 5 min");
            System.out.println("  Press Ctrl+C to stop.");
            System.out.println("============================================================");
        } catch (IOException ex) {
            System.err.println("[AegisLabServer] Failed to start on port " + port + ": " + ex.getMessage());
            System.exit(1);
        }
    }

    public void start() {
        httpServer.start();
    }

    public void stop() {
        httpServer.stop(0);
    }

    private void registerRoutes() {
        httpServer.createContext("/api/", exchange -> {
            addCorsHeaders(exchange);
            if ("OPTIONS".equalsIgnoreCase(exchange.getRequestMethod())) {
                exchange.sendResponseHeaders(204, -1);
                exchange.close();
                return;
            }

            String path = exchange.getRequestURI().getPath();
            String method = exchange.getRequestMethod().toUpperCase();
            Map<String, String> query = parseQueryParams(exchange.getRequestURI().getRawQuery());

            try {
                routeRequest(exchange, method, path, query);
            } catch (AegisLabException ex) {
                Map<String, Object> err = buildSnapshot();
                err.put("ok", false);
                err.put("code", ex.getErrorCode());
                err.put("error", ex.getMessage());
                sendJson(exchange, ex.getHttpStatus(), err);
            } catch (Exception ex) {
                Map<String, Object> err = new LinkedHashMap<>();
                err.put("ok", false);
                err.put("code", "INTERNAL_ERROR");
                err.put("error", ex.getMessage() == null ? "Unexpected server error." : ex.getMessage());
                sendJson(exchange, 500, err);
            }
        });
    }

    private void routeRequest(HttpExchange exchange, String method, String path, Map<String, String> query)
        throws IOException, AegisLabException {

        if ("GET".equals(method) && "/api/health".equals(path)) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("ok", true);
            m.put("server", "Java JDK HttpServer");
            m.put("port", httpServer.getAddress().getPort());
            m.put("effectiveNow", store.getEffectiveNow());
            sendJson(exchange, 200, m);
            return;
        }

        if ("GET".equals(method) && "/api/policy".equals(path)) {
            sendJson(exchange, 200, buildPolicyMap());
            return;
        }

        if ("POST".equals(method) && "/api/auth/register".equals(path)) {
            Map<String, Object> body = readJsonBody(exchange);
            User user = authService.register(
                JsonUtil.getString(body, "fullName", ""),
                JsonUtil.getString(body, "sitId", ""),
                JsonUtil.getString(body, "role", ""),
                JsonUtil.getString(body, "password", "")
            );
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("ok", true);
            out.put("user", serializeUser(user));
            sendJson(exchange, 201, out);
            return;
        }

        if ("POST".equals(method) && "/api/auth/login".equals(path)) {
            Map<String, Object> body = readJsonBody(exchange);
            User user = authService.login(
                JsonUtil.getString(body, "sitId", ""),
                JsonUtil.getString(body, "password", "")
            );
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("ok", true);
            out.put("user", serializeUser(user));
            sendJson(exchange, 200, out);
            return;
        }

        if ("GET".equals(method) && "/api/workstations".equals(path)) {
            List<String> released = schedulerService.releaseExpiredNoShows();
            Map<String, Object> out = buildSnapshot();
            out.put("ok", true);
            out.put("releasedEvents", released);
            sendJson(exchange, 200, out);
            return;
        }

        if ("POST".equals(method) && "/api/workstations/maintenance".equals(path)) {
            Map<String, Object> body = readJsonBody(exchange);
            Workstation ws = schedulerService.toggleMaintenance(
                JsonUtil.getString(body, "pcId", JsonUtil.getString(body, "workstationId", "")),
                JsonUtil.getString(body, "reason", ""),
                JsonUtil.getString(body, "actorId", ""),
                JsonUtil.getString(body, "actorRole", "")
            );
            Map<String, Object> out = buildSnapshot();
            out.put("ok", true);
            out.put("enabled", ws.isMaintenance());
            out.put("workstation", serializeWorkstation(ws));
            sendJson(exchange, 200, out);
            return;
        }

        if ("GET".equals(method) && "/api/bookings".equals(path)) {
            List<String> released = schedulerService.releaseExpiredNoShows();
            Map<String, Object> out = buildSnapshot();
            out.put("ok", true);
            out.put("releasedEvents", released);
            sendJson(exchange, 200, out);
            return;
        }

        if ("POST".equals(method) && "/api/bookings".equals(path)) {
            Map<String, Object> body = readJsonBody(exchange);
            Booking booking = schedulerService.createBooking(
                JsonUtil.getString(body, "userId", ""),
                JsonUtil.getString(body, "userName", ""),
                JsonUtil.getString(body, "userRole", ""),
                JsonUtil.getString(body, "pcId", JsonUtil.getString(body, "workstationId", "")),
                JsonUtil.getString(body, "dateKey", ""),
                JsonUtil.getInt(body, "startHour", -1),
                JsonUtil.getInt(body, "durationHours", 1),
                JsonUtil.getLong(body, "startAtMs", 0L),
                JsonUtil.getLong(body, "endAtMs", 0L),
                JsonUtil.getBoolean(body, "rulesAcknowledged", false)
            );
            Map<String, Object> out = buildSnapshot();
            out.put("ok", true);
            out.put("booking", serializeBooking(booking));
            sendJson(exchange, 201, out);
            return;
        }

        if ("POST".equals(method) && "/api/bookings/checkin".equals(path)) {
            Map<String, Object> body = readJsonBody(exchange);
            Booking booking = schedulerService.checkInBooking(
                JsonUtil.getString(body, "bookingId", ""),
                JsonUtil.getString(body, "actorId", ""),
                JsonUtil.getString(body, "actorRole", "")
            );
            Map<String, Object> out = buildSnapshot();
            out.put("ok", true);
            out.put("booking", serializeBooking(booking));
            sendJson(exchange, 200, out);
            return;
        }

        if ("POST".equals(method) && "/api/bookings/cancel".equals(path)) {
            Map<String, Object> body = readJsonBody(exchange);
            Booking booking = schedulerService.cancelBooking(
                JsonUtil.getString(body, "bookingId", ""),
                JsonUtil.getString(body, "actorId", ""),
                JsonUtil.getString(body, "actorRole", "")
            );
            Map<String, Object> out = buildSnapshot();
            out.put("ok", true);
            out.put("booking", serializeBooking(booking));
            sendJson(exchange, 200, out);
            return;
        }

        if ("POST".equals(method) && "/api/bookings/force-release".equals(path)) {
            Map<String, Object> body = readJsonBody(exchange);
            Booking booking = schedulerService.forceRelease(
                JsonUtil.getString(body, "bookingId", ""),
                JsonUtil.getString(body, "actorId", ""),
                JsonUtil.getString(body, "actorRole", ""),
                JsonUtil.getBoolean(body, "asNoShow", false)
            );
            Map<String, Object> out = buildSnapshot();
            out.put("ok", true);
            out.put("workstationId", booking.getPcId());
            out.put("booking", serializeBooking(booking));
            sendJson(exchange, 200, out);
            return;
        }

        if ("POST".equals(method) && "/api/advisor/analyze".equals(path)) {
            Map<String, Object> body = readJsonBody(exchange);
            Map<String, Object> analysis = advisorService.analyzeBookingRequest(
                JsonUtil.getString(body, "pcId", ""),
                JsonUtil.getString(body, "dateKey", ""),
                JsonUtil.getInt(body, "startHour", 9),
                JsonUtil.getInt(body, "durationHours", 1),
                JsonUtil.getString(body, "userId", "")
            );
            analysis.put("ok", true);
            sendJson(exchange, 200, analysis);
            return;
        }

        if ("GET".equals(method) && "/api/advisor/recommendations".equals(path)) {
            String dateKey = query.getOrDefault("dateKey", "");
            Integer startHour = query.containsKey("startHour") && !query.get("startHour").isBlank()
                ? Integer.parseInt(query.get("startHour"))
                : null;
            int dur = query.containsKey("durationHours")
                ? Integer.parseInt(query.get("durationHours"))
                : 2;
            Map<String, Object> recs = advisorService.getSmartSlotRecommendations(dateKey, startHour, dur);
            recs.put("ok", true);
            sendJson(exchange, 200, recs);
            return;
        }

        if ("POST".equals(method) && "/api/advisor/resolve".equals(path)) {
            Map<String, Object> body = readJsonBody(exchange);
            schedulerService.recordAdvisorResolution(
                JsonUtil.getString(body, "pcId", "ALL"),
                JsonUtil.getString(body, "userId", "USER"),
                JsonUtil.getString(body, "details", "Advisor conflict resolved.")
            );
            Map<String, Object> out = buildSnapshot();
            out.put("ok", true);
            sendJson(exchange, 200, out);
            return;
        }

        if ("POST".equals(method) && "/api/demo/advance-grace".equals(path)) {
            Map<String, Object> body = readJsonBody(exchange);
            int delta = JsonUtil.getInt(body, "deltaMinutes", 5);
            String actorId = JsonUtil.getString(body, "actorId", "LIBRARIAN");
            List<String> released = schedulerService.simulateAdvanceMinutes(delta, actorId);
            Map<String, Object> out = buildSnapshot();
            out.put("ok", true);
            out.put("releasedEvents", released);
            sendJson(exchange, 200, out);
            return;
        }

        if ("POST".equals(method) && "/api/demo/reset".equals(path)) {
            schedulerService.resetDemoData();
            Map<String, Object> out = buildSnapshot();
            out.put("ok", true);
            sendJson(exchange, 200, out);
            return;
        }

        if ("GET".equals(method) && "/api/analytics".equals(path)) {
            String dateKey = query.getOrDefault("dateKey", "");
            Map<String, Object> analytics = analyticsService.computeAnalytics(dateKey);
            analytics.put("ok", true);
            sendJson(exchange, 200, analytics);
            return;
        }

        if ("GET".equals(method) && "/api/analytics/csv".equals(path)) {
            String dateKey = query.getOrDefault("dateKey", "");
            String csv = analyticsService.generateCsvReport(dateKey);
            Headers headers = exchange.getResponseHeaders();
            headers.set("Content-Type", "text/csv; charset=utf-8");
            headers.set("Content-Disposition", "attachment; filename=\"aegislab-analytics.csv\"");
            byte[] bytes = csv.getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, bytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(bytes);
            }
            return;
        }

        if ("GET".equals(method) && "/api/audit-logs".equals(path)) {
            List<Map<String, Object>> logs = new ArrayList<>();
            for (AuditLogEntry entry : store.getAuditLogs()) {
                logs.add(serializeAuditLog(entry));
            }
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("ok", true);
            out.put("auditLogs", logs);
            sendJson(exchange, 200, out);
            return;
        }

        Map<String, Object> notFound = new LinkedHashMap<>();
        notFound.put("ok", false);
        notFound.put("error", "Endpoint not found: " + method + " " + path);
        sendJson(exchange, 404, notFound);
    }

    private Map<String, Object> buildSnapshot() {
        schedulerService.recomputeWorkstationStatuses();
        List<Map<String, Object>> wsList = new ArrayList<>();
        for (Workstation ws : store.getWorkstations()) {
            wsList.add(serializeWorkstation(ws));
        }
        List<Map<String, Object>> bList = new ArrayList<>();
        for (Booking b : store.getBookingsInternal()) {
            bList.add(serializeBooking(b));
        }
        List<Map<String, Object>> lList = new ArrayList<>();
        for (AuditLogEntry log : store.getAuditLogs()) {
            lList.add(serializeAuditLog(log));
        }
        Map<String, Object> snap = new LinkedHashMap<>();
        snap.put("workstations", wsList);
        snap.put("bookings", bList);
        snap.put("auditLogs", lList);
        snap.put("clockOffsetMs", store.getClockOffsetMs());
        snap.put("conflictCount", store.getConflictCount());
        snap.put("effectiveNow", store.getEffectiveNow());
        return snap;
    }

    private Map<String, Object> buildPolicyMap() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("ok", true);
        m.put("systemName", LibraryPolicy.SYSTEM_NAME);
        m.put("courseCode", LibraryPolicy.COURSE_CODE);
        m.put("institutionName", LibraryPolicy.INSTITUTION_NAME);
        m.put("roomName", LibraryPolicy.ROOM_NAME);
        m.put("totalWorkstations", LibraryPolicy.TOTAL_WORKSTATIONS);
        m.put("category", LibraryPolicy.WORKSTATION_CATEGORY);
        m.put("specs", LibraryPolicy.WORKSTATION_SPECS);
        m.put("hasUps", LibraryPolicy.HAS_UPS);
        m.put("operatingHours", "9:00 AM – 06:00 AM");
        m.put("maxSessionHours", LibraryPolicy.MAX_SESSION_HOURS);
        m.put("maxSessionMinutes", LibraryPolicy.MAX_SESSION_MINUTES);
        m.put("gracePeriodMinutes", LibraryPolicy.GRACE_PERIOD_MINUTES);
        m.put("rules", Arrays.asList(LibraryPolicy.RULES));
        m.put("reviewedBy", LibraryPolicy.REVIEWED_BY);
        m.put("approvedBy", LibraryPolicy.APPROVED_BY);
        m.put("approvedByRole", LibraryPolicy.APPROVED_BY_ROLE);
        m.put("policyBaselineDate", LibraryPolicy.POLICY_BASELINE_DATE);
        return m;
    }

    private Map<String, Object> serializeUser(User u) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", u.getId());
        m.put("fullName", u.getFullName());
        m.put("role", u.getRole().getWireCode());
        m.put("roleLabel", u.getRole().getDisplayLabel());
        m.put("permissions", u.getPermissions());
        m.put("canForceRelease", u.canForceRelease());
        m.put("canManageMaintenance", u.canManageMaintenance());
        m.put("maxAllowedMinutes", u.getMaxAllowedMinutes());
        return m;
    }

    private Map<String, Object> serializeWorkstation(Workstation ws) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", ws.getId());
        m.put("name", ws.getName());
        m.put("zone", ws.getZone());
        m.put("room", ws.getRoom());
        m.put("category", ws.getCategory());
        m.put("categoryKey", "GENERAL");
        m.put("os", "Windows 11");
        m.put("ram", "8GB RAM");
        m.put("specs", ws.getSpecs());
        m.put("specsCompact", "Win 11 · 8GB RAM");
        m.put("hasUps", ws.isUpsBackup());
        m.put("maintenance", ws.isMaintenance());
        m.put("status", ws.getStatus().name());
        m.put("maintenanceReason", ws.getMaintenanceReason());
        return m;
    }

    private Map<String, Object> serializeBooking(Booking b) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", b.getBookingId());
        m.put("bookingId", b.getBookingId());
        m.put("workstationId", b.getPcId());
        m.put("pcId", b.getPcId());
        m.put("userId", b.getUserId());
        m.put("userName", b.getUserName());
        m.put("userRole", b.getUserRole().getWireCode());
        m.put("dateKey", b.getDateKey());
        m.put("startHour", b.getStartHour());
        m.put("durationHours", b.getDurationHours());
        m.put("durationMinutes", b.getDurationMinutes());
        m.put("startAt", b.getStartAtEpochMs());
        m.put("endAt", b.getEndAtEpochMs());
        m.put("status", b.getStatus().name());
        m.put("rulesAcknowledged", b.isRulesAcknowledged());
        m.put("createdAt", b.getCreatedAtEpochMs());
        m.put("graceExpiresAt", b.getGraceExpiresAtEpochMs());
        m.put("checkedInAt", b.getCheckedInAtEpochMs() > 0L ? b.getCheckedInAtEpochMs() : null);
        m.put("endedAt", b.getEndedAtEpochMs() > 0L ? b.getEndedAtEpochMs() : null);
        return m;
    }

    private Map<String, Object> serializeAuditLog(AuditLogEntry log) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", log.getId());
        m.put("timestamp", log.getTimestamp());
        m.put("action", log.getAction());
        m.put("workstationId", log.getPcId());
        m.put("pcId", log.getPcId());
        m.put("userId", log.getUserId());
        m.put("actorId", log.getActorId());
        m.put("detail", log.getDetails());
        m.put("details", log.getDetails());
        return m;
    }

    private Map<String, Object> readJsonBody(HttpExchange exchange) throws IOException {
        try (InputStream is = exchange.getRequestBody()) {
            byte[] bytes = is.readAllBytes();
            String raw = new String(bytes, StandardCharsets.UTF_8);
            return JsonUtil.parseObject(raw);
        }
    }

    private void sendJson(HttpExchange exchange, int status, Object payload) throws IOException {
        String json = JsonUtil.toJson(payload);
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }

    private void addCorsHeaders(HttpExchange exchange) {
        Headers h = exchange.getResponseHeaders();
        h.set("Access-Control-Allow-Origin", "*");
        h.set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
        h.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    }

    private Map<String, String> parseQueryParams(String rawQuery) {
        Map<String, String> map = new LinkedHashMap<>();
        if (rawQuery == null || rawQuery.isBlank()) {
            return map;
        }
        String[] pairs = rawQuery.split("&");
        for (String pair : pairs) {
            int eq = pair.indexOf('=');
            if (eq > 0) {
                String k = URLDecoder.decode(pair.substring(0, eq), StandardCharsets.UTF_8);
                String v = URLDecoder.decode(pair.substring(eq + 1), StandardCharsets.UTF_8);
                map.put(k, v);
            }
        }
        return map;
    }
}
