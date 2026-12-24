# Script de démonstration (≈ 12 min)

## Avant la démo (10 min avant)

Ouvrir 5 terminaux PowerShell dans le dossier du projet, `conda activate aquasentinel` dans chacun.

```powershell
docker compose up -d                                   # 1. MQTT, Kafka, Kafka UI, PostgreSQL
python -m ingestion.mqtt_kafka_bridge                  # 2. bridge MQTT -> Kafka
python -m ingestion.consumer                           # 3. consommateur (prédiction, alertes)
uvicorn api.main:app --port 8000                       # 4. API
python -m simulator.run --sink mqtt                    # 5. réseau IoT simulé
```

Puis :

```powershell
cd web; npm run dev                                    # dashboard http://localhost:5173
mlflow ui --backend-store-uri sqlite:///mlflow.db --port 5000
```

Onglets à ouvrir : dashboard (5173), API `/docs` (8000), MLflow (5000), Kafka UI (8081), GitHub
(PR et Actions). Wokwi : `.\wokwi\build.ps1` puis ouvrir `wokwi/diagram.json` dans VS Code.
Mobile : `cd mobile; npx expo start`, scanner le QR code avec Expo Go.

## Déroulé

| # | Durée | Écran | À montrer / dire |
|---|---|---|---|
| 1 | 1 min | README / architecture | Problème : surveiller qualité, fuites, niveaux. Chaîne capteurs → MQTT → Kafka → IA → API → web/mobile. |
| 2 | 1 min | Orange | Exploration sans code : classes qui se recouvrent, Gradient Boosting AUC 0,647 = référence. |
| 3 | 2 min | Terminal + MLflow | `dvc dag`, `dvc repro` (« rien à refaire » : reproductibilité). MLflow : 3 approches par run (baseline, FLAML, H2O), registre v1 → v2 promue. |
| 4 | 2 min | Dashboard · Vue d'ensemble, Temps réel | Flux en direct, carte, réservoirs, chaîne de données animée. Kafka UI : topics et partitions. |
| 5 | 1 min | Wokwi | Tourner le potentiomètre du pH hors 6,5–8,5 → LED rouge → ST-010 en alerte sur le dashboard. |
| 6 | 1 min | Dashboard · Station ST-002 | Envoyer le scénario « Fuite » → pression qui chute, alerte critique en quelques secondes. Prise en compte de l'alerte dans la page Alertes. |
| 7 | 1 min | Prédictions IA / API `/docs` | Curseurs → probabilité + version du modèle + seuil réglé (35 %) + avertissement. Médianes ≈ 35 % (à la frontière) : Sulfates 250 → potable, pH 4 → non potable. `POST /api/v1/predict` depuis Swagger. |
| 8 | 1 min | Mobile (Expo Go) | Mêmes données sur téléphone : stations, alertes, prédiction. |
| 9 | 1 min | Dashboard · MLOps | Commande `python -m simulator.command ST-001 set_scenario gradual_drift`, puis attendre ≈ 6 min (à lancer pendant l’étape 4) : une variable dépasse ±0,5σ → « Dérive détectée ». Expliquer `python -m ml.retrain` (réentraînement + règle de promotion) et l'historique. |
| 10 | 1 min | Kubernetes | `k8s/deploy.ps1 -SkipBuild`, `kubectl -n aquasentinel get pods`, `kubectl -n aquasentinel scale deployment consumer --replicas=3`. |
| 11 | 30 s | GitHub | Une PR par étape, CI verte (ruff, pytest, builds). |

## Questions probables

- **Pourquoi Kafka en plus de MQTT ?** MQTT pour les capteurs (léger, QoS, Last Will) ; Kafka pour
  la plateforme (persistance, rejeu, partitions = parallélisme du consommateur).
- **Pourquoi l'AUC est-elle si basse ?** Dataset public difficile : variables indépendantes,
  classes superposées (vu dans Orange). L'AutoML gagne 0,05 sur la référence Orange.
- **Le modèle peut-il régresser ?** Non : un candidat n'est promu que s'il fait au moins aussi
  bien que la production ; sinon il reste `@candidate` avec la raison du refus.
- **Comment réentraîner sans étiquettes ?** La dérive est un signal : on réentraîne sur la
  dernière version étiquetée (DVC). En réel, des analyses de laboratoire étiquetteraient une
  partie des mesures.
- **Pourquoi l'étape `export` ?** Le registre MLflow local contient des chemins Windows ; les
  conteneurs chargent un paquet autonome produit et versionné par DVC.

## Après la démo

```powershell
powershell -ExecutionPolicy Bypass -File k8s/deploy.ps1 -Delete
docker compose down
```
