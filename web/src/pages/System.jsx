import {
  Activity, BookOpen, Brain, Database, ExternalLink, FlaskConical, Network, Router, Server,
} from "lucide-react";

import { C, ErrorBox, LiveDot, PageHeader, Panel, Table } from "../components/ui.jsx";
import { api, API_URL, LINKS } from "../lib/api.js";
import { ago } from "../lib/format.js";
import { usePoll } from "../lib/usePoll.js";

function Service({ icon: Icon, name, detail, ok, delay }) {
  const color = ok == null ? C.ink2 : ok ? C.good : C.critical;
  return (
    <div className="glass animate-rise flex items-center gap-4 rounded-2xl p-4" style={{ animationDelay: `${delay}ms` }}>
      <span className="grid h-11 w-11 place-items-center rounded-xl" style={{ background: `${color}1f` }}>
        <Icon size={20} style={{ color }} aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium">{name}</p>
        <p className="truncate font-mono text-xs text-ink-3">{detail}</p>
      </div>
      <span className="flex items-center gap-2 text-xs">
        <LiveDot ok={ok !== false} />
        {ok == null ? "non vérifié" : ok ? "OK" : "KO"}
      </span>
    </div>
  );
}

const TOOLS = [
  { icon: BookOpen, label: "API REST · Swagger", url: LINKS.swagger, hint: "uvicorn api.main:app --port 8000" },
  { icon: FlaskConical, label: "MLflow UI", url: LINKS.mlflow, hint: "mlflow ui --backend-store-uri sqlite:///mlflow.db --port 5000" },
  { icon: Network, label: "Kafka UI", url: LINKS.kafkaUi, hint: "docker compose up -d kafka-ui" },
];

export default function System() {
  const health = usePoll(api.health, [], 10000);
  const gateways = usePoll(api.gateways, [], 10000);
  const summary = usePoll(api.summary, [], 10000);
  const h = health.data;
  const flowing = summary.data?.latest_measurement_at
    && Date.now() - new Date(summary.data.latest_measurement_at).getTime() < 60_000;

  return (
    <>
      <PageHeader eyebrow="Infrastructure" title="Système" subtitle={`API ${API_URL} · contrôle toutes les 10 s`} />
      <ErrorBox error={health.error} />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Service delay={0} icon={Server} name="API FastAPI" detail={API_URL} ok={h ? h.status === "ok" : health.error ? false : null} />
        <Service delay={50} icon={Database} name="PostgreSQL" detail={h?.checks?.database ?? "—"} ok={h ? h.checks?.database?.startsWith("ok") : null} />
        <Service delay={100} icon={Brain} name="Modèle IA" detail={h?.checks?.model ?? "—"} ok={h ? h.checks?.model?.startsWith("ok") : null} />
        <Service delay={150} icon={Activity} name="Flux MQTT → Kafka → BDD"
          detail={`dernière mesure ${ago(summary.data?.latest_measurement_at)}`} ok={summary.data ? Boolean(flowing) : null} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Panel title="Passerelles IoT · heartbeats" icon={Router} className="xl:col-span-2">
          <Table
            rowKey={(r) => r.gateway_id}
            rows={gateways.data}
            empty="Aucune passerelle."
            columns={[
              { key: "id", label: "Passerelle", render: (r) => <span><span className="font-mono">{r.gateway_id}</span> <span className="text-ink-2">{r.name}</span></span> },
              { key: "zone", label: "Zone" },
              { key: "src", label: "Source", render: (r) => (r.source === "python" ? "Python" : "ESP32 Wokwi") },
              {
                key: "st", label: "Stations", right: true,
                render: (r) => (r.stations_total != null ? `${r.stations_online ?? 0} / ${r.stations_total}` : "—"),
              },
              {
                key: "hb", label: "Heartbeat",
                render: (r) => {
                  const fresh = r.last_heartbeat && Date.now() - new Date(r.last_heartbeat).getTime() < 60_000;
                  return <span className="inline-flex items-center gap-2"><LiveDot ok={Boolean(fresh)} />{ago(r.last_heartbeat)}</span>;
                },
              },
            ]}
          />
        </Panel>
        <Panel title="Outils" icon={ExternalLink}>
          <ul className="space-y-3">
            {TOOLS.map(({ icon: Icon, label, url, hint }) => (
              <li key={label}>
                <a href={url} target="_blank" rel="noreferrer"
                  className="group flex items-start gap-3 rounded-xl border border-line bg-mist p-3 transition hover:border-aqua/50">
                  <Icon size={18} className="mt-0.5 text-aqua" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1 text-sm font-medium">{label} <ExternalLink size={12} className="opacity-0 transition group-hover:opacity-100" aria-hidden /></span>
                    <span className="block truncate font-mono text-[11px] text-ink-3">{hint}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
