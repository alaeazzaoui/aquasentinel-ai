import { useState } from "react";
import {
  CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

import { fmtDateTime, fmtNum, fmtTime, PARAMS } from "../lib/format.js";
import { Empty, Table } from "./ui.jsx";

/**
 * Une série = un graphique (pas de double axe). Ligne 2px, réticule + infobulle,
 * unité sur l'axe, anomalies détectées marquées, vue tableau disponible.
 */
const GAP_MS = 60_000;

export default function TimeSeriesChart({ data, param, height = 240, thresholds = [] }) {
  const [asTable, setAsTable] = useState(false);
  const meta = PARAMS[param] ?? { label: param, unit: "" };
  const raw = (data ?? []).map((m) => ({
    t: new Date(m.ts).getTime(),
    v: m.values?.[param] ?? null,
    anomaly: m.is_anomaly_detected,
    flags: m.quality_flags,
  }));
  // Coupure de la courbe quand le flux s'est interrompu (> 60 s sans mesure) : pas de fausse interpolation
  const points = [];
  raw.forEach((p, i) => {
    if (i > 0 && p.t - raw[i - 1].t > GAP_MS) points.push({ t: raw[i - 1].t + 1, v: null, gap: true });
    points.push(p);
  });

  if (!points.some((p) => p.v !== null)) return <Empty>Pas de valeur pour ce paramètre.</Empty>;

  const unit = meta.unit && meta.unit !== "0/1" ? ` ${meta.unit}` : "";

  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs text-ink-2">
        <span>{meta.label}{meta.unit ? ` (${meta.unit})` : ""}</span>
        <button type="button" className="underline" onClick={() => setAsTable((x) => !x)}>
          {asTable ? "Voir le graphique" : "Voir le tableau"}
        </button>
      </div>
      {asTable ? (
        <div className="max-h-64 overflow-y-auto">
          <Table
            rowKey={(r) => r.t}
            rows={points.filter((p) => !p.gap).reverse()}
            columns={[
              { key: "t", label: "Horodatage", render: (r) => fmtDateTime(r.t) },
              { key: "v", label: `${meta.label}${unit}`, right: true, render: (r) => fmtNum(r.v) },
              { key: "flags", label: "Indicateurs", render: (r) => r.flags?.join(", ") || "—" },
            ]}
          />
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={height}>
          <LineChart data={points} margin={{ top: 8, right: 16, bottom: 4, left: 4 }}>
            <CartesianGrid stroke="#e7e7e7" vertical={false} />
            <XAxis
              dataKey="t"
              type="number"
              scale="time"
              domain={["dataMin", "dataMax"]}
              tickFormatter={fmtTime}
              stroke="#c2c2c2"
              tick={{ fill: "#666666", fontSize: 11 }}
              minTickGap={40}
            />
            <YAxis
              stroke="#c2c2c2"
              tick={{ fill: "#666666", fontSize: 11 }}
              width={56}
              domain={["auto", "auto"]}
              tickFormatter={(v) => fmtNum(v, 1)}
              label={meta.unit ? {
                value: meta.unit, angle: -90, position: "insideLeft", fill: "#666666", fontSize: 11,
              } : undefined}
            />
            {thresholds.map((th) => (
              <ReferenceLine
                key={th.label}
                y={th.value}
                stroke="#666666"
                strokeDasharray="4 4"
                label={{ value: th.label, fill: "#666666", fontSize: 11, position: "insideTopRight" }}
              />
            ))}
            <Tooltip
              cursor={{ stroke: "#666666", strokeWidth: 1 }}
              labelFormatter={(t) => fmtDateTime(t)}
              formatter={(v, _n, item) => [
                `${fmtNum(v)}${unit}${item.payload.anomaly ? " — anomalie détectée" : ""}`,
                meta.label,
              ]}
              contentStyle={{ borderRadius: 6, borderColor: "#e7e7e7", fontSize: 12 }}
            />
            <Line
              dataKey="v"
              stroke="#257de0"
              strokeWidth={2}
              connectNulls={false}
              isAnimationActive={false}
              dot={(props) => {
                const { cx, cy, payload, index } = props;
                if (!payload.anomaly || cx == null || cy == null) return <g key={index} />;
                return (
                  <circle key={index} cx={cx} cy={cy} r={5} fill="#dc3c3d" stroke="#ffffff"
                    strokeWidth={2} />
                );
              }}
              activeDot={{ r: 5, stroke: "#ffffff", strokeWidth: 2 }}
            />
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
