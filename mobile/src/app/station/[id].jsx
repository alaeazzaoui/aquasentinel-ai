import { Ionicons } from "@expo/vector-icons";
import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";

import { Gauge, Tank, tankState, TimeChart } from "../../components/charts";
import {
  Button, Card, Chips, ErrorBox, Loading, SectionTitle, StateBadge, StatusBadge,
} from "../../components/ui";
import { api } from "../../lib/api";
import {
  ago, COLORS, fmtNum, fmtPct, PARAMS_BY_TYPE, SCENARIO_LABEL, TYPE_LABEL,
} from "../../lib/format";
import { usePoll } from "../../lib/usePoll";

const THRESHOLD = { pressure_bar: 2.5, level_pct: 95 };

function Hero({ s, last }) {
  const v = last?.values ?? {};
  if (s.station_type === "level") {
    return (
      <View style={{ alignItems: "center", gap: 6 }}>
        <Tank level={v.level_pct} width={110} height={160} />
        <StateBadge state={tankState(v.level_pct)} />
      </View>
    );
  }
  if (s.station_type === "leak") {
    return (
      <View style={{ alignItems: "center" }}>
        <Gauge value={v.pressure_bar} max={6} display={`${fmtNum(v.pressure_bar, 2)} bar`} label="pression · seuil bas 2,5"
          color={v.pressure_bar != null && v.pressure_bar < 2.5 ? COLORS.serious : COLORS.leak} lowZone={2.5} size={200} />
        <Text style={styles.small}>Humidité : <Text style={{ fontWeight: "700" }}>{v.moisture_detected ? "détectée" : "sèche"}</Text></Text>
      </View>
    );
  }
  return (
    <View style={{ alignItems: "center" }}>
      <Gauge value={last?.potability_proba} display={fmtPct(last?.potability_proba)} label="potabilité estimée (IA)" size={200} />
      <Text style={styles.small}>pH {fmtNum(v.ph, 2)} · turbidité {fmtNum(v.Turbidity, 2)} NTU</Text>
    </View>
  );
}

function Commands({ s, onSent }) {
  const scenarios = usePoll(api.scenarios, [], 0);
  const [choice, setChoice] = useState(null);
  const [msg, setMsg] = useState(null);
  const list = scenarios.data?.[s.station_type] ?? [];
  const current = choice ?? s.scenario;
  async function send(body) {
    setMsg(null);
    try {
      const r = await api.command(s.station_id, body);
      setMsg({ ok: true, text: `Publié sur ${r.topic}` });
      onSent();
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    }
  }
  if (s.source !== "python") {
    return <Text style={styles.small}>Station ESP32 (Wokwi) : pilotée par les potentiomètres, le capteur à ultrasons et le bouton du circuit.</Text>;
  }
  return (
    <View style={{ gap: 10 }}>
      <Chips value={current} onChange={setChoice} options={list.map((x) => ({ value: x, label: SCENARIO_LABEL[x] ?? x }))} />
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        <Button icon="send" label="Appliquer" disabled={!current || current === s.scenario}
          onPress={() => send({ action: "set_scenario", scenario: current })} />
        <Button variant="secondary" icon="power" label="Activer" onPress={() => send({ action: "activate" })} />
        <Button variant="secondary" icon="close" label="Désactiver" onPress={() => send({ action: "deactivate" })} />
      </View>
      {msg ? <Text style={[styles.small, { color: msg.ok ? COLORS.blue : COLORS.critical }]}>{msg.text}</Text> : null}
    </View>
  );
}

export default function StationDetail() {
  const { id } = useLocalSearchParams();
  const station = usePoll(() => api.station(id), [id]);
  const ms = usePoll(() => api.measurements(id, { limit: 120 }), [id]);
  const s = station.data;
  const last = ms.data?.at(-1);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={station.refreshing} onRefresh={() => { station.reload(); ms.reload(); }} tintColor={COLORS.blue} />}>
      <Stack.Screen options={{ title: String(id) }} />
      <ErrorBox error={station.error} />
      {station.loading && !s ? <Loading /> : s && (
        <>
          <Card style={{ gap: 10 }}>
            <Text style={styles.eyebrow}>{TYPE_LABEL[s.station_type]} · zone {s.zone} · {s.gateway_id}</Text>
            <Text style={styles.title}>{s.station_name}</Text>
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <StatusBadge status={s.status} />
              <Text style={styles.small}>Scénario : <Text style={{ fontWeight: "700" }}>{SCENARIO_LABEL[s.scenario] ?? s.scenario ?? "—"}</Text></Text>
            </View>
            <Hero s={s} last={last} />
            <View style={styles.facts}>
              {[
                ["time", ago(s.last_seen)],
                ["battery-half", `${fmtNum(s.battery_pct, 0)} %`],
                ["cellular", `${fmtNum(s.rssi_dbm, 0)} dBm`],
                ["hardware-chip", s.source === "python" ? "Python" : "ESP32"],
              ].map(([icon, v]) => (
                <View key={icon} style={styles.fact}>
                  <Ionicons name={icon} size={14} color={COLORS.blue} />
                  <Text style={styles.factText}>{v}</Text>
                </View>
              ))}
            </View>
          </Card>

          <Card style={{ gap: 10 }}>
            <SectionTitle icon="options">Commande à distance (MQTT)</SectionTitle>
            <Commands s={s} onSent={station.reload} />
          </Card>

          {ms.loading && !ms.data ? <Loading /> : PARAMS_BY_TYPE[s.station_type].map((p) => (
            <Card key={p}>
              <TimeChart data={ms.data} param={p} color={COLORS[s.station_type]} threshold={THRESHOLD[p]} />
            </Card>
          ))}
          <Text style={styles.small}>Glisser le doigt sur une courbe pour lire une valeur. Points rouges = anomalies détectées.</Text>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  eyebrow: { fontSize: 11, color: COLORS.blue, fontWeight: "800", textTransform: "uppercase", letterSpacing: 1.2 },
  title: { fontSize: 24, fontWeight: "800", color: COLORS.ink },
  small: { fontSize: 12, color: COLORS.ink2 },
  facts: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  fact: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: COLORS.mist, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  factText: { fontSize: 12, color: COLORS.ink, fontWeight: "600" },
});
