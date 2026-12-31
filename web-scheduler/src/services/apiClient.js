/**
 * Thin HTTP client connecting the React UI to the pure Java JDK HttpServer (localhost:8080).
 */

export const JAVA_API_BASE = 'http://localhost:8080/api';

let backendState = {
  connected: false,
  checking: true,
  lastError: '',
};

const listeners = new Set();

function notifyListeners() {
  listeners.forEach((cb) => cb({ ...backendState }));
}

export function subscribeBackendStatus(listener) {
  listeners.add(listener);
  listener({ ...backendState });
  return () => listeners.delete(listener);
}

export function getBackendStatus() {
  return { ...backendState };
}

function setBackendStatus(connected, errorMsg = '') {
  backendState = {
    connected,
    checking: false,
    lastError: errorMsg,
  };
  notifyListeners();
}

/**
 * Executes a JSON fetch request against the Java backend.
 */
export async function apiRequest(path, options = {}) {
  const url = `${JAVA_API_BASE}${path}`;
  const config = {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  };
  if (options.body !== undefined) {
    config.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
  }

  try {
    const response = await window.fetch(url, config);
    const data = await response.json().catch(() => ({}));
    setBackendStatus(true, '');
    return {
      httpOk: response.ok,
      status: response.status,
      ...data,
    };
  } catch {
    setBackendStatus(
      false,
      'Cannot reach Java JDK Server at http://localhost:8080. Start it with ./java-backend/run.sh',
    );
    return {
      httpOk: false,
      ok: false,
      networkError: true,
      error:
        'Java backend is offline. Start ./java-backend/run.sh on http://localhost:8080 and try again.',
    };
  }
}

/**
 * Pings GET /api/health to verify Java server connectivity.
 */
export async function checkBackendHealth() {
  const res = await apiRequest('/health');
  return Boolean(res?.ok);
}
