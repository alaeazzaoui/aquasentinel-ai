"""Génération des mesures selon le type de station et le scénario actif.

- quality : les 9 paramètres du dataset Water Potability (même noms) -> prédiction ML en direct
- leak    : pression, débit, détecteur d'humidité (fuite)
- level   : niveau et volume du réservoir, débits entrant / sortant
"""
from __future__ import annotations

import math
import random

# Moyenne / écart-type du dataset Kaggle (référence pour des profils réalistes)
QUALITY_STATS = {
    "ph": (7.08, 1.59),
    "Hardness": (196.4, 32.9),
    "Solids": (22014.0, 8768.6),
    "Chloramines": (7.12, 1.58),
    "Sulfate": (333.8, 41.4),
    "Conductivity": (426.2, 80.8),
    "Organic_carbon": (14.28, 3.31),
    "Trihalomethanes": (66.4, 16.2),
    "Turbidity": (3.97, 0.78),
}
# Plages techniques (au-delà : valeur incohérente -> capteur défaillant)
QUALITY_LIMITS = {
    "ph": (0, 14),
    "Hardness": (0, 500),
    "Solids": (0, 70000),
    "Chloramines": (0, 15),
    "Sulfate": (0, 600),
    "Conductivity": (0, 1000),
    "Organic_carbon": (0, 40),
    "Trihalomethanes": (0, 150),
    "Turbidity": (0, 10),
}

LEAK_BASE = {"pressure_bar": (3.5, 0.04), "flow_l_min": (120.0, 2.5)}
LEVEL_CAPACITY_M3 = 500.0


def _clip(name: str, value: float) -> float:
    lo, hi = QUALITY_LIMITS[name]
    return min(max(value, lo), hi)


class Generator:
    """État de génération propre à une station (profil de base + compteur de scénario)."""

    def __init__(self, station_type: str, seed: int):
        self.type = station_type
        self.rng = random.Random(seed)
        self.step = 0                # nombre de messages depuis le début du scénario
        self.scenario = "normal"
        self.target = None           # paramètre visé par spike / drift
        if station_type == "quality":
            # profil propre à la station : tiré autour de la moyenne du dataset
            self.profile = {
                k: _clip(k, self.rng.gauss(m, s * 0.5)) for k, (m, s) in QUALITY_STATS.items()
            }
        elif station_type == "leak":
            self.profile = {k: self.rng.gauss(m, s * 2) for k, (m, s) in LEAK_BASE.items()}
        else:
            self.level_pct = self.rng.uniform(50, 70)

    def set_scenario(self, scenario: str) -> None:
        self.scenario = scenario
        self.step = 0
        keys = {
            "quality": ["ph", "Turbidity", "Chloramines", "Sulfate"],
            "leak": ["pressure_bar", "flow_l_min"],
            "level": ["level_pct"],
        }[self.type]
        self.target = self.rng.choice(keys)

    # ------------------------------------------------------------------ par type
    def _quality(self, noise_mult: float) -> dict:
        out = {}
        for k, base in self.profile.items():
            std = QUALITY_STATS[k][1]
            out[k] = base + self.rng.gauss(0, std * 0.05 * noise_mult)
        if self.scenario == "spike" and self.step < 6:
            out[self.target] += 4 * QUALITY_STATS[self.target][1]
        elif self.scenario == "gradual_drift":
            out[self.target] += 0.08 * QUALITY_STATS[self.target][1] * self.step
        return {k: round(_clip(k, v), 3) for k, v in out.items()}

    def _leak(self, noise_mult: float) -> dict:
        p = self.profile["pressure_bar"] + self.rng.gauss(0, 0.04 * noise_mult)
        q = self.profile["flow_l_min"] + self.rng.gauss(0, 2.5 * noise_mult)
        moisture = 0
        if self.scenario == "leak":
            k = min(self.step / 20, 1.0)          # fuite qui s'aggrave sur ~20 messages
            p -= 1.4 * k
            q *= 1 + 0.45 * k
            moisture = 1 if self.step >= 4 else 0
        elif self.scenario == "spike" and self.step < 6:
            if self.target == "pressure_bar":
                p += 1.5
            else:
                q *= 1.8
        elif self.scenario == "gradual_drift":
            if self.target == "pressure_bar":
                p -= 0.03 * self.step
            else:
                q += 1.2 * self.step
        return {
            "pressure_bar": round(max(p, 0), 3),
            "flow_l_min": round(max(q, 0), 2),
            "moisture_detected": moisture,
        }

    def _level(self, noise_mult: float) -> dict:
        # cycle de consommation (sinusoïde) + bruit
        inflow = 18 + 4 * math.sin(self.step / 15) + self.rng.gauss(0, 0.8 * noise_mult)
        outflow = 18 + 6 * math.sin(self.step / 10 + 1) + self.rng.gauss(0, 0.8 * noise_mult)
        if self.scenario == "overflow":
            inflow += 25
        elif self.scenario == "dry":
            outflow += 25
            inflow *= 0.2
        elif self.scenario == "gradual_drift":
            outflow += 0.4 * self.step
        self.level_pct += (inflow - outflow) / LEVEL_CAPACITY_M3 * 100 * 0.5
        self.level_pct = min(max(self.level_pct, 0), 100)
        level = self.level_pct
        if self.scenario == "spike" and self.step < 4:
            level = min(level + 30, 100)          # pic de lecture (vague, capteur)
        return {
            "level_pct": round(level, 2),
            "volume_m3": round(level / 100 * LEVEL_CAPACITY_M3, 1),
            "inflow_m3_h": round(max(inflow, 0), 2),
            "outflow_m3_h": round(max(outflow, 0), 2),
        }

    # ------------------------------------------------------------------ public
    def next(self) -> dict | None:
        """Renvoie les mesures suivantes, ou None si la station reste silencieuse."""
        self.step += 1
        noise_mult = 6.0 if self.scenario == "noisy" else 1.0

        if self.scenario == "sensor_failure":
            if self.rng.random() < 0.5:
                return None                        # station silencieuse
            values = getattr(self, f"_{self.type}")(noise_mult)
            return {k: -999.0 for k in values}     # valeurs incohérentes

        values = getattr(self, f"_{self.type}")(noise_mult)

        if self.scenario == "missing_values":
            for k in self.rng.sample(list(values), k=min(2, len(values))):
                values[k] = None
        return values
