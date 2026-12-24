"""Étape DVC `export` : produit un paquet de service autonome pour les conteneurs.

Le registre MLflow local (SQLite + mlruns/) stocke des chemins absolus Windows, illisibles
depuis un conteneur Linux. On exporte donc la version `@production` dans :

- models/serving/model.joblib : le modèle (pipeline scikit-learn) ;
- models/serving/model_info.json : nom, version, approche, métriques, version des données ;
- models/serving/reference_profile.json : profil des données d'entraînement pour la
  détection de dérive (ingestion/drift.py).

Les images Docker / Kubernetes chargent ce paquet (MODEL_SOURCE=bundle).
"""
import json
import os
import shutil
from datetime import datetime, timezone

import joblib
import mlflow
import pandas as pd
from mlflow import MlflowClient

from ingestion.drift import build_profile
from ml.common import FEATURES, ROOT, load_params

OUT = ROOT / "models" / "serving"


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
        joblib.dump(model, OUT / "model.joblib")
        run = client.get_run(mv.run_id)
        info.update({
            "version": str(mv.version),
            "approach": mv.tags.get("approach"),
            "run_id": mv.run_id,
            "data_version": mv.tags.get("data_version"),
            "decision_reason": mv.tags.get("decision_reason"),
            "metrics": {k: round(v, 4) for k, v in run.data.metrics.items()},
            "source": "mlflow-registry",
        })
    except Exception as exc:  # registre absent : on sert le dernier modèle entraîné
        shutil.copy(ROOT / "models" / "model.joblib", OUT / "model.joblib")
        source = f"models/model.joblib ({exc.__class__.__name__})"
        info.update({"version": "local", "source": source})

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
