import { Table2, TrendingUp } from "lucide-react";
import { useId, useState } from "react";
import {
  Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

import { fmtDateTime, fmtNum, fmtTime, PARAMS } from "../lib/format.js";
import { C, Empty, Table } from "./ui.jsx";

const GAP_MS = 60_000;

function TipBox({ active, payload, meta, unit }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  if (p.v == null) return null;
  return (
    <div className="glass rounded-xl px-3 py-2 text-xs">
      <p className="text-ink-2">{fmtDateTime(p.t)}</p>
      <p className="tabular mt-0.5 text-sm font-semibold text-ink">
        {meta.label} : {fmtNum(p.v)}{unit}
      </p>
      {p.anomaly && <p className="mt-0.5 font-medium" style={{ color: C.critical }}>● Anomalie détectée</p>}
      {p.flags?.length > 0 && <p className="mt-0.5 text-ink-3">{p.flags.join(", ")}</p>}
    </div>
  );
}

/**
 * Une série = un graphique (pas de double axe). Trait 2px + aire en dégradé, réticule + infobulle,
 * unité sur l'axe, anomalies marquées, coupures de flux visibles, vue tableau disponible.
 */
export default function TimeSeriesChart({ data, param, height = 220, thresholds = [], color = C.s1 }) {
  const gid = useId();
  const [asTable, setAsTable] = useState(false);
  const meta = PARAMS[param] ?? { label: param, unit: "" };
  const raw = (data ?? []).map((m) => ({
    t: new Date(m.ts).getTime(),
    v: m.values?.[param] ?? null,
    anomaly: m.is_anomaly_detected,
    flags: m.quality_flags,
  }));
  const points = [];
  raw.forEach((p, i) => {
    if (i > 0 && p.t - raw[i - 1].t > GAP_MS) points.push({ t: raw[i - 1].t + 1, v: null, gap: true });
    points.push(p);
  });
  const valid = raw.filter((p) => p.v != null);
  const unit = meta.unit && meta.unit !== "0/1" ? ` ${meta.unit}` : "";
  const last = valid.at(-1);

  return (
    <div>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium tracking-wide text-ink-2">{meta.label}</p>
          <p className="tabular font-display text-2xl font-extrabold">
            {last ? fmtNum(last.v) : "—"}
            <span className="ml-1 text-sm font-normal text-ink-3">{meta.unit}</span>
          </p>
        </div>
        <button type="button" onClick={() => setAsTable((x) => !x)}
          className="rounded-lg p-1.5 text-ink-3 transition hover:bg-mist-2 hover:text-ink"
          aria-label={asTable ? "Voir le graphique" : "Voir le tableau"} title={asTable ? "Graphique" : "Tableau"}>
          {asTable ? <TrendingUp size={16} /> : <Table2 size={16} />}
        </button>
      </div>
      {!valid.length ? <Empty>Pas de valeur sur la période.</Empty> : asTable ? (
        <div className="overflow-y-auto" style={{ maxHeight: height }}>
          <Table
            rowKey={(r) => r.t}
            rows={valid.slice().reverse()}
            columns={[
              { key: "t", label: "Horodatage", render: (r) => fmtDateTime(r.t) },
              { key: "v", label: `Valeur${unit}`, right: true, render: (r) => fmtNum(r.v) },
              { key: "a", label: "Anomalie", render: (r) => (r.anomaly ? "Oui" : "—") },
            ]}
          />
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={height}>
          <AreaChart data={points} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id={`a${gid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={color} stopOpacity="0.35" />
                <stop offset="1" stopColor={color} stopOpacity="0" />
              </linearGradient>
            </defs>
            <CartesianGrid stroke={C.grid} strokeDasharray="0" vertical={false} />
            <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]}
              tickFormatter={fmtTime} stroke={C.axis} tick={{ fill: C.ink2, fontSize: 11 }}
              tickLine={false} minTickGap={50} />
            <YAxis stroke={C.axis} tick={{ fill: C.ink2, fontSize: 11 }} tickLine={false} axisLine={false}
              width={52} domain={["auto", "auto"]} tickFormatter={(v) => fmtNum(v, 1)}
              label={meta.unit ? { value: meta.unit, angle: -90, position: "insideLeft", fill: C.ink2, fontSize: 10, dx: 4 } : undefined} />
            {thresholds?.map((th) => (
              <ReferenceLine key={th.label} y={th.value} stroke={C.ink2} strokeDasharray="4 4"
                label={{ value: th.label, fill: C.ink2, fontSize: 10, position: "insideTopRight" }} />
            ))}
            <Tooltip content={<TipBox meta={meta} unit={unit} />}
              cursor={{ stroke: C.ink2, strokeWidth: 1, strokeDasharray: "3 3" }} />
            <Area dataKey="v" type="monotone" stroke={color} strokeWidth={2} fill={`url(#a${gid})`}
              connectNulls={false} isAnimationActive={false}
              dot={(props) => {
                const { cx, cy, payload, index } = props;
                if (!payload.anomaly || cx == null || cy == null) return <g key={index} />;
                return (
                  <g key={index}>
                    <circle cx={cx} cy={cy} r={9} fill={C.critical} opacity="0.25" />
                    <circle cx={cx} cy={cy} r={4.5} fill={C.critical} stroke={C.surface} strokeWidth={2} />
                  </g>
                );
              }}
              activeDot={{ r: 5, stroke: C.surface, strokeWidth: 2, fill: color }} />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
