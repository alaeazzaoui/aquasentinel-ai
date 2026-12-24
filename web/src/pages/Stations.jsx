import { Battery, Signal } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import StationMap, { stateOf } from "../components/StationMap.jsx";
import { ErrorBox, Loading, PageHeader, Panel, Segmented, StatusBadge, TYPE_COLOR } from "../components/ui.jsx";
import { Sparkline } from "../components/viz.jsx";
import { api } from "../lib/api.js";
import { ago, fmtNum, PARAMS, SCENARIO_LABEL, TYPE_LABEL } from "../lib/format.js";
import { useHistory } from "../lib/hooks.js";
import { usePoll } from "../lib/usePoll.js";

const MAIN_PARAM = { quality: "Turbidity", leak: "pressure_bar", level: "level_pct" };

function Bars({ rssi }) {
  // RSSI : -50 excellent … -100 mauvais → 0 à 4 barres
  const n = rssi == null ? 0 : Math.max(0, Math.min(4, Math.round((rssi + 100) / 12.5)));
  return (
    <span className="inline-flex items-end gap-[2px]" aria-label={`Signal ${fmtNum(rssi, 0)} dBm`}>
      {[1, 2, 3, 4].map((b) => (
        <span key={b} className="w-[3px] rounded-sm" style={{ height: 3 + b * 3, background: b <= n ? "#1b7fcc" : "#e2e9f0" }} />
      ))}
    </span>
  );
}

function StationCard({ s, history }) {
  const st = stateOf(s);
  const p = MAIN_PARAM[s.station_type];
  const series = (history ?? []).map((m) => m.values?.[p] ?? null);
  const last = series.filter((v) => v != null).at(-1);
  return (
    <Link to={`/stations/${s.station_id}`}
      className="glass group relative block overflow-hidden rounded-2xl p-4 transition hover:-translate-y-0.5 hover:shadow-[0_0_0_1px_rgb(27_127_204/0.35)]">
      <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: st.color, boxShadow: `0 0 12px ${st.color}` }} />
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-mono text-[11px] text-ink-3">{s.station_id} · {s.gateway_id}</p>
          <p className="font-medium">{s.station_name}</p>
        </div>
        <StatusBadge status={s.status} />
      </div>
      <div className="mt-3 flex items-end justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-ink-3">{PARAMS[p].label}</p>
          <p className="tabular font-display text-xl font-extrabold">
            {fmtNum(last)} <span className="text-xs font-normal text-ink-3">{PARAMS[p].unit}</span>
          </p>
        </div>
        <div className="h-9 w-28"><Sparkline data={series} color={TYPE_COLOR[s.station_type]} /></div>
      </div>
      <div className="mt-3 flex items-center justify-between text-xs text-ink-2">
        <span>{SCENARIO_LABEL[s.scenario] ?? s.scenario ?? "—"}</span>
        <span className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1"><Battery size={13} aria-hidden />{fmtNum(s.battery_pct, 0)}%</span>
          <Bars rssi={s.rssi_dbm} />
          {s.open_alerts > 0 && (
            <span className="rounded-full bg-serious/20 px-1.5 text-[11px] text-ink shadow-[inset_0_0_0_1px_#f18a5988]">
              {s.open_alerts} alerte{s.open_alerts > 1 ? "s" : ""}
            </span>
          )}
        </span>
      </div>
      <p className="mt-1 text-[11px] text-ink-3">vu {ago(s.last_seen)}</p>
    </Link>
  );
}

export default function Stations() {
  const { data, error, loading } = usePoll(api.stations);
  const [type, setType] = useState("");
  const navigate = useNavigate();
  const rows = (data ?? []).filter((s) => !type || s.station_type === type);
  const history = useHistory((data ?? []).map((s) => s.station_id), 40);

  return (
    <>
      <PageHeader eyebrow="Réseau IoT" title="Stations et passerelles"
        subtitle="9 stations simulées en Python et 3 sur un ESP32 simulé avec Wokwi, réparties sur 4 zones. Cliquer un marqueur pour ouvrir la station.">
        <Segmented label="Type" value={type} onChange={setType}
          options={[{ value: "", label: "Toutes" }, ...Object.entries(TYPE_LABEL).map(([v, l]) => ({ value: v, label: l }))]} />
      </PageHeader>
      <ErrorBox error={error} />
      {loading && !data ? <Loading /> : (
        <div className="grid grid-cols-1 gap-6 2xl:grid-cols-5">
          <Panel className="2xl:col-span-3" pad={false}>
            <div className="p-2"><StationMap stations={rows} height={640} onSelect={(s) => navigate(`/stations/${s.station_id}`)} /></div>
          </Panel>
          <div className="grid auto-rows-max grid-cols-1 gap-3 pr-1 md:grid-cols-2 2xl:col-span-2 2xl:max-h-[660px] 2xl:grid-cols-1 2xl:overflow-y-auto">
            {rows.map((s) => <StationCard key={s.station_id} s={s} history={history.data?.[s.station_id]} />)}
          </div>
        </div>
      )}
    </>
  );
}
