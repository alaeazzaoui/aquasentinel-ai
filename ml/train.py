"""Étape DVC `train` : entraîne et compare 3 approches, chacune tracée dans MLflow.

1. baseline : pipeline scikit-learn (imputation -> standardisation -> Random Forest)
2. flaml    : AutoML FLAML (recherche du meilleur modèle + hyperparamètres)
3. h2o      : H2O AutoML (leaderboard de modèles, dont ensembles empilés)

Seuil de décision : pour chaque modèle déployable, le seuil qui maximise le F1 est choisi
sur des prédictions out-of-fold du jeu d'entraînement (validation croisée, sans jamais
regarder le test). Il est attaché au modèle (attribut `decision_threshold_`) et voyage avec
lui : MLflow, registre, paquet de service, API.

Tous les modèles sont évalués sur le même jeu de test. Le meilleur modèle *déployable*
(baseline ou FLAML, sérialisables en scikit-learn sans JVM) est sauvegardé dans
models/model.joblib. H2O sert de point de comparaison (son service demande une JVM).
"""
import json
import os
import time

import joblib
import mlflow
import numpy as np
import pandas as pd
from mlflow.models import infer_signature
from sklearn.base import clone
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold, cross_val_predict
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from ml.common import FEATURES, ROOT, load_params

DEPLOYABLE = {"baseline", "flaml"}


def compute_metrics(y_true, y_proba, threshold: float) -> dict:
    y_pred = (np.asarray(y_proba) >= threshold).astype(int)
    m = {
        "accuracy": accuracy_score(y_true, y_pred),
        "precision": precision_score(y_true, y_pred, zero_division=0),
        "recall": recall_score(y_true, y_pred),
        "f1": f1_score(y_true, y_pred),
        "roc_auc": roc_auc_score(y_true, y_proba),
        "pr_auc": average_precision_score(y_true, y_proba),
    }
    return {k: round(float(v), 4) for k, v in m.items()}


def data_version() -> str:
    """Hash DVC du dataset brut : relie chaque run MLflow à la version exacte des données."""
    dvc_file = ROOT / "data" / "raw" / "water_potability.csv.dvc"
    if not dvc_file.exists():
        return "unknown"
    for line in dvc_file.read_text(encoding="utf-8").splitlines():
        if "md5:" in line:
            return line.split("md5:")[1].strip()
    return "unknown"


def tune_threshold(model, X, y, seed, grid=None) -> tuple[float, float]:
    """Seuil maximisant le F1 sur des prédictions out-of-fold (jeu d'entraînement seul).

    Pour FLAML, on re-valide la meilleure configuration trouvée (estimateur scikit-learn
    final) au lieu de relancer toute la recherche AutoML dans chaque pli.
    """
    if "automl" in model.named_steps:
        est = Pipeline([("imputer", clone(model.named_steps["imputer"])),
                        ("model", clone(model.named_steps["automl"].model.estimator))])
    else:
        est = clone(model)
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=seed)
    oof = cross_val_predict(est, X, y, cv=cv, method="predict_proba")[:, 1]
    grid = np.round(np.arange(0.20, 0.61, 0.01), 2) if grid is None else grid
    scores = [f1_score(y, (oof >= t).astype(int)) for t in grid]
    best = int(np.argmax(scores))
    return float(grid[best]), round(float(scores[best]), 4)


# --------------------------------------------------------------------------- modèles
def train_baseline(X, y, p, seed):
    model = Pipeline(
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
                    random_state=seed,
                    n_jobs=-1,
                ),
            ),
        ]
    )
    model.fit(X, y)
    params = {k: p[k] for k in ("n_estimators", "max_depth", "min_samples_leaf", "class_weight")}
    return model, params


def train_flaml(X, y, p, seed):
    from flaml import AutoML

    automl = AutoML()
    model = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
            ("automl", automl),
        ]
    )
    model.fit(
        X,
        y,
        automl__task="classification",
        automl__metric=p["metric"],
        automl__time_budget=p["time_budget"],
        automl__estimator_list=p["estimator_list"],
        automl__eval_method="cv",
        automl__n_splits=5,
        automl__seed=seed,
        automl__verbose=0,
        automl__mlflow_logging=False,  # le run MLflow est géré par ce script
    )
    params = {
        "time_budget": p["time_budget"],
        "best_estimator": automl.best_estimator,
        **{f"best_{k}": v for k, v in (automl.best_config or {}).items()},
    }
    return model, params


def run_h2o(train_df, test_df, target, p, seed, threshold):
    import h2o
    from h2o.automl import H2OAutoML

    h2o.init(nthreads=-1, max_mem_size=p["max_mem_size"], verbose=False)
    h2o.no_progress()
    try:
        tr = h2o.H2OFrame(train_df)
        te = h2o.H2OFrame(test_df)
        tr[target] = tr[target].asfactor()
        te[target] = te[target].asfactor()

        aml = H2OAutoML(
            max_runtime_secs=p["max_runtime_secs"],
            max_models=p["max_models"],
            exclude_algos=p["exclude_algos"],
            sort_metric="AUC",
            nfolds=5,
            seed=seed,
        )
        aml.train(x=FEATURES, y=target, training_frame=tr)

        proba = aml.leader.predict(te).as_data_frame(use_multi_thread=True)["p1"].to_numpy()
        metrics = compute_metrics(test_df[target], proba, threshold)
        leaderboard = aml.leaderboard.as_data_frame(use_multi_thread=True)

        out = ROOT / "models" / "h2o"
        out.mkdir(parents=True, exist_ok=True)
        model_path = h2o.save_model(aml.leader, path=str(out), force=True)
        params = {
            "max_runtime_secs": p["max_runtime_secs"],
            "max_models": p["max_models"],
            "leader": aml.leader.model_id,
            "n_models": len(leaderboard),
        }
        return metrics, params, leaderboard, model_path
    finally:
        h2o.cluster().shutdown()


