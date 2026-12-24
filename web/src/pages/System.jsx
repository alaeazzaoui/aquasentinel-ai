import { CheckCircle2, ExternalLink, XCircle } from "lucide-react";

import { Card, ErrorBox, Loading, PageHeader, Table } from "../components/ui.jsx";
import { api, API_URL, LINKS } from "../lib/api.js";
import { ago } from "../lib/format.js";
import { usePoll } from "../lib/usePoll.js";

function Check({ name, value }) {
  const ok = typeof value === "string" && value.startsWith("ok");
  const Icon = ok ? CheckCircle2 : XCircle;
  return (
    <li className="flex items-center justify-between border-b border-grid py-2 text-sm last:border-0">
      <span>{name}</span>
      <span className="inline-flex items-center gap-1.5">
        <Icon size={15} style={{ color: ok ? "#0aac23" : "#dc3c3d" }} aria-hidden />
        {value}
      </span>
    </li>
  );
}

const TOOLS = [
  { label: "API REST — Swagger", url: LINKS.swagger, hint: "uvicorn api.main:app --port 8000" },
  { label: "MLflow UI", url: LINKS.mlflow, hint: "mlflow ui --backend-store-uri sqlite:///mlflow.db --port 5000" },
  { label: "Kafka UI", url: LINKS.kafkaUi, hint: "docker compose up -d (service kafka-ui)" },
];

export default function System() {
  const health = usePoll(api.health, [], 10000);
  const gateways = usePoll(api.gateways, [], 10000);

  return (
    <>
      <PageHeader title="Système" subtitle={`API : ${API_URL}`} />
      <ErrorBox error={health.error} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Santé de l'API (/health)">
          {health.loading && !health.data ? <Loading /> : health.data && (
            <ul>
              <Check name="API" value={health.data.status} />
              {Object.entries(health.data.checks ?? {}).map(([k, v]) => (
                <Check key={k} name={k === "database" ? "PostgreSQL" : k === "model" ? "Modèle" : k} value={v} />
              ))}
            </ul>
          )}
        </Card>
        <Card title="Outils">
          <ul className="space-y-3">
            {TOOLS.map((t) => (
              <li key={t.label}>
                <a href={t.url} target="_blank" rel="noreferrer"
                  className="inline-flex items-center gap-1 text-sm text-series-1 underline">
                  {t.label} <ExternalLink size={13} aria-hidden />
                </a>
                <p className="font-mono text-xs text-ink-2">{t.hint}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <Card title="Passerelles IoT (heartbeats)" className="mt-6">
        <Table
          rowKey={(r) => r.gateway_id}
          rows={gateways.data}
          empty="Aucune passerelle."
          columns={[
            { key: "id", label: "Passerelle", render: (r) => `${r.gateway_id}${r.name ? ` — ${r.name}` : ""}` },
            { key: "zone", label: "Zone" },
            { key: "src", label: "Source", render: (r) => (r.source === "python" ? "Python" : "ESP32 Wokwi") },
            {
              key: "st", label: "Stations en ligne", right: true,
              render: (r) => (r.stations_total != null ? `${r.stations_online ?? 0} / ${r.stations_total}` : "—"),
            },
            { key: "hb", label: "Dernier heartbeat", render: (r) => ago(r.last_heartbeat) },
          ]}
        />
      </Card>
    </>
  );
}
