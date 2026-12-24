import { useId } from "react";
import { Line, LineChart, ResponsiveContainer, YAxis } from "recharts";

import { fmtNum } from "../lib/format.js";
import { C } from "./ui.jsx";

/* ------------------------------------------------------------------ Jauge
   Demi-cercle 0 → max, aiguille animée. Valeur et libellé toujours écrits. */
export function Gauge({ value, max = 1, label, display, color = C.aqua, size = 200, zones }) {
  const id = useId();
  const r = size * 0.4;
  const cx = size / 2;
  const cy = size * 0.55;
  const k = value == null ? 0 : Math.max(0, Math.min(1, value / max));
  const angle = Math.PI * (1 - k);
  const arc = (a0, a1, rad = r) => {
    const p = (a) => [cx + rad * Math.cos(a), cy - rad * Math.sin(a)];
    const [x0, y0] = p(a0);
    const [x1, y1] = p(a1);
    return `M ${x0} ${y0} A ${rad} ${rad} 0 0 1 ${x1} ${y1}`;
  };
  const nx = cx + (r - 14) * Math.cos(angle);
  const ny = cy - (r - 14) * Math.sin(angle);
  return (
    <svg viewBox={`0 0 ${size} ${size * 0.92}`} width="100%" role="img"
      aria-label={`${label ?? "Jauge"} : ${display ?? fmtNum(value)}`}>
      <defs>
        <linearGradient id={`g${id}`} x1="0" x2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.35" />
          <stop offset="1" stopColor={color} />
        </linearGradient>
        <filter id={`f${id}`}><feGaussianBlur stdDeviation="4" /></filter>
      </defs>
      <path d={arc(Math.PI, 0)} stroke={C.grid} strokeWidth="12" fill="none" strokeLinecap="round" />
      {zones?.map((z) => (
        <path key={z.from} d={arc(Math.PI * (1 - z.from / max), Math.PI * (1 - z.to / max), r + 11)}
          stroke={z.color} strokeOpacity="0.7" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      ))}
      {k > 0 && (
        <>
          <path d={arc(Math.PI, angle)} stroke={`url(#g${id})`} strokeWidth="12" fill="none"
            strokeLinecap="round" filter={`url(#f${id})`} opacity="0.6" />
          <path d={arc(Math.PI, angle)} stroke={`url(#g${id})`} strokeWidth="12" fill="none"
            strokeLinecap="round" style={{ transition: "d 0.8s ease" }} />
        </>
      )}
      <line x1={cx} y1={cy} x2={nx} y2={ny} stroke={C.ink} strokeWidth="2.5" strokeLinecap="round"
        style={{ transition: "all 0.8s cubic-bezier(.2,.7,.2,1)" }} />
      <circle cx={cx} cy={cy} r="6" fill={C.ink} />
      <circle cx={cx} cy={cy} r="2.5" fill="#ffffff" />
      <text x={cx} y={cy + 40} textAnchor="middle" fill={C.ink} fontSize={size * 0.13}
        fontWeight="800">{display ?? fmtNum(value)}</text>
      {label && (
        <text x={cx} y={cy + 60} textAnchor="middle" fill={C.ink2} fontSize="11">{label}</text>
      )}
    </svg>
  );
}

