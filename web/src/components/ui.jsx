import {
  AlertOctagon, AlertTriangle, CheckCircle2, CircleHelp, Info, WifiOff, Wrench,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { CATEGORY_LABEL } from "../lib/format.js";

export const C = {
  surface: "#ffffff",
  grid: "#e7e7e7",
  axis: "#c2c2c2",
  ink: "#12304f",
  ink2: "#55687c",
  s1: "#1b7fcc",
  s2: "#14a38b",
  s3: "#6a4ce2",
  aqua: "#1b7fcc",
  navy: "#0c4a80",
  teal: "#2bb5a5",
  good: "#0aac23",
  warning: "#fbb315",
  serious: "#f18a59",
  critical: "#dc3c3d",
};

/** Couleur d'identité par type de station (une série par graphique) */
export const TYPE_COLOR = { quality: C.s1, leak: C.s2, level: C.s3 };

export function PageHeader({ eyebrow, title, subtitle, children }) {
  return (
    <header className="animate-rise mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && (
          <p className="text-3xl font-light uppercase leading-none tracking-tight text-aqua md:text-4xl">{eyebrow}</p>
        )}
        <h1 className="mt-1 text-3xl font-extrabold uppercase leading-none tracking-tight text-aqua md:text-4xl">{title}</h1>
        <span className="mt-4 block h-1 w-14 rounded-full bg-gradient-to-r from-aqua to-teal" aria-hidden />
        {subtitle && <p className="mt-4 max-w-2xl text-sm text-ink-2">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-end gap-3">{children}</div>}
    </header>
  );
}

