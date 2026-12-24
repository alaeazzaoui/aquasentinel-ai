import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Ring, Tank, tankState } from "../../components/charts";
import {
  BlueBackdrop, Card, CategoryTag, Disclaimer, ErrorBox, Kpi, Loading, SectionTitle, SeverityBadge, StateBadge,
} from "../../components/ui";
import { api } from "../../lib/api";
import { ago, COLORS, fmtPct, SEVERITY } from "../../lib/format";
import { usePoll } from "../../lib/usePoll";

export default function Home() {
  const insets = useSafeAreaInsets();
  const summary = usePoll(async () => {
    const r = await api.summary();
    const age = r.latest_measurement_at ? Date.now() - new Date(r.latest_measurement_at).getTime() : Infinity;
    return { ...r, flowing: age < 60_000 };
  });
  const stations = usePoll(api.stations, [], 10000);
  const alerts = usePoll(() => api.alerts({ status: "open", limit: 4 }));
  const levels = (stations.data ?? []).filter((s) => s.station_type === "level");
  const latest = usePoll(async () => {
    const r = await Promise.all(levels.map((s) => api.measurements(s.station_id, { limit: 1 }).then((m) => [s.station_id, m.at(-1)])));
    return Object.fromEntries(r);
  }, [levels.map((s) => s.station_id).join(",")]);

  const s = summary.data;
  const health = s ? s.stations_online / Math.max(1, s.stations_total) : 0;
  const flowing = s?.flowing;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.page }}
      contentContainerStyle={{ paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={summary.refreshing} onRefresh={summary.reload} tintColor={COLORS.blue} />}
    >
      {/* En-tête bleu */}
      <View style={[styles.hero, { paddingTop: insets.top + 18 }]}>
        <BlueBackdrop height={330} />
        <View style={styles.brandRow}>
          <Ionicons name="water" size={20} color="#fff" />
          <Text style={styles.brand}>AQUA<Text style={{ fontWeight: "300" }}>SENTINEL</Text></Text>
          <View style={[styles.live, { backgroundColor: flowing ? "rgba(43,181,165,0.35)" : "rgba(255,255,255,0.15)" }]}>
            <View style={[styles.liveDot, { backgroundColor: flowing ? "#7cf2e2" : "#cfdbe6" }]} />
            <Text style={styles.liveText}>{flowing ? "EN DIRECT" : "EN PAUSE"}</Text>
          </View>
        </View>
        <View style={styles.heroBody}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroLight}>SURVEILLER</Text>
            <Text style={styles.heroBold}>CHAQUE{"\n"}GOUTTE</Text>
            <Text style={styles.heroSub}>
              {s ? `${s.stations_total} capteurs · ${s.gateways_total} passerelles` : "Connexion à l'API…"}
            </Text>
          </View>
          <Ring value={health} size={124} stroke={10}>
            <Text style={styles.ringValue}>{s ? `${Math.round(health * 100)}%` : "—"}</Text>
            <Text style={styles.ringLabel}>DISPO.</Text>
          </Ring>
        </View>
      </View>

      <View style={styles.body}>
        <ErrorBox error={summary.error} />
        {summary.loading && !s ? <Loading /> : s && (
          <>
            <View style={styles.kpis}>
              <Kpi label="En ligne" icon="radio" color={COLORS.good} value={s.stations_online} unit={`/ ${s.stations_total}`} hint={`${s.stations_offline} hors ligne`} />
              <Kpi label="Mesures 1 h" icon="pulse" color={COLORS.blue} value={s.measurements_last_hour} hint={`≈ ${Math.round(s.measurements_last_hour / 60)} / min`} />
              <Kpi label="Alertes" icon="notifications" color={COLORS.critical} value={s.open_alerts}
                hint={Object.entries(s.open_alerts_by_severity).map(([k, v]) => `${SEVERITY[k]?.label ?? k} ${v}`).join(" · ") || "aucune"} />
              <Kpi label="Potabilité" icon="sparkles" color={COLORS.level} value={fmtPct(s.avg_potability_last_hour)}
                hint={`anomalies ${fmtPct(s.anomaly_rate_last_hour, 1)}`} />
            </View>

            <Card style={{ marginTop: 14 }}>
              <SectionTitle icon="speedometer" right={<Text style={styles.hintSmall}>seuils 10 % · 95 %</Text>}>Réservoirs</SectionTitle>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 18, paddingTop: 12 }}>
                {levels.map((st) => {
                  const lv = latest.data?.[st.station_id]?.values?.level_pct;
                  return (
                    <Pressable key={st.station_id} onPress={() => router.push(`/station/${st.station_id}`)}
                      style={{ alignItems: "center", gap: 4 }} accessibilityRole="button">
                      <Tank level={lv} />
                      <Text style={styles.tankId}>{st.station_id}</Text>
                      <StateBadge state={tankState(lv)} />
                    </Pressable>
                  );
                })}
              </ScrollView>
            </Card>

            <Card style={{ marginTop: 14 }}>
              <SectionTitle icon="notifications" right={<Text style={styles.link} onPress={() => router.push("/alerts")}>Tout voir</Text>}>
                Dernières alertes
              </SectionTitle>
              {(alerts.data ?? []).length === 0 ? (
                <Text style={[styles.hintSmall, { paddingVertical: 16, textAlign: "center" }]}>Aucune alerte ouverte — réseau nominal.</Text>
              ) : alerts.data.map((a) => (
                <View key={a.id} style={styles.alertRow}>
                  <View style={[styles.alertBar, { backgroundColor: SEVERITY[a.severity]?.color }]} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={{ flexDirection: "row", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                      <SeverityBadge severity={a.severity} />
                      <Text style={styles.hintSmall}>{ago(a.last_seen)}</Text>
                    </View>
                    <Text style={styles.alertTitle}>{a.title}</Text>
                    <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
                      <Text style={styles.hintSmall}>{a.station_id} · {a.zone}</Text>
                      <CategoryTag category={a.category} />
                    </View>
                  </View>
                </View>
              ))}
            </Card>
            <View style={{ marginTop: 14 }}><Disclaimer /></View>
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 20, paddingBottom: 48, overflow: "hidden" },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  brand: { color: "#fff", fontWeight: "800", fontSize: 16, letterSpacing: 0.5, flex: 1 },
  live: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  liveDot: { width: 7, height: 7, borderRadius: 4 },
  liveText: { color: "#fff", fontSize: 10, fontWeight: "800", letterSpacing: 1.2 },
  heroBody: { flexDirection: "row", alignItems: "center", marginTop: 22, gap: 12 },
  heroLight: { color: "#fff", fontSize: 30, fontWeight: "300", letterSpacing: -0.5 },
  heroBold: { color: "#fff", fontSize: 34, fontWeight: "800", lineHeight: 36, letterSpacing: -0.5 },
  heroSub: { color: "rgba(255,255,255,0.85)", fontSize: 12, marginTop: 10 },
  ringValue: { color: "#fff", fontSize: 28, fontWeight: "800" },
  ringLabel: { color: "rgba(255,255,255,0.8)", fontSize: 10, fontWeight: "800", letterSpacing: 1.5 },
  body: { paddingHorizontal: 16, marginTop: -28 },
  kpis: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  hintSmall: { fontSize: 11, color: COLORS.ink3 },
  link: { fontSize: 12, color: COLORS.blue, fontWeight: "700" },
  tankId: { fontSize: 12, fontWeight: "700", color: COLORS.ink },
  alertRow: { flexDirection: "row", gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: COLORS.line },
  alertBar: { width: 4, borderRadius: 2 },
  alertTitle: { fontSize: 14, fontWeight: "700", color: COLORS.ink },
});