/* ------------------------------------------------------------------ Anneau */
export function Ring({ value, size = 120, stroke = 10, color = C.aqua, track = C.grid, children }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const k = Math.max(0, Math.min(1, value ?? 0));
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none"
          strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - k)}
          style={{ transition: "stroke-dashoffset 1s cubic-bezier(.2,.7,.2,1)", filter: `drop-shadow(0 2px 6px ${color}55)` }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ Réservoir
   Cuve avec vague animée ; seuils 10 % / 95 % ; état écrit en clair. */
export function Tank({ level, name, id, volume, height = 170 }) {
  const uid = useId();
  const pct = level == null ? null : Math.max(0, Math.min(100, level));
  const state =
    pct == null ? { label: "Sans donnée", color: C.ink2 }
      : pct >= 95 ? { label: "Débordement", color: C.critical }
        : pct <= 10 ? { label: "Niveau bas", color: C.serious }
          : { label: "Normal", color: C.good };
  const w = 120;
  const h = height;
  const top = 14;
  const inner = h - top - 10;
  const y = top + inner * (1 - (pct ?? 0) / 100);
  const wave = (amp, off) => {
    let d = `M ${-w + off} ${y}`;
    for (let x = -w; x <= w * 2; x += 30) d += ` Q ${x + 7.5 + off} ${y - amp} ${x + 15 + off} ${y} T ${x + 30 + off} ${y}`;
    return `${d} L ${w * 2} ${h} L ${-w} ${h} Z`;
  };
  return (
    <figure className="flex flex-col items-center gap-2">
      <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img"
        aria-label={`${name} : niveau ${pct == null ? "inconnu" : `${fmtNum(pct, 0)} %`}, ${state.label}`}>
        <defs>
          <clipPath id={`c${uid}`}><rect x="8" y={top} width={w - 16} height={inner} rx="14" /></clipPath>
          <linearGradient id={`w${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2bb5a5" />
            <stop offset="1" stopColor="#1b7fcc" />
          </linearGradient>
        </defs>
        <rect x="8" y={top} width={w - 16} height={inner} rx="14" fill="#f2f6fa" stroke="#cfdbe6" strokeWidth="2" />
        <g clipPath={`url(#c${uid})`}>
          {pct != null && (
            <>
              <g className="animate-wave" style={{ animationDuration: "7s" }}>
                <path d={wave(4, 15)} fill="#2bb5a5" opacity="0.4" />
              </g>
              <g className="animate-wave" style={{ animationDuration: "4.5s" }}>
                <path d={wave(5, 0)} fill={`url(#w${uid})`} />
              </g>
            </>
          )}
          {/* graduations */}
          {[25, 50, 75].map((g) => (
            <line key={g} x1="8" x2="20" y1={top + inner * (1 - g / 100)} y2={top + inner * (1 - g / 100)}
              stroke="#ffffff" strokeOpacity="0.25" />
          ))}
          {/* seuils */}
          {[95, 10].map((g) => (
            <line key={g} x1="8" x2={w - 8} y1={top + inner * (1 - g / 100)} y2={top + inner * (1 - g / 100)}
              stroke="#ffffff" strokeOpacity="0.35" strokeDasharray="3 4" />
          ))}
        </g>
        <rect x={w / 2 - 14} y="4" width="28" height="10" rx="3" fill="#cfdbe6" />
        <text x={w / 2} y={top + inner / 2 + 8} textAnchor="middle" fill="#ffffff" fontSize="22"
          fontWeight="800"
          style={{ paintOrder: "stroke", stroke: "#0c4a80", strokeWidth: 3 }}>
          {pct == null ? "—" : `${fmtNum(pct, 0)}%`}
        </text>
      </svg>
      <figcaption className="text-center">
        <p className="text-sm font-medium">{id}</p>
        <p className="text-xs text-ink-2">{name}</p>
        <p className="mt-1 inline-flex items-center gap-1.5 text-xs">
          <span className="h-2 w-2 rounded-full" style={{ background: state.color }} />
          {state.label}{volume != null && <span className="text-ink-3"> · {fmtNum(volume, 0)} m³</span>}
        </p>
      </figcaption>
    </figure>
  );
}

/* ------------------------------------------------------------------ Sparkline */
export function Sparkline({ data, color = C.s1, height = 36 }) {
  if (!data?.length) return <div style={{ height }} />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data.map((v, i) => ({ i, v }))} margin={{ top: 4, bottom: 4, left: 0, right: 0 }}>
        <YAxis hide domain={["auto", "auto"]} />
        <Line dataKey="v" stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} connectNulls />
      </LineChart>
    </ResponsiveContainer>
  );
}

/* ------------------------------------------------------------------ Pipeline animé
   Chaîne de données réelle du projet, particules = débit, nœuds = état. */
const NODES = [
  { key: "iot", label: "Capteurs IoT", sub: "Python + ESP32" },
  { key: "gw", label: "Passerelles", sub: "edge · contrôle" },
  { key: "mqtt", label: "MQTT", sub: "Mosquitto QoS 1" },
  { key: "kafka", label: "Kafka", sub: "KRaft · 6 topics" },
  { key: "proc", label: "Traitement + IA", sub: "anomalies · potabilité" },
  { key: "db", label: "PostgreSQL", sub: "historique" },
  { key: "api", label: "API REST", sub: "FastAPI" },
];