export function Panel({ title, icon: Icon, action, children, className = "", delay = 0, pad = true }) {
  return (
    <section
      className={`glass animate-rise rounded-2xl ${pad ? "p-5" : ""} ${className}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      {(title || action) && (
        <div className={`mb-4 flex items-center justify-between gap-3 ${pad ? "" : "px-5 pt-5"}`}>
          {title && (
            <h2 className="flex items-center gap-2 text-sm font-medium text-ink">
              {Icon && <Icon size={16} className="text-aqua" aria-hidden />}
              {title}
            </h2>
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** Nombre animé (compte progressif) */
export function CountUp({ value, digits = 0, suffix = "" }) {
  const [shown, setShown] = useState(value ?? 0);
  const from = useRef(value ?? 0);
  useEffect(() => {
    if (value == null) return undefined;
    const start = performance.now();
    const a = from.current;
    let raf;
    const tick = (t) => {
      const k = Math.min(1, (t - start) / 700);
      const e = 1 - (1 - k) ** 3;
      setShown(a + (value - a) * e);
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  if (value == null) return "—";
  return `${shown.toLocaleString("fr-FR", { maximumFractionDigits: digits, minimumFractionDigits: digits })}${suffix}`;
}

export function Kpi({ label, value, unit, hint, icon: Icon, accent = C.aqua, delay = 0, children }) {
  return (
    <div
      className="glass animate-rise group relative overflow-hidden rounded-2xl p-5"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div
        className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-20 blur-2xl transition-opacity group-hover:opacity-40"
        style={{ background: accent }}
      />
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-ink-2">{label}</span>
        {Icon && (
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-mist">
            <Icon size={16} style={{ color: accent }} aria-hidden />
          </span>
        )}
      </div>
      <p className="tabular mt-3 text-4xl font-extrabold tracking-tight text-ink">
        {value}
        {unit && <span className="ml-1 text-lg text-ink-2">{unit}</span>}
      </p>
      {hint && <p className="mt-1 text-xs text-ink-2">{hint}</p>}
      {children}
    </div>
  );
}

export function Badge({ color, icon: Icon, children, glow = false }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium text-ink"
      style={{
        background: `${color}1f`,
        boxShadow: `inset 0 0 0 1px ${color}66${glow ? `, 0 0 16px -4px ${color}` : ""}`,
      }}
    >
      <Icon size={13} style={{ color }} aria-hidden />
      {children}
    </span>
  );
}

export const STATUS = {
  online: { color: C.good, icon: CheckCircle2, label: "En ligne" },
  offline: { color: C.critical, icon: WifiOff, label: "Hors ligne" },
  unknown: { color: "#7d8ea0", icon: CircleHelp, label: "Inconnu" },
};
export function StatusBadge({ status }) {
  const s = STATUS[status] ?? STATUS.unknown;
  return <Badge color={s.color} icon={s.icon}>{s.label}</Badge>;
}

export const SEVERITY = {
  high: { color: C.critical, icon: AlertOctagon, label: "Critique" },
  medium: { color: C.serious, icon: AlertTriangle, label: "Moyenne" },
  low: { color: C.warning, icon: Info, label: "Faible" },
};
export function SeverityBadge({ severity }) {
  const s = SEVERITY[severity] ?? SEVERITY.low;
  return <Badge color={s.color} icon={s.icon} glow={severity === "high"}>{s.label}</Badge>;
}

const ALERT_STATUS = {
  open: { color: C.critical, icon: AlertTriangle, label: "Ouverte" },
  acknowledged: { color: C.warning, icon: Info, label: "Prise en compte" },
  resolved: { color: C.good, icon: CheckCircle2, label: "Résolue" },
};
export function AlertStatusBadge({ status }) {
  const s = ALERT_STATUS[status] ?? ALERT_STATUS.open;
  return <Badge color={s.color} icon={s.icon}>{s.label}</Badge>;
}

export function CategoryTag({ category }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-mist px-2 py-0.5 text-xs text-ink-2">
      {category === "technical" && <Wrench size={11} aria-hidden />}
      {CATEGORY_LABEL[category] ?? category}
    </span>
  );
}

export function Skeleton({ className = "h-24" }) {
  return <div className={`skeleton rounded-2xl ${className}`} />;
}

export function Loading() {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <Skeleton /><Skeleton /><Skeleton />
    </div>
  );
}

export function ErrorBox({ error }) {
  if (!error) return null;
  return (
    <div role="alert" className="glass mb-6 flex items-start gap-3 rounded-2xl p-4"
      style={{ boxShadow: `inset 0 0 0 1px ${C.critical}66` }}>
      <AlertOctagon size={18} style={{ color: C.critical }} aria-hidden />
      <div className="text-sm">
        <p className="font-medium">API injoignable</p>
        <p className="text-ink-2">{String(error.message ?? error)}</p>
        <p className="mt-1 font-mono text-xs text-ink-3">uvicorn api.main:app --port 8000</p>
      </div>
    </div>
  );
}

export function Empty({ children }) {
  return <p className="py-10 text-center text-sm text-ink-3">{children}</p>;
}

export function Disclaimer({ text }) {
  return (
    <p className="flex items-start gap-2 rounded-xl border border-line bg-mist p-3 text-xs text-ink-2">
      <Info size={14} className="mt-0.5 shrink-0 text-aqua" aria-hidden />
      {text ??
        "Signal de surveillance à vérifier : ce résultat n'est ni un diagnostic de potabilité ni une preuve de contamination (données simulées)."}
    </p>
  );
}

export function Select({ label, value, onChange, options, className = "" }) {
  return (
    <label className={`flex flex-col gap-1.5 text-[11px] font-medium uppercase tracking-wider text-ink-3 ${className}`}>
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-xl border border-line bg-deep px-3 py-2 text-sm normal-case tracking-normal text-ink outline-none transition hover:border-aqua/50 focus:border-aqua"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}

/** Groupe de boutons segmentés */
export function Segmented({ value, onChange, options, label }) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && <span className="text-[11px] font-medium uppercase tracking-wider text-ink-3">{label}</span>}
      <div className="inline-flex rounded-xl border border-line bg-deep p-1" role="group">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              value === o.value ? "bg-aqua/15 text-aqua shadow-[inset_0_0_0_1px_rgb(27_127_204/0.4)]" : "text-ink-2 hover:text-ink"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Button({ children, variant = "primary", className = "", ...props }) {
  const styles = {
    primary:
      "bg-aqua text-white font-semibold uppercase tracking-wide text-xs shadow-[0_8px_20px_-10px_rgb(27_127_204/0.8)] hover:bg-aqua-deep",
    secondary: "border-2 border-aqua/70 bg-white text-aqua font-semibold uppercase tracking-wide text-xs hover:bg-aqua hover:text-white",
    ghost: "text-sm text-ink-2 hover:bg-mist-2 hover:text-ink",
  };
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-1.5 rounded-md px-4 py-2.5 transition disabled:cursor-not-allowed disabled:opacity-40 ${styles[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Table({ columns, rows, rowKey, empty = "Aucune donnée.", onRowClick }) {
  if (!rows?.length) return <Empty>{empty}</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-[11px] uppercase tracking-wider text-ink-3">
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={`px-3 pb-3 font-medium ${c.right ? "text-right" : ""}`}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={rowKey(r)}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
              className={`border-t border-line transition hover:bg-mist-2 ${onRowClick ? "cursor-pointer" : ""}`}
            >
              {columns.map((c) => (
                <td key={c.key} className={`px-3 py-2.5 ${c.right ? "tabular text-right" : ""}`}>
                  {c.render ? c.render(r) : r[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function LiveDot({ ok = true }) {
  const color = ok ? C.good : C.critical;
  return (
    <span className="relative inline-flex h-2.5 w-2.5">
      {ok && <span className="absolute inset-0 animate-ping rounded-full opacity-60" style={{ background: color }} />}
      <span className="relative inline-flex h-2.5 w-2.5 rounded-full" style={{ background: color }} />
    </span>
  );
}
