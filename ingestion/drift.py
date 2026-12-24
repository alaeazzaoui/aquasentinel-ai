"""Détection de dérive des données (data drift) des stations qualité.

On compare les mesures récentes du réseau IoT aux données d'entraînement du modèle,
variable par variable :

- décalage de moyenne, en écarts-types de la référence : |μ_courant − μ_réf| / σ_réf ;
- part hors domaine : proportion de valeurs hors de l'intervalle [p1, p99] de l'entraînement
  (le modèle extrapole sur ces valeurs) ;
- PSI (Population Stability Index) sur des classes de quantiles, à titre indicatif.

Pourquoi la décision ne repose pas sur le PSI : le jeu Kaggle mélange des milliers de points
d'eau, alors que le réseau simulé n'a que quelques stations qualité, chacune stable autour
de son propre profil. La forme de la distribution diffère donc toujours (PSI élevé) même
quand les entrées restent dans le domaine du modèle. Le décalage de moyenne et la part hors
domaine mesurent, eux, l'éloignement réel des entrées par rapport à l'entraînement.

Une variable est « en dérive » si |décalage| > mean_shift_threshold ou si la part hors
domaine > ood_threshold ; une dérive est déclarée dès min_drifted_features variables.

Le profil de référence (quantiles, moyenne, écart-type, seuils) est calculé par l'étape DVC
`export` et livré avec le modèle (models/serving/reference_profile.json) : l'API mesure la
dérive en direct, même dans un conteneur sans les données d'entraînement.

Limite assumée : les mesures du réseau n'ont pas d'étiquette de potabilité. La dérive est un
signal de surveillance qui déclenche un réentraînement (ml/retrain.py) sur la dernière
version étiquetée du jeu de données ; la règle de promotion empêche toute régression.
"""
from __future__ import annotations

from datetime import datetime, timezone

import numpy as np
import pandas as pd

EPS = 1e-4
DEFAULTS = {"window": 500, "bins": 10, "min_samples": 100,
            "mean_shift_threshold": 0.5, "ood_threshold": 0.10, "min_drifted_features": 1}


def build_profile(df: pd.DataFrame, features: list[str], settings: dict | None = None) -> dict:
    """Profil de référence : classes de quantiles et statistiques par variable."""
    s = {**DEFAULTS, **(settings or {})}
    out = {"created_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
           "n_reference": int(len(df)), "settings": s, "features": {}}
    for f in features:
        x = df[f].dropna().to_numpy(dtype=float)
        edges = np.unique(np.quantile(x, np.linspace(0, 1, s["bins"] + 1))[1:-1])
        out["features"][f] = {
            "edges": [round(float(e), 6) for e in edges],
            "proportions": [round(float(p), 6) for p in _proportions(x, edges)],
            "mean": round(float(x.mean()), 6),
            "std": round(float(x.std(ddof=0)), 6),
            "p01": round(float(np.quantile(x, 0.01)), 6),
            "p99": round(float(np.quantile(x, 0.99)), 6),
        }
    return out


def _proportions(x: np.ndarray, edges: np.ndarray) -> np.ndarray:
    counts = np.bincount(np.searchsorted(edges, x, side="right"), minlength=len(edges) + 1)
    return counts / max(len(x), 1)


def psi(ref_props: np.ndarray, cur_props: np.ndarray) -> float:
    r = np.clip(ref_props, EPS, None)
    c = np.clip(cur_props, EPS, None)
    return float(np.sum((c - r) * np.log(c / r)))


def compute_drift(profile: dict, current: pd.DataFrame) -> dict:
    """Compare un échantillon courant au profil ; renvoie un rapport sérialisable en JSON."""
    s = {**DEFAULTS, **profile.get("settings", {})}
    shift_t, ood_t = s["mean_shift_threshold"], s["ood_threshold"]
    features = {}
    for f, ref in profile["features"].items():
        x = current[f].dropna().to_numpy(dtype=float) if f in current else np.array([])
        if len(x) == 0:
            features[f] = {"status": "no_data", "n": 0, "psi": None, "mean_shift_std": None,
                           "ood_share": None}
            continue
        shift = float((x.mean() - ref["mean"]) / (ref["std"] or 1))
        ood = float(np.mean((x < ref["p01"]) | (x > ref["p99"])))
        if abs(shift) > shift_t or ood > ood_t:
            status = "drift"
        elif abs(shift) > shift_t / 2 or ood > ood_t / 2:
            status = "moderate"
        else:
            status = "stable"
        features[f] = {
            "status": status,
            "n": int(len(x)),
            "mean_shift_std": round(shift, 3),
            "ood_share": round(ood, 3),
            "psi": round(psi(np.asarray(ref["proportions"]),
                             _proportions(x, np.asarray(ref["edges"], dtype=float))), 3),
            "mean_reference": ref["mean"],
            "mean_current": round(float(x.mean()), 4),
        }
    drifted = sorted(f for f, v in features.items() if v["status"] == "drift")
    n_eval = sum(v["status"] != "no_data" for v in features.values())
    enough = len(current) >= s["min_samples"]
    return {
        "checked_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "n_current": int(len(current)),
        "n_reference": profile.get("n_reference"),
        "enough_data": enough,
        "drifted_features": len(drifted),
        "drifted": drifted,
        "evaluated_features": n_eval,
        "drift_share": round(len(drifted) / n_eval, 3) if n_eval else 0.0,
        "drift_detected": bool(enough and len(drifted) >= s["min_drifted_features"]),
        "max_abs_shift": max((abs(v["mean_shift_std"]) for v in features.values()
                              if v["mean_shift_std"] is not None), default=None),
        "settings": s,
        "features": features,
    }


RECENT_QUALITY_SQL = """
    SELECT m.values FROM measurements m
    JOIN stations s USING (station_id)
    WHERE s.station_type = 'quality'
    ORDER BY m.ts DESC
    LIMIT :window
"""


def recent_quality_frame(conn, window: int, features: list[str]) -> pd.DataFrame:
    """Dernières mesures des stations qualité (colonne JSONB values) en DataFrame."""
    from sqlalchemy import text

    rows = conn.execute(text(RECENT_QUALITY_SQL), {"window": window}).scalars().all()
    return pd.DataFrame([{f: r.get(f) for f in features} for r in rows], columns=features,
                        dtype=float)
