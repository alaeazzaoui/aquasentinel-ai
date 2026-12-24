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

- Valeurs manquantes : ph (15 %), Sulfate (24 %), Trihalomethanes (5 %) → widget Impute
  (moyenne dans Orange, médiane dans le pipeline Python).
- Distributions : les 9 variables sont proches de lois normales unimodales et se recouvrent
  presque entièrement entre eaux potables et non potables (captures `03_distributions_*`).
- Corrélations (Pearson, valeurs imputées) : toutes très faibles, |r| ≤ 0,15
  (la plus forte : Solids–Sulfate, −0,150) ; aucune redondance à éliminer.
- Séparation des classes (Scatter Plot ph × Sulfate) : les deux classes forment un même nuage ;
  les eaux potables sont un peu plus dispersées aux extrêmes, mais aucune frontière simple
  n'apparaît → un modèle linéaire n'a rien à exploiter.

## Variables les plus importantes (Rank)

Information Gain Ratio et Gini Decrease, après imputation :

| Rang | Variable | Gain ratio | Gini |
|---|---|---|---|
| 1 | ph | 0,002 | 0,002 |
| 2 | Sulfate | 0,002 | 0,002 |
| 3 | Chloramines | 0,001 | 0,001 |
| 4 | Hardness | 0,001 | 0,001 |
| 5 | Solids | 0,001 | 0,001 |

Tous les scores sont proches de zéro : aucune variable n'est discriminante seule. Le signal
vient des interactions entre variables, d'où l'avantage des arbres et du boosting.

## Conclusion

Meilleur modèle Orange : **Gradient Boosting, AUC 0,647** (CV 5 plis). C'est la référence à
battre à l'étape 4 : baseline Random Forest 0,675, H2O 0,677 et FLAML jusqu'à 0,693 sur le jeu
de test (voir [automl.md](automl.md)). Les gains restent modestes : le dataset est difficile.
