import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";

const KEY = "aqs.apiUrl";

/**
 * URL par défaut de l'API :
 * 1. EXPO_PUBLIC_API_URL (fichier .env)
 * 2. sinon l'IP du PC qui lance Expo (hostUri "192.168.x.x:8081") avec le port 8000
 */
export function defaultApiUrl() {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL;
  const host = Constants.expoConfig?.hostUri?.split(":")[0];
  return host ? `http://${host}:8000` : "http://localhost:8000";
}

let current = null;

export async function getApiUrl() {
  if (current) return current;
  current = (await AsyncStorage.getItem(KEY)) || defaultApiUrl();
  return current;
}

export async function setApiUrl(url) {
  current = url.replace(/\/+$/, "");
  if (url) await AsyncStorage.setItem(KEY, current);
  else {
    await AsyncStorage.removeItem(KEY);
    current = defaultApiUrl();
  }
  return current;
}

async function request(path, options = {}) {
  const base = await getApiUrl();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${base}${path}`, {
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      ...options,
    });
    if (!res.ok) {
      let detail = `${res.status}`;
      try {
        const body = await res.json();
        detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
      } catch {
        /* réponse non JSON */
      }
      throw new Error(detail);
    }
    return res.json();
  } catch (e) {
    if (e.name === "AbortError") throw new Error(`API injoignable (${base})`);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

function qs(params = {}) {
  const p = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "");
  return p.length ? `?${p.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&")}` : "";
}

export const api = {
  health: () => request("/health"),
  summary: () => request("/api/v1/dashboard/summary"),
  stations: () => request("/api/v1/stations"),
  station: (id) => request(`/api/v1/stations/${id}`),
  measurements: (id, params) => request(`/api/v1/stations/${id}/measurements${qs(params)}`),
  scenarios: () => request("/api/v1/scenarios"),
  command: (id, body) =>
    request(`/api/v1/stations/${id}/commands`, { method: "POST", body: JSON.stringify(body) }),
  alerts: (params) => request(`/api/v1/alerts${qs(params)}`),
  updateAlert: (id, body) =>
    request(`/api/v1/alerts/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  predict: (body) => request("/api/v1/predict", { method: "POST", body: JSON.stringify(body) }),
  mlops: () => request("/api/v1/mlops/status"),
};
