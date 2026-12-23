# Étape 4 — Entraînement, AutoML et suivi MLflow

Commande : `dvc repro` (étape `train` puis `evaluate`). Paramètres dans `params.yaml`.

| Approche | Outil | Rôle |
|---|---|---|
| baseline | scikit-learn (imputation → standardisation → Random Forest) | Référence |
| flaml | FLAML AutoML (lgbm, xgboost, rf, extra_tree, lrl1 ; CV 5 plis ; 120 s) | AutoML léger, déployable |
| h2o | H2O AutoML 3.46.0.12 (20 modèles max ; CV 5 plis ; 180 s) | AutoML de comparaison (JVM) |

Chaque approche = un run MLflow (expérience `aquasentinel-water-potability`) avec paramètres,
métriques de test, modèle enregistré et tag `data_version` (hash DVC du dataset).

## Résultats sur le jeu de test (656 lignes)

| Approche | ROC AUC | F1 | Recall | Accuracy |
|---|---|---|---|---|
| Orange — Gradient Boosting (CV) | 0.648 | — | — | 0.655 |
| baseline | 0.675 | **0.514** | **0.473** | 0.651 |
| flaml | **0.693** | 0.318 | 0.199 | 0.666 |
| h2o | 0.677 | 0.425 | 0.309 | **0.674** |

- Meilleur modèle déployable (critère ROC AUC) : **FLAML** → `models/model.joblib`.
- Les résultats FLAML varient légèrement d'un run à l'autre (recherche limitée dans le temps).
- Le Recall de FLAML est faible au seuil 0,5 : le seuil de décision pourra être ajusté.

## Notes techniques

- H2O ≥ 3.48 exige une licence commerciale : la version open source 3.46.0.12 est épinglée.
- Les modèles sont journalisés au format cloudpickle (le format skops par défaut de MLflow 3
  refuse les objets FLAML/LightGBM).

## Interface MLflow

```powershell
mlflow ui --backend-store-uri sqlite:///mlflow.db --port 5000
```
puis ouvrir http://localhost:5000.