# --------------------------------------------------------------------------- main
def main() -> None:
    params = load_params()
    target = params["data"]["target"]
    tp = params["train"]
    threshold = params["evaluate"]["threshold"]   # seuil par défaut (H2O, réglage désactivé)
    seed = tp["random_state"]

    train_df = pd.read_csv(ROOT / "data" / "processed" / "train.csv")
    test_df = pd.read_csv(ROOT / "data" / "processed" / "test.csv")
    X_train, y_train = train_df[FEATURES], train_df[target]
    X_test, y_test = test_df[FEATURES], test_df[target]

    mlflow.set_tracking_uri(
        os.getenv("MLFLOW_TRACKING_URI", f"sqlite:///{(ROOT / 'mlflow.db').as_posix()}")
    )
    mlflow.set_experiment(params["mlflow"]["experiment"])

    common_tags = {"data_version": data_version(), "dataset": "water_potability"}
    results, sk_models = {}, {}

    for name in tp["models"]:
        print(f"\n=== Entraînement : {name} ===")
        with mlflow.start_run(run_name=name, tags={**common_tags, "approach": name}) as run:
            t0 = time.time()
            if name == "h2o":
                metrics, run_params, leaderboard, model_path = run_h2o(
                    train_df, test_df, target, tp["h2o"], seed, threshold
                )
                lb_path = ROOT / "reports" / "h2o_leaderboard.csv"
                lb_path.parent.mkdir(exist_ok=True)
                leaderboard.to_csv(lb_path, index=False, lineterminator="\n")
                mlflow.log_artifact(str(lb_path))
                mlflow.log_artifacts(str(model_path).rsplit(os.sep, 1)[0], "h2o_model")
            else:
                if name == "baseline":
                    model, run_params = train_baseline(X_train, y_train, tp["baseline"], seed)
                elif name == "flaml":
                    model, run_params = train_flaml(X_train, y_train, tp["flaml"], seed)
                else:
                    raise ValueError(f"Modèle inconnu : {name}")
                thr, cv_f1 = threshold, None
                if tp.get("tune_threshold", True):
                    thr, cv_f1 = tune_threshold(model, X_train, y_train, seed)
                    print(f"Seuil de décision (F1 out-of-fold {cv_f1}) : {thr}")
                model.decision_threshold_ = thr
                run_params = {**run_params, "decision_threshold": thr}
                if cv_f1 is not None:
                    mlflow.log_metric("cv_f1_at_threshold", cv_f1)
                proba = model.predict_proba(X_test)[:, 1]
                metrics = compute_metrics(y_test, proba, thr)
                metrics["threshold"] = thr
                mlflow.sklearn.log_model(
                    model,
                    name="model",
                    signature=infer_signature(X_test, proba),
                    input_example=X_test.head(3),
                    # Modèle entraîné par nous-mêmes : cloudpickle gère aussi les
                    # objets FLAML/LightGBM que le format skops refuse par défaut.
                    serialization_format="cloudpickle",
                )
                sk_models[name] = model

            metrics["train_seconds"] = round(time.time() - t0, 1)
            mlflow.log_params(run_params)
            mlflow.log_metrics(metrics)
            results[name] = {"run_id": run.info.run_id, **metrics}
            print(json.dumps(metrics, indent=2))

    # Choix du meilleur modèle déployable (critère : ROC AUC sur le test)
    candidates = {k: v for k, v in results.items() if k in DEPLOYABLE}
    best = max(candidates, key=lambda k: candidates[k]["roc_auc"])
    overall = max(results, key=lambda k: results[k]["roc_auc"])

    out = ROOT / "models"
    out.mkdir(exist_ok=True)
    joblib.dump(sk_models[best], out / "model.joblib")

    summary = {
        "best_deployable": best,
        "best_deployable_run_id": results[best]["run_id"],
        "best_overall": overall,
        "models": results,
    }
    (ROOT / "reports").mkdir(exist_ok=True)
    with open(ROOT / "reports" / "model_comparison.json", "w", encoding="utf-8", newline="\n") as f:
        json.dump(summary, f, indent=2)

    print("\n=== Comparaison (test) ===")
    print(f"{'modèle':10} {'roc_auc':>8} {'f1':>6} {'recall':>7} {'accuracy':>9}")
    for k, v in results.items():
        print(f"{k:10} {v['roc_auc']:8.4f} {v['f1']:6.3f} {v['recall']:7.3f} {v['accuracy']:9.3f}")
    print(f"Meilleur déployable : {best} | meilleur global : {overall}")


if __name__ == "__main__":
    main()
