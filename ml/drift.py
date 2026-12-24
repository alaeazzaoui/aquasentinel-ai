"""Contrôle de dérive des données : mesures récentes du réseau IoT vs données d'entraînement.

    python -m ml.drift                      # dernières mesures des stations qualité (PostgreSQL)
    python -m ml.drift --csv fichier.csv    # échantillon hors ligne (mêmes colonnes)
    python -m ml.drift --window 1000

Écrit reports/drift.json et journalise le contrôle dans l'expérience MLflow
« aquasentinel-drift » (décalage de moyenne, part hors domaine et PSI par variable).
Code retour : 0 sans dérive, 2 si une dérive est détectée (exploitable par un ordonnanceur).
"""
from __future__ import annotations

import argparse
import json
import os
import sys

import mlflow
import pandas as pd

from ingestion.drift import build_profile, compute_drift, recent_quality_frame
from ml.common import FEATURES, ROOT, load_params

PROFILE = ROOT / "models" / "serving" / "reference_profile.json"
REPORT = ROOT / "reports" / "drift.json"
EXPERIMENT = "aquasentinel-drift"


def load_profile(settings: dict) -> dict:
    if PROFILE.exists():
        return json.loads(PROFILE.read_text(encoding="utf-8"))
    train = pd.read_csv(ROOT / "data" / "processed" / "train.csv")
    return build_profile(train, FEATURES, settings)


def load_current(window: int, csv: str | None) -> tuple[pd.DataFrame, str]:
    if csv:
        return pd.read_csv(csv).tail(window), f"csv:{csv}"
    from sqlalchemy import create_engine

    from ingestion import config

    with create_engine(config.DATABASE_URL).connect() as conn:
        return recent_quality_frame(conn, window, FEATURES), "postgres"


def log_to_mlflow(report: dict) -> None:
    mlflow.set_tracking_uri(
        os.getenv("MLFLOW_TRACKING_URI", f"sqlite:///{(ROOT / 'mlflow.db').as_posix()}")
    )
    mlflow.set_experiment(EXPERIMENT)
    with mlflow.start_run(run_name="drift-check"):
        mlflow.set_tags({"source": report["source"],
                         "drift_detected": str(report["drift_detected"]).lower()})
        st = report["settings"]
        mlflow.log_params({k: st[k] for k in ("window", "mean_shift_threshold", "ood_threshold",
                                              "min_drifted_features")})
        mlflow.log_metrics({"drift_share": report["drift_share"],
                            "drifted_features": report["drifted_features"],
                            "n_current": report["n_current"]})
        for f, v in report["features"].items():
            if v["n"]:
                mlflow.log_metrics({f"shift_{f}": v["mean_shift_std"], f"ood_{f}": v["ood_share"],
                                    f"psi_{f}": v["psi"]})
        mlflow.log_dict(report, "drift.json")


def run(window: int | None = None, csv: str | None = None, log: bool = True) -> dict:
    settings = load_params().get("drift", {})
    profile = load_profile(settings)
    window = window or settings.get("window", 500)
    profile["settings"] = {**profile.get("settings", {}), **settings, "window": window}
    current, source = load_current(window, csv)
    report = {**compute_drift(profile, current), "source": source}
    REPORT.parent.mkdir(exist_ok=True)
    with open(REPORT, "w", encoding="utf-8", newline="\n") as f:
        json.dump(report, f, indent=2, ensure_ascii=False)
        f.write("\n")
    if log:
        log_to_mlflow(report)
    return report


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--window", type=int, help="nombre de mesures récentes (défaut : params)")
    p.add_argument("--csv", help="échantillon hors ligne au lieu de PostgreSQL")
    p.add_argument("--no-mlflow", action="store_true")
    args = p.parse_args()
    r = run(args.window, args.csv, log=not args.no_mlflow)
    print(f"Dérive : {'OUI' if r['drift_detected'] else 'non'} - "
          f"{r['drifted_features']}/{r['evaluated_features']} variables en dérive, "
          f"{r['n_current']} mesures ({r['source']})")
    for f, v in sorted(r["features"].items(), key=lambda kv: -abs(kv[1]["mean_shift_std"] or 0)):
        print(f"  {f:<16} décalage={v['mean_shift_std']}σ  hors domaine={v['ood_share']}  "
              f"PSI={v['psi']}  {v['status']}")
    sys.exit(2 if r["drift_detected"] else 0)


if __name__ == "__main__":
    main()
