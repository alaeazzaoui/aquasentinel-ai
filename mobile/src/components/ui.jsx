import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import { ALERT_STATUS, CATEGORY_LABEL, COLORS, SEVERITY, STATUS } from "../lib/format";

/** Fond dégradé bleu → marine avec vagues (en-têtes) */
export function BlueBackdrop({ height = 260 }) {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height={height} preserveAspectRatio="none" viewBox="0 0 400 260">
      <Defs>
        <LinearGradient id="bb" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={COLORS.blue} />
          <Stop offset="1" stopColor={COLORS.navy} />
        </LinearGradient>
      </Defs>
      <Rect width="400" height="260" fill="url(#bb)" />
      <Path d="M0 200 Q 50 175 100 200 T 200 200 T 300 200 T 400 200 V260 H0Z" fill={COLORS.teal} opacity="0.35" />
      <Path d="M0 225 Q 50 205 100 225 T 200 225 T 300 225 T 400 225 V260 H0Z" fill="#ffffff" opacity="0.18" />
    </Svg>
  );
}

/** Titre en deux tons : mot fin + mot gras, majuscules */
export function TwoTone({ light, bold, color = COLORS.blue, size = 30 }) {
  return (
    <View>
      {light ? <Text style={[s.ttLight, { color, fontSize: size }]}>{light}</Text> : null}
      <Text style={[s.ttBold, { color, fontSize: size }]}>{bold}</Text>
      <View style={[s.ttBar, { backgroundColor: color === "#ffffff" ? "#ffffff" : COLORS.teal }]} />
    </View>
  );
}

export function Card({ children, style, onPress }) {
  if (!onPress) return <View style={[s.card, style]}>{children}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.card, pressed && { opacity: 0.85 }, style]}>
      {children}
    </Pressable>
  );
}

export function SectionTitle({ icon, children, right }) {
  return (
    <View style={s.sectionRow}>
      <View style={s.row}>
        {icon ? <Ionicons name={icon} size={16} color={COLORS.blue} /> : null}
        <Text style={s.sectionTitle}>{children}</Text>
      </View>
      {right}
    </View>
  );
}

function Badge({ color, icon, label }) {
  return (
    <View style={[s.badge, { backgroundColor: `${color}1f`, borderColor: `${color}66` }]}>
      <Ionicons name={icon} size={12} color={color} />
      <Text style={s.badgeText}>{label}</Text>
    </View>
  );
}

export function StatusBadge({ status }) {
  const st = STATUS[status] ?? STATUS.unknown;
  return <Badge color={st.color} icon={st.icon} label={st.label} />;
}
export function SeverityBadge({ severity }) {
  const st = SEVERITY[severity] ?? SEVERITY.low;
  return <Badge color={st.color} icon={st.icon} label={st.label} />;
}
export function AlertStatusBadge({ status }) {
  const st = ALERT_STATUS[status] ?? ALERT_STATUS.open;
  return <Badge color={st.color} icon={st.icon} label={st.label} />;
}
export function StateBadge({ state }) {
  return <Badge color={state.color} icon={state.icon} label={state.label} />;
}

export function CategoryTag({ category }) {
  return (
    <View style={s.tag}>
      {category === "technical" ? <Ionicons name="construct" size={10} color={COLORS.ink2} /> : null}
      <Text style={s.tagText}>{CATEGORY_LABEL[category] ?? category}</Text>
    </View>
  );
}

