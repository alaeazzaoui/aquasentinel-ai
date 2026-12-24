import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Alert, FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";

import {
  AlertStatusBadge, Button, Card, CategoryTag, Chips, ErrorBox, Loading, SeverityBadge, TwoTone,
} from "../../components/ui";
import { api } from "../../lib/api";
import { ago, CATEGORY_LABEL, COLORS, SEVERITY } from "../../lib/format";
import { usePoll } from "../../lib/usePoll";

function AlertCard({ a, onChange }) {
  const [busy, setBusy] = useState(false);
  const sev = SEVERITY[a.severity];
  async function update(body) {
    setBusy(true);
    try {
      await api.updateAlert(a.id, body);
      onChange();
    } catch (e) {
      Alert.alert("Échec", e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card style={[styles.card, a.status === "resolved" && { opacity: 0.6 }]}>
      <View style={[styles.bar, { backgroundColor: sev.color }]} />
      <View style={styles.badges}>
        <SeverityBadge severity={a.severity} />
        <AlertStatusBadge status={a.status} />
        <CategoryTag category={a.category} />
      </View>
      <Text style={styles.title}>{a.title}</Text>
      <Text style={styles.msg}>{a.message}</Text>
      <Text style={styles.meta}>
        {a.station_id} — {a.station_name} · ×{a.occurrences} · {ago(a.last_seen)}
      </Text>
      {a.comment ? <Text style={styles.comment}>« {a.comment} »</Text> : null}
      <View style={styles.actions}>
        {a.status === "open" && (
          <Button variant="secondary" icon="eye" label="Prendre en compte" disabled={busy} onPress={() => update({ status: "acknowledged" })} />
        )}
        {a.status !== "resolved" ? (
          <Button icon="checkmark-done" label="Résoudre" disabled={busy} onPress={() => update({ status: "resolved" })} />
        ) : (
          <Button variant="secondary" icon="refresh" label="Rouvrir" disabled={busy} onPress={() => update({ status: "open" })} />
        )}
      </View>
    </Card>
  );
}

export default function Alerts() {
  const [status, setStatus] = useState("open");
  const [category, setCategory] = useState("");
  const { data, error, loading, refreshing, reload } = usePoll(
    () => api.alerts({ status, category, limit: 200 }), [status, category],
  );
  const counts = { high: 0, medium: 0, low: 0 };
  (data ?? []).forEach((a) => { if (a.status !== "resolved") counts[a.severity] += 1; });

  return (
    <FlatList
      data={data ?? []}
      keyExtractor={(a) => `${a.id}-${a.updated_at}`}
      contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={COLORS.blue} />}
      ListHeaderComponent={
        <View style={{ gap: 14, marginBottom: 4 }}>
          <TwoTone light="Centre" bold="d'alertes" />
          <View style={styles.counts}>
            {Object.entries(SEVERITY).map(([k, sv]) => (
              <View key={k} style={styles.count}>
                <Ionicons name={sv.icon} size={18} color={sv.color} />
                <Text style={styles.countValue}>{counts[k]}</Text>
                <Text style={styles.countLabel}>{sv.label}</Text>
              </View>
            ))}
          </View>
          <Chips value={status} onChange={setStatus} options={[
            { value: "open", label: "Ouvertes" }, { value: "acknowledged", label: "Prises en compte" },
            { value: "resolved", label: "Résolues" }, { value: "", label: "Toutes" },
          ]} />
          <Chips value={category} onChange={setCategory}
            options={[{ value: "", label: "Toutes catégories" }, ...Object.entries(CATEGORY_LABEL).map(([v, l]) => ({ value: v, label: l }))]} />
          <ErrorBox error={error} />
          {loading && !data ? <Loading /> : null}
        </View>
      }
      ListEmptyComponent={!loading ? (
        <View style={{ alignItems: "center", padding: 40 }}>
          <Ionicons name="checkmark-done-circle" size={40} color={COLORS.good} />
          <Text style={[styles.title, { marginTop: 8 }]}>Aucune alerte</Text>
          <Text style={styles.meta}>Le réseau est nominal.</Text>
        </View>
      ) : null}
      renderItem={({ item }) => <AlertCard a={item} onChange={reload} />}
    />
  );
}

const styles = StyleSheet.create({
  card: { overflow: "hidden", paddingLeft: 20, gap: 4 },
  bar: { position: "absolute", left: 0, top: 0, bottom: 0, width: 4 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  title: { fontSize: 16, fontWeight: "800", color: COLORS.ink, marginTop: 6 },
  msg: { fontSize: 13, color: COLORS.ink2 },
  meta: { fontSize: 11, color: COLORS.ink3, marginTop: 4 },
  comment: { fontSize: 12, fontStyle: "italic", color: COLORS.ink2, marginTop: 4 },
  actions: { flexDirection: "row", gap: 8, marginTop: 10, flexWrap: "wrap" },
  counts: { flexDirection: "row", gap: 10 },
  count: { flex: 1, backgroundColor: "#fff", borderRadius: 14, padding: 12, borderWidth: 1, borderColor: COLORS.line, gap: 2 },
  countValue: { fontSize: 24, fontWeight: "800", color: COLORS.ink },
  countLabel: { fontSize: 11, color: COLORS.ink2 },
});
