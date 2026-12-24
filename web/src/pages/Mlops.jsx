import {
  Activity, Award, BarChart3, Boxes, Database, FlaskConical, GitBranch, History, Rocket, ShieldCheck, Sparkles,
} from "lucide-react";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { C, ErrorBox, Loading, PageHeader, Panel, Segmented, Table } from "../components/ui.jsx";
import DriftPanel from "../components/DriftPanel.jsx";
import { Ring } from "../components/viz.jsx";
import { api } from "../lib/api.js";
import { fmtDateTime, fmtNum } from "../lib/format.js";
import { usePoll } from "../lib/usePoll.js";

const METRICS = [
  { value: "roc_auc", label: "ROC AUC" }, { value: "pr_auc", label: "PR AUC" }, { value: "f1", label: "F1" },
  { value: "recall", label: "Rappel" }, { value: "precision", label: "Précision" }, { value: "accuracy", label: "Exactitude" },
];
const APPROACH = { baseline: "Baseline (RandomForest)", flaml: "FLAML AutoML", h2o: "H2O AutoML" };

const STEPS = [
  { icon: Database, title: "DVC", sub: "données versionnées" },
  { icon: GitBranch, title: "prepare", sub: "nettoyage · split" },
  { icon: Sparkles, title: "train", sub: "baseline · FLAML · H2O" },
  { icon: BarChart3, title: "evaluate", sub: "ROC · PR · confusion" },
  { icon: ShieldCheck, title: "register", sub: "règle de promotion" },
  { icon: Rocket, title: "serve", sub: "API @production" },
  { icon: Activity, title: "monitor", sub: "dérive → réentraînement" },
];

function Stepper() {
  return (
    <ol className="flex flex-wrap items-stretch gap-2">
      {STEPS.map(({ icon: Icon, title, sub }, i) => (
        <li key={title} className="flex flex-1 items-center gap-2">
          <div className="flex flex-1 items-center gap-3 rounded-xl border border-line bg-mist px-3 py-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-aqua/10">
              <Icon size={17} className="text-aqua" aria-hidden />
            </span>
            <span>
              <span className="block font-mono text-sm">{title}</span>
              <span className="block text-[11px] text-ink-3">{sub}</span>
            </span>
          </div>
          {i < STEPS.length - 1 && <span className="hidden text-aqua/60 xl:inline" aria-hidden>→</span>}
        </li>
      ))}
    </ol>
  );
}

function ModelHero({ v, serving, decision }) {
  if (!v) return <p className="text-sm text-ink-3">Aucune version en production.</p>;
  const m = v.metrics ?? {};
  return (
    <div className="flex flex-wrap items-center gap-8">
      <Ring value={m.roc_auc} size={150} stroke={11} color={C.s3}>
        <div>
          <p className="tabular font-display text-3xl font-extrabold">{fmtNum(m.roc_auc, 3)}</p>
          <p className="text-[11px] uppercase tracking-wider text-ink-2">ROC AUC</p>
        </div>
      </Ring>
      <div className="min-w-[240px] flex-1">
        <p className="font-mono text-xs text-aqua">water-potability @production{v.threshold != null ? ` · seuil ${Math.round(v.threshold * 100)} %` : ""}</p>
        <p className="mt-1 font-display text-3xl font-extrabold">v{v.version} · {APPROACH[v.approach] ?? v.approach}</p>
        <div className="mt-4 grid grid-cols-3 gap-3">
          {[["F1", m.f1], ["Rappel", m.recall], ["PR AUC", m.pr_auc]].map(([k, val]) => (
            <div key={k} className="rounded-xl bg-mist p-3">
              <p className="text-[11px] uppercase tracking-wider text-ink-3">{k}</p>
              <p className="tabular font-display text-xl font-extrabold">{fmtNum(val, 3)}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm text-ink-2">
          {decision ? <>Dernière décision : <b className="text-ink">{decision.promoted ? "promu" : "non promu"}</b> — {decision.reason}</> : null}
        </p>
        <p className="mt-1 font-mono text-[11px] text-ink-3">
          données DVC {v.data_version?.slice(0, 10)} · run {v.run_id?.slice(0, 8)} · servi par l'API : v{serving?.version ?? "?"} {serving?.loaded ? "✓" : "✗"}
        </p>
      </div>
    </div>
  );
}

function Comparison({ runs, productionApproach }) {
  const [metric, setMetric] = useState("roc_auc");
  const label = METRICS.find((m) => m.value === metric).label;
  const data = runs.map((r) => ({ name: APPROACH[r.run_name] ?? r.run_name, key: r.run_name, value: r.metrics?.[metric] ?? null }));
  return (
    <div>
      <div className="mb-3 flex justify-end">
        <Segmented value={metric} onChange={setMetric} options={METRICS} />
      </div>
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 56, bottom: 4, left: 8 }} barCategoryGap="30%">
          <CartesianGrid stroke={C.grid} horizontal={false} />
          <XAxis type="number" domain={[0, 1]} stroke={C.axis} tick={{ fill: C.ink2, fontSize: 11 }}
            tickFormatter={(v) => fmtNum(v)} tickLine={false} />
          <YAxis type="category" dataKey="name" width={170} stroke={C.axis} tick={{ fill: C.ink, fontSize: 12 }}
            tickLine={false} axisLine={false} />
          <Tooltip cursor={{ fill: "rgba(255,255,255,0.03)" }} formatter={(v) => [fmtNum(v, 4), label]}
            contentStyle={{ background: C.surface, border: `1px solid ${C.grid}`, borderRadius: 12, color: C.ink }} />
          <Bar dataKey="value" radius={[0, 4, 4, 0]} isAnimationActive={false}>
            {data.map((d) => (
              <Cell key={d.key} fill={d.key === productionApproach ? C.s3 : C.s1} />
            ))}
            <LabelList dataKey="value" position="right" formatter={(v) => fmtNum(v, 3)}
              style={{ fill: C.ink, fontSize: 12, fontFamily: "JetBrains Mono" }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <ul className="mt-2 flex gap-5 text-xs text-ink-2" aria-label="Légende">
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: C.s3 }} />Approche en production</li>
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: C.s1 }} />Autres approches</li>
      </ul>
    </div>
  );
}

