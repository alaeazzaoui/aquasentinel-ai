"""Étape DVC `evaluate` : évalue le modèle sur le jeu de test et écrit métriques + courbes."""
import json

import joblib
import pandas as pd
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    confusion_matrix,
    f1_score,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)

from ml.common import FEATURES, ROOT, load_params


def main() -> None:
    params = load_params()
    target = params["data"]["target"]
    test = pd.read_csv(ROOT / "data" / "processed" / "test.csv")
    model = joblib.load(ROOT / "models" / "model.joblib")
    # seuil réglé à l'entraînement (out-of-fold), sinon valeur de params.yaml
    threshold = getattr(model, "decision_threshold_", params["evaluate"]["threshold"])

    y_true = test[target]
    y_proba = model.predict_proba(test[FEATURES])[:, 1]
    y_pred = (y_proba >= threshold).astype(int)

    metrics = {
        "accuracy": accuracy_score(y_true, y_pred),
        "precision": precision_score(y_true, y_pred, zero_division=0),
        "recall": recall_score(y_true, y_pred),
        "f1": f1_score(y_true, y_pred),
        "roc_auc": roc_auc_score(y_true, y_proba),
        "pr_auc": average_precision_score(y_true, y_proba),
    }
    metrics = {k: round(float(v), 4) for k, v in metrics.items()}
    metrics["threshold"] = float(threshold)

    out = ROOT / "reports"
    out.mkdir(exist_ok=True)
    with open(out / "metrics.json", "w", encoding="utf-8", newline="\n") as f:
        json.dump(metrics, f, indent=2)

    # Courbes au format attendu par `dvc plots`
    csv = {"index": False, "lineterminator": "\n"}  # LF : hash DVC identiques Windows/Linux
    fpr, tpr, _ = roc_curve(y_true, y_proba)
    pd.DataFrame({"fpr": fpr, "tpr": tpr}).to_csv(out / "roc.csv", **csv)
    prec, rec, _ = precision_recall_curve(y_true, y_proba)
    pd.DataFrame({"recall": rec, "precision": prec}).to_csv(out / "pr.csv", **csv)
    pd.DataFrame({"actual": y_true, "predicted": y_pred}).to_csv(out / "predictions.csv", **csv)

    cm = confusion_matrix(y_true, y_pred)
    print("Matrice de confusion [[TN FP] [FN TP]] :", cm.tolist())
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()
