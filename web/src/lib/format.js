// Libellés, unités et formats (unités indicatives : hypothèses de simulation)
export const PARAMS = {
  ph: { label: "pH", unit: "" },
  Hardness: { label: "Dureté", unit: "mg/L" },
  Solids: { label: "Solides dissous (TDS)", unit: "ppm" },
  Chloramines: { label: "Chloramines", unit: "ppm" },
  Sulfate: { label: "Sulfates", unit: "mg/L" },
  Conductivity: { label: "Conductivité", unit: "µS/cm" },
  Organic_carbon: { label: "Carbone organique", unit: "ppm" },
  Trihalomethanes: { label: "Trihalométhanes", unit: "µg/L" },
  Turbidity: { label: "Turbidité", unit: "NTU" },
  pressure_bar: { label: "Pression", unit: "bar" },
  flow_l_min: { label: "Débit", unit: "L/min" },
  moisture_detected: { label: "Humidité (fuite)", unit: "0/1" },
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

export const TYPE_LABEL = { quality: "Qualité", leak: "Fuite", level: "Niveau" };
export const CATEGORY_LABEL = {
  quality: "Qualité de l'eau",
  leak: "Fuite réseau",
  level: "Niveau réservoir",
  technical: "Incident technique",
};
export const SCENARIO_LABEL = {
  normal: "Normal",
  spike: "Pic soudain",
  gradual_drift: "Dérive progressive",
  noisy: "Bruit excessif",
  missing_values: "Valeurs manquantes",
  sensor_failure: "Panne capteur",
  leak: "Fuite",
  overflow: "Débordement",
  dry: "Réservoir à sec",
  manual: "Manuel (ESP32)",
};

export function paramLabel(key) {
  const p = PARAMS[key];
  if (!p) return key;
  return p.unit ? `${p.label} (${p.unit})` : p.label;
}

export function fmtNum(v, digits = 2) {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return Number(v).toLocaleString("fr-FR", { maximumFractionDigits: digits });
}

export function fmtPct(v, digits = 0) {
  if (v === null || v === undefined) return "—";
  return `${(v * 100).toLocaleString("fr-FR", { maximumFractionDigits: digits })} %`;
}

export function fmtTime(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("fr-FR");
}

export function fmtDateTime(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("fr-FR");
}

export function ago(iso) {
  if (!iso) return "jamais";
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `il y a ${s} s`;
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.round(s / 3600)} h`;
  return `il y a ${Math.round(s / 86400)} j`;
}