export default function Mlops() {
  const { data: d, error, loading } = usePoll(api.mlops, [], 30000);
  const { data: drift } = usePoll(api.drift, [], 30000);
  const latest = [];
  for (const r of d?.experiments ?? []) if (!latest.find((x) => x.run_name === r.run_name)) latest.push(r);

  return (
    <>
      <PageHeader eyebrow="MLOps" title="Cycle de vie du modèle"
        subtitle="Données versionnées avec DVC, entraînement AutoML (FLAML et H2O) comparé à une baseline, suivi et registre dans MLflow, promotion par règle, service par l'API, puis surveillance de la dérive qui déclenche le réentraînement." />
      <ErrorBox error={error} />
      {loading && !d ? <Loading /> : d && (
        <>
          {!d.registry_available && (
            <p role="alert" className="mb-4 text-sm text-critical">Registre MLflow injoignable : {d.registry_error}</p>
          )}
          <Panel title="Pipeline DVC" icon={Boxes}><Stepper /></Panel>

          <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-5">
            <Panel title="Modèle en production" icon={Award} className="xl:col-span-3" delay={60}>
              <ModelHero v={d.production} serving={d.serving} decision={d.last_registry_decision} />
            </Panel>
            <Panel title="Candidat (@candidate)" icon={FlaskConical} className="xl:col-span-2" delay={120}>
              {d.candidate ? (
                <dl className="grid grid-cols-2 gap-y-2.5 text-sm">
                  <dt className="text-ink-3">Version</dt><dd className="font-semibold">v{d.candidate.version}</dd>
                  <dt className="text-ink-3">Approche</dt><dd>{APPROACH[d.candidate.approach] ?? d.candidate.approach}</dd>
                  <dt className="text-ink-3">ROC AUC</dt><dd className="tabular">{fmtNum(d.candidate.metrics?.roc_auc, 4)}</dd>
                  <dt className="text-ink-3">Décision</dt><dd>{d.candidate.decision ?? "—"}</dd>
                  <dt className="text-ink-3">Raison</dt><dd>{d.candidate.decision_reason ?? "—"}</dd>
                  <dt className="text-ink-3">Enregistré</dt><dd>{fmtDateTime(d.candidate.registered_at)}</dd>
                </dl>
              ) : <p className="text-sm text-ink-3">Aucun candidat.</p>}
            </Panel>
          </div>

          <Panel title="Comparaison des approches · dernier run · jeu de test" icon={BarChart3} className="mt-6" delay={180}>
            {latest.length ? <Comparison runs={latest} productionApproach={d.production?.approach} />
              : <p className="text-sm text-ink-3">Aucun run.</p>}
          </Panel>

          <Panel title="Surveillance de la dérive · mesures du réseau vs données d’entraînement" icon={Activity}
            className="mt-6" delay={220}>
            {drift ? <DriftPanel data={drift} /> : <Loading />}
          </Panel>

          <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Panel title="Registre MLflow" icon={ShieldCheck}>
              <Table rowKey={(r) => r.version} rows={d.versions}
                columns={[
                  { key: "v", label: "Version", render: (r) => <span className="font-mono">v{r.version}</span> },
                  { key: "a", label: "Approche", render: (r) => APPROACH[r.approach] ?? r.approach ?? "—" },
                  { key: "auc", label: "ROC AUC", right: true, render: (r) => r.roc_auc ?? "—" },
                  { key: "d", label: "Décision", render: (r) => r.decision ?? "—" },
                  { key: "c", label: "Créée", render: (r) => fmtDateTime(r.created_at) },
                ]} />
            </Panel>
            <Panel title="Expériences (15 derniers runs)" icon={History}>
              <div className="max-h-80 overflow-y-auto">
                <Table rowKey={(r) => r.run_id} rows={d.experiments}
                  columns={[
                    { key: "n", label: "Run", render: (r) => <span className="font-mono">{r.run_name}</span> },
                    { key: "auc", label: "ROC AUC", right: true, render: (r) => fmtNum(r.metrics?.roc_auc, 4) },
                    { key: "f1", label: "F1", right: true, render: (r) => fmtNum(r.metrics?.f1, 3) },
                    { key: "t", label: "Durée (s)", right: true, render: (r) => fmtNum(r.metrics?.train_seconds, 0) },
                    { key: "s", label: "Début", render: (r) => fmtDateTime(r.start_time) },
                  ]} />
              </div>
            </Panel>
          </div>
        </>
      )}
    </>
  );
}
