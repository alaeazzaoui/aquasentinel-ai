# Étape 2 — Exploration et prototypage avec Orange

Objectif : explorer le dataset Water Potability sans code, comparer plusieurs modèles visuellement,
et garder une référence (baseline) à battre ensuite avec FLAML et H2O.

- Workflow Orange : `orange/water_potability.ows`
- Captures d'écran : `orange/screenshots/`

## Workflow

```
File ──► Data Table
  │──► Feature Statistics
  │──► Distributions
  │──► Correlations
  │──► Scatter Plot
  └──► Impute ──► Rank
           └──► Test & Score ◄── Logistic Regression, kNN, Tree, Random Forest,
                     │             Gradient Boosting, SVM, Naive Bayes
                     ├──► Confusion Matrix
                     └──► ROC Analysis
```

## Observations sur les données

> À compléter après l'exploration.

- Valeurs manquantes : ph (15 %), Sulfate (24 %), Trihalomethanes (5 %).
- Distributions : …
- Corrélations entre variables : …
- Séparation des classes (Scatter Plot) : …

## Comparaison des modèles (Test & Score, validation croisée stratifiée à 5 plis)

| Modèle | AUC | CA (accuracy) | F1 | Precision | Recall |
|---|---|---|---|---|---|
Valeurs obtenues avec le moteur Orange (même chaîne : Impute moyenne → CV stratifiée 5 plis),
F1/Precision/Recall calculés sur la classe 1 (potable). Les chiffres affichés dans l'interface
peuvent varier légèrement selon le tirage des plis.

| Modèle | AUC | CA (accuracy) | F1 | Precision | Recall |
|---|---|---|---|---|---|
| Logistic Regression | 0.504 | 0.610 | 0.002 | 0.333 | 0.001 |
| kNN | 0.515 | 0.559 | 0.345 | 0.410 | 0.298 |
| Tree | 0.560 | 0.598 | 0.484 | 0.485 | 0.483 |
| Random Forest | 0.618 | 0.637 | 0.406 | 0.561 | 0.318 |
| Gradient Boosting | **0.647** | 0.647 | 0.361 | 0.612 | 0.256 |
| SVM | 0.608 | **0.678** | 0.414 | **0.714** | 0.291 |
| Naive Bayes | 0.538 | 0.607 | 0.131 | 0.475 | 0.076 |

Lecture rapide : les modèles linéaires (Logistic Regression, Naive Bayes) ne séparent pas les
classes (AUC ≈ 0,5, ils prédisent presque toujours « non potable »). Les modèles non linéaires
font mieux ; meilleure AUC : Gradient Boosting (0,647), meilleure accuracy : SVM (0,678).
Le Recall reste faible partout : beaucoup d'eaux potables sont manquées → objectif pour l'AutoML.

## Variables les plus importantes (Rank)

| Rang | Variable | Score |
|---|---|---|
| 1 | | |
| 2 | | |
| 3 | | |

## Conclusion

> Meilleur modèle Orange, score de référence à battre avec l'AutoML (FLAML, H2O) à l'étape 4.
