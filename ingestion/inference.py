"""Chargement du modèle de potabilité en production et prédiction."""
from __future__ import annotations

import logging
import time
from pathlib import Path

import mlflow
import pandas as pd
from mlflow import MlflowClient

from ingestion import config
from ingestion.processing import QUALITY_FEATURES

log = logging.getLogger("inference")
ROOT = Path(__file__).resolve().parents[1]


class PotabilityModel:
    """Charge models:/<nom>@production depuis le registre MLflow.

    Repli : models/model.joblib (version « local ») si le registre est injoignable.
    Le modèle est rechargé périodiquement : une nouvelle promotion est prise en compte
    sans redémarrer le consommateur.
    """

    def __init__(self, reload_every_s: int = 300):
        self.reload_every_s = reload_every_s
        self.model = None
        self.name, self.version = config.MODEL_NAME, None
        self._loaded_at = 0.0
        self.load()

    def load(self) -> None:
        self._loaded_at = time.monotonic()
        try:
            mlflow.set_tracking_uri(config.MLFLOW_TRACKING_URI)
            mv = MlflowClient().get_model_version_by_alias(config.MODEL_NAME, config.MODEL_ALIAS)
            if mv.version == self.version and self.model is not None:
                return
            self.model = mlflow.sklearn.load_model(
                f"models:/{config.MODEL_NAME}@{config.MODEL_ALIAS}")
            self.version = str(mv.version)
            log.info("Modèle chargé : %s v%s (%s)", self.name, self.version, config.MODEL_ALIAS)
        except Exception as exc:  # registre absent / injoignable
            if self.model is None:
                import joblib

                self.model = joblib.load(ROOT / "models" / "model.joblib")
                self.version = "local"
                log.warning("Registre MLflow indisponible (%s) : modèle local utilisé", exc)

    def predict(self, values: dict) -> float | None:
        """Probabilité de potabilité, ou None si trop de paramètres manquent."""
        if time.monotonic() - self._loaded_at > self.reload_every_s:
            self.load()
        present = sum(values.get(k) is not None for k in QUALITY_FEATURES)
        if present < len(QUALITY_FEATURES) // 2:
            return None
        row = pd.DataFrame([[values.get(k) for k in QUALITY_FEATURES]],
                           columns=QUALITY_FEATURES, dtype=float)
        return float(self.model.predict_proba(row)[0, 1])
