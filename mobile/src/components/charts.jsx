import { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, ClipPath, Defs, G, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from "react-native-svg";

import { COLORS, fmtNum, fmtTime, PARAMS } from "../lib/format";

const GAP_MS = 60_000;

/** Découpe une série en segments (coupure si le flux s'est interrompu > 60 s ou valeur manquante) */
function segments(points) {
  const out = [];
  let cur = [];
  points.forEach((p, i) => {
    const gap = i > 0 && p.t - points[i - 1].t > GAP_MS;
    if (p.v == null || gap) {
      if (cur.length) out.push(cur);
      cur = [];
    }
    if (p.v != null) cur.push(p);
  });
  if (cur.length) out.push(cur);
  return out;
}

/* ------------------------------------------------------------------ Sparkline */
export function Sparkline({ values, color = COLORS.blue, width = 110, height = 34 }) {
  const v = (values ?? []).filter((x) => x != null);
  if (v.length < 2) return <View style={{ width, height }} />;
  const min = Math.min(...v);
  const max = Math.max(...v);
  const span = max - min || 1;
  const d = v.map((y, i) => `${i ? "L" : "M"}${(i / (v.length - 1)) * width} ${height - 3 - ((y - min) / span) * (height - 6)}`).join(" ");
  return (
    <Svg width={width} height={height}>
      <Path d={d} stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" />
    </Svg>
  );
}

/* ------------------------------------------------------------------ Courbe temporelle
   Une série par graphique, trait 2px + aire, unité, min/max lisibles, anomalies en rouge,
   toucher-glisser = réticule + valeur. */
export function TimeChart({ data, param, color = COLORS.blue, height = 170, threshold }) {
  const [w, setW] = useState(0);
  const [hover, setHover] = useState(null);
  const meta = PARAMS[param] ?? { label: param, unit: "" };
  const pts = (data ?? []).map((m) => ({ t: new Date(m.ts).getTime(), v: m.values?.[param] ?? null, a: m.is_anomaly_detected }));
  const valid = pts.filter((p) => p.v != null);
  const last = valid.at(-1);

  const padL = 40;
  const padB = 18;
  const padT = 8;
  const innerW = Math.max(1, w - padL - 8);
  const innerH = height - padB - padT;
  let min = valid.length ? Math.min(...valid.map((p) => p.v)) : 0;
  let max = valid.length ? Math.max(...valid.map((p) => p.v)) : 1;
  if (threshold != null) { min = Math.min(min, threshold); max = Math.max(max, threshold); }
  if (min === max) { min -= 1; max += 1; }
  const t0 = valid[0]?.t ?? 0;
  const t1 = valid.at(-1)?.t ?? 1;
  const x = (t) => padL + ((t - t0) / (t1 - t0 || 1)) * innerW;
  const y = (v) => padT + innerH - ((v - min) / (max - min)) * innerH;

  const segs = segments(pts);
  const line = (seg) => seg.map((p, i) => `${i ? "L" : "M"}${x(p.t)} ${y(p.v)}`).join(" ");
  const area = (seg) => `${line(seg)} L${x(seg.at(-1).t)} ${padT + innerH} L${x(seg[0].t)} ${padT + innerH} Z`;

  const onTouch = (e) => {
    if (!valid.length) return;
    const tx = t0 + ((e.nativeEvent.locationX - padL) / innerW) * (t1 - t0);
    let best = valid[0];
    for (const p of valid) if (Math.abs(p.t - tx) < Math.abs(best.t - tx)) best = p;
    setHover(best);
  };
  const shown = hover ?? last;
  const unit = meta.unit && meta.unit !== "0/1" ? ` ${meta.unit}` : "";
  const gid = `g-${param}`;

  return (
    <View>
      <View style={st.head}>
        <View>
          <Text style={st.label}>{meta.label}{meta.unit ? ` (${meta.unit})` : ""}</Text>
          <Text style={st.value}>{shown ? fmtNum(shown.v) : "—"}<Text style={st.unit}>{unit}</Text></Text>
        </View>
        <Text style={st.time}>
          {shown ? fmtTime(shown.t) : ""}{shown?.a ? "  ● anomalie" : ""}
        </Text>
      </View>
      <View
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={onTouch}
        onResponderMove={onTouch}
        onResponderRelease={() => setHover(null)}
        accessible
        accessibilityLabel={`${meta.label} : dernière valeur ${last ? fmtNum(last.v) : "inconnue"}${unit}`}
      >
        {w > 0 && valid.length > 1 ? (
          <Svg width={w} height={height}>
            <Defs>
              <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={color} stopOpacity="0.28" />
                <Stop offset="1" stopColor={color} stopOpacity="0" />
              </LinearGradient>
            </Defs>
            {[0, 0.5, 1].map((k) => {
              const v = min + (max - min) * k;
              return (
                <G key={k}>
                  <Line x1={padL} x2={w - 8} y1={y(v)} y2={y(v)} stroke="#e7e7e7" strokeWidth={1} />
                  <SvgText x={padL - 6} y={y(v) + 4} fontSize="10" fill={COLORS.ink2} textAnchor="end">{fmtNum(v, 1)}</SvgText>
                </G>
              );
            })}
            {threshold != null && (
              <Line x1={padL} x2={w - 8} y1={y(threshold)} y2={y(threshold)} stroke={COLORS.ink2} strokeDasharray="4 4" />
            )}
            {segs.map((seg, i) => (seg.length > 1 ? <Path key={`a${i}`} d={area(seg)} fill={`url(#${gid})`} /> : null))}
            {segs.map((seg, i) => (seg.length > 1 ? <Path key={`l${i}`} d={line(seg)} stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" /> : null))}
            {valid.filter((p) => p.a).map((p) => (
              <Circle key={p.t} cx={x(p.t)} cy={y(p.v)} r={4} fill={COLORS.critical} stroke="#fff" strokeWidth={1.5} />
            ))}
            <SvgText x={padL} y={height - 4} fontSize="10" fill={COLORS.ink2}>{fmtTime(t0)}</SvgText>
            <SvgText x={w - 8} y={height - 4} fontSize="10" fill={COLORS.ink2} textAnchor="end">{fmtTime(t1)}</SvgText>
            {hover && (
              <G>
                <Line x1={x(hover.t)} x2={x(hover.t)} y1={padT} y2={padT + innerH} stroke={COLORS.ink2} strokeDasharray="3 3" />
                <Circle cx={x(hover.t)} cy={y(hover.v)} r={5} fill={color} stroke="#fff" strokeWidth={2} />
              </G>
            )}
          </Svg>
        ) : (
          <Text style={[st.time, { paddingVertical: 30, textAlign: "center" }]}>Pas assez de données</Text>
        )}
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ Anneau */
export function Ring({ value, size = 150, stroke = 12, color = "#fff", track = "rgba(255,255,255,0.22)", children }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const k = Math.max(0, Math.min(1, value ?? 0));
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={`${c}`} strokeDashoffset={c * (1 - k)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      {children}
    </View>
  );
}

/* ------------------------------------------------------------------ Jauge demi-cercle */
export function Gauge({ value, max = 1, display, label, color = COLORS.level, size = 220, lowZone }) {
  const r = size * 0.38;
  const cx = size / 2;
  const cy = size * 0.5;
  const k = value == null ? 0 : Math.max(0, Math.min(1, value / max));
  const arc = (a0, a1, rad = r) => {
    const p = (a) => [cx + rad * Math.cos(a), cy - rad * Math.sin(a)];
    const [x0, y0] = p(a0);
    const [x1, y1] = p(a1);
    return `M ${x0} ${y0} A ${rad} ${rad} 0 0 1 ${x1} ${y1}`;
  };
  const ang = Math.PI * (1 - k);
  return (
    <Svg width={size} height={size * 0.8} accessibilityLabel={`${label ?? ""} ${display ?? ""}`}>
      <Path d={arc(Math.PI, 0)} stroke="#e7e7e7" strokeWidth={12} fill="none" strokeLinecap="round" />
      {lowZone != null && (
        <Path d={arc(Math.PI, Math.PI * (1 - lowZone / max), r + 11)} stroke={COLORS.serious} strokeWidth={2.5} fill="none" strokeLinecap="round" />
      )}
      {k > 0 && <Path d={arc(Math.PI, ang)} stroke={color} strokeWidth={12} fill="none" strokeLinecap="round" />}
      <Line x1={cx} y1={cy} x2={cx + (r - 14) * Math.cos(ang)} y2={cy - (r - 14) * Math.sin(ang)} stroke={COLORS.ink} strokeWidth={2.5} strokeLinecap="round" />
      <Circle cx={cx} cy={cy} r={6} fill={COLORS.ink} />
      <SvgText x={cx} y={cy + 36} fontSize={size * 0.13} fontWeight="800" fill={COLORS.ink} textAnchor="middle">{display ?? "—"}</SvgText>
      {label ? <SvgText x={cx} y={cy + 56} fontSize="11" fill={COLORS.ink2} textAnchor="middle">{label}</SvgText> : null}
    </Svg>
  );
}

/* ------------------------------------------------------------------ Réservoir animé */
const AnimatedG = Animated.createAnimatedComponent(G);

export function Tank({ level, width = 96, height = 140 }) {
  const [shift] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(shift, { toValue: -40, duration: 2600, easing: Easing.linear, useNativeDriver: false }));
    loop.start();
    return () => loop.stop();
  }, [shift]);
  const pct = level == null ? null : Math.max(0, Math.min(100, level));
  const top = 12;
  const inner = height - top - 6;
  const yl = top + inner * (1 - (pct ?? 0) / 100);
  let d = `M -40 ${yl}`;
  for (let xx = -40; xx <= width + 40; xx += 40) d += ` Q ${xx + 10} ${yl - 5} ${xx + 20} ${yl} T ${xx + 40} ${yl}`;
  d += ` L ${width + 80} ${height} L -40 ${height} Z`;
  return (
    <Svg width={width} height={height} accessibilityLabel={`Niveau ${pct == null ? "inconnu" : `${Math.round(pct)} %`}`}>
      <Defs>
        <ClipPath id="tk"><Rect x="6" y={top} width={width - 12} height={inner} rx="14" /></ClipPath>
        <LinearGradient id="tw" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={COLORS.teal} />
          <Stop offset="1" stopColor={COLORS.blue} />
        </LinearGradient>
      </Defs>
      <Rect x="6" y={top} width={width - 12} height={inner} rx="14" fill={COLORS.mist} stroke="#cfdbe6" strokeWidth="2" />
      <G clipPath="url(#tk)">
        {pct != null && (
          <AnimatedG translateX={shift}>
            <Path d={d} fill="url(#tw)" />
          </AnimatedG>
        )}
        {[95, 10].map((g) => (
          <Line key={g} x1="6" x2={width - 6} y1={top + inner * (1 - g / 100)} y2={top + inner * (1 - g / 100)} stroke="#ffffff" strokeOpacity="0.8" strokeDasharray="3 4" />
        ))}
      </G>
      <Rect x={width / 2 - 12} y="2" width="24" height="9" rx="3" fill="#cfdbe6" />
      <SvgText x={width / 2} y={top + inner / 2 + 7} fontSize="20" fontWeight="800" fill="#ffffff" stroke={COLORS.navy} strokeWidth="0.6" textAnchor="middle">
        {pct == null ? "—" : `${Math.round(pct)}%`}
      </SvgText>
    </Svg>
  );
}

export function tankState(pct) {
  if (pct == null) return { label: "Sans donnée", color: COLORS.ink3, icon: "help-circle" };
  if (pct >= 95) return { label: "Débordement", color: COLORS.critical, icon: "alert-circle" };
  if (pct <= 10) return { label: "Niveau bas", color: COLORS.serious, icon: "warning" };
  return { label: "Normal", color: COLORS.good, icon: "checkmark-circle" };
}

const st = StyleSheet.create({
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 6 },
  label: { fontSize: 12, color: COLORS.ink2, fontWeight: "600" },
  value: { fontSize: 22, fontWeight: "800", color: COLORS.ink, fontVariant: ["tabular-nums"] },
  unit: { fontSize: 12, fontWeight: "600", color: COLORS.ink3 },
  time: { fontSize: 11, color: COLORS.ink3 },
});
