"""Étape DVC `export` : produit un paquet de service autonome pour les conteneurs.

Le registre MLflow local (SQLite + mlruns/) stocke des chemins absolus Windows, illisibles
depuis un conteneur Linux. On exporte donc la version `@production` dans :

- models/serving/model.joblib : le modèle (pipeline scikit-learn) ;
- models/serving/model_info.json : nom, version, approche, métriques, version des données,
  seuil de décision ;
- models/serving/reference_profile.json : profil des données d'entraînement pour la
  détection de dérive (ingestion/drift.py).

Seuil de décision : si le modèle en production n'en porte pas (versions antérieures au
réglage), il est calibré ici sur des prédictions out-of-fold du jeu d'entraînement
(F1 maximal), sans réentraîner le modèle servi ni regarder le jeu de test.

Les métriques de classement (exactitude, précision, rappel, F1) sont recalculées sur le
jeu de test au seuil servi : celles du run MLflow d'une version antérieure au réglage
correspondent au seuil 0,5. Elles sont écrites dans model_info.json et en tags `test_*`
de la version du registre (lus par l'API).

Les images Docker / Kubernetes chargent ce paquet (MODEL_SOURCE=bundle).
"""
import json
import os
from datetime import datetime, timezone

import joblib
import mlflow
import pandas as pd
from mlflow import MlflowClient
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score

from ingestion.drift import build_profile
from ml.common import FEATURES, ROOT, load_params
from ml.train import tune_threshold

OUT = ROOT / "models" / "serving"


def ensure_threshold(model, params: dict) -> dict:
    """Garantit un seuil de décision sur le modèle servi (calibré si absent)."""
    thr = getattr(model, "decision_threshold_", None)
    if thr is not None:
        return {"threshold": float(thr), "threshold_source": "train"}
    if not params["train"].get("tune_threshold", True):
        model.decision_threshold_ = float(params["evaluate"]["threshold"])
        return {"threshold": model.decision_threshold_, "threshold_source": "params"}
    train = pd.read_csv(ROOT / "data" / "processed" / "train.csv")
    target = params["data"]["target"]
    thr, cv_f1 = tune_threshold(model, train[FEATURES], train[target],
                                params["train"]["random_state"])
    model.decision_threshold_ = thr
    print(f"Seuil calibré à l'export : {thr} (F1 out-of-fold {cv_f1})")
    return {"threshold": thr, "threshold_source": "export", "threshold_cv_f1": cv_f1}


def threshold_metrics(model, params: dict) -> dict:
    """Métriques de classement sur le jeu de test au seuil servi par le modèle."""
    test = pd.read_csv(ROOT / "data" / "processed" / "test.csv")
    y_true = test[params["data"]["target"]]
    y_pred = (model.predict_proba(test[FEATURES])[:, 1] >= model.decision_threshold_).astype(int)
    return {
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "precision": round(float(precision_score(y_true, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, y_pred)), 4),
        "f1": round(float(f1_score(y_true, y_pred)), 4),
    }


def main() -> None:
    params = load_params()
    name = params["register"]["model_name"]
    OUT.mkdir(parents=True, exist_ok=True)
    mlflow.set_tracking_uri(
        os.getenv("MLFLOW_TRACKING_URI", f"sqlite:///{(ROOT / 'mlflow.db').as_posix()}")
    )
    info = {"model_name": name, "alias": "production",
            "exported_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    try:
        client = MlflowClient()
        mv = client.get_model_version_by_alias(name, "production")
        model = mlflow.sklearn.load_model(f"models:/{name}@production")
        info.update(ensure_threshold(model, params))
        joblib.dump(model, OUT / "model.joblib")
        client.set_model_version_tag(name, mv.version, "threshold", str(info["threshold"]))
        at_thr = threshold_metrics(model, params)
        for k, v in at_thr.items():
            client.set_model_version_tag(name, mv.version, f"test_{k}", str(v))
        run = client.get_run(mv.run_id)
        info.update({
            "version": str(mv.version),
            "approach": mv.tags.get("approach"),
            "run_id": mv.run_id,
            "data_version": mv.tags.get("data_version"),
            "decision_reason": mv.tags.get("decision_reason"),
            "metrics": {**{k: round(v, 4) for k, v in run.data.metrics.items()}, **at_thr},
            "metrics_threshold": info["threshold"],
            "source": "mlflow-registry",
        })
    except Exception as exc:  # registre absent : on sert le dernier modèle entraîné
        model = joblib.load(ROOT / "models" / "model.joblib")
        info.update(ensure_threshold(model, params))
        joblib.dump(model, OUT / "model.joblib")
        source = f"models/model.joblib ({exc.__class__.__name__})"
        info.update({"version": "local", "source": source,
                     "metrics": threshold_metrics(model, params),
                     "metrics_threshold": info["threshold"]})

    with open(OUT / "model_info.json", "w", encoding="utf-8", newline="\n") as f:
        json.dump(info, f, indent=2, ensure_ascii=False)
        f.write("\n")

    train = pd.read_csv(ROOT / "data" / "processed" / "train.csv")
    profile = build_profile(train, FEATURES, params.get("drift"))
    with open(OUT / "reference_profile.json", "w", encoding="utf-8", newline="\n") as f:
        json.dump(profile, f, indent=2)
        f.write("\n")
    print(f"Paquet de service : {info['model_name']} v{info['version']} -> {OUT}")


if __name__ == "__main__":
    main()
