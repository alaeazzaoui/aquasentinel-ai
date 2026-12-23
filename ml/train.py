"""Étape DVC `train` : entraîne le modèle de référence (baseline).

Pipeline scikit-learn : imputation -> standardisation -> Random Forest.
Les modèles AutoML (FLAML, H2O) et le suivi MLflow sont ajoutés à l'étape 4.
"""
import joblib
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from ml.common import FEATURES, ROOT, load_params


def build_model(p: dict) -> Pipeline:
    return Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy=p["impute_strategy"])),
            ("scaler", StandardScaler()),
            (
                "model",
                RandomForestClassifier(
                    n_estimators=p["n_estimators"],
                    max_depth=p["max_depth"],
                    min_samples_leaf=p["min_samples_leaf"],
                    class_weight=p["class_weight"],
                    random_state=p["random_state"],
                    n_jobs=-1,
                ),
            ),
        ]
    )


def main() -> None:
    params = load_params()
    target = params["data"]["target"]

    train = pd.read_csv(ROOT / "data" / "processed" / "train.csv")
    model = build_model(params["train"])
    model.fit(train[FEATURES], train[target])

    out = ROOT / "models"
    out.mkdir(exist_ok=True)
    joblib.dump(model, out / "model.joblib")
    print("Modèle enregistré :", out / "model.joblib")


if __name__ == "__main__":
    main()
