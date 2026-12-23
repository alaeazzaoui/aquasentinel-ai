# Dataset — Water Potability

- **Source :** [Kaggle — adityakadiwal/water-potability](https://www.kaggle.com/datasets/adityakadiwal/water-potability)
- **Fichier :** `data/raw/water_potability.csv` (versionné avec DVC, jamais avec Git)
- **Taille :** 3 276 échantillons × 10 colonnes
- **Tâche :** classification binaire — prédire `Potability` (1 = potable, 0 = non potable)

## Colonnes

| Colonne | Description | Unité indicative | Valeurs manquantes |
|---|---|---|---|
| `ph` | Acidité / alcalinité | pH (0–14) | 491 (15,0 %) |
| `Hardness` | Dureté (calcium, magnésium) | mg/L | 0 |
| `Solids` | Solides dissous totaux (TDS) | ppm | 0 |
| `Chloramines` | Chloramines | ppm | 0 |
| `Sulfate` | Sulfates | mg/L | 781 (23,8 %) |
| `Conductivity` | Conductivité électrique | µS/cm | 0 |
| `Organic_carbon` | Carbone organique total | ppm | 0 |
| `Trihalomethanes` | Trihalométhanes | µg/L | 162 (4,9 %) |
| `Turbidity` | Turbidité | NTU | 0 |
| `Potability` | Cible : 1 = potable, 0 = non potable | — | 0 |

## Répartition de la cible

| Classe | Nombre | Part |
|---|---|---|
| 0 — non potable | 1 998 | 61,0 % |
| 1 — potable | 1 278 | 39,0 % |

Le jeu est **déséquilibré** : on suivra donc F1, Recall et PR-AUC en plus de l'accuracy.

## Points d'attention

- Les valeurs manquantes demandent une imputation (médiane par défaut, à comparer dans Orange).
- Les stations IoT simulées génèrent **les mêmes 9 paramètres**, ce qui permet d'appliquer le modèle au flux en direct.
- Les étiquettes viennent d'un jeu public et ne sont pas des normes réglementaires : les prédictions
  restent des signaux à vérifier, **pas un diagnostic officiel de potabilité**.

## Organisation des données

```
data/raw/         données brutes, jamais modifiées (DVC)
data/processed/   données nettoyées + découpage train/test (générées par le pipeline DVC)
```
