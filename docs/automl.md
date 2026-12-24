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
| flaml | 0.674 – 0.693 | 0.32 – 0.42 | 0.20 – 0.30 | 0.666 – 0.674 |
| h2o | **0.677** | 0.425 | 0.309 | **0.674** |

- Le meilleur modèle déployable (critère ROC AUC) change d'un run à l'autre entre baseline et
  FLAML : FLAML cherche pendant un temps limité, ses résultats varient. Les écarts sont faibles
  (≈ 0,02 d'AUC) : le dataset est difficile.
- Le Recall est faible au seuil 0,5 : le seuil de décision est donc réglé (F1 maximal sur
  des prédictions out-of-fold du train). FLAML v2 : seuil 0,35 → F1 0,598, rappel 0,785 sur
  le test (contre 0,318 et 0,199 à 0,5).

## Étape 5 — Registre MLflow et promotion

Étape DVC `register` (`ml/register.py`) :

1. Le meilleur modèle déployable devient une version de `water-potability` (alias `candidate`),
   avec ses tags : approche, roc_auc, f1, recall, data_version (hash DVC).
2. Règle de promotion (`params.yaml > register`) : alias `production` seulement si
   ROC AUC ≥ `min_roc_auc` (0,65) **et** ROC AUC ≥ celle de la production + `min_improvement`.
3. Sinon la production ne change pas ; la version est marquée `decision=rejected` avec la raison.
4. Le modèle `models:/water-potability@production` est rechargé et testé ; décision dans
   `reports/registry.json`.

L'API (étape 7) chargera toujours `models:/water-potability@production`.

## Notes techniques

- H2O ≥ 3.48 exige une licence commerciale : la version open source 3.46.0.12 est épinglée.
- Les modèles sont journalisés au format cloudpickle (le format skops par défaut de MLflow 3
  refuse les objets FLAML/LightGBM).

## Interface MLflow

```powershell
mlflow ui --backend-store-uri sqlite:///mlflow.db --port 5000
```
puis ouvrir http://localhost:5000.
