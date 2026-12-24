import { ArrowLeft, Battery, Bell, Cpu, Radio, SlidersHorizontal } from "lucide-react";
import { Link, useParams } from "react-router-dom";

import CommandForm from "../components/CommandForm.jsx";
import TimeSeriesChart from "../components/TimeSeriesChart.jsx";
import {
  AlertStatusBadge, C, CategoryTag, ErrorBox, Loading, Panel, SeverityBadge, StatusBadge, Table,
  TYPE_COLOR,
} from "../components/ui.jsx";
import { Gauge, Tank } from "../components/viz.jsx";
import { api } from "../lib/api.js";
import { ago, fmtNum, fmtPct, PARAMS, PARAMS_BY_TYPE, SCENARIO_LABEL, TYPE_LABEL } from "../lib/format.js";
import { usePoll } from "../lib/usePoll.js";

const THRESHOLDS = {
  pressure_bar: [{ value: 2.5, label: "seuil bas 2,5 bar" }],
  level_pct: [{ value: 95, label: "débordement 95 %" }, { value: 10, label: "bas 10 %" }],
};

function Hero({ s, last }) {
  const v = last?.values ?? {};
  if (s.station_type === "level") {
    return <Tank id={s.station_id} name={s.station_name} level={v.level_pct} volume={v.volume_m3} height={200} />;
  }
  if (s.station_type === "leak") {
    return (
      <div className="w-56">
        <Gauge value={v.pressure_bar} max={6} label="Pression (bar) · seuil bas 2,5"
          display={`${fmtNum(v.pressure_bar, 2)} bar`}
          color={v.pressure_bar != null && v.pressure_bar < 2.5 ? C.serious : C.aqua}
          zones={[{ from: 0, to: 2.5, color: C.serious }]} />
        <p className="text-center text-xs text-ink-2">
          Humidité : <b className="text-ink">{v.moisture_detected ? "détectée" : "sèche"}</b>
        </p>
      </div>
    );
  }
  return (
    <div className="w-56">
      <Gauge value={last?.potability_proba} max={1} label="Potabilité estimée (IA)"
        display={fmtPct(last?.potability_proba)} color={C.s3} />
      <p className="text-center text-xs text-ink-2">pH <b className="text-ink">{fmtNum(v.ph, 2)}</b> · turbidité <b className="text-ink">{fmtNum(v.Turbidity, 2)} NTU</b></p>
    </div>
  );
}

export default function StationDetail() {
  const { id } = useParams();
  const station = usePoll(() => api.station(id), [id]);
  const measurements = usePoll(() => api.measurements(id, { limit: 200 }), [id]);
  const alerts = usePoll(() => api.alerts({ station_id: id, limit: 20 }), [id], 10000);
  const s = station.data;
  const last = measurements.data?.at(-1);

  return (
    <>
      <Link to="/stations" className="mb-4 inline-flex items-center gap-1.5 text-sm text-ink-2 hover:text-aqua">
        <ArrowLeft size={14} aria-hidden /> Réseau IoT
      </Link>
      <ErrorBox error={station.error} />
      {station.loading && !s ? <Loading /> : s && (
        <>
          <section className="glass animate-rise mb-6 grid grid-cols-1 items-center gap-6 rounded-3xl p-6 lg:grid-cols-[1fr_auto]">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-aqua">
                {TYPE_LABEL[s.station_type]} · zone {s.zone} · {s.gateway_id}
              </p>
              <h1 className="mt-2 font-display text-4xl font-extrabold tracking-tight">
                {s.station_id} <span className="text-ink-2">— {s.station_name}</span>
              </h1>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <StatusBadge status={s.status} />
                <span className="rounded-full bg-mist px-3 py-1 text-xs">
                  Scénario : <b>{SCENARIO_LABEL[s.scenario] ?? s.scenario ?? "—"}</b>
                </span>
                <span className="text-xs text-ink-3">{s.status_reason}</span>
              </div>
              <dl className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[
                  [Radio, "Dernier message", ago(s.last_seen)],
                  [Battery, "Batterie", `${fmtNum(s.battery_pct, 0)} %`],
                  [Radio, "Signal", `${fmtNum(s.rssi_dbm, 0)} dBm`],
                  [Cpu, "Source", s.source === "python" ? `Python · v${s.firmware}` : `ESP32 · v${s.firmware}`],
                ].map(([Icon, k, v]) => (
                  <div key={k} className="rounded-xl bg-mist p-3">
                    <dt className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-ink-3"><Icon size={12} aria-hidden />{k}</dt>
                    <dd className="tabular mt-1 text-sm font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="flex justify-center"><Hero s={s} last={last} /></div>
          </section>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <Panel title="Commande à distance (MQTT)" icon={SlidersHorizontal} className="xl:col-span-2">
              <CommandForm station={s} onSent={station.reload} />
            </Panel>
            <Panel title="Dernière mesure" icon={Radio}>
              <ul className="grid grid-cols-2 gap-2 text-sm">
                {PARAMS_BY_TYPE[s.station_type].map((p) => (
                  <li key={p} className="rounded-lg bg-mist px-3 py-2">
                    <p className="text-[11px] text-ink-3">{PARAMS[p].label}</p>
                    <p className="tabular font-medium">{fmtNum(last?.values?.[p])} <span className="text-xs text-ink-3">{PARAMS[p].unit}</span></p>
                  </li>
                ))}
              </ul>
              {last?.quality_flags?.length > 0 && (
                <p className="mt-3 font-mono text-xs text-serious">⚑ {last.quality_flags.join(", ")}</p>
              )}
            </Panel>
          </div>

          <h2 className="mb-4 mt-8 font-display text-xl font-extrabold">Historique · 200 dernières mesures</h2>
          {measurements.loading && !measurements.data ? <Loading /> : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
              {PARAMS_BY_TYPE[s.station_type].map((p, i) => (
                <Panel key={p} delay={i * 40}>
                  <TimeSeriesChart data={measurements.data} param={p} thresholds={THRESHOLDS[p]}
                    color={TYPE_COLOR[s.station_type]} />
                </Panel>
              ))}
            </div>
          )}

          <Panel title="Alertes de la station" icon={Bell} className="mt-6">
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
          </Panel>
        </>
      )}
    </>
  );
}