export function PipelineFlow({ stats = {}, health = {} }) {
  const W = 1000;
  const H = 150;
  const step = W / NODES.length;
  const nodeOk = (k) => (k === "db" ? health.database?.startsWith("ok")
    : k === "proc" ? health.model?.startsWith("ok") : stats.flowing);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img"
      aria-label="Pipeline de données : capteurs, passerelles, MQTT, Kafka, traitement et IA, PostgreSQL, API">
      <defs>
        <linearGradient id="pf-link" x1="0" x2="1">
          <stop offset="0" stopColor="#1b7fcc" stopOpacity="0.25" />
          <stop offset="0.5" stopColor="#2bb5a5" stopOpacity="0.8" />
          <stop offset="1" stopColor="#1b7fcc" stopOpacity="0.25" />
        </linearGradient>
        <radialGradient id="pf-node">
          <stop offset="0" stopColor="#2bb5a5" stopOpacity="0.28" />
          <stop offset="1" stopColor="#2bb5a5" stopOpacity="0" />
        </radialGradient>
      </defs>
      {NODES.slice(0, -1).map((n, i) => {
        const x0 = step * i + step / 2 + 26;
        const x1 = step * (i + 1) + step / 2 - 26;
        return (
          <g key={n.key}>
            <line x1={x0} x2={x1} y1="58" y2="58" stroke="url(#pf-link)" strokeWidth="2" />
            {stats.flowing && (
              <line x1={x0} x2={x1} y1="58" y2="58" stroke="#2bb5a5" strokeWidth="3.5"
                strokeDasharray="2 10" strokeLinecap="round" className="animate-flow"
                style={{ animationDuration: `${0.9 + (i % 3) * 0.2}s` }} />
            )}
          </g>
        );
      })}
      {NODES.map((n, i) => {
        const x = step * i + step / 2;
        const ok = nodeOk(n.key);
        const col = ok ? C.aqua : "#b8c4d0";
        return (
          <g key={n.key}>
            {ok && <circle cx={x} cy="58" r="40" fill="url(#pf-node)" />}
            <circle cx={x} cy="58" r="24" fill="#ffffff" stroke={col} strokeWidth="2" />
            <circle cx={x} cy="58" r="5" fill={col}>
              {ok && <animate attributeName="opacity" values="1;0.3;1" dur="1.6s" begin={`${i * 0.2}s`} repeatCount="indefinite" />}
            </circle>
            <text x={x} y="104" textAnchor="middle" fill={C.ink} fontSize="14" fontWeight="700">{n.label}</text>
            <text x={x} y="122" textAnchor="middle" fill={C.ink2} fontSize="11">{n.sub}</text>
            {stats[n.key] != null && (
              <text x={x} y="20" textAnchor="middle" fill={C.navy} fontSize="12" fontWeight="600"
                fontFamily="JetBrains Mono">{stats[n.key]}</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/* ------------------------------------------------------------------ Vague décorative */
export function WaveBand({ className = "" }) {
  const d = (amp, y) => {
    let p = `M 0 ${y}`;
    for (let x = 0; x <= 2400; x += 200) p += ` Q ${x + 50} ${y - amp} ${x + 100} ${y} T ${x + 200} ${y}`;
    return `${p} L 2400 200 L 0 200 Z`;
  };
  return (
    <div className={`pointer-events-none absolute inset-x-0 bottom-0 h-24 overflow-hidden ${className}`} aria-hidden>
      <svg viewBox="0 0 2400 200" preserveAspectRatio="none" className="animate-wave absolute bottom-0 h-full w-[200%]"
        style={{ animationDuration: "18s" }}>
        <path d={d(18, 120)} fill="#2bb5a5" opacity="0.18" />
      </svg>
      <svg viewBox="0 0 2400 200" preserveAspectRatio="none" className="animate-wave absolute bottom-0 h-full w-[200%]"
        style={{ animationDuration: "11s" }}>
        <path d={d(12, 150)} fill="#1b7fcc" opacity="0.14" />
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------ Éclaboussure
   Gerbe d'eau stylisée (SVG original) : nappes, gouttes et vague, en bleu et turquoise. */
export function Splash({ className = "" }) {
  const drops = [
    [300, 70, 9], [350, 40, 6], [255, 40, 5], [395, 95, 7], [210, 90, 4], [430, 55, 4],
    [170, 140, 6], [460, 135, 5], [330, 120, 4], [280, 120, 3], [380, 160, 3], [235, 175, 4],
  ];
  return (
    <svg viewBox="0 0 520 400" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id="sp-a" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2bb5a5" stopOpacity="0.85" />
          <stop offset="1" stopColor="#1b7fcc" stopOpacity="0.9" />
        </linearGradient>
        <linearGradient id="sp-b" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1b7fcc" stopOpacity="0.15" />
          <stop offset="1" stopColor="#1b7fcc" stopOpacity="0.55" />
        </linearGradient>
      </defs>
      {/* vague de fond */}
      <path d="M0 330 C 90 280 170 360 260 315 S 430 270 520 310 V400 H0 Z" fill="url(#sp-b)" />
      <path d="M0 355 C 110 320 190 390 290 350 S 450 320 520 345 V400 H0 Z" fill="#2bb5a5" opacity="0.35" />
      {/* nappes de la gerbe */}
      <g className="bob">
        <path d="M300 330 C 250 260 200 230 140 215 C 200 205 250 220 285 260 C 270 200 280 150 315 110
                 C 310 170 320 215 335 255 C 355 205 395 170 450 160 C 400 195 360 250 345 330 Z" fill="url(#sp-a)" />
        <path d="M312 320 C 300 260 305 200 318 150 C 326 205 330 260 328 320 Z" fill="#ffffff" opacity="0.45" />
        <path d="M285 300 C 245 262 205 240 165 228 C 210 232 250 250 290 285 Z" fill="#ffffff" opacity="0.35" />
        {drops.map(([x, y, r]) => (
          <g key={`${x}-${y}`}>
            <ellipse cx={x} cy={y} rx={r} ry={r * 1.25} fill="url(#sp-a)" />
            <ellipse cx={x - r * 0.3} cy={y - r * 0.4} rx={r * 0.3} ry={r * 0.35} fill="#ffffff" opacity="0.8" />
          </g>
        ))}
      </g>
    </svg>
  );
}
