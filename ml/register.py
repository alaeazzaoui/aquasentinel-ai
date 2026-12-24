"""Étape DVC `register` : inscrit le meilleur modèle dans le MLflow Model Registry
et décide de sa promotion.

- Chaque nouveau modèle devient une version de `water-potability` avec l'alias `candidate`.
- Il reçoit l'alias `production` seulement s'il respecte les règles de `params.yaml` :
  ROC AUC >= min_roc_auc ET meilleur que la version en production (+ min_improvement).
- Sinon la version en production reste inchangée (pas de remplacement automatique).
"""
import json
import os
from datetime import datetime, timezone

import mlflow
import pandas as pd
from mlflow import MlflowClient
from mlflow.exceptions import MlflowException

from ml.common import FEATURES, ROOT, load_params

PROD, CANDIDATE = "production", "candidate"


def main() -> None:
    params = load_params()
    rp = params["register"]
    name = rp["model_name"]

    mlflow.set_tracking_uri(
        os.getenv("MLFLOW_TRACKING_URI", f"sqlite:///{(ROOT / 'mlflow.db').as_posix()}")
    )
    client = MlflowClient()

    with open(ROOT / "reports" / "model_comparison.json", encoding="utf-8") as f:
        comparison = json.load(f)
    approach = comparison["best_deployable"]
    run_id = comparison["best_deployable_run_id"]
    cand_metrics = comparison["models"][approach]
    cand_auc = cand_metrics["roc_auc"]

    # 1) Inscription (une seule version par run)
    existing = client.search_model_versions(f"name='{name}' and run_id='{run_id}'")
    if existing:
        version = existing[0]
        print(f"Run déjà inscrit : version {version.version}")
    else:
        version = mlflow.register_model(f"runs:/{run_id}/model", name)
    v = str(version.version)

    run = client.get_run(run_id)
    for key, value in {
        "approach": approach,
        "roc_auc": cand_auc,
        "f1": cand_metrics["f1"],
        "recall": cand_metrics["recall"],
        "threshold": cand_metrics.get("threshold", 0.5),
        "data_version": run.data.tags.get("data_version", "unknown"),
    }.items():
        client.set_model_version_tag(name, v, key, str(value))
    client.set_registered_model_alias(name, CANDIDATE, v)

    # 2) Comparaison avec la version en production
    try:
        prod = client.get_model_version_by_alias(name, PROD)
        prod_auc = float(prod.tags.get("roc_auc", "nan"))
        prod_version = prod.version
    except MlflowException:
        prod, prod_auc, prod_version = None, None, None

    if cand_auc < rp["min_roc_auc"]:
        promoted, reason = False, f"ROC AUC {cand_auc} < seuil minimal {rp['min_roc_auc']}"
    elif prod is None:
        promoted, reason = True, "aucune version en production"
    elif prod_version == v:
        promoted, reason = True, "déjà en production"
    elif cand_auc >= prod_auc + rp["min_improvement"]:
        promoted, reason = True, f"ROC AUC {cand_auc} >= production v{prod_version} ({prod_auc})"
    else:
        promoted, reason = False, f"ROC AUC {cand_auc} < production v{prod_version} ({prod_auc})"

    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    client.set_model_version_tag(name, v, "decision", "promoted" if promoted else "rejected")
    client.set_model_version_tag(name, v, "decision_reason", reason)
    if promoted:
        client.set_registered_model_alias(name, PROD, v)
        client.set_model_version_tag(name, v, "promoted_at", now)

    # 3) Vérification : le modèle en production se charge et prédit
    model = mlflow.pyfunc.load_model(f"models:/{name}@{PROD}")
    sample = pd.read_csv(ROOT / "data" / "processed" / "test.csv")[FEATURES].head(3)
    preds = model.predict(sample)

    current = client.get_model_version_by_alias(name, PROD)
    summary = {
        "model_name": name,
        "candidate_version": int(v),
        "candidate_approach": approach,
        "candidate_roc_auc": cand_auc,
        "previous_production_version": int(prod_version) if prod_version else None,
        "promoted": promoted,
        "reason": reason,
        "production_version": int(current.version),
        "production_roc_auc": float(current.tags.get("roc_auc", "nan")),
        "decided_at": now,
    }
    with open(ROOT / "reports" / "registry.json", "w", encoding="utf-8", newline="\n") as f:
        json.dump(summary, f, indent=2)
    print(json.dumps(summary, indent=2, ensure_ascii=False))
    print("Test de chargement models:/%s@%s -> %s" % (name, PROD, list(preds)[:3]))


if __name__ == "__main__":
    main()
