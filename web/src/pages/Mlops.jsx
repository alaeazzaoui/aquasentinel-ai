import { useState } from "react";
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { Card, ErrorBox, Loading, PageHeader, Select, Table } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { fmtDateTime, fmtNum } from "../lib/format.js";
import { usePoll } from "../lib/usePoll.js";

const METRICS = ["roc_auc", "pr_auc", "f1", "recall", "precision", "accuracy"];

function VersionCard({ title, v }) {
  return (
    <Card title={title}>
      {!v ? <p className="text-sm text-ink-2">Aucune version.</p> : (
        <dl className="grid grid-cols-2 gap-y-1.5 text-sm">
          <dt className="text-ink-2">Version</dt><dd className="font-semibold">v{v.version}</dd>
          <dt className="text-ink-2">Approche</dt><dd>{v.approach ?? "—"}</dd>
          <dt className="text-ink-2">ROC AUC (test)</dt><dd className="tabular">{fmtNum(v.metrics?.roc_auc, 4)}</dd>
          <dt className="text-ink-2">F1 / rappel</dt>
          <dd className="tabular">{fmtNum(v.metrics?.f1, 3)} / {fmtNum(v.metrics?.recall, 3)}</dd>
          <dt className="text-ink-2">Décision</dt><dd>{v.decision ?? "—"}</dd>
          <dt className="text-ink-2">Raison</dt><dd>{v.decision_reason ?? "—"}</dd>
          <dt className="text-ink-2">Données (DVC md5)</dt>
          <dd className="truncate font-mono text-xs" title={v.data_version}>{v.data_version?.slice(0, 12) ?? "—"}</dd>
          <dt className="text-ink-2">Enregistrée</dt><dd>{fmtDateTime(v.registered_at)}</dd>
        </dl>
      )}
    </Card>
  );
}

// Comparaison des 3 approches : une métrique à la fois (barres, une seule couleur, valeurs étiquetées)
function ComparisonChart({ runs }) {
  const [metric, setMetric] = useState("roc_auc");
  const data = runs.map((r) => ({ name: r.run_name, value: r.metrics?.[metric] ?? null }));
  return (
    <div>
      <div className="mb-2 flex justify-end">
        <Select label="Métrique" value={metric} onChange={setMetric}
          options={METRICS.map((m) => ({ value: m, label: m }))} />
      </div>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} margin={{ top: 20, right: 8, bottom: 4, left: 4 }} barCategoryGap="35%">
          <CartesianGrid stroke="#e7e7e7" vertical={false} />
          <XAxis dataKey="name" stroke="#c2c2c2" tick={{ fill: "#666666", fontSize: 12 }} />
          <YAxis domain={[0, 1]} tickFormatter={(v) => fmtNum(v)} stroke="#c2c2c2" tick={{ fill: "#666666", fontSize: 11 }} width={40} />
          <Tooltip cursor={{ fill: "#f9f9f9" }} formatter={(v) => [fmtNum(v, 4), metric]}
            contentStyle={{ borderRadius: 6, borderColor: "#e7e7e7", fontSize: 12 }} />
          <Bar dataKey="value" fill="#257de0" radius={[4, 4, 0, 0]} isAnimationActive={false}>
            <LabelList dataKey="value" position="top" formatter={(v) => fmtNum(v, 3)}
              style={{ fill: "#191919", fontSize: 12 }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function Mlops() {
  const { data: d, error, loading } = usePoll(api.mlops, [], 30000);
  // dernier run de chaque approche
  const latest = [];
  for (const r of d?.experiments ?? []) {
    if (!latest.find((x) => x.run_name === r.run_name)) latest.push(r);
  }

  return (
    <>
      <PageHeader
        title="MLOps"
        subtitle="DVC (données + pipeline) → AutoML (FLAML, H2O) → MLflow (suivi + registre) → API"
      />
      <ErrorBox error={error} />
      {loading && !d ? <Loading /> : d && (
        <>
          {!d.registry_available && (
            <p role="alert" className="mb-4 text-sm text-critical">Registre MLflow injoignable : {d.registry_error}</p>
          )}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <VersionCard title="Production (alias @production)" v={d.production} />
            <VersionCard title="Candidat (alias @candidate)" v={d.candidate} />
            <Card title="Modèle servi par l'API">
              <dl className="grid grid-cols-2 gap-y-1.5 text-sm">
                <dt className="text-ink-2">Nom</dt><dd>{d.model_name}</dd>
                <dt className="text-ink-2">Version</dt><dd>v{d.serving?.version ?? "?"}</dd>
                <dt className="text-ink-2">Chargé</dt><dd>{d.serving?.loaded ? "Oui" : "Non"}</dd>
                <dt className="text-ink-2">Dernière décision</dt>
                <dd>
                  {d.last_registry_decision
                    ? `${d.last_registry_decision.promoted ? "promu" : "non promu"} — ${d.last_registry_decision.reason}`
                    : "—"}
                </dd>
              </dl>
            </Card>
          </div>

          <Card title="Comparaison des approches (dernier run, jeu de test)" className="mt-6">
            {latest.length ? <ComparisonChart runs={latest} /> : <p className="text-sm text-ink-2">Aucun run.</p>}
          </Card>

          <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card title="Versions du registre">
              <Table
                rowKey={(r) => r.version}
                rows={d.versions}
                columns={[
                  { key: "v", label: "Version", render: (r) => `v${r.version}` },
                  { key: "a", label: "Approche", render: (r) => r.approach ?? "—" },
                  { key: "auc", label: "ROC AUC", right: true, render: (r) => r.roc_auc ?? "—" },
                  { key: "d", label: "Décision", render: (r) => r.decision ?? "—" },
                  { key: "c", label: "Créée", render: (r) => fmtDateTime(r.created_at) },
                ]}
              />
            </Card>
            <Card title="Expériences MLflow (15 derniers runs)">
              <div className="max-h-80 overflow-y-auto">
                <Table
                  rowKey={(r) => r.run_id}
                  rows={d.experiments}
                  columns={[
                    { key: "n", label: "Run", render: (r) => r.run_name },
                    { key: "auc", label: "ROC AUC", right: true, render: (r) => fmtNum(r.metrics?.roc_auc, 4) },
                    { key: "f1", label: "F1", right: true, render: (r) => fmtNum(r.metrics?.f1, 3) },
                    { key: "t", label: "Durée (s)", right: true, render: (r) => fmtNum(r.metrics?.train_seconds, 0) },
                    { key: "s", label: "Début", render: (r) => fmtDateTime(r.start_time) },
                  ]}
                />
              </div>
            </Card>
          </div>
        </>
      )}
    </>
  );
}
