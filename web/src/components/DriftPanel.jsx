import { AlertTriangle, CheckCircle2, CircleHelp, Info, RefreshCw } from "lucide-react";

import { fmtDateTime, fmtNum, fmtPct, paramLabel } from "../lib/format.js";
import { Badge, C, Table } from "./ui.jsx";

const STATE = {
  stable: { color: C.good, icon: CheckCircle2, label: "Stable" },
  moderate: { color: C.warning, icon: Info, label: "À surveiller" },
  drift: { color: C.critical, icon: AlertTriangle, label: "Dérive" },
  no_data: { color: "#7d8ea0", icon: CircleHelp, label: "Pas de donnée" },
};
const OUTCOME = {
  promoted: { color: C.good, icon: CheckCircle2, label: "Promu" },
  rejected: { color: C.warning, icon: Info, label: "Non promu" },
  failed: { color: C.critical, icon: AlertTriangle, label: "Échec" },
  skipped: { color: "#7d8ea0", icon: CircleHelp, label: "Sans objet" },
  "dry-run": { color: "#7d8ea0", icon: RefreshCw, label: "Simulation" },
};
const SPAN = 3; // échelle de l'axe : ±3 écarts-types

function StateBadge({ map, value }) {
  const s = map[value] ?? map.no_data ?? map.skipped;
  return <Badge color={s.color} icon={s.icon}>{s.label}</Badge>;
}

/** Barre divergente : décalage de moyenne en écarts-types, zone de tolérance grisée */
function ShiftBar({ value, threshold }) {
  if (value == null) return <div className="h-6" />;
  const pos = (v) => `${((Math.max(-SPAN, Math.min(SPAN, v)) + SPAN) / (2 * SPAN)) * 100}%`;
  const left = value < 0 ? pos(value) : "50%";
  const width = `${(Math.min(Math.abs(value), SPAN) / (2 * SPAN)) * 100}%`;
  return (
    <div className="relative h-6" aria-hidden>
      <div className="absolute inset-y-1 rounded bg-mist-2/70"
        style={{ left: pos(-threshold), right: `calc(100% - ${pos(threshold)})` }} />
      <div className="absolute inset-y-0 left-1/2 w-px bg-ink-3/50" />
      <div className="absolute top-1.5 h-3 rounded-[4px]" style={{ left, width, background: C.s1 }} />
    </div>
  );
}

export default function DriftPanel({ data }) {
  if (!data) return null;
  const live = data.live ?? data.last_check;
  if (!live) {
    return <p className="text-sm text-ink-3">Contrôle indisponible : {data.error ?? "aucune donnée"}.</p>;
  }
  const s = live.settings ?? {};
  const rows = Object.entries(live.features).sort(
    (a, b) => Math.abs(b[1].mean_shift_std ?? 0) - Math.abs(a[1].mean_shift_std ?? 0));
  const detected = live.drift_detected;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
        <Badge color={detected ? C.critical : C.good} icon={detected ? AlertTriangle : CheckCircle2}>
          {detected ? "Dérive détectée : réentraînement recommandé" : "Entrées dans le domaine du modèle"}
        </Badge>
        <p className="text-sm text-ink-2">
          <b className="tabular text-ink">{live.drifted_features}</b> / {live.evaluated_features} variables en dérive ·{" "}
          <b className="tabular text-ink">{live.n_current}</b> mesures récentes vs{" "}
          <b className="tabular text-ink">{live.n_reference}</b> d’entraînement
        </p>
        <p className="font-mono text-[11px] text-ink-3">
          {data.live ? "calcul en direct" : "dernier contrôle"} · {fmtDateTime(live.checked_at)}
          {!live.enough_data && " · données insuffisantes"}
        </p>
      </div>

      <div>
        <div className="grid grid-cols-[150px_1fr_70px_80px_120px] items-center gap-x-4 border-b border-line pb-2 text-[11px] uppercase tracking-wider text-ink-3">
          <span>Variable</span>
          <span className="flex justify-between"><span>−{SPAN}σ</span><span>décalage de moyenne</span><span>+{SPAN}σ</span></span>
          <span className="text-right">Décalage</span>
          <span className="text-right">Hors domaine</span>
          <span>État</span>
        </div>
        <ul>
          {rows.map(([f, v]) => (
            <li key={f} className="grid grid-cols-[150px_1fr_70px_80px_120px] items-center gap-x-4 border-b border-line/60 py-1.5 text-sm"
              title={`PSI ${fmtNum(v.psi, 2)} · moyenne ${fmtNum(v.mean_current, 2)} (entraînement ${fmtNum(v.mean_reference, 2)})`}>
              <span className="truncate">{paramLabel(f)}</span>
              <ShiftBar value={v.mean_shift_std} threshold={s.mean_shift_threshold ?? 0.5} />
              <span className="tabular text-right font-mono text-xs">
                {v.mean_shift_std == null ? "—" : `${v.mean_shift_std > 0 ? "+" : ""}${fmtNum(v.mean_shift_std, 2)}σ`}
              </span>
              <span className="tabular text-right font-mono text-xs">{fmtPct(v.ood_share, 1)}</span>
              <StateBadge map={STATE} value={v.status} />
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-ink-3">
          Zone grisée : tolérance ±{s.mean_shift_threshold}σ. Une variable dérive si son décalage la dépasse ou si plus de{" "}
          {fmtPct(s.ood_threshold)} des valeurs sortent de l’intervalle [p1, p99] de l’entraînement.
          Le PSI (au survol) reste indicatif : quelques stations stables concentrent toujours la distribution.
        </p>
      </div>

      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-2">Réentraînements (ml/retrain.py)</h3>
        <Table rowKey={(r) => r.started_at} rows={data.retrain_history ?? []}
          empty="Aucun réentraînement : python -m ml.retrain"
          columns={[
            { key: "t", label: "Date", render: (r) => fmtDateTime(r.started_at) },
            { key: "d", label: "Déclencheur", render: (r) => ({ drift: "dérive", manual: "manuel", none: "—" })[r.trigger] ?? r.trigger },
            { key: "v", label: "Variables", render: (r) => r.drift?.drifted?.map(paramLabel).join(", ") || "—" },
            { key: "c", label: "Candidat", render: (r) => r.candidate_version ? `v${r.candidate_version} · ${r.candidate_approach}` : "—" },
            { key: "a", label: "ROC AUC", right: true, render: (r) => fmtNum(r.candidate_roc_auc, 4) },
            { key: "o", label: "Issue", render: (r) => <StateBadge map={OUTCOME} value={r.outcome} /> },
          ]} />
      </div>
    </div>
  );
}
