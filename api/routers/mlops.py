from __future__ import annotations

import json
from pathlib import Path

import mlflow
from fastapi import APIRouter, Query
from mlflow import MlflowClient
from mlflow.exceptions import MlflowException

from api.deps import get_engine, get_model
from ingestion import config
from ingestion.drift import compute_drift, recent_quality_frame

router = APIRouter(prefix="/api/v1/mlops", tags=["MLOps"])
ROOT = Path(__file__).resolve().parents[2]


def _read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def _version_info(client: MlflowClient, alias: str) -> dict | None:
    try:
        mv = client.get_model_version_by_alias(config.MODEL_NAME, alias)
    except MlflowException:
        return None
    run = client.get_run(mv.run_id)
    metrics = {k: round(v, 4) for k, v in run.data.metrics.items()}
    # métriques de test au seuil servi (tags posés par ml/export_model.py)
    for k in ("accuracy", "precision", "recall", "f1"):
        if f"test_{k}" in mv.tags:
            metrics[k] = float(mv.tags[f"test_{k}"])
    return {
        "version": mv.version,
        "alias": alias,
        "approach": mv.tags.get("approach"),
        "decision": mv.tags.get("decision"),
        "decision_reason": mv.tags.get("decision_reason"),
        "data_version": mv.tags.get("data_version"),
        "registered_at": mv.creation_timestamp,
        "promoted_at": mv.tags.get("promoted_at"),
        "run_id": mv.run_id,
        "threshold": float(mv.tags["threshold"]) if "threshold" in mv.tags else None,
        "metrics": metrics,
    }


@router.get("/status", summary="Statut synthétique du modèle et du pipeline")
def status():
    model = get_model()
    out = {
        "model_name": config.MODEL_NAME,
        "serving": {"version": model.version, "loaded": model.model is not None},
        "production": None,
        "candidate": None,
        "versions": [],
        "experiments": [],
        "comparison": _read_json(ROOT / "reports" / "model_comparison.json"),
        "last_registry_decision": _read_json(ROOT / "reports" / "registry.json"),
        "test_metrics": _read_json(ROOT / "reports" / "metrics.json"),
        "registry_available": True,
    }
    try:
        mlflow.set_tracking_uri(config.MLFLOW_TRACKING_URI)
        client = MlflowClient()
        out["production"] = _version_info(client, "production")
        out["candidate"] = _version_info(client, "candidate")
        out["versions"] = sorted(
            ({"version": v.version, "approach": v.tags.get("approach"),
              "roc_auc": v.tags.get("roc_auc"), "decision": v.tags.get("decision"),
              "created_at": v.creation_timestamp}
             for v in client.search_model_versions(f"name='{config.MODEL_NAME}'")),
            key=lambda v: -int(v["version"]))
        exp = client.get_experiment_by_name("aquasentinel-water-potability")
        if exp:
            runs = client.search_runs([exp.experiment_id], order_by=["start_time DESC"],
                                      max_results=15)
            out["experiments"] = [
                {"run_id": r.info.run_id, "run_name": r.info.run_name, "status": r.info.status,
                 "start_time": r.info.start_time,
                 "metrics": {k: round(v, 4) for k, v in r.data.metrics.items()}}
                for r in runs]
    except Exception as exc:     # registre injoignable : l'API répond quand même
        out["registry_available"] = False
        out["registry_error"] = str(exc)[:300]
    if out["production"] is None:
        out["production"] = _bundle_info()
    return out


def _bundle_info() -> dict | None:
    """Version servie depuis le paquet exporté (conteneurs sans registre MLflow)."""
    info = _read_json(ROOT / "models" / "serving" / "model_info.json")
    if not info:
        return None
    return {
        "version": info.get("version"), "alias": "production", "approach": info.get("approach"),
        "decision": "exported", "decision_reason": info.get("decision_reason"),
        "data_version": info.get("data_version"), "registered_at": None,
        "promoted_at": info.get("exported_at"), "run_id": info.get("run_id"),
        "threshold": info.get("threshold"),
        "metrics": info.get("metrics", {}),
    }


@router.get("/drift", summary="Dérive des données : mesures récentes vs entraînement")
def drift(window: int | None = Query(None, ge=50, le=10_000,
                                     description="mesures récentes (défaut : profil)")):
    """Calcul en direct sur les dernières mesures des stations qualité, plus l'historique
    des réentraînements (ml/retrain.py)."""
    out = {"available": False, "live": None,
           "last_check": _read_json(ROOT / "reports" / "drift.json"),
           "retrain_history": (_read_json(ROOT / "reports" / "retrain_history.json") or [])[:10]}
    profile = _read_json(ROOT / "models" / "serving" / "reference_profile.json")
    if not profile:
        out["error"] = "profil de référence absent (dvc repro export)"
        return out
    settings = profile.get("settings", {})
    window = window or settings.get("window", 500)
    profile["settings"] = {**settings, "window": window}
    try:
        with get_engine().connect() as conn:
            current = recent_quality_frame(conn, window, list(profile["features"]))
    except Exception as exc:     # base injoignable : on renvoie le dernier contrôle
        out["error"] = f"base indisponible : {exc.__class__.__name__}"
        return out
    out["available"] = True
    out["live"] = compute_drift(profile, current)
    return out
