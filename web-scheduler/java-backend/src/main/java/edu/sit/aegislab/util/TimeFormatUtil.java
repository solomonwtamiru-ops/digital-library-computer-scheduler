package edu.sit.aegislab.util;

import edu.sit.aegislab.policy.LibraryPolicy;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/**
 * Cross-midnight date/time and Ethiopian dual-clock helper utilities for AegisLab.
 */
public final class TimeFormatUtil {

    public static final int[] OPERATING_HOURS_ORDER = {
        9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5
    };

    private static final String[] ETHIOPIAN_MONTHS = {
        "Meskerem", "Tikimt", "Hidar", "Tahsas", "Tir", "Yekatit",
        "Megabit", "Miazia", "Ginbot", "Sene", "Hamle", "Nehase", "Pagume"
    };

    private static final DateTimeFormatter TIME_12H =
        DateTimeFormatter.ofPattern("h:mm a", Locale.US);

    private TimeFormatUtil() {
        // Utility class
    }

    /**
     * Converts a 24-hour clock value to International 12-hour text (e.g., "9:00 AM").
     */
    public static String formatInternationalHour(int hour24) {
        int h = ((hour24 % 24) + 24) % 24;
        String period = h < 12 ? "AM" : "PM";
        int h12 = h % 12;
        if (h12 == 0) {
            h12 = 12;
        }
        return h12 + ":00 " + period;
    }

    /**
     * Formats an epoch timestamp to short 12-hour clock time (e.g., "2:00 PM").
     */
    public static String formatTime12h(long epochMs) {
        LocalDateTime dt = LocalDateTime.ofInstant(Instant.ofEpochMilli(epochMs), ZoneId.systemDefault());
        return dt.format(TIME_12H);
    }

    /**
     * Converts a 24-hour integer to Ethiopian 6-hour offset format with period label.
     */
    public static String formatEthiopianTime(int hour24) {
        int h = ((hour24 % 24) + 24) % 24;
        int ethHour = ((h - 6) % 12 + 12) % 12;
        if (ethHour == 0) {
            ethHour = 12;
        }
        String period;
        if (h >= 6 && h <= 11) {
            period = "morning";
        } else if (h >= 12 && h <= 17) {
            period = "afternoon";
        } else if (h >= 18) {
            period = "evening";
        } else {
            period = "night";
        }
        return ethHour + ":00 " + period + " (Eth.)";
    }

    /**
     * Formats a start/end epoch interval using both International and Ethiopian clock labels.
     */
    public static String formatDualTimeRange(long startMs, long endMs) {
        LocalDateTime startDt = LocalDateTime.ofInstant(Instant.ofEpochMilli(startMs), ZoneId.systemDefault());
        LocalDateTime endDt = LocalDateTime.ofInstant(Instant.ofEpochMilli(endMs), ZoneId.systemDefault());
        String startEth = formatEthiopianTime(startDt.getHour()).replace(" (Eth.)", "");
        String endEth = formatEthiopianTime(endDt.getHour());
        return startDt.format(TIME_12H) + " – " + endDt.format(TIME_12H)
            + " (" + startEth + " – " + endEth + ")";
    }

    /**
     * Formats a Gregorian LocalDate into Ethiopian calendar month + day (e.g., "Tahsas 18").
     */
    public static String formatEthiopianDate(LocalDate date) {
        int y = date.getYear();
        int m = date.getMonthValue();
        int d = date.getDayOfMonth();
        int a = (14 - m) / 12;
        int yy = y + 4800 - a;
        int mm = m + 12 * a - 3;
        int jdn = d + (153 * mm + 2) / 5 + 365 * yy + yy / 4 - yy / 100 + yy / 400 - 32045;

        int r = (jdn - 1723856) % 1461;
        int n = (r % 365) + 365 * (r / 1460);
        int month = n / 30 + 1;
        int day = (n % 30) + 1;
        String monthName = ETHIOPIAN_MONTHS[Math.max(0, Math.min(ETHIOPIAN_MONTHS.length - 1, month - 1))];
        return monthName + " " + day;
    }

    /**
     * Parses a YYYY-MM-DD key safely, defaulting to the current effective local date.
     */
    public static LocalDate parseDateKey(String dateKey, long fallbackEpochMs) {
        if (dateKey != null && dateKey.matches("\\d{4}-\\d{2}-\\d{2}")) {
            try {
                return LocalDate.parse(dateKey);
            } catch (Exception ignored) {
                // Fall back to reference date
            }
        }
        return Instant.ofEpochMilli(fallbackEpochMs).atZone(ZoneId.systemDefault()).toLocalDate();
    }

    /**
     * Resolves an operating hour on dateKey (handling hours 0..5 on dateKey + 1) to epoch ms.
     */
    public static long resolveSlotStartEpochMs(LocalDate baseDate, int hour24) {
        LocalDate targetDate = hour24 < LibraryPolicy.OPERATING_END_HOUR ? baseDate.plusDays(1) : baseDate;
        return targetDate.atTime(hour24, 0, 0).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
    }

    /**
     * Returns index [0..20] in OPERATING_HOURS_ORDER for a 24-hour value, or -1 if closed (6..8 AM).
     */
    public static int getOperatingSlotIndex(int hour24) {
        for (int i = 0; i < OPERATING_HOURS_ORDER.length; i++) {
            if (OPERATING_HOURS_ORDER[i] == hour24) {
                return i;
            }
        }
        return -1;
    }
}
