package edu.sit.aegislab.util;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Zero-dependency JSON serializer and recursive-descent parser using standard JDK types.
 */
public final class JsonUtil {

    private final String src;
    private int pos;

    private JsonUtil(String src) {
        this.src = src == null ? "" : src;
        this.pos = 0;
    }

    /**
     * Parses a JSON object string into a LinkedHashMap.
     *
     * @param json raw JSON string
     * @return parsed key-value map (empty map if input is blank)
     */
    public static Map<String, Object> parseObject(String json) {
        if (json == null || json.isBlank()) {
            return new LinkedHashMap<>();
        }
        Object parsed = new JsonUtil(json).parse();
        if (parsed instanceof Map<?, ?>) {
            @SuppressWarnings("unchecked")
            Map<String, Object> map = (Map<String, Object>) parsed;
            return map;
        }
        return new LinkedHashMap<>();
    }

    /**
     * Parses a JSON array string into a List.
     *
     * @param json raw JSON array string
     * @return parsed list (empty list if input is blank)
     */
    public static List<Object> parseArray(String json) {
        if (json == null || json.isBlank()) {
            return new ArrayList<>();
        }
        Object parsed = new JsonUtil(json).parse();
        if (parsed instanceof List<?>) {
            @SuppressWarnings("unchecked")
            List<Object> list = (List<Object>) parsed;
            return list;
        }
        return new ArrayList<>();
    }

    /**
     * Serializes Maps, Lists, Strings, Numbers, Booleans, and nulls to compact JSON.
     *
     * @param value arbitrary Java value
     * @return valid JSON text
     */
    public static String toJson(Object value) {
        StringBuilder sb = new StringBuilder();
        appendValue(sb, value);
        return sb.toString();
    }

    /**
     * Safely extracts a trimmed string from a parsed JSON map.
     */
    public static String getString(Map<String, Object> map, String key, String fallback) {
        if (map == null || !map.containsKey(key) || map.get(key) == null) {
            return fallback;
        }
        return String.valueOf(map.get(key));
    }

    /**
     * Safely extracts a long from a parsed JSON map.
     */
    public static long getLong(Map<String, Object> map, String key, long fallback) {
        if (map == null || !map.containsKey(key) || map.get(key) == null) {
            return fallback;
        }
        Object val = map.get(key);
        if (val instanceof Number) {
            return ((Number) val).longValue();
        }
        try {
            return Long.parseLong(String.valueOf(val).trim());
        } catch (NumberFormatException ex) {
            return fallback;
        }
    }

    /**
     * Safely extracts an int from a parsed JSON map.
     */
    public static int getInt(Map<String, Object> map, String key, int fallback) {
        return (int) getLong(map, key, fallback);
    }

    /**
     * Safely extracts a boolean from a parsed JSON map.
     */
    public static boolean getBoolean(Map<String, Object> map, String key, boolean fallback) {
        if (map == null || !map.containsKey(key) || map.get(key) == null) {
            return fallback;
        }
        Object val = map.get(key);
        if (val instanceof Boolean) {
            return (Boolean) val;
        }
        return Boolean.parseBoolean(String.valueOf(val).trim());
    }

    private static void appendValue(StringBuilder sb, Object value) {
        if (value == null) {
            sb.append("null");
        } else if (value instanceof Boolean || value instanceof Number) {
            sb.append(value);
        } else if (value instanceof String) {
            sb.append(quote((String) value));
        } else if (value instanceof Map<?, ?>) {
            sb.append('{');
            boolean first = true;
            for (Map.Entry<?, ?> entry : ((Map<?, ?>) value).entrySet()) {
                if (!first) {
                    sb.append(',');
                }
                first = false;
                sb.append(quote(String.valueOf(entry.getKey()))).append(':');
                appendValue(sb, entry.getValue());
            }
            sb.append('}');
        } else if (value instanceof Iterable<?>) {
            sb.append('[');
            boolean first = true;
            for (Object item : (Iterable<?>) value) {
                if (!first) {
                    sb.append(',');
                }
                first = false;
                appendValue(sb, item);
            }
            sb.append(']');
        } else if (value instanceof Object[]) {
            sb.append('[');
            Object[] arr = (Object[]) value;
            for (int i = 0; i < arr.length; i++) {
                if (i > 0) {
                    sb.append(',');
                }
                appendValue(sb, arr[i]);
            }
            sb.append(']');
        } else {
            sb.append(quote(String.valueOf(value)));
        }
    }

