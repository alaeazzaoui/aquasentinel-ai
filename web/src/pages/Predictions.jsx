import { Brain, History, RotateCcw, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";

import {
  Button, C, Disclaimer, ErrorBox, Loading, PageHeader, Panel, Segmented, Table,
} from "../components/ui.jsx";
import { Gauge } from "../components/viz.jsx";
import { api } from "../lib/api.js";
import { fmtNum, fmtPct, fmtTime, PARAMS, PARAMS_BY_TYPE, SCENARIO_LABEL } from "../lib/format.js";
import { usePoll } from "../lib/usePoll.js";

// Bornes des curseurs : plage observée du jeu Water Potability (Kaggle) ; exemple = médianes
const RANGES = {
  ph: [0, 14, 0.1, 7.04], Hardness: [47, 323, 1, 197], Solids: [320, 61227, 100, 20928],
  Chloramines: [0.3, 13.1, 0.1, 7.13], Sulfate: [129, 481, 1, 333], Conductivity: [181, 753, 1, 422],
  Organic_carbon: [2.2, 28.3, 0.1, 14.2], Trihalomethanes: [0.7, 124, 0.5, 66.6], Turbidity: [1.4, 6.7, 0.05, 3.96],
};
const EXAMPLE = Object.fromEntries(Object.entries(RANGES).map(([k, r]) => [k, r[3]]));

function PredictLab() {
  const [values, setValues] = useState(EXAMPLE);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function predict(v = values) {
    setBusy(true);
    setError(null);
    try {
      setResult(await api.predict(v));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  // prédiction initiale sur les médianes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { predict(EXAMPLE); }, []);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_300px]">
      <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
        {PARAMS_BY_TYPE.quality.map((k) => {
          const [min, max, step] = RANGES[k];
          return (
            <label key={k} className="block">
              <span className="flex justify-between text-xs">
                <span className="text-ink-2">{PARAMS[k].label}</span>
                <span className="tabular font-mono text-ink">{fmtNum(values[k], 2)} <span className="text-ink-3">{PARAMS[k].unit}</span></span>
              </span>
              <input type="range" min={min} max={max} step={step} value={values[k]}
                onChange={(e) => setValues({ ...values, [k]: Number(e.target.value) })}
                onPointerUp={() => predict()} onKeyUp={() => predict()}
                className="mt-2 w-full" />
            </label>
          );
        })}
        <div className="flex gap-2 sm:col-span-2">
          <Button onClick={() => predict()} disabled={busy}><Sparkles size={14} aria-hidden /> Prédire</Button>
          <Button variant="secondary" onClick={() => { setValues(EXAMPLE); predict(EXAMPLE); }}>
            <RotateCcw size={14} aria-hidden /> Médianes
          </Button>
        </div>
      </div>
      <div className="flex flex-col items-center justify-center rounded-2xl bg-mist p-4">
        <Gauge value={result?.potability_proba} max={1} size={240}
          label={result ? `classe : ${result.potable ? "potable" : "non potable"} (seuil ${Math.round((result.threshold ?? 0.5) * 100)} %)` : "lancer une prédiction"}
          display={result ? fmtPct(result.potability_proba, 1) : "—"}
          color={C.s3} zones={[{ from: 0, to: 0.3, color: C.serious }]} />
        {result && (
          <p className="font-mono text-[11px] text-ink-3">{result.model_name} · v{result.model_version ?? "?"}</p>
        )}
        {error && <p role="alert" className="mt-2 text-sm text-critical">{error}</p>}
      </div>
    </div>
  );
}

function ProbaBar({ v }) {
  if (v == null) return <span className="text-ink-3">—</span>;
  return (
    <span className="inline-flex items-center gap-2">
      <span className="h-1.5 w-20 rounded-full bg-mist-2">
        <span className="block h-1.5 rounded-full" style={{ width: `${v * 100}%`, background: C.s3 }} />
      </span>
      <span className="tabular w-10 text-right">{fmtPct(v)}</span>
    </span>
  );
}

export default function Predictions() {
  const [anomalies, setAnomalies] = useState("false");
  const preds = usePoll(() => api.predictions({ anomalies_only: anomalies, limit: 60 }), [anomalies]);
  const p0 = preds.data?.find((p) => p.model_name);

  return (
    <>
      <PageHeader eyebrow="Intelligence artificielle" title="Prédictions IA"
        subtitle={`Deux modèles en ligne : potabilité (entraîné en AutoML sur Water Potability) et détection d'anomalies par z-score EWMA, calculée pour chaque station. Modèle servi : ${p0?.model_name ?? "water-potability"} v${p0?.model_version ?? "?"}.`} />
      <ErrorBox error={preds.error} />

      <Panel title="Laboratoire de prédiction (POST /predict)" icon={Brain}>
        <PredictLab />
        <div className="mt-5"><Disclaimer /></div>
      </Panel>

      <Panel title="Flux des dernières prédictions" icon={History} className="mt-6"
        action={<Segmented value={anomalies} onChange={setAnomalies}
          options={[{ value: "false", label: "Toutes" }, { value: "true", label: "Anomalies" }]} />}>
        {preds.loading && !preds.data ? <Loading /> : (
          <div className="max-h-[520px] overflow-y-auto">
            <Table
              rowKey={(r) => r.id}
              rows={preds.data}
              empty="Aucune prédiction."
              columns={[
                { key: "ts", label: "Heure", render: (r) => <span className="font-mono text-xs">{fmtTime(r.ts)}</span> },
                { key: "station", label: "Station", render: (r) => r.station_id },
                { key: "scenario", label: "Scénario", render: (r) => SCENARIO_LABEL[r.scenario] ?? r.scenario ?? "—" },
                { key: "proba", label: "Potabilité", render: (r) => <ProbaBar v={r.potability_proba} /> },
                { key: "score", label: "Score z", right: true, render: (r) => fmtNum(r.anomaly_score, 1) },
                {
                  key: "anom", label: "Anomalie",
                  render: (r) => (r.is_anomaly
                    ? <span className="font-medium" style={{ color: C.critical }}>● Oui</span>
                    : <span className="text-ink-3">Non</span>),
                },
              ]}
            />
          </div>
        )}
      </Panel>
    </>
  );
}
