// Libellés, unités, couleurs (mêmes conventions que le dashboard web)
export const COLORS = {
  blue: "#1b7fcc",
  navy: "#0c4a80",
  teal: "#2bb5a5",
  page: "#f4f7fa",
  card: "#ffffff",
  mist: "#f2f6fa",
  line: "#e2e9f0",
  ink: "#12304f",
  ink2: "#55687c",
  ink3: "#7d8ea0",
  // séries validées sur blanc (une par type de station)
  quality: "#1b7fcc",
  leak: "#14a38b",
  level: "#6a4ce2",
  // statuts réservés (toujours avec icône + libellé)
  good: "#0aac23",
  warning: "#fbb315",
  serious: "#f18a59",
  critical: "#dc3c3d",
};

export const PARAMS = {
  ph: { label: "pH", unit: "" },
  Hardness: { label: "Dureté", unit: "mg/L" },
  Solids: { label: "Solides dissous", unit: "ppm" },
  Chloramines: { label: "Chloramines", unit: "ppm" },
  Sulfate: { label: "Sulfates", unit: "mg/L" },
  Conductivity: { label: "Conductivité", unit: "µS/cm" },
  Organic_carbon: { label: "Carbone organique", unit: "ppm" },
  Trihalomethanes: { label: "Trihalométhanes", unit: "µg/L" },
  Turbidity: { label: "Turbidité", unit: "NTU" },
  pressure_bar: { label: "Pression", unit: "bar" },
  flow_l_min: { label: "Débit", unit: "L/min" },
  moisture_detected: { label: "Humidité", unit: "0/1" },
  level_pct: { label: "Niveau", unit: "%" },
  volume_m3: { label: "Volume", unit: "m³" },
  inflow_m3_h: { label: "Débit entrant", unit: "m³/h" },
  outflow_m3_h: { label: "Débit sortant", unit: "m³/h" },
};

export const PARAMS_BY_TYPE = {
  quality: ["ph", "Turbidity", "Chloramines", "Sulfate", "Conductivity", "Solids", "Hardness",
    "Organic_carbon", "Trihalomethanes"],
  leak: ["pressure_bar", "flow_l_min", "moisture_detected"],
  level: ["level_pct", "volume_m3", "inflow_m3_h", "outflow_m3_h"],
};

export const MAIN_PARAM = { quality: "Turbidity", leak: "pressure_bar", level: "level_pct" };
export const TYPE_LABEL = { quality: "Qualité", leak: "Fuite", level: "Niveau" };
export const TYPE_ICON = { quality: "water", leak: "git-network", level: "speedometer" };
export const CATEGORY_LABEL = {
  quality: "Qualité de l'eau", leak: "Fuite réseau", level: "Niveau réservoir", technical: "Incident technique",
};
export const SCENARIO_LABEL = {
  normal: "Normal", spike: "Pic soudain", gradual_drift: "Dérive progressive", noisy: "Bruit excessif",
  missing_values: "Valeurs manquantes", sensor_failure: "Panne capteur", leak: "Fuite",
  overflow: "Débordement", dry: "Réservoir à sec", manual: "Manuel (ESP32)",
};

export const STATUS = {
  online: { color: COLORS.good, icon: "checkmark-circle", label: "En ligne" },
  offline: { color: COLORS.critical, icon: "cloud-offline", label: "Hors ligne" },
  unknown: { color: COLORS.ink3, icon: "help-circle", label: "Inconnu" },
};
export const SEVERITY = {
  high: { color: COLORS.critical, icon: "alert-circle", label: "Critique" },
  medium: { color: COLORS.serious, icon: "warning", label: "Moyenne" },
  low: { color: COLORS.warning, icon: "information-circle", label: "Faible" },
};
export const ALERT_STATUS = {
  open: { color: COLORS.critical, icon: "alert", label: "Ouverte" },
  acknowledged: { color: COLORS.warning, icon: "eye", label: "Prise en compte" },
  resolved: { color: COLORS.good, icon: "checkmark-done", label: "Résolue" },
};

export function fmtNum(v, digits = 2) {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  const n = Number(v);
  const s = n.toFixed(digits).replace(/\.?0+$/, "");
  return s.replace(".", ",");
}

export function fmtPct(v, digits = 0) {
  if (v === null || v === undefined) return "—";
  return `${(v * 100).toFixed(digits).replace(".", ",")} %`;
}

export function fmtTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
}

export function ago(iso) {
  if (!iso) return "jamais";
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `il y a ${s} s`;
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.round(s / 3600)} h`;
  return `il y a ${Math.round(s / 86400)} j`;
}

/** État affiché d'une station (couleur réservée + libellé) */
export function stateOf(s) {
  if (s.status === "offline") return { color: COLORS.critical, label: "Hors ligne", icon: "cloud-offline" };
  if (s.open_alerts > 0) return { color: COLORS.serious, label: "Alerte ouverte", icon: "warning" };
  if (s.status === "online") return { color: COLORS.good, label: "En ligne", icon: "checkmark-circle" };
  return { color: COLORS.ink3, label: "Inconnu", icon: "help-circle" };
}
