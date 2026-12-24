import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { Button, Card, SectionTitle, TwoTone } from "../../components/ui";
import { api, defaultApiUrl, getApiUrl, setApiUrl } from "../../lib/api";
import { COLORS, fmtNum } from "../../lib/format";

function Row({ label, value }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

export default function Settings() {
  const [url, setUrl] = useState("");
  const [test, setTest] = useState(null);
  const [mlops, setMlops] = useState(null);

  const check = useCallback(async () => {
    setTest({ pending: true });
    try {
      const h = await api.health();
      setTest({ ok: h.status === "ok", h });
      setMlops(await api.mlops().catch(() => null));
    } catch (e) {
      setTest({ ok: false, error: e.message });
    }
  }, []);

  useEffect(() => {
    getApiUrl().then(setUrl).then(check);
  }, [check]);

  async function save(value) {
    const u = await setApiUrl(value);
    setUrl(u);
    check();
  }

  const prod = mlops?.production;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <TwoTone light="Réglages" bold="Connexion" />
      <Card style={{ gap: 10 }}>
        <SectionTitle icon="link">Adresse de l’API</SectionTitle>
        <TextInput value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url"
          style={styles.input} placeholder="http://192.168.1.10:8000" placeholderTextColor={COLORS.ink3} />
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          <Button icon="save" label="Enregistrer" onPress={() => save(url)} />
          <Button variant="secondary" icon="refresh" label="Par défaut" onPress={() => save("")} />
        </View>
        <Text style={styles.hint}>Par défaut : {defaultApiUrl()} (IP du PC qui lance Expo). Le téléphone et le PC doivent être sur le même Wi-Fi.</Text>
        {test && (
          <View style={styles.status}>
            <Ionicons
              name={test.pending ? "time" : test.ok ? "checkmark-circle" : "close-circle"}
              size={18}
              color={test.pending ? COLORS.ink3 : test.ok ? COLORS.good : COLORS.critical}
            />
            <Text style={styles.statusText}>
              {test.pending ? "Test en cours…" : test.ok
                ? `Connecté · base ${test.h.checks?.database} · modèle ${test.h.checks?.model}`
                : `Échec : ${test.error ?? "statut dégradé"}`}
            </Text>
          </View>
        )}
      </Card>

      <Card style={{ gap: 4 }}>
        <SectionTitle icon="flask">Modèle en production</SectionTitle>
        {prod ? (
          <>
            <Row label="Nom" value={mlops.model_name} />
            <Row label="Version" value={`v${prod.version} · ${prod.approach}`} />
            <Row label="ROC AUC (test)" value={fmtNum(prod.metrics?.roc_auc, 4)} />
            <Row label={prod.threshold != null ? `F1 / rappel (seuil ${Math.round(prod.threshold * 100)} %)` : "F1 / rappel"}
              value={`${fmtNum(prod.metrics?.f1, 3)} / ${fmtNum(prod.metrics?.recall, 3)}`} />
            <Row label="Décision" value={prod.decision_reason ?? prod.decision ?? "—"} />
          </>
        ) : <Text style={styles.hint}>Indisponible.</Text>}
      </Card>

      <Card style={{ gap: 4 }}>
        <SectionTitle icon="information-circle">À propos</SectionTitle>
        <Text style={styles.hint}>
          AquaSentinel AI — projet MLOps 5IIR. Réseau IoT simulé (Python + ESP32 Wokwi), MQTT → Kafka → PostgreSQL,
          modèle AutoML (FLAML, H2O) suivi dans MLflow, API FastAPI. Données simulées.
        </Text>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: 1, borderColor: COLORS.line, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: COLORS.ink, backgroundColor: COLORS.mist },
  hint: { fontSize: 12, color: COLORS.ink2 },
  status: { flexDirection: "row", gap: 8, alignItems: "center", padding: 10, borderRadius: 10, backgroundColor: COLORS.mist },
  statusText: { flex: 1, fontSize: 12, color: COLORS.ink },
  row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 6, borderTopWidth: 1, borderTopColor: COLORS.line, gap: 12 },
  rowLabel: { fontSize: 13, color: COLORS.ink2 },
  rowValue: { fontSize: 13, color: COLORS.ink, fontWeight: "600", flexShrink: 1, textAlign: "right" },
});
