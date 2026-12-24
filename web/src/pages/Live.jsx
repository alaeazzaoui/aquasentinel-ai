import { Droplet, Gauge, Waves } from "lucide-react";
import { useState } from "react";

import TimeSeriesChart from "../components/TimeSeriesChart.jsx";
import { stateOf } from "../components/StationMap.jsx";
import { C, ErrorBox, Loading, PageHeader, Panel, Segmented, StatusBadge, TYPE_COLOR } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { ago, PARAMS, PARAMS_BY_TYPE, SCENARIO_LABEL, TYPE_LABEL } from "../lib/format.js";
import { usePoll } from "../lib/usePoll.js";

const PERIODS = [
  { value: "15", label: "15 min" },
  { value: "60", label: "1 h" },
  { value: "360", label: "6 h" },
  { value: "1440", label: "24 h" },
];
const TYPE_ICON = { quality: Droplet, leak: Waves, level: Gauge };

export default function Live() {
  const stations = usePoll(api.stations, [], 15000);
  const [stationId, setStationId] = useState("ST-001");
  const [period, setPeriod] = useState("15");
  const [param, setParam] = useState("all");
  const station = stations.data?.find((s) => s.station_id === stationId);
  const params = station ? PARAMS_BY_TYPE[station.station_type] : [];

  const measurements = usePoll(
    () => api.measurements(stationId, {
      start: new Date(Date.now() - Number(period) * 60000).toISOString(),
      limit: 2000,
    }),
    [stationId, period],
  );
  const shown = param === "all" || !params.includes(param) ? params : [param];
  const anomalies = (measurements.data ?? []).filter((m) => m.is_anomaly_detected).length;

  return (
    <>
      <PageHeader eyebrow="Monitoring" title="Temps réel"
        subtitle="Choisir une station, un paramètre et une période. Actualisation toutes les 5 secondes.">
        <Segmented label="Période" value={period} onChange={setPeriod} options={PERIODS} />
      </PageHeader>
      <ErrorBox error={measurements.error ?? stations.error} />

      {/* Sélecteur de stations en puces, groupées par type */}
      <div className="mb-6 grid grid-cols-1 gap-3 lg:grid-cols-3">
        {Object.keys(TYPE_LABEL).map((type) => {
          const Icon = TYPE_ICON[type];
          return (
            <div key={type} className="glass animate-rise rounded-2xl p-3">
              <p className="mb-2 flex items-center gap-2 px-1 text-[11px] font-medium uppercase tracking-wider text-ink-3">
                <Icon size={13} style={{ color: TYPE_COLOR[type] }} aria-hidden /> {TYPE_LABEL[type]}
              </p>
              <div className="flex flex-wrap gap-2">
                {(stations.data ?? []).filter((s) => s.station_type === type).map((s) => {
                  const st = stateOf(s);
                  const active = s.station_id === stationId;
                  return (
                    <button key={s.station_id} type="button" aria-pressed={active}
                      onClick={() => { setStationId(s.station_id); setParam("all"); }}
                      className={`flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs transition ${
                        active ? "bg-mist-2 text-ink shadow-[inset_0_0_0_1px_rgb(27_127_204/0.5)]" : "bg-mist text-ink-2 hover:bg-mist-2"
                      }`}
                      title={st.label}>
                      <span className="h-2 w-2 rounded-full" style={{ background: st.color, boxShadow: `0 0 6px ${st.color}` }} />
                      {s.station_id}
                      <span className="hidden text-ink-3 xl:inline">{s.station_name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {station && (
        <div className="glass animate-rise mb-6 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl px-5 py-3 text-sm">
          <span className="font-display text-lg font-extrabold">{station.station_id} — {station.station_name}</span>
          <StatusBadge status={station.status} />
          <span className="text-ink-2">Scénario <b className="text-ink">{SCENARIO_LABEL[station.scenario] ?? station.scenario ?? "—"}</b></span>
          <span className="text-ink-2">Dernier message <b className="text-ink">{ago(station.last_seen)}</b></span>
          <span className="text-ink-2"><b className="tabular text-ink">{measurements.data?.length ?? 0}</b> mesures</span>
          <span className="inline-flex items-center gap-1.5 text-ink-2">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: C.critical, boxShadow: `0 0 8px ${C.critical}` }} />
            <b className="tabular text-ink">{anomalies}</b> anomalies détectées
          </span>
          <div className="ml-auto">
            <Segmented value={param} onChange={setParam}
              options={[{ value: "all", label: "Tous" }, ...params.map((p) => ({ value: p, label: PARAMS[p].label }))]} />
          </div>
        </div>
      )}

      {measurements.loading && !measurements.data ? <Loading /> : (
        <div className={`grid grid-cols-1 gap-4 ${shown.length > 1 ? "lg:grid-cols-2 2xl:grid-cols-3" : ""}`}>
          {shown.map((p, i) => (
            <Panel key={p} delay={i * 40}>
              <TimeSeriesChart data={measurements.data} param={p} color={TYPE_COLOR[station?.station_type]}
                height={shown.length > 1 ? 200 : 380} />
            </Panel>
          ))}
        </div>
      )}
    </>
  );
}