    /**
     * Escapes and quotes a Java string as a valid JSON string literal.
     *
     * @param str input string
     * @return JSON-quoted string
     */
    public static String quote(String str) {
        if (str == null) {
            return "null";
        }
        StringBuilder sb = new StringBuilder(str.length() + 4);
        sb.append('"');
        for (int i = 0; i < str.length(); i++) {
            char ch = str.charAt(i);
            switch (ch) {
                case '"':
                    sb.append("\\\"");
                    break;
                case '\\':
                    sb.append("\\\\");
                    break;
                case '\b':
                    sb.append("\\b");
                    break;
                case '\f':
                    sb.append("\\f");
                    break;
                case '\n':
                    sb.append("\\n");
                    break;
                case '\r':
                    sb.append("\\r");
                    break;
                case '\t':
                    sb.append("\\t");
                    break;
                default:
                    if (ch < 0x20) {
                        sb.append(String.format("\\u%04x", (int) ch));
                    } else {
                        sb.append(ch);
                    }
            }
        }
        sb.append('"');
        return sb.toString();
    }

    private Object parse() {
        skipWhitespace();
        return parseValue();
    }

    private Object parseValue() {
        skipWhitespace();
        if (pos >= src.length()) {
            return null;
        }
        char ch = src.charAt(pos);
        if (ch == '{') {
            return parseObjectNode();
        }
        if (ch == '[') {
            return parseArrayNode();
        }
        if (ch == '"') {
            return parseString();
        }
        if (ch == 't' && src.startsWith("true", pos)) {
            pos += 4;
            return Boolean.TRUE;
        }
        if (ch == 'f' && src.startsWith("false", pos)) {
            pos += 5;
            return Boolean.FALSE;
        }
        if (ch == 'n' && src.startsWith("null", pos)) {
            pos += 4;
            return null;
        }
        return parseNumber();
    }

    private Map<String, Object> parseObjectNode() {
        Map<String, Object> map = new LinkedHashMap<>();
        pos++; // '{'
        skipWhitespace();
        if (pos < src.length() && src.charAt(pos) == '}') {
            pos++;
            return map;
        }
        while (pos < src.length()) {
            skipWhitespace();
            String key = parseString();
            skipWhitespace();
            if (pos < src.length() && src.charAt(pos) == ':') {
                pos++;
            }
            Object val = parseValue();
            map.put(key, val);
            skipWhitespace();
            if (pos < src.length() && src.charAt(pos) == ',') {
                pos++;
            } else if (pos < src.length() && src.charAt(pos) == '}') {
                pos++;
                break;
            } else {
                break;
            }
        }
        return map;
    }

    private List<Object> parseArrayNode() {
        List<Object> list = new ArrayList<>();
        pos++; // '['
        skipWhitespace();
        if (pos < src.length() && src.charAt(pos) == ']') {
            pos++;
            return list;
        }
        while (pos < src.length()) {
            Object val = parseValue();
            list.add(val);
            skipWhitespace();
            if (pos < src.length() && src.charAt(pos) == ',') {
                pos++;
            } else if (pos < src.length() && src.charAt(pos) == ']') {
                pos++;
                break;
            } else {
                break;
            }
        }
        return list;
    }

    private String parseString() {
        if (pos >= src.length() || src.charAt(pos) != '"') {
            return "";
        }
        pos++; // '"'
        StringBuilder sb = new StringBuilder();
        while (pos < src.length()) {
            char ch = src.charAt(pos++);
            if (ch == '"') {
                return sb.toString();
            }
            if (ch == '\\' && pos < src.length()) {
                char esc = src.charAt(pos++);
                switch (esc) {
                    case '"':
                        sb.append('"');
                        break;
                    case '\\':
                        sb.append('\\');
                        break;
                    case '/':
                        sb.append('/');
                        break;
                    case 'b':
                        sb.append('\b');
                        break;
                    case 'f':
                        sb.append('\f');
                        break;
                    case 'n':
                        sb.append('\n');
                        break;
                    case 'r':
                        sb.append('\r');
                        break;
                    case 't':
                        sb.append('\t');
                        break;
                    case 'u':
                        if (pos + 4 <= src.length()) {
                            String hex = src.substring(pos, pos + 4);
                            pos += 4;
                            try {
                                sb.append((char) Integer.parseInt(hex, 16));
                            } catch (NumberFormatException ignored) {
                                sb.append('?');
                            }
                        }
                        break;
                    default:
                        sb.append(esc);
                }
            } else {
                sb.append(ch);
            }
        }
        return sb.toString();
    }

    private Number parseNumber() {
        int start = pos;
        while (pos < src.length()) {
            char ch = src.charAt(pos);
            if ((ch >= '0' && ch <= '9') || ch == '-' || ch == '+' || ch == '.' || ch == 'e' || ch == 'E') {
                pos++;
            } else {
                break;
            }
        }
        String raw = src.substring(start, pos);
        if (raw.isEmpty()) {
            return 0L;
        }
        if (raw.contains(".") || raw.contains("e") || raw.contains("E")) {
            try {
                return Double.parseDouble(raw);
            } catch (NumberFormatException ex) {
                return 0.0;
            }
        }
        try {
            return Long.parseLong(raw);
        } catch (NumberFormatException ex) {
            return 0L;
        }
    }

    private void skipWhitespace() {
        while (pos < src.length() && Character.isWhitespace(src.charAt(pos))) {
            pos++;
        }
    }
}
