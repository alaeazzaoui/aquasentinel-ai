import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { Gauge } from "../../components/charts";
import { Button, Card, Disclaimer, TwoTone } from "../../components/ui";
import { api } from "../../lib/api";
import { COLORS, fmtNum, fmtPct, PARAMS, PARAMS_BY_TYPE } from "../../lib/format";

// [pas, médiane du jeu Water Potability (Kaggle)]
const CFG = {
  ph: [0.1, 7.04], Hardness: [5, 197], Solids: [500, 20928], Chloramines: [0.2, 7.13], Sulfate: [5, 333],
  Conductivity: [10, 422], Organic_carbon: [0.5, 14.2], Trihalomethanes: [2, 66.6], Turbidity: [0.1, 3.96],
};
const EXAMPLE = Object.fromEntries(Object.entries(CFG).map(([k, c]) => [k, String(c[1])]));

function Stepper({ k, value, onChange }) {
  const step = CFG[k][0];
  const num = Number(String(value).replace(",", "."));
  const bump = (d) => onChange(String(Math.max(0, +(num + d * step).toFixed(3))));
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{PARAMS[k].label}{PARAMS[k].unit ? ` (${PARAMS[k].unit})` : ""}</Text>
      <View style={styles.stepper}>
        <Pressable onPress={() => bump(-1)} style={styles.stepBtn} accessibilityLabel={`Diminuer ${PARAMS[k].label}`}>
          <Ionicons name="remove" size={16} color={COLORS.blue} />
        </Pressable>
        <TextInput value={value} onChangeText={onChange} keyboardType="decimal-pad" style={styles.input}
          placeholder="vide = imputé" placeholderTextColor={COLORS.ink3} />
        <Pressable onPress={() => bump(1)} style={styles.stepBtn} accessibilityLabel={`Augmenter ${PARAMS[k].label}`}>
          <Ionicons name="add" size={16} color={COLORS.blue} />
        </Pressable>
      </View>
    </View>
  );
}

export default function Predict() {
  const [values, setValues] = useState(EXAMPLE);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function run(v = values) {
    setBusy(true);
    setError(null);
    try {
      const body = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === "" ? null : Number(String(x).replace(",", "."))]));
      setResult(await api.predict(body));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  // prédiction initiale sur les médianes (après le premier rendu)
  useEffect(() => {
    const t = setTimeout(() => run(EXAMPLE), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <TwoTone light="Prédiction" bold="Potabilité IA" />
      <Card style={{ alignItems: "center" }}>
        <Gauge value={result?.potability_proba} display={result ? fmtPct(result.potability_proba, 1) : "—"}
          label={result ? `classe : ${result.potable ? "potable" : "non potable"} (seuil ${Math.round((result.threshold ?? 0.5) * 100)} %)` : "en attente"}
          lowZone={0.3} />
        {result ? <Text style={styles.model}>{result.model_name} · v{result.model_version ?? "?"}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </Card>
      <Card style={{ gap: 12 }}>
        <View style={styles.grid}>
          {PARAMS_BY_TYPE.quality.map((k) => (
            <Stepper key={k} k={k} value={values[k]} onChange={(v) => setValues({ ...values, [k]: v })} />
          ))}
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}><Button icon="sparkles" label={busy ? "Calcul…" : "Prédire"} disabled={busy} onPress={() => run()} /></View>
          <Button variant="secondary" icon="refresh" label="Médianes" onPress={() => { setValues(EXAMPLE); run(EXAMPLE); }} />
        </View>
      </Card>
      <Disclaimer />
      <Text style={styles.note}>
        Les valeurs vides sont imputées par le modèle (médiane d’entraînement). Exemple : médianes du jeu Water Potability, pH {fmtNum(7.04)}.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  field: { width: "48%", gap: 4 },
  fieldLabel: { fontSize: 11, color: COLORS.ink2, fontWeight: "600" },
  stepper: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: COLORS.line, borderRadius: 10, overflow: "hidden" },
  stepBtn: { padding: 8, backgroundColor: COLORS.mist },
  input: { flex: 1, minWidth: 0, width: 0, textAlign: "center", fontSize: 14, fontWeight: "700", color: COLORS.ink, paddingVertical: 6 },
  model: { fontSize: 11, color: COLORS.ink3, fontFamily: "monospace" },
  error: { color: COLORS.critical, marginTop: 6, textAlign: "center" },
  note: { fontSize: 11, color: COLORS.ink3 },
});
