export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000";
export const LINKS = {
  swagger: `${API_URL}/docs`,
  mlflow: import.meta.env.VITE_MLFLOW_URL ?? "http://localhost:5000",
  kafkaUi: import.meta.env.VITE_KAFKA_UI_URL ?? "http://localhost:8081",
  grafana: import.meta.env.VITE_GRAFANA_URL ?? "http://localhost:3000",
};

async function request(path, options = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
    } catch {
      /* réponse non JSON */
    }
    throw new Error(`${res.status} — ${detail}`);
  }
  return res.json();
}

function qs(params = {}) {
  const p = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "");
  return p.length ? `?${new URLSearchParams(p)}` : "";
}

export const api = {
  health: () => request("/health"),
  summary: () => request("/api/v1/dashboard/summary"),
  stations: (params) => request(`/api/v1/stations${qs(params)}`),
  station: (id) => request(`/api/v1/stations/${id}`),
  measurements: (id, params) => request(`/api/v1/stations/${id}/measurements${qs(params)}`),
  gateways: () => request("/api/v1/gateways"),
  scenarios: () => request("/api/v1/scenarios"),
  command: (id, body) =>
    request(`/api/v1/stations/${id}/commands`, { method: "POST", body: JSON.stringify(body) }),
  alerts: (params) => request(`/api/v1/alerts${qs(params)}`),
  updateAlert: (id, body) =>
    request(`/api/v1/alerts/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  predictions: (params) => request(`/api/v1/predictions/latest${qs(params)}`),
  predict: (body) => request("/api/v1/predict", { method: "POST", body: JSON.stringify(body) }),
  mlops: () => request("/api/v1/mlops/status"),
  drift: (params) => request(`/api/v1/mlops/drift${qs(params)}`),
};
