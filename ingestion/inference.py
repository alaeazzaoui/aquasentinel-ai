"""Chargement du modèle de potabilité en production et prédiction."""
from __future__ import annotations

import json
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
SERVING_DIR = ROOT / "models" / "serving"


class PotabilityModel:
    """Modèle de potabilité servi par l'API et le consommateur.

    Sources, dans l'ordre (MODEL_SOURCE=registry, par défaut) :
    1. models:/<nom>@production depuis le registre MLflow ;
    2. le paquet exporté models/serving/ (étape DVC `export`) ;
    3. models/model.joblib (dernier modèle entraîné, version « local »).
    Avec MODEL_SOURCE=bundle (conteneurs), seul le paquet exporté est utilisé.
    Sans aucun modèle, predict() renvoie None : le service reste disponible.
    Le modèle est rechargé périodiquement : une nouvelle promotion est prise en compte
    sans redémarrer.
    """

    def __init__(self, reload_every_s: int = 300):
        self.reload_every_s = reload_every_s
        self.model = None
        self.name, self.version = config.MODEL_NAME, None
        self.info: dict = {}
        self._tag_threshold: float | None = None   # tag `threshold` du registre (export)
        self._loaded_at = 0.0
        self.load()

    def _load_bundle(self) -> bool:
        path = SERVING_DIR / "model.joblib"
        if not path.exists():
            return False
        import joblib

        info_path = SERVING_DIR / "model_info.json"
        info = json.loads(info_path.read_text(encoding="utf-8")) if info_path.exists() else {}
        version = str(info.get("version", "bundle"))
        if version != self.version or self.model is None:
            self.model = joblib.load(path)
            self.version, self.info = version, info
            log.info("Modèle chargé depuis le paquet exporté : v%s", version)
        return True

    def load(self) -> None:
        self._loaded_at = time.monotonic()
        if config.MODEL_SOURCE == "bundle":
            if not self._load_bundle():
                log.error("Paquet %s introuvable : prédictions désactivées", SERVING_DIR)
            return
        try:
            mlflow.set_tracking_uri(config.MLFLOW_TRACKING_URI)
            mv = MlflowClient().get_model_version_by_alias(config.MODEL_NAME, config.MODEL_ALIAS)
            tag = mv.tags.get("threshold")
            self._tag_threshold = float(tag) if tag else None
            if str(mv.version) == self.version and self.model is not None:
                return
            self.model = mlflow.sklearn.load_model(
                f"models:/{config.MODEL_NAME}@{config.MODEL_ALIAS}")
            self.version = str(mv.version)
            log.info("Modèle chargé : %s v%s (%s)", self.name, self.version, config.MODEL_ALIAS)
        except Exception as exc:  # registre absent / injoignable
            if self.model is None and not self._load_bundle():
                local = ROOT / "models" / "model.joblib"
                if local.exists():
                    import joblib

                    self.model = joblib.load(local)
                    self.version = "local"
                    log.warning("Registre MLflow indisponible (%s) : modèle local utilisé", exc)
                else:
                    log.error("Aucun modèle disponible : prédictions désactivées")

    @property
    def threshold(self) -> float:
        """Seuil de décision : porté par le modèle (réglé à l'entraînement ou à l'export),
        sinon tag `threshold` de la version dans le registre, sinon 0,5."""
        thr = getattr(self.model, "decision_threshold_", None)
        if thr is None:
            thr = self._tag_threshold if self._tag_threshold is not None else 0.5
        return float(thr)

    def is_potable(self, proba: float | None) -> bool | None:
        return None if proba is None else proba >= self.threshold

    def predict(self, values: dict) -> float | None:
        """Probabilité de potabilité, ou None si trop de paramètres manquent."""
        if time.monotonic() - self._loaded_at > self.reload_every_s:
            self.load()
        if self.model is None:
            return None
        present = sum(values.get(k) is not None for k in QUALITY_FEATURES)
        if present < len(QUALITY_FEATURES) // 2:
            return None
        row = pd.DataFrame([[values.get(k) for k in QUALITY_FEATURES]],
                           columns=QUALITY_FEATURES, dtype=float)
        return float(self.model.predict_proba(row)[0, 1])
