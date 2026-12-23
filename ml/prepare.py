"""Étape DVC `prepare` : contrôle qualité des données brutes puis découpage train/test.

L'imputation des valeurs manquantes n'est PAS faite ici : elle est apprise dans le pipeline
du modèle (étape train) sur le seul jeu d'entraînement, pour éviter toute fuite de données.
"""
import json

import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split

from ml.common import FEATURES, ROOT, load_params

# Plages techniques plausibles (hypothèses de simulation, pas des normes réglementaires)
VALID_RANGES = {"ph": (0, 14)}


def main() -> None:
    params = load_params()
    target = params["data"]["target"]
    p = params["prepare"]

    df = pd.read_csv(ROOT / params["data"]["raw"])
    n_raw = len(df)

    # Schéma attendu
    missing_cols = set(FEATURES + [target]) - set(df.columns)
    if missing_cols:
        raise ValueError(f"Colonnes manquantes : {missing_cols}")
    df = df[FEATURES + [target]]

    # Doublons et cible manquante
    df = df.drop_duplicates()
    df = df.dropna(subset=[target])
    df[target] = df[target].astype(int)

    # Valeurs hors plage technique -> NaN (seront imputées)
    n_out_of_range = 0
    for col, (lo, hi) in VALID_RANGES.items():
        mask = (df[col] < lo) | (df[col] > hi)
        n_out_of_range += int(mask.sum())
        df.loc[mask, col] = np.nan

    train, test = train_test_split(
        df,
        test_size=p["test_size"],
        random_state=p["random_state"],
        stratify=df[target],
    )

    out = ROOT / "data" / "processed"
    out.mkdir(parents=True, exist_ok=True)
    train.to_csv(out / "train.csv", index=False, lineterminator="\n")
    test.to_csv(out / "test.csv", index=False, lineterminator="\n")

    report = {
        "rows_raw": n_raw,
        "rows_clean": len(df),
        "duplicates_removed": n_raw - len(df),
        "out_of_range_set_to_nan": n_out_of_range,
        "missing_values": {c: int(v) for c, v in df[FEATURES].isna().sum().items()},
        "train_rows": len(train),
        "test_rows": len(test),
        "train_positive_rate": round(float(train[target].mean()), 4),
        "test_positive_rate": round(float(test[target].mean()), 4),
    }
    with open(out / "data_report.json", "w", encoding="utf-8", newline="\n") as f:
        json.dump(report, f, indent=2)
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
