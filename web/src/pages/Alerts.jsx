import { Check, CheckCheck, MessageSquare, RotateCcw } from "lucide-react";
import { useState } from "react";

import {
  AlertStatusBadge, Button, CategoryTag, ErrorBox, Loading, PageHeader, Segmented, SEVERITY, SeverityBadge,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { ago, CATEGORY_LABEL, fmtDateTime, fmtNum } from "../lib/format.js";
import { usePoll } from "../lib/usePoll.js";

function AlertCard({ a, onChange, delay }) {
  const [comment, setComment] = useState(a.comment ?? "");
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState(null);
  const sev = SEVERITY[a.severity];

  async function update(body) {
    setErr(null);
    try {
      await api.updateAlert(a.id, body);
      onChange();
    } catch (e) {
      setErr(e.message);
    }
  }

  return (
    <li className="glass animate-rise relative overflow-hidden rounded-2xl p-5" style={{ animationDelay: `${delay}ms` }}>
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: sev.color, boxShadow: `0 0 18px ${sev.color}` }} />
      <div className={`flex flex-wrap items-start justify-between gap-4 ${a.status === "resolved" ? "opacity-60" : ""}`}>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <SeverityBadge severity={a.severity} />
            <AlertStatusBadge status={a.status} />
            <CategoryTag category={a.category} />
            <span className="font-mono text-[11px] text-ink-3">#{a.id}</span>
          </div>
          <p className="mt-2 font-display text-lg font-extrabold">{a.title}</p>
          <p className="text-sm text-ink-2">{a.message}</p>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-3">
            <span><b className="text-ink-2">{a.station_id}</b> — {a.station_name} · {a.zone}</span>
            <span><b className="tabular text-ink-2">×{a.occurrences}</b> occurrences</span>
            <span>depuis {fmtDateTime(a.first_seen)}</span>
            <span>dernière {ago(a.last_seen)}</span>
            {a.score != null && <span>score {fmtNum(a.score, 2)}</span>}
            {a.model_version && <span>modèle v{a.model_version}</span>}
          </div>
          {a.comment && !open && (
            <p className="mt-3 rounded-lg border-l-2 border-aqua/50 bg-mist px-3 py-1.5 text-sm italic text-ink-2">{a.comment}</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {a.status === "open" && (
            <Button variant="secondary" onClick={() => update({ status: "acknowledged" })}>
              <Check size={14} aria-hidden /> Prendre en compte
            </Button>
          )}
          {a.status !== "resolved" ? (
            <Button onClick={() => update({ status: "resolved" })}><CheckCheck size={14} aria-hidden /> Résoudre</Button>
          ) : (
            <Button variant="secondary" onClick={() => update({ status: "open" })}><RotateCcw size={14} aria-hidden /> Rouvrir</Button>
          )}
          <Button variant="ghost" onClick={() => setOpen((x) => !x)} aria-label="Commenter"><MessageSquare size={15} /></Button>
        </div>
      </div>
      {open && (
        <div className="mt-4 flex gap-2">
          <input value={comment} maxLength={1000} onChange={(e) => setComment(e.target.value)}
            placeholder="Commentaire opérateur…" autoFocus
            className="flex-1 rounded-xl border border-line bg-deep px-3 py-2 text-sm outline-none focus:border-aqua" />
          <Button onClick={() => { update({ comment }); setOpen(false); }}>Enregistrer</Button>
        </div>
      )}
      {err && <p role="alert" className="mt-2 text-sm text-critical">{err}</p>}
    </li>
  );
}

export default function Alerts() {
  const [status, setStatus] = useState("open");
  const [severity, setSeverity] = useState("");
  const [category, setCategory] = useState("");
  const alerts = usePoll(() => api.alerts({ status, severity, category, limit: 200 }), [status, severity, category]);
  const all = usePoll(() => api.alerts({ status: "open", limit: 1000 }), [], 10000);
  const counts = { high: 0, medium: 0, low: 0 };
  (all.data ?? []).forEach((a) => { counts[a.severity] += 1; });

  return (
    <>
      <PageHeader eyebrow="Opérations" title="Centre d'alertes"
        subtitle="Les alertes métier (qualité, fuite, niveau) sont séparées des incidents techniques (capteur défaillant, station hors ligne). Les doublons sont regroupés et comptés en occurrences." />

      <div className="mb-6 grid grid-cols-3 gap-4">
        {Object.entries(SEVERITY).map(([k, s]) => {
          const Icon = s.icon;
          const active = severity === k;
          return (
            <button key={k} type="button" aria-pressed={active} onClick={() => setSeverity(active ? "" : k)}
              className="glass animate-rise flex items-center gap-4 rounded-2xl p-4 text-left transition hover:-translate-y-0.5"
              style={active ? { boxShadow: `inset 0 0 0 1px ${s.color}` } : undefined}>
              <span className="grid h-11 w-11 place-items-center rounded-xl" style={{ background: `${s.color}22` }}>
                <Icon size={20} style={{ color: s.color }} aria-hidden />
              </span>
              <span>
                <span className="tabular block font-display text-3xl font-extrabold">{counts[k]}</span>
                <span className="text-xs text-ink-2">{s.label} · ouvertes</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="mb-6 flex flex-wrap items-end gap-4">
        <Segmented label="Statut" value={status} onChange={setStatus}
          options={[{ value: "open", label: "Ouvertes" }, { value: "acknowledged", label: "Prises en compte" },
            { value: "resolved", label: "Résolues" }, { value: "", label: "Toutes" }]} />
        <Segmented label="Catégorie" value={category} onChange={setCategory}
          options={[{ value: "", label: "Toutes" }, ...Object.entries(CATEGORY_LABEL).map(([v, l]) => ({ value: v, label: l }))]} />
      </div>

      <ErrorBox error={alerts.error} />
      {alerts.loading && !alerts.data ? <Loading /> : alerts.data?.length ? (
        <ul className="space-y-3">
          {alerts.data.map((a, i) => (
            <AlertCard key={`${a.id}-${a.updated_at}`} a={a} onChange={() => { alerts.reload(); all.reload(); }} delay={Math.min(i, 8) * 30} />
          ))}
        </ul>
      ) : (
        <div className="glass rounded-2xl py-16 text-center">
          <CheckCheck size={32} className="mx-auto text-good" aria-hidden />
          <p className="mt-3 font-medium">Aucune alerte pour ces filtres</p>
          <p className="text-sm text-ink-3">Le réseau est nominal.</p>
        </div>
      )}
    </>
  );
}
