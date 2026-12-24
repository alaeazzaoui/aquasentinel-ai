import { Brain } from "lucide-react";
import { useState } from "react";

import { Button, Card, Disclaimer, ErrorBox, Loading, PageHeader, Select, Table } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { fmtDateTime, fmtNum, fmtPct, PARAMS, PARAMS_BY_TYPE, SCENARIO_LABEL } from "../lib/format.js";
import { usePoll } from "../lib/usePoll.js";

// Exemple : médianes du jeu Water Potability (Kaggle)
const EXAMPLE = {
  ph: 7.04, Hardness: 197, Solids: 20928, Chloramines: 7.13, Sulfate: 333,
  Conductivity: 422, Organic_carbon: 14.2, Trihalomethanes: 66.6, Turbidity: 3.96,
};

function PredictForm() {
  const [values, setValues] = useState(EXAMPLE);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = Object.fromEntries(
        Object.entries(values).map(([k, v]) => [k, v === "" || v === null ? null : Number(v)]),
      );
      setResult(await api.predict(body));
    } catch (err) {
      setError(err.message);
      setResult(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {PARAMS_BY_TYPE.quality.map((k) => (
          <label key={k} className="flex flex-col gap-1 text-xs text-ink-2">
            {PARAMS[k].label}{PARAMS[k].unit ? ` (${PARAMS[k].unit})` : ""}
            <input
              type="number"
              step="any"
              min="0"
              value={values[k] ?? ""}
              placeholder="vide = imputé"
              onChange={(e) => setValues({ ...values, [k]: e.target.value })}
              className="tabular rounded-md border border-grid px-2 py-1.5 text-sm text-ink"
            />
          </label>
        ))}
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}><Brain size={14} aria-hidden /> Prédire</Button>
        <Button variant="secondary" onClick={() => setValues(EXAMPLE)}>Exemple</Button>
      </div>
      {error && <p role="alert" className="text-sm text-critical">{error}</p>}
      {result && (
        <div role="status" className="rounded-md border border-grid p-3">
          <p className="text-sm text-ink-2">Probabilité de potabilité estimée</p>
          <p className="tabular text-3xl font-semibold">{fmtPct(result.potability_proba, 1)}</p>
          <p className="text-sm">
            Classe prédite : <strong>{result.potable ? "potable" : "non potable"}</strong> (seuil 50 %) ·
            modèle {result.model_name} v{result.model_version ?? "?"}
          </p>
          <div className="mt-2"><Disclaimer text={result.disclaimer} /></div>
        </div>
      )}
    </form>
  );
}

export default function Predictions() {
  const [anomalies, setAnomalies] = useState("false");
  const preds = usePoll(() => api.predictions({ anomalies_only: anomalies, limit: 50 }), [anomalies]);
  const p0 = preds.data?.find((p) => p.model_name);

  return (
    <>
      <PageHeader
        title="Prédictions IA"
        subtitle={p0 ? `Modèle en service : ${p0.model_name ?? "—"} v${p0.model_version ?? "?"}` : "Potabilité (Water Potability) + détection d'anomalies en ligne"}
      >
        <Select
          label="Filtre"
          value={anomalies}
          onChange={setAnomalies}
          options={[{ value: "false", label: "Toutes" }, { value: "true", label: "Anomalies seulement" }]}
        />
      </PageHeader>
      <ErrorBox error={preds.error} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <Card title="Dernières prédictions" className="xl:col-span-3">
          {preds.loading && !preds.data ? <Loading /> : (
            <div className="max-h-[560px] overflow-y-auto">
              <Table
                rowKey={(r) => r.id}
                rows={preds.data}
                empty="Aucune prédiction."
                columns={[
                  { key: "ts", label: "Horodatage", render: (r) => fmtDateTime(r.ts) },
                  { key: "station", label: "Station", render: (r) => r.station_id },
                  { key: "scenario", label: "Scénario", render: (r) => SCENARIO_LABEL[r.scenario] ?? r.scenario ?? "—" },
                  { key: "proba", label: "Potabilité", right: true, render: (r) => fmtPct(r.potability_proba) },
                  { key: "score", label: "Score anomalie (z)", right: true, render: (r) => fmtNum(r.anomaly_score, 1) },
                  { key: "anom", label: "Anomalie", render: (r) => (r.is_anomaly ? "Oui" : "Non") },
                ]}
              />
            </div>
          )}
        </Card>
        <Card title="Prédiction manuelle (POST /predict)" className="xl:col-span-2">
          <PredictForm />
        </Card>
      </div>
    </>
  );
}
