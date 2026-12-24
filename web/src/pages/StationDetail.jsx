import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router-dom";

import CommandForm from "../components/CommandForm.jsx";
import TimeSeriesChart from "../components/TimeSeriesChart.jsx";
import {
  AlertStatusBadge, Card, CategoryTag, ErrorBox, Loading, PageHeader, SeverityBadge, StatusBadge, Table,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { ago, fmtNum, fmtPct, PARAMS_BY_TYPE, SCENARIO_LABEL, TYPE_LABEL } from "../lib/format.js";
import { usePoll } from "../lib/usePoll.js";

const THRESHOLDS = {
  pressure_bar: [{ value: 2.5, label: "seuil bas 2,5 bar" }],
  level_pct: [{ value: 95, label: "débordement 95 %" }, { value: 10, label: "bas 10 %" }],
};

export default function StationDetail() {
  const { id } = useParams();
  const station = usePoll(() => api.station(id), [id]);
  const measurements = usePoll(() => api.measurements(id, { limit: 200 }), [id]);
  const alerts = usePoll(() => api.alerts({ station_id: id, limit: 20 }), [id], 10000);
  const s = station.data;
  const last = measurements.data?.at(-1);

  return (
    <>
      <Link to="/stations" className="mb-3 inline-flex items-center gap-1 text-sm text-ink-2 hover:text-ink">
        <ArrowLeft size={14} aria-hidden /> Stations
      </Link>
      <ErrorBox error={station.error} />
      {station.loading && !s ? <Loading /> : s && (
        <>
          <PageHeader
            title={`${s.station_id} — ${s.station_name}`}
            subtitle={`${TYPE_LABEL[s.station_type]} · zone ${s.zone} · passerelle ${s.gateway_id} · ${s.source === "python" ? "simulateur Python" : "ESP32 Wokwi"}`}
          >
            <StatusBadge status={s.status} />
          </PageHeader>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card title="État">
              <dl className="grid grid-cols-2 gap-y-2 text-sm">
                <dt className="text-ink-2">Scénario</dt><dd>{SCENARIO_LABEL[s.scenario] ?? s.scenario ?? "—"}</dd>
                <dt className="text-ink-2">Raison</dt><dd>{s.status_reason ?? "—"}</dd>
                <dt className="text-ink-2">Dernier message</dt><dd>{ago(s.last_seen)}</dd>
                <dt className="text-ink-2">Batterie</dt><dd className="tabular">{fmtNum(s.battery_pct, 0)} %</dd>
                <dt className="text-ink-2">Signal</dt><dd className="tabular">{fmtNum(s.rssi_dbm, 0)} dBm</dd>
                <dt className="text-ink-2">Firmware</dt><dd>{s.firmware ?? "—"}</dd>
                {s.station_type === "quality" && (
                  <>
                    <dt className="text-ink-2">Potabilité estimée</dt>
                    <dd className="tabular">{fmtPct(last?.potability_proba)}</dd>
                  </>
                )}
                <dt className="text-ink-2">Indicateurs qualité</dt>
                <dd>{last?.quality_flags?.join(", ") || "—"}</dd>
              </dl>
            </Card>
            <Card title="Commande à distance (MQTT)" className="lg:col-span-2">
              <CommandForm station={s} onSent={station.reload} />
            </Card>
          </div>

          <h2 className="mb-3 mt-6 text-sm font-semibold">Historique (200 dernières mesures)</h2>
          {measurements.loading && !measurements.data ? <Loading /> : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {PARAMS_BY_TYPE[s.station_type].map((p) => (
                <Card key={p}>
                  <TimeSeriesChart data={measurements.data} param={p} thresholds={THRESHOLDS[p]} />
                </Card>
              ))}
            </div>
          )}

          <Card title="Alertes de la station" className="mt-6">
            <Table
              rowKey={(r) => r.id}
              rows={alerts.data}
              empty="Aucune alerte pour cette station."
              columns={[
                { key: "sev", label: "Gravité", render: (r) => <SeverityBadge severity={r.severity} /> },
                { key: "title", label: "Alerte" },
                { key: "cat", label: "Catégorie", render: (r) => <CategoryTag category={r.category} /> },
                { key: "status", label: "Statut", render: (r) => <AlertStatusBadge status={r.status} /> },
                { key: "occ", label: "Occurrences", right: true, render: (r) => r.occurrences },
                { key: "seen", label: "Dernière", render: (r) => ago(r.last_seen) },
              ]}
            />
          </Card>
        </>
      )}
    </>
  );
}
