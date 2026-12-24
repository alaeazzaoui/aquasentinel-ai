import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";

import { Sparkline } from "../../components/charts";
import { Card, Chips, ErrorBox, Loading, StateBadge, TwoTone } from "../../components/ui";
import { api } from "../../lib/api";
import {
  ago, COLORS, fmtNum, MAIN_PARAM, PARAMS, SCENARIO_LABEL, stateOf, TYPE_ICON, TYPE_LABEL,
} from "../../lib/format";
import { usePoll } from "../../lib/usePoll";

function StationCard({ s, history }) {
  const st = stateOf(s);
  const p = MAIN_PARAM[s.station_type];
  const values = (history ?? []).map((m) => m.values?.[p] ?? null);
  const last = values.filter((v) => v != null).at(-1);
  return (
    <Card onPress={() => router.push(`/station/${s.station_id}`)} style={styles.card}>
      <View style={[styles.bar, { backgroundColor: st.color }]} />
      <View style={styles.top}>
        <View style={[styles.typeIcon, { backgroundColor: `${COLORS[s.station_type]}1a` }]}>
          <Ionicons name={TYPE_ICON[s.station_type]} size={16} color={COLORS[s.station_type]} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.id}>{s.station_id} · {s.gateway_id} · {s.source === "python" ? "Python" : "ESP32"}</Text>
          <Text style={styles.name}>{s.station_name}</Text>
        </View>
        <StateBadge state={st} />
      </View>
      <View style={styles.bottom}>
        <View>
          <Text style={styles.pLabel}>{PARAMS[p].label}</Text>
          <Text style={styles.pValue}>{fmtNum(last)} <Text style={styles.pUnit}>{PARAMS[p].unit}</Text></Text>
        </View>
        <Sparkline values={values} color={COLORS[s.station_type]} />
      </View>
      <View style={styles.meta}>
        <Text style={styles.metaText}>{SCENARIO_LABEL[s.scenario] ?? s.scenario ?? "—"}</Text>
        <Text style={styles.metaText}>
          <Ionicons name="battery-half" size={11} /> {fmtNum(s.battery_pct, 0)}% · {fmtNum(s.rssi_dbm, 0)} dBm · {ago(s.last_seen)}
        </Text>
      </View>
    </Card>
  );
}

export default function Stations() {
  const [type, setType] = useState("");
  const { data, error, loading, refreshing, reload } = usePoll(api.stations, [], 10000);
  const rows = (data ?? []).filter((s) => !type || s.station_type === type);
  const history = usePoll(async () => {
    const r = await Promise.all((data ?? []).map((s) => api.measurements(s.station_id, { limit: 30 }).then((m) => [s.station_id, m]).catch(() => [s.station_id, []])));
    return Object.fromEntries(r);
  }, [(data ?? []).length], 15000);

  return (
    <FlatList
      data={rows}
      keyExtractor={(s) => s.station_id}
      contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={COLORS.blue} />}
      ListHeaderComponent={
        <View style={{ gap: 14, marginBottom: 4 }}>
          <TwoTone light="Réseau" bold="Stations IoT" />
          <Chips value={type} onChange={setType}
            options={[{ value: "", label: "Toutes" }, ...Object.entries(TYPE_LABEL).map(([v, l]) => ({ value: v, label: l, dot: COLORS[v] }))]} />
          <ErrorBox error={error} />
          {loading && !data ? <Loading /> : null}
        </View>
      }
      renderItem={({ item }) => <StationCard s={item} history={history.data?.[item.station_id]} />}
    />
  );
}

const styles = StyleSheet.create({
  card: { overflow: "hidden", paddingLeft: 20 },
  bar: { position: "absolute", left: 0, top: 0, bottom: 0, width: 4 },
  top: { flexDirection: "row", alignItems: "center", gap: 10 },
  typeIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  id: { fontSize: 11, color: COLORS.ink3, fontWeight: "600" },
  name: { fontSize: 15, fontWeight: "700", color: COLORS.ink },
  bottom: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: 12 },
  pLabel: { fontSize: 10, color: COLORS.ink3, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.8 },
  pValue: { fontSize: 20, fontWeight: "800", color: COLORS.ink },
  pUnit: { fontSize: 12, color: COLORS.ink3, fontWeight: "600" },
  meta: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  metaText: { fontSize: 11, color: COLORS.ink2 },
});
