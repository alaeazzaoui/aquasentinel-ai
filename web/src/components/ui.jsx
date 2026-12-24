import {
  AlertOctagon, AlertTriangle, CheckCircle2, CircleHelp, Info, Loader2, WifiOff, Wrench,
} from "lucide-react";

import { CATEGORY_LABEL } from "../lib/format.js";

export function PageHeader({ title, subtitle, children }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-ink-2">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function Card({ title, children, className = "", action }) {
  return (
    <section className={`rounded-lg border border-grid bg-white p-4 ${className}`}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="text-sm font-semibold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function StatCard({ label, value, hint, icon: Icon }) {
  return (
    <div className="rounded-lg border border-grid bg-white p-4">
      <div className="flex items-center justify-between text-sm text-ink-2">
        <span>{label}</span>
        {Icon && <Icon size={18} aria-hidden />}
      </div>
      <p className="tabular mt-2 text-3xl font-semibold">{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-2">{hint}</p>}
    </div>
  );
}

// Badge : couleur de statut réservée + icône + libellé (jamais la couleur seule)
function Badge({ color, icon: Icon, children }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium text-ink"
      style={{ borderColor: color, backgroundColor: `${color}1a` }}
    >
      <Icon size={13} style={{ color }} aria-hidden />
      {children}
    </span>
  );
}

const STATUS = {
  online: { color: "#0aac23", icon: CheckCircle2, label: "En ligne" },
  offline: { color: "#dc3c3d", icon: WifiOff, label: "Hors ligne" },
  unknown: { color: "#666666", icon: CircleHelp, label: "Inconnu" },
};

export function StatusBadge({ status }) {
  const s = STATUS[status] ?? STATUS.unknown;
  return <Badge color={s.color} icon={s.icon}>{s.label}</Badge>;
}

export const SEVERITY = {
  high: { color: "#dc3c3d", icon: AlertOctagon, label: "Critique" },
  medium: { color: "#f18a59", icon: AlertTriangle, label: "Moyenne" },
  low: { color: "#fbb315", icon: Info, label: "Faible" },
};

export function SeverityBadge({ severity }) {
  const s = SEVERITY[severity] ?? SEVERITY.low;
  return <Badge color={s.color} icon={s.icon}>{s.label}</Badge>;
}

const ALERT_STATUS = {
  open: { color: "#dc3c3d", icon: AlertTriangle, label: "Ouverte" },
  acknowledged: { color: "#fbb315", icon: Info, label: "Prise en compte" },
  resolved: { color: "#0aac23", icon: CheckCircle2, label: "Résolue" },
};

export function AlertStatusBadge({ status }) {
  const s = ALERT_STATUS[status] ?? ALERT_STATUS.open;
  return <Badge color={s.color} icon={s.icon}>{s.label}</Badge>;
}

export function CategoryTag({ category }) {
  const technical = category === "technical";
  return (
    <span className="inline-flex items-center gap-1 text-xs text-ink-2">
      {technical && <Wrench size={12} aria-hidden />}
      {CATEGORY_LABEL[category] ?? category}
    </span>
  );
}

export function Loading({ label = "Chargement…" }) {
  return (
    <p className="flex items-center gap-2 py-6 text-sm text-ink-2">
      <Loader2 className="animate-spin" size={16} aria-hidden /> {label}
    </p>
  );
}

export function ErrorBox({ error }) {
  if (!error) return null;
  return (
    <div role="alert" className="mb-4 rounded-md border border-critical bg-critical/5 p-3 text-sm">
      <p className="font-medium">Impossible de joindre l'API</p>
      <p className="text-ink-2">{String(error.message ?? error)}</p>
      <p className="mt-1 text-ink-2">
        Vérifier que l'API tourne : <code>uvicorn api.main:app --port 8000</code>
      </p>
    </div>
  );
}

export function Empty({ children }) {
  return <p className="py-6 text-center text-sm text-ink-2">{children}</p>;
}

export function Disclaimer({ text }) {
  return (
    <p className="flex items-start gap-2 rounded-md bg-plane p-3 text-xs text-ink-2">
      <Info size={14} className="mt-0.5 shrink-0" aria-hidden />
      {text ??
        "Signal de surveillance à vérifier : ce résultat n'est ni un diagnostic de potabilité ni une preuve de contamination (données simulées)."}
    </p>
  );
}

export function Select({ label, value, onChange, options, className = "" }) {
  return (
    <label className={`flex flex-col gap-1 text-xs text-ink-2 ${className}`}>
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-md border border-grid bg-white px-2 py-1.5 text-sm text-ink"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}

export function Button({ children, variant = "primary", ...props }) {
  const styles = {
    primary: "bg-series-1 text-white hover:bg-series-1/90",
    secondary: "border border-grid bg-white text-ink hover:bg-plane",
  };
  return (
    <button
      type="button"
      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium disabled:opacity-50 ${styles[variant]}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Table({ columns, rows, rowKey, empty = "Aucune donnée." }) {
  if (!rows?.length) return <Empty>{empty}</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-grid text-xs text-ink-2">
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={`px-2 py-2 font-medium ${c.right ? "text-right" : ""}`}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={rowKey(r)} className="border-b border-grid last:border-0 hover:bg-plane">
              {columns.map((c) => (
                <td key={c.key} className={`px-2 py-2 ${c.right ? "tabular text-right" : ""}`}>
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
