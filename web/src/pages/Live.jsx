import { useState } from "react";

import TimeSeriesChart from "../components/TimeSeriesChart.jsx";
import { Card, ErrorBox, Loading, PageHeader, Select, StatusBadge } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { ago, PARAMS, PARAMS_BY_TYPE, SCENARIO_LABEL, TYPE_LABEL } from "../lib/format.js";
import { usePoll } from "../lib/usePoll.js";

const PERIODS = [
  { value: "15", label: "15 dernières minutes" },
  { value: "60", label: "Dernière heure" },
  { value: "360", label: "6 dernières heures" },
  { value: "1440", label: "24 dernières heures" },
];

export default function Live() {
  const stations = usePoll(api.stations, [], 15000);
  const [stationId, setStationId] = useState("ST-001");
  const [period, setPeriod] = useState("60");
  const station = stations.data?.find((s) => s.station_id === stationId);
  const params = station ? PARAMS_BY_TYPE[station.station_type] : [];
  const [param, setParam] = useState("all");

  const measurements = usePoll(
    () => api.measurements(stationId, {
      start: new Date(Date.now() - Number(period) * 60000).toISOString(),
      limit: 2000,
    }),
    [stationId, period],
  );

  const shown = param === "all" || !params.includes(param) ? params : [param];

  return (
    <>
      <PageHeader title="Monitoring temps réel" subtitle="Courbes par station et par paramètre (actualisation 5 s)">
        <Select
          label="Station"
          value={stationId}
          onChange={(v) => { setStationId(v); setParam("all"); }}
          options={(stations.data ?? [{ station_id: stationId, station_name: "", station_type: "quality" }])
            .map((s) => ({ value: s.station_id, label: `${s.station_id} — ${s.station_name} (${TYPE_LABEL[s.station_type]})` }))}
        />
        <Select
          label="Paramètre"
          value={param}
          onChange={setParam}
          options={[{ value: "all", label: "Tous" }, ...params.map((p) => ({ value: p, label: PARAMS[p].label }))]}
        />
        <Select label="Période" value={period} onChange={setPeriod} options={PERIODS} />
      </PageHeader>
      <ErrorBox error={measurements.error ?? stations.error} />
      {station && (
        <div className="mb-4 flex flex-wrap items-center gap-3 text-sm text-ink-2">
          <StatusBadge status={station.status} />
          <span>Scénario : {SCENARIO_LABEL[station.scenario] ?? station.scenario ?? "—"}</span>
          <span>Dernier message {ago(station.last_seen)}</span>
          <span>{measurements.data?.length ?? 0} mesures</span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-critical" /> point = anomalie détectée
          </span>
        </div>
      )}
      {measurements.loading && !measurements.data ? <Loading /> : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {shown.map((p) => (
            <Card key={p}>
              <TimeSeriesChart data={measurements.data} param={p} />
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
