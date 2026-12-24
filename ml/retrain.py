"""Réentraînement déclenché par la dérive, avec comparaison et promotion contrôlée.

    python -m ml.retrain              # contrôle de dérive ; réentraîne seulement si dérive
    python -m ml.retrain --force      # réentraîne quoi qu'il arrive (démonstration)
    python -m ml.retrain --dry-run    # affiche la décision sans réentraîner

Pour aller plus vite en démonstration, retirer h2o de train.models dans params.yaml
(DVC trace ce changement : le modèle reste reproductible).

Étapes :
1. ml.drift : mesures récentes du réseau vs données d'entraînement ;
2. si dérive (ou --force) : `dvc repro --force` rejoue prepare → train (baseline,
   FLAML, H2O) → evaluate → register → export, sur la dernière version étiquetée des données ;
3. ml.register applique la règle de promotion : le candidat ne devient `@production` que
   s'il dépasse le seuil minimal ET la version en production (sinon alias `@candidate`) ;
4. l'issue est ajoutée à reports/retrain_history.json (affichée par l'API et le dashboard).

Les services rechargent le modèle périodiquement (registre) ; les conteneurs, eux, servent le
paquet models/serving : reconstruire l'image (ou `kubectl rollout restart`) après promotion.
"""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
import time
from datetime import datetime, timezone

from ml import drift
from ml.common import ROOT

HISTORY = ROOT / "reports" / "retrain_history.json"
REGISTRY = ROOT / "reports" / "registry.json"
MAX_HISTORY = 50


def _read(path):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def _dvc() -> list[str]:
    exe = shutil.which("dvc")
    return [exe] if exe else [sys.executable, "-m", "dvc"]


def retrain() -> int:
    cmd = [*_dvc(), "repro", "--force"]   # tout le pipeline (evaluate inclus)
    print("$", " ".join(cmd), flush=True)
    return subprocess.call(cmd, cwd=ROOT)


def append_history(entry: dict) -> None:
    history = _read(HISTORY) or []
    history.insert(0, entry)
    with open(HISTORY, "w", encoding="utf-8", newline="\n") as f:
        json.dump(history[:MAX_HISTORY], f, indent=2, ensure_ascii=False)
        f.write("\n")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--force", action="store_true", help="réentraîner même sans dérive")
    p.add_argument("--dry-run", action="store_true", help="décision seulement")
    p.add_argument("--csv", help="échantillon hors ligne pour le contrôle de dérive")
    p.add_argument("--window", type=int)
    args = p.parse_args()

    report = drift.run(args.window, args.csv)
    before = _read(REGISTRY) or {}
    trigger = "drift" if report["drift_detected"] else ("manual" if args.force else None)
    entry = {
        "started_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "trigger": trigger or "none",
        "drift": {k: report[k] for k in ("drift_detected", "drift_share", "drifted_features",
                                         "evaluated_features", "drifted", "n_current",
                                         "max_abs_shift")},
        "production_before": before.get("production_version"),
        "production_roc_auc_before": before.get("production_roc_auc"),
    }
    print(f"Dérive : {'OUI' if report['drift_detected'] else 'non'} "
          f"({report['drifted_features']}/{report['evaluated_features']} variables)")

    if trigger is None or args.dry_run:
        entry["outcome"] = "skipped" if trigger is None else "dry-run"
        print("Pas de réentraînement." if trigger is None else "Dry-run : réentraînement prévu.")
        append_history(entry)
        return

    t0 = time.monotonic()
    code = retrain()
    after = _read(REGISTRY) or {}
    entry.update({
        "duration_s": round(time.monotonic() - t0, 1),
        "outcome": "failed" if code else ("promoted" if after.get("promoted") else "rejected"),
        "candidate_version": after.get("candidate_version"),
        "candidate_approach": after.get("candidate_approach"),
        "candidate_roc_auc": after.get("candidate_roc_auc"),
        "production_after": after.get("production_version"),
        "reason": after.get("reason"),
    })
    append_history(entry)
    print(f"Issue : {entry['outcome']} — {entry.get('reason')}")
    sys.exit(code)


if __name__ == "__main__":
    main()
