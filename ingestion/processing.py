"""Logique métier du consommateur, sans dépendance à Kafka ni à la base (testable seule).

1. validation du schéma (pydantic) et nettoyage des valeurs
2. détection d'anomalies statistique en ligne, propre à chaque station et paramètre
3. règles d'alerte (qualité, fuite, niveau, technique) avec sévérité = priorité d'investigation
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from ingestion import config
from simulator.gateway import TECH_LIMITS

QUALITY_FEATURES = ["ph", "Hardness", "Solids", "Chloramines", "Sulfate", "Conductivity",
                    "Organic_carbon", "Trihalomethanes", "Turbidity"]
EXPECTED = {
    "quality": set(QUALITY_FEATURES),
    "leak": {"pressure_bar", "flow_l_min", "moisture_detected"},
    "level": {"level_pct", "volume_m3", "inflow_m3_h", "outflow_m3_h"},
}
# paramètres surveillés par le détecteur statistique
WATCHED = {
    "quality": QUALITY_FEATURES,
    "leak": ["pressure_bar", "flow_l_min"],
    "level": ["level_pct"],
}


# --------------------------------------------------------------------------- 1. validation
class Device(BaseModel):
    battery_pct: float | None = None
    rssi_dbm: float | None = None
    firmware: str | None = None


class MeasurementMessage(BaseModel):
    station_id: str = Field(pattern=r"^ST-\d{3}$")
    station_type: Literal["quality", "leak", "level"]
    zone: str
    gateway_id: str
    timestamp: datetime
    seq: int | None = None
    measurements: dict[str, float | None]
    device: Device = Device()
    scenario: str | None = None
    is_anomaly: bool | None = None
    quality_flags: list[str] = []
    source: str = "python"


def clean(msg: MeasurementMessage) -> tuple[dict, list[str]]:
    """Garde les paramètres attendus, met à None les valeurs hors plage technique."""
    flags = list(msg.quality_flags)
    values = {}
    for k in EXPECTED[msg.station_type]:
        v = msg.measurements.get(k)
        if v is None or (isinstance(v, float) and math.isnan(v)):
            values[k] = None
            if f"missing:{k}" not in flags:
                flags.append(f"missing:{k}")
            continue
        lo, hi = TECH_LIMITS.get(k, (-math.inf, math.inf))
        if not lo <= v <= hi:
            values[k] = None
            if f"out_of_range:{k}" not in flags:
                flags.append(f"out_of_range:{k}")
        else:
            values[k] = v
    return values, flags


# --------------------------------------------------------------------------- 2. détection
@dataclass
class _Stat:
    n: int = 0
    mean: float = 0.0
    var: float = 0.0


@dataclass
class AnomalyDetector:
    """Moyenne et variance mobiles (EWMA) par station et paramètre.

    Score = écart au comportement habituel, en écarts-types (z-score). Une mesure jugée
    anormale ne met pas à jour la référence, pour qu'une dérive ne devienne pas « normale ».
    """
    alpha: float = 0.05
    z_threshold: float = config.ANOMALY_Z
    warmup: int = config.ANOMALY_WARMUP
    stats: dict = field(default_factory=dict)

    def score(self, station_id: str, station_type: str, values: dict) -> tuple[float, bool, dict]:
        zs = {}
        for k in WATCHED[station_type]:
            v = values.get(k)
            if v is None:
                continue
            s = self.stats.setdefault((station_id, k), _Stat())
            std = math.sqrt(s.var) if s.var > 0 else 0.0
            if s.n >= self.warmup and std > 0:
                zs[k] = abs(v - s.mean) / max(std, 1e-6 * max(abs(s.mean), 1.0))
        top = dict(sorted(zs.items(), key=lambda kv: -kv[1])[:3])
        score = max(zs.values(), default=0.0)
        anomalous = score >= self.z_threshold

        for k in WATCHED[station_type]:                    # mise à jour de la référence
            v = values.get(k)
            if v is None:
                continue
            s = self.stats[(station_id, k)]
            if s.n < self.warmup:                          # apprentissage : moyenne simple
                s.n += 1
                d = v - s.mean
                s.mean += d / s.n
                s.var += (d * (v - s.mean) - s.var) / s.n
            elif not anomalous:
                d = v - s.mean
                s.mean += self.alpha * d
                s.var = (1 - self.alpha) * (s.var + self.alpha * d * d)
                s.n += 1
        return round(score, 3), anomalous, {k: round(z, 2) for k, z in top.items()}


# --------------------------------------------------------------------------- 3. alertes
@dataclass
class AlertSpec:
    category: str        # quality | leak | level | technical
    severity: str        # low | medium | high
    title: str
    message: str
    parameters: dict
    score: float | None = None


def build_alerts(station_type: str, values: dict, flags: list[str], anomaly: tuple,
                 potability: float | None) -> list[AlertSpec]:
    score, anomalous, top = anomaly
    alerts: list[AlertSpec] = []
    n_expected = len(EXPECTED[station_type])
    n_bad = sum(f.startswith("out_of_range") for f in flags)
    n_missing = sum(f.startswith("missing") for f in flags)

    # --- technique (station), distinct des alertes qualité
    if n_bad >= max(1, n_expected // 2):
        alerts.append(AlertSpec("technical", "high", "Capteur défaillant",
                                f"{n_bad}/{n_expected} valeurs incohérentes reçues.",
                                {"flags": flags}))
    elif n_missing:
        alerts.append(AlertSpec("technical", "low", "Données incomplètes",
                                f"{n_missing} paramètre(s) manquant(s).", {"flags": flags}))

    # --- fuite
    if station_type == "leak":
        if values.get("moisture_detected") == 1:
            alerts.append(AlertSpec("leak", "high", "Fuite probable détectée",
                                    "Le détecteur d'humidité de la conduite est actif.",
                                    {k: values.get(k) for k in EXPECTED["leak"]}))
        elif values.get("pressure_bar") is not None and \
                values["pressure_bar"] < config.PRESSURE_LOW_BAR:
            alerts.append(AlertSpec("leak", "medium", "Pression basse",
                                    f"Pression {values['pressure_bar']} bar "
                                    f"< {config.PRESSURE_LOW_BAR} bar.",
                                    {"pressure_bar": values["pressure_bar"]}))

    # --- niveau
    if station_type == "level" and values.get("level_pct") is not None:
        lvl = values["level_pct"]
        if lvl > config.LEVEL_HIGH_PCT:
            alerts.append(AlertSpec("level", "medium", "Risque de débordement",
                                    f"Niveau du réservoir à {lvl} %.", {"level_pct": lvl}))
        elif lvl < config.LEVEL_LOW_PCT:
            alerts.append(AlertSpec("level", "high", "Réservoir presque vide",
                                    f"Niveau du réservoir à {lvl} %.", {"level_pct": lvl}))

    # --- comportement inhabituel (détecteur statistique)
    if anomalous and n_bad == 0:
        category = {"quality": "quality", "leak": "leak", "level": "level"}[station_type]
        params = ", ".join(f"{k} (z={z})" for k, z in top.items())
        alerts.append(AlertSpec(category, "high" if score >= 2 * config.ANOMALY_Z else "medium",
                                "Comportement inhabituel",
                                f"Écart au comportement habituel de la station : {params}.",
                                {"z_scores": top, **{k: values.get(k) for k in top}}, score))

    # --- prédiction ML de potabilité (signal faible, jamais une certitude)
    if potability is not None and potability < config.POTABILITY_ALERT_BELOW:
        alerts.append(AlertSpec("quality", "low", "Potabilité estimée faible",
                                f"Le modèle estime la probabilité de potabilité à "
                                f"{potability:.2f}. Signal à vérifier, pas un diagnostic.",
                                {"potability_proba": round(potability, 3)}, potability))
    return alerts