export function Kpi({ label, value, unit, hint, icon, color = COLORS.blue }) {
  return (
    <View style={[s.card, s.kpi]}>
      <View style={s.sectionRow}>
        <Text style={s.kpiLabel}>{label}</Text>
        <View style={[s.kpiIcon, { backgroundColor: `${color}1a` }]}>
          <Ionicons name={icon} size={14} color={color} />
        </View>
      </View>
      <Text style={s.kpiValue}>
        {value}
        {unit ? <Text style={s.kpiUnit}> {unit}</Text> : null}
      </Text>
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Chips({ value, onChange, options, scroll = false }) {
  return (
    <View style={[s.row, { flexWrap: scroll ? "nowrap" : "wrap", gap: 8 }]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)}
            accessibilityRole="button" accessibilityState={{ selected: active }}
            style={[s.chip, active && s.chipActive]}>
            {o.dot ? <View style={[s.dot, { backgroundColor: o.dot }]} /> : null}
            <Text style={[s.chipText, active && s.chipTextActive]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Button({ label, icon, onPress, variant = "primary", disabled }) {
  const primary = variant === "primary";
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button"
      style={({ pressed }) => [s.btn, primary ? s.btnPrimary : s.btnSecondary, (pressed || disabled) && { opacity: disabled ? 0.4 : 0.8 }]}>
      {icon ? <Ionicons name={icon} size={14} color={primary ? "#fff" : COLORS.blue} /> : null}
      <Text style={[s.btnText, { color: primary ? "#fff" : COLORS.blue }]}>{label}</Text>
    </Pressable>
  );
}

export function Loading() {
  return (
    <View style={{ padding: 40, alignItems: "center" }}>
      <ActivityIndicator color={COLORS.blue} />
    </View>
  );
}

export function ErrorBox({ error }) {
  if (!error) return null;
  return (
    <View style={s.error}>
      <Ionicons name="alert-circle" size={18} color={COLORS.critical} />
      <View style={{ flex: 1 }}>
        <Text style={s.errorTitle}>API injoignable</Text>
        <Text style={s.hint}>{String(error.message ?? error)}</Text>
        <Text style={s.hint}>Vérifier l’URL dans l’onglet Réglages et lancer l’API avec --host 0.0.0.0.</Text>
      </View>
    </View>
  );
}

export function Disclaimer() {
  return (
    <View style={s.disclaimer}>
      <Ionicons name="information-circle" size={14} color={COLORS.blue} />
      <Text style={[s.hint, { flex: 1 }]}>
        Signal de surveillance à vérifier : ni un diagnostic de potabilité ni une preuve de contamination (données simulées).
      </Text>
    </View>
  );
}

export const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  ttLight: { fontWeight: "300", textTransform: "uppercase", letterSpacing: -0.5, lineHeight: 34 },
  ttBold: { fontWeight: "800", textTransform: "uppercase", letterSpacing: -0.5, lineHeight: 34 },
  ttBar: { height: 4, width: 48, borderRadius: 4, marginTop: 10 },
  card: {
    backgroundColor: COLORS.card, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: COLORS.line,
    shadowColor: COLORS.ink, shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 2,
  },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: COLORS.ink },
  badge: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, borderWidth: 1, alignSelf: "flex-start" },
  badgeText: { fontSize: 11, fontWeight: "600", color: COLORS.ink },
  tag: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: COLORS.mist, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  tagText: { fontSize: 11, color: COLORS.ink2 },
  kpi: { flex: 1, minWidth: "46%", padding: 14 },
  kpiLabel: { fontSize: 10, fontWeight: "700", color: COLORS.ink2, textTransform: "uppercase", letterSpacing: 0.8, flex: 1 },
  kpiIcon: { width: 26, height: 26, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  kpiValue: { fontSize: 28, fontWeight: "800", color: COLORS.ink, marginTop: 8, fontVariant: ["tabular-nums"] },
  kpiUnit: { fontSize: 14, fontWeight: "600", color: COLORS.ink3 },
  hint: { fontSize: 12, color: COLORS.ink2, marginTop: 2 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, backgroundColor: COLORS.mist },
  chipActive: { backgroundColor: `${COLORS.blue}1f`, borderWidth: 1, borderColor: `${COLORS.blue}80` },
  chipText: { fontSize: 12, color: COLORS.ink2, fontWeight: "600" },
  chipTextActive: { color: COLORS.blue },
  dot: { width: 8, height: 8, borderRadius: 4 },
  btn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8 },
  btnPrimary: { backgroundColor: COLORS.blue },
  btnSecondary: { borderWidth: 2, borderColor: `${COLORS.blue}b3`, backgroundColor: "#fff" },
  btnText: { fontSize: 12, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.6 },
  error: { flexDirection: "row", gap: 10, padding: 14, borderRadius: 14, backgroundColor: `${COLORS.critical}12`, borderWidth: 1, borderColor: `${COLORS.critical}55`, marginBottom: 12 },
  errorTitle: { fontWeight: "700", color: COLORS.ink },
  disclaimer: { flexDirection: "row", gap: 8, padding: 12, borderRadius: 12, backgroundColor: COLORS.mist, alignItems: "flex-start" },
});
