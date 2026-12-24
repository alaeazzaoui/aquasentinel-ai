import { Check, CheckCheck, MessageSquare } from "lucide-react";
import { useState } from "react";

import {
  AlertStatusBadge, Button, Card, CategoryTag, ErrorBox, Loading, PageHeader, Select, SeverityBadge,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { ago, CATEGORY_LABEL, fmtDateTime, fmtNum } from "../lib/format.js";
import { usePoll } from "../lib/usePoll.js";

function AlertRow({ a, onChange }) {
  const [comment, setComment] = useState(a.comment ?? "");
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState(null);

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
    <li className="border-b border-grid py-3 last:border-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <SeverityBadge severity={a.severity} />
            <AlertStatusBadge status={a.status} />
            <CategoryTag category={a.category} />
          </div>
          <p className="mt-1 font-medium">{a.title}</p>
          <p className="text-sm text-ink-2">{a.message}</p>
          <p className="mt-1 text-xs text-ink-2">
            {a.station_id} — {a.station_name} · zone {a.zone} · {a.occurrences} occurrence(s) ·
            première {fmtDateTime(a.first_seen)} · dernière {ago(a.last_seen)}
            {a.score != null && ` · score ${fmtNum(a.score, 2)}`}
            {a.model_version && ` · modèle v${a.model_version}`}
          </p>
          {a.comment && !open && <p className="mt-1 text-sm italic">« {a.comment} »</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {a.status === "open" && (
            <Button variant="secondary" onClick={() => update({ status: "acknowledged" })}>
              <Check size={14} aria-hidden /> Prendre en compte
            </Button>
          )}
          {a.status !== "resolved" && (
            <Button variant="secondary" onClick={() => update({ status: "resolved" })}>
              <CheckCheck size={14} aria-hidden /> Résoudre
            </Button>
          )}
          {a.status === "resolved" && (
            <Button variant="secondary" onClick={() => update({ status: "open" })}>Rouvrir</Button>
          )}
          <Button variant="secondary" onClick={() => setOpen((x) => !x)} aria-label="Commenter">
            <MessageSquare size={14} aria-hidden />
          </Button>
        </div>
      </div>
      {open && (
        <div className="mt-2 flex gap-2">
          <input
            value={comment}
            maxLength={1000}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Commentaire opérateur"
            className="flex-1 rounded-md border border-grid px-2 py-1.5 text-sm"
          />
          <Button onClick={() => { update({ comment }); setOpen(false); }}>Enregistrer</Button>
        </div>
      )}
      {err && <p role="alert" className="mt-1 text-sm text-critical">{err}</p>}
    </li>
  );
}

export default function Alerts() {
  const [status, setStatus] = useState("open");
  const [severity, setSeverity] = useState("");
  const [category, setCategory] = useState("");
  const alerts = usePoll(() => api.alerts({ status, severity, category, limit: 200 }), [status, severity, category]);

  return (
    <>
      <PageHeader title="Centre d'alertes" subtitle="Alertes qualité / fuite / niveau distinguées des incidents techniques">
        <Select
          label="Statut"
          value={status}
          onChange={setStatus}
          options={[
            { value: "", label: "Tous" }, { value: "open", label: "Ouvertes" },
            { value: "acknowledged", label: "Prises en compte" }, { value: "resolved", label: "Résolues" },
          ]}
        />
        <Select
          label="Gravité"
          value={severity}
          onChange={setSeverity}
          options={[
            { value: "", label: "Toutes" }, { value: "high", label: "Critique" },
            { value: "medium", label: "Moyenne" }, { value: "low", label: "Faible" },
          ]}
        />
        <Select
          label="Catégorie"
          value={category}
          onChange={setCategory}
          options={[{ value: "", label: "Toutes" }, ...Object.entries(CATEGORY_LABEL).map(([v, l]) => ({ value: v, label: l }))]}
        />
      </PageHeader>
      <ErrorBox error={alerts.error} />
      <Card title={alerts.data ? `${alerts.data.length} alerte(s)` : undefined}>
        {alerts.loading && !alerts.data ? <Loading /> : alerts.data?.length ? (
          <ul>
            {alerts.data.map((a) => <AlertRow key={`${a.id}-${a.updated_at}`} a={a} onChange={alerts.reload} />)}
          </ul>
        ) : <p className="py-6 text-center text-sm text-ink-2">Aucune alerte pour ces filtres.</p>}
      </Card>
    </>
  );
}
